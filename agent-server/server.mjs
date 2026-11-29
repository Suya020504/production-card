import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runProductionAgent, getModelChain } from './lib/agent.mjs';
import reportHandler from './api/report.js';
import respondHandler from './api/respond.js';
import cardHandler from './api/card.js';
import healthHandler from './api/health.js';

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
  const shimRes = {
    statusCode: 200,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(obj) {
      res.writeHead(this.statusCode, { 'Content-Type': 'application/json; charset=utf-8', ...this.headers });
      res.end(JSON.stringify(obj));
    },
    end(b = '') {
      res.writeHead(this.statusCode, this.headers);
      res.end(b);
    },
  };
  const shimReq = {
    method: req.method,
    query: Object.fromEntries(url.searchParams.entries()),
    body: {},
  };

  if (req.method === 'GET' && url.pathname === '/api/health') {
    return healthHandler(shimReq, shimRes);
  }

  if ((req.method === 'GET' || req.method === 'POST') && url.pathname === '/api/respond') {
    if (req.method === 'POST') {
      let body = '';
      for await (const chunk of req) body += chunk;
      try { shimReq.body = JSON.parse(body || '{}'); } catch { shimReq.body = {}; }
    }
    return respondHandler(shimReq, shimRes);
  }

  if (req.method === 'GET' && url.pathname === '/api/card') {
    return cardHandler(shimReq, shimRes);
  }

  if (req.method === 'POST' && url.pathname === '/api/report') {
    let body = '';
    for await (const chunk of req) body += chunk;
    try { shimReq.body = JSON.parse(body || '{}'); } catch { shimReq.body = {}; }
    shimReq.headers = req.headers;
    shimReq.socket = req.socket;
    return reportHandler(shimReq, shimRes);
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
