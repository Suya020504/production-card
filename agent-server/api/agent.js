import { runProductionAgent } from '../lib/agent.mjs';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const q = String(body.question || body.q || '').trim();
    if (!q) return res.status(400).json({ error: 'question is required' });
    const result = await runProductionAgent(q, {
      provider: body.provider,
      model: body.model,
      deterministicOnly: Boolean(body.deterministicOnly),
    });
    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ error: String(err?.message || err) });
  }
}
