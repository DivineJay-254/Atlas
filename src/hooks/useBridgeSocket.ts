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
  availableTools: ['browser_control', 'telemetry'],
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
    url: typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:3000',
    osLabel: 'Detecting...',
    capabilities: [],
    osCapabilities: FALLBACK_WEB_CAPABILITIES,
    lastChecked: '',
  });
  const [openWindows, setOpenWindows] = useState<string[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const sessionRef = useRef<BridgeSessionInfo | null>(null);
  const connectDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unopenedFailuresRef = useRef(0);
  const mountedRef = useRef(true);

  const fetchCapabilities = useCallback(async () => {
    const res = await safeFetchJson<OsCapabilities & { rollbackCount?: number }>(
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
        rollbackCount: res.data!.rollbackCount,
        lastChecked: new Date().toLocaleTimeString(),
      }));
    }
  }, []);

  const connectWebSocket = useCallback(async (forceRetry = false) => {
    if (!mountedRef.current) return;
    if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) return;

    if (forceRetry) {
      unopenedFailuresRef.current = 0;
    }

    // If WebSocket upgrade is blocked by an outer proxy, keep HTTP mode silently without console noise
    if (unopenedFailuresRef.current >= 2) {
      await fetchCapabilities();
      return;
    }

    const sessionRes = await safeFetchJson<BridgeSessionInfo>('/api/bridge/session');
    if (!mountedRef.current) return;
    if (!sessionRes.ok || !sessionRes.data?.token) {
      await fetchCapabilities();
      return;
    }

    sessionRef.current = sessionRes.data;
    const token = encodeURIComponent(sessionRes.data.token);
    const isElectronHost = Boolean((window as any).atlasElectron?.isElectron);
    const isLocalHost =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === '::1';

    // In hosted preview iframes (where proxies may reject WS upgrades with console errors),
    // stay cleanly on HTTP mode unless Electron, localhost, or manual Sync requested.
    if (!isElectronHost && !isLocalHost && !forceRetry) {
      await fetchCapabilities();
      return;
    }

    // Use same-origin /ws in browser & preview so proxy/TLS works seamlessly; direct 8765 only in Electron
    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsPath = sessionRes.data.wsPath || '/ws';
    const primaryWsUrl = isElectronHost
      ? `${sessionRes.data.bridgeWsUrl}?token=${token}`
      : `${wsProto}//${window.location.host}${wsPath}?token=${token}`;

    try {
      const ws = new WebSocket(primaryWsUrl);
      let didOpen = false;
      wsRef.current = ws;

      ws.onopen = () => {
        didOpen = true;
        unopenedFailuresRef.current = 0;
        if (!mountedRef.current) {
          ws.close();
          return;
        }
        setBridgeStatus((prev) => ({
          ...prev,
          connected: true,
          wsConnected: true,
          url: isElectronHost ? sessionRes.data!.bridgeHttpUrl : window.location.origin,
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
              url: isElectronHost ? sessionRes.data!.bridgeHttpUrl : window.location.origin,
              platform: hs.platform,
              osLabel: hs.osLabel,
              isChromebook: hs.isChromebook,
              capabilities: hs.capabilities,
              osCapabilities: hs.osCapabilities,
              rollbackCount: hs.rollbackCount,
              lastChecked: new Date().toLocaleTimeString(),
            });
            if (Array.isArray(hs.openWindows)) {
              setOpenWindows(hs.openWindows);
            }
          } else if (msg?.type === 'result') {
            setBridgeStatus((prev) => ({
              ...prev,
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
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (!mountedRef.current) return;

        setBridgeStatus((prev) => ({
          ...prev,
          wsConnected: false,
          lastChecked: new Date().toLocaleTimeString(),
        }));

        if (!didOpen) {
          unopenedFailuresRef.current += 1;
          void fetchCapabilities();
          // Avoid repeated preview console errors if WS upgrades are blocked upstream
          if (unopenedFailuresRef.current >= 2) {
            return;
          }
        }

        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(() => {
          void connectWebSocket(false);
        }, didOpen ? 5000 : 12000);
      };

      ws.onerror = () => {
        void fetchCapabilities();
      };
    } catch {
      void fetchCapabilities();
    }
  }, [fetchCapabilities]);

  useEffect(() => {
    mountedRef.current = true;
    void fetchCapabilities();

    // Short delay avoids React StrictMode double-mount closing a CONNECTING socket before handshake
    connectDelayTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        void connectWebSocket(false);
      }
    }, 120);

    return () => {
      mountedRef.current = false;
      if (connectDelayTimerRef.current) clearTimeout(connectDelayTimerRef.current);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.close(1000, 'Component unmount');
        } else if (ws.readyState === WebSocket.CONNECTING) {
          ws.onopen = () => ws.close(1000, 'Cancelled on unmount');
          ws.onerror = null;
          ws.onclose = null;
          ws.onmessage = null;
        }
      }
    };
  }, [connectWebSocket, fetchCapabilities]);

  const executeViaBridge = useCallback(
    async (toolName: string, args: Record<string, any> = {}): Promise<any> => {
      const session = sessionRef.current;
      const isElectronHost = Boolean((window as any).atlasElectron?.isElectron);

      if (isElectronHost && session?.token) {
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

  const refreshBridge = useCallback(() => {
    void connectWebSocket(true);
  }, [connectWebSocket]);

  return {
    bridgeStatus,
    osCapabilities: bridgeStatus.osCapabilities || FALLBACK_WEB_CAPABILITIES,
    openWindows,
    executeViaBridge,
    refreshBridge,
    refreshCapabilities: fetchCapabilities,
  };
}
