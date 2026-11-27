import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runProductionAgent, getModelChain } from './lib/agent.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3080);
const WEB_HTML = path.resolve(__dirname, 'public', 'index.html');

function sendJson(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (req.method === 'GET' && url.pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      service: 'dabom-production-card-agent',
      models: getModelChain().map(c => `${c.provider}/${c.model}`),
      failover: 'primary -> fallback -> deterministic-safety-net',
    });
  }

  if (req.method === 'POST' && url.pathname === '/api/agent') {
    let body = '';
    for await (const chunk of req) body += chunk;
    try {
      const payload = JSON.parse(body || '{}');
      const q = String(payload.q || payload.question || '').trim();
      if (!q) return sendJson(res, 400, { error: '질문(q)을 입력해 주세요.' });
      const opts = {};
      if (payload.deterministicOnly) {
        opts.deterministicOnly = true;
      } else if (payload.provider && payload.model) {
        opts.provider = payload.provider;
        opts.model = payload.model;
      }
      const result = await runProductionAgent(q, opts);
      return sendJson(res, 200, result);
    } catch (e) {
      return sendJson(res, 500, { error: String(e?.message || e) });
    }
  }

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    if (fs.existsSync(WEB_HTML)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return fs.createReadStream(WEB_HTML).pipe(res);
    }
    return sendJson(res, 404, { error: 'public/index.html not built yet' });
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`Production Card AI Agent Server running at http://localhost:${PORT}`);
  console.log('Active model chain:', getModelChain().map(c => `${c.provider}/${c.model}`).join(' -> ') + ' -> deterministic');
});
