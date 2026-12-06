import { useCallback, useEffect, useRef, useState } from 'react';
import type { AgentBridgeStatus, BridgeHandshakePayload, OsCapabilities } from '../types';
import { safeFetchJson } from '../utils/safeFetchJson';

const FALLBACK_WEB_CAPABILITIES: OsCapabilities = {
  platform: 'web',
  osLabel: 'Web HUD',
  isChromebook: false,
  isWebOnly: true,
  shellName: 'bash',
  hardwareControls: {
    volume: false,
    brightness: false,
    powerControl: false,
    windowManagement: false,
    appLaunch: false,
    fileOrganization: false,
    mediaKeys: false,
    browserLaunch: true,
  },
  availableTools: ['browser_control', 'telemetry', 'email_assistant'],
  downloadsDir: '~/Downloads',
};

interface BridgeSessionInfo {
  token: string;
  bridgeHttpUrl: string;
  bridgeWsUrl: string;
  wsPath: string;
}

export function useBridgeSocket() {
  const [bridgeStatus, setBridgeStatus] = useState<AgentBridgeStatus>({
    connected: false,
    wsConnected: false,
    url: 'http://127.0.0.1:8765',
    osLabel: 'Detecting...',
    capabilities: [],
    osCapabilities: FALLBACK_WEB_CAPABILITIES,
    lastChecked: '',
  });
  const [openWindows, setOpenWindows] = useState<string[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const sessionRef = useRef<BridgeSessionInfo | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const fetchCapabilities = useCallback(async () => {
    const res = await safeFetchJson<OsCapabilities & { securityLocked?: boolean; rollbackCount?: number }>(
      '/api/capabilities'
    );
    if (res.ok && res.data && mountedRef.current) {
      setBridgeStatus((prev) => ({
        ...prev,
        connected: true,
        platform: res.data!.platform,
        osLabel: res.data!.osLabel,
        isChromebook: res.data!.isChromebook,
        capabilities: res.data!.availableTools,
        osCapabilities: res.data!,
        securityLocked: res.data!.securityLocked,
        rollbackCount: res.data!.rollbackCount,
        lastChecked: new Date().toLocaleTimeString(),
      }));
    }
  }, []);

  const connectWebSocket = useCallback(async () => {
    if (!mountedRef.current) return;
    if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) return;

    const sessionRes = await safeFetchJson<BridgeSessionInfo>('/api/bridge/session');
    if (!sessionRes.ok || !sessionRes.data?.token) {
      await fetchCapabilities();
      return;
    }

    sessionRef.current = sessionRes.data;
    const token = encodeURIComponent(sessionRes.data.token);
    const isLocalHost =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

    // Prefer dedicated 127.0.0.1:8765 bridge when running locally; use same-origin /ws in cloud preview
    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const primaryWsUrl = isLocalHost
      ? `${sessionRes.data.bridgeWsUrl}?token=${token}`
      : `${wsProto}//${window.location.host}${sessionRes.data.wsPath}?token=${token}`;

    try {
      const ws = new WebSocket(primaryWsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!mountedRef.current) {
          ws.close();
          return;
        }
        setBridgeStatus((prev) => ({
          ...prev,
          connected: true,
          wsConnected: true,
          url: isLocalHost ? sessionRes.data!.bridgeHttpUrl : window.location.origin,
          lastChecked: new Date().toLocaleTimeString(),
        }));
      };

      ws.onmessage = (evt) => {
        if (!mountedRef.current) return;
        try {
          const msg = JSON.parse(evt.data);
          if (msg?.type === 'handshake') {
            const hs = msg as BridgeHandshakePayload;
            setBridgeStatus({
              connected: true,
              wsConnected: true,
              url: isLocalHost ? sessionRes.data!.bridgeHttpUrl : window.location.origin,
              platform: hs.platform,
              osLabel: hs.osLabel,
              isChromebook: hs.isChromebook,
              capabilities: hs.capabilities,
              osCapabilities: hs.osCapabilities,
              securityLocked: hs.securityLocked,
              rollbackCount: hs.rollbackCount,
              lastChecked: new Date().toLocaleTimeString(),
            });
            if (Array.isArray(hs.openWindows)) {
              setOpenWindows(hs.openWindows);
            }
          } else if (msg?.type === 'result') {
            setBridgeStatus((prev) => ({
              ...prev,
              securityLocked:
                typeof msg.securityLocked === 'boolean' ? msg.securityLocked : prev.securityLocked,
              rollbackCount:
                typeof msg.rollbackCount === 'number' ? msg.rollbackCount : prev.rollbackCount,
              lastChecked: new Date().toLocaleTimeString(),
            }));
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (!mountedRef.current) return;
        setBridgeStatus((prev) => ({
          ...prev,
          wsConnected: false,
          lastChecked: new Date().toLocaleTimeString(),
        }));
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(() => {
          void connectWebSocket();
        }, 6000);
      };

      ws.onerror = () => {
        // Fallback capabilities probe if WS handshake is blocked by proxy
        void fetchCapabilities();
      };
    } catch {
      void fetchCapabilities();
    }
  }, [fetchCapabilities]);

  useEffect(() => {
    mountedRef.current = true;
    void fetchCapabilities();
    void connectWebSocket();

    return () => {
      mountedRef.current = false;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connectWebSocket, fetchCapabilities]);

  const executeViaBridge = useCallback(
    async (toolName: string, args: Record<string, any> = {}): Promise<any> => {
      const session = sessionRef.current;
      const isLocalHost =
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

      if (isLocalHost && session?.token) {
        const direct = await safeFetchJson<any>(`${session.bridgeHttpUrl}/execute`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ toolName, args }),
        });
        if (direct.ok && direct.data) {
          void fetchCapabilities();
          return direct.data;
        }
      }

      const res = await safeFetchJson<any>('/api/tools/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toolName, args }),
      });
      void fetchCapabilities();
      return res.data?.result ?? res.data ?? { status: 'error', error: res.error || 'Execution failed' };
    },
    [fetchCapabilities]
  );

  return {
    bridgeStatus,
    osCapabilities: bridgeStatus.osCapabilities || FALLBACK_WEB_CAPABILITIES,
    openWindows,
    executeViaBridge,
    refreshBridge: connectWebSocket,
    refreshCapabilities: fetchCapabilities,
  };
}
