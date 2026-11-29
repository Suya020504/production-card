import { generateStructuredReport } from '../lib/report.mjs';

// Lightweight per-instance rate limiter (Opus 5.5 public API protection)
const bucket = new Map();
function allowIp(ip, limit = 15, windowMs = 60_000) {
  const now = Date.now();
  const arr = (bucket.get(ip) || []).filter(t => now - t < windowMs);
  if (arr.length >= limit) return false;
  arr.push(now);
  bucket.set(ip, arr);
  return true;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'anon').split(',')[0].trim();
  if (!allowIp(ip)) return res.status(429).json({ error: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const typeInput = String(body.type || body.typeName || '밀키트').trim().slice(0, 60);
    const compareType = body.compareType ? String(body.compareType).trim().slice(0, 60) : null;
    const result = await generateStructuredReport(typeInput, {
      compareType,
      provider: body.provider,
      model: body.model,
      deterministicOnly: Boolean(body.deterministicOnly),
    });
    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ error: String(err?.message || err) });
  }
}
