import { connectionStatus, hostedProviderStatus, send } from './_lib.js';
export default function handler(req, res) {
  const provider = hostedProviderStatus();
  send(res, {
    status: 'ok', mode: 'vercel', hosted: true, localComputer: false,
    provider: provider.selected,
    cloudReady: provider.selected !== 'local' && provider.configured && Boolean(String(process.env.ATLAS_CLOUD_TOKEN || '').trim()),
    connections: connectionStatus().providers.map((p) => ({ id: p.id, state: p.state })),
    timestamp: new Date().toISOString(),
  });
}
