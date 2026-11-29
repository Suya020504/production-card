import { getModelChain } from '../lib/agent.mjs';
import { AGG } from '../lib/data.mjs';

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const chain = getModelChain();
  return res.status(200).json({
    ok: true,
    service: 'dabom-production-card-agent',
    dataset_build: AGG.meta.build,
    chain: chain.map(c => `${c.provider}/${c.model}`),
    fallback_safety_net: 'deterministic-safety-net',
    providers_configured: {
      openai: Boolean(process.env.OPENAI_API_KEY),
      anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
    },
    endpoints: {
      agent: 'POST /api/agent',
      structured_report: 'POST /api/report',
      food24_l2_chatbot: 'GET /api/respond?q=밀키트는 3년 뒤에 얼마나 남나?',
      cards_rest_api: 'GET /api/card?type=mealkit',
      health: 'GET /api/health',
    },
  });
}
