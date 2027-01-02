import { hostedProviderStatus, send } from '../_lib.js';
export default function handler(req, res) {
  const provider = hostedProviderStatus();
  const cloudTokenConfigured = Boolean(String(process.env.ATLAS_CLOUD_TOKEN || '').trim());
  send(res, {
    status: 'ok', service: 'atlas-cloud', mode: 'vercel',
    provider: provider.selected, providerLabel: provider.selectedLabel,
    providerConfigured: provider.configured, model: provider.model,
    cloudTokenConfigured,
    readyForUsers: provider.selected !== 'local' && provider.configured && cloudTokenConfigured,
    note: 'Users sign in and never handle a key. Put an auth gateway, rate limits, and a provider billing cap in front of Atlas Cloud.',
    timestamp: new Date().toISOString(),
  });
}
