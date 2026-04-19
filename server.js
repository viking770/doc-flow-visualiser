const http  = require('http');
const https = require('https');
const fs    = require('fs');
const path  = require('path');
const url   = require('url');

const PORT   = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');

/* ── MIME types ──────────────────────────────────────────── */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png':  'image/png',
  '.ico':  'image/x-icon',
};

/* ── Static file server ──────────────────────────────────── */
function serveStatic(req, res) {
  let filePath = path.join(PUBLIC, req.url === '/' ? 'index.html' : req.url);
  const ext    = path.extname(filePath);

  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404); res.end('Not found');
      } else {
        res.writeHead(500); res.end('Server error');
      }
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

/* ── Collect request body ────────────────────────────────── */
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end',  ()    => resolve(body));
    req.on('error', reject);
  });
}

/* ── Proxy to Anthropic API ──────────────────────────────── */
async function proxyAnthropic(req, res) {
  let body;
  try {
    const raw = await readBody(req);
    body = JSON.parse(raw);
  } catch (_) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid JSON body' }));
    return;
  }

  const { url: docUrl, apiKey, prompt } = body;
  if (!docUrl || !apiKey || !prompt) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Missing url, apiKey or prompt' }));
    return;
  }

  const payload = JSON.stringify({
    model:      'claude-sonnet-4-20250514',
    max_tokens: 4096,
    tools: [{ type: 'web_search_20250305', name: 'web_search' }],
    system: 'You are a documentation analyst. When given a URL, use the web_search tool to fetch and read its content first. Then return ONLY valid JSON — no markdown fences, no preamble, no trailing text.',
    messages: [{ role: 'user', content: prompt }],
  });

  const options = {
    hostname: 'api.anthropic.com',
    path:     '/v1/messages',
    method:   'POST',
    headers: {
      'Content-Type':      'application/json',
      'Content-Length':    Buffer.byteLength(payload),
      'x-api-key':         apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-beta':    'web-search-2025-03-05',
    },
  };

  const apiReq = https.request(options, apiRes => {
    let data = '';
    apiRes.on('data', chunk => data += chunk);
    apiRes.on('end', () => {
      if (apiRes.statusCode !== 200) {
        res.writeHead(apiRes.statusCode, { 'Content-Type': 'application/json' });
        res.end(data);
        return;
      }

      let parsed;
      try { parsed = JSON.parse(data); } catch (_) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to parse Anthropic response' }));
        return;
      }

      // Extract the text block
      const textBlock = parsed.content && parsed.content.find(b => b.type === 'text');
      if (!textBlock) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'No text response from Claude' }));
        return;
      }

      let raw = textBlock.text.trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/,       '')
        .replace(/\s*```$/,       '')
        .trim();

      let vizJson;
      try { vizJson = JSON.parse(raw); } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Claude returned invalid JSON: ' + e.message }));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(vizJson));
    });
  });

  apiReq.on('error', err => {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Anthropic API unreachable: ' + err.message }));
  });

  apiReq.write(payload);
  apiReq.end();
}

/* ── HTTP server ─────────────────────────────────────────── */
const server = http.createServer((req, res) => {
  const { pathname } = url.parse(req.url);

  // CORS headers (handy if you call from another origin during dev)
  res.setHeader('Access-Control-Allow-Origin',  '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  if (pathname === '/api/visualise' && req.method === 'POST') {
    proxyAnthropic(req, res);
  } else {
    serveStatic(req, res);
  }
});

server.listen(PORT, () => {
  console.log(`\n  Doc Flow Visualiser is running!\n`);
  console.log(`  Local:   http://localhost:${PORT}`);
  console.log(`  Network: http://0.0.0.0:${PORT}\n`);
  console.log(`  Press Ctrl+C to stop.\n`);
});
