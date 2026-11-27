import { getModelChain } from '../lib/agent.mjs';

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const chain = getModelChain();
  return res.status(200).json({
    ok: true,
    service: 'dabom-production-card-agent',
    chain: chain.map(c => `${c.provider}/${c.model}`),
    fallback_safety_net: 'deterministic-safety-net',
    providers_configured: {
      openai: Boolean(process.env.OPENAI_API_KEY),
      anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
    },
  });
}
