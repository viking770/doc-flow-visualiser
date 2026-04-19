/* ── Colour palette ──────────────────────────────────────── */
const COLORS = {
  purple: { f:'#EEEDFE', s:'#534AB7', t:'#3C3489', u:'#534AB7' },
  teal:   { f:'#E1F5EE', s:'#1D9E75', t:'#085041', u:'#0F6E56' },
  amber:  { f:'#FAEEDA', s:'#BA7517', t:'#633806', u:'#854F0B' },
  blue:   { f:'#E6F1FB', s:'#185FA5', t:'#0C447C', u:'#185FA5' },
  green:  { f:'#EAF3DE', s:'#3B6D11', t:'#27500A', u:'#3B6D11' },
  coral:  { f:'#FAECE7', s:'#993C1D', t:'#712B13', u:'#993C1D' },
  gray:   { f:'#F1EFE8', s:'#5F5E5A', t:'#444441', u:'#5F5E5A' },
  pink:   { f:'#FBEAF0', s:'#993556', t:'#72243E', u:'#993556' },
};

/* ── State ───────────────────────────────────────────────── */
let vizData     = null;
let currentMain = 0;
let currentPill = null;

/* ── Helpers ─────────────────────────────────────────────── */
function esc(s) {
  if (!s) return '';
  return String(s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function trunc(s, n) { return s && s.length > n ? s.slice(0, n-1) + '…' : s; }
function setUrl(u) { document.getElementById('url-input').value = u; }
function setStatus(html) { document.getElementById('status').innerHTML = html; }

/* ── Build Claude prompt ─────────────────────────────────── */
function buildPrompt(url) {
  return `Search for and read the documentation page at this URL: ${url}

Then analyze its content and return ONLY a JSON object with this exact structure — no markdown fences, no preamble, no trailing text:

{
  "title": "short page title",
  "description": "one sentence describing what this doc page covers",
  "mainNodes": [
    {
      "id": "node0",
      "label": "Short label (2-3 words)",
      "color": "purple",
      "description": "2-3 sentences explaining this stage in the overall flow",
      "example": "A concrete real-world example of this stage in action",
      "pills": [
        {
          "label": "Concept name",
          "color": "blue",
          "description": "2-3 sentences explaining this concept",
          "example": "A concrete real-world example",
          "flowSteps": [
            {"node": "Step node name", "action": "What happens at this step — 1-2 sentences"},
            {"node": "Next node name",  "action": "What happens next"}
          ],
          "tip": "A practical tip or gotcha about this concept"
        }
      ]
    }
  ],
  "edges": [
    {"from": "node0", "to": "node1", "label": "verb"}
  ]
}

Rules:
- Create 3-5 mainNodes representing the key stages or components
- Each mainNode must have a "color": one of purple, teal, amber, blue, green, coral, pink, gray
- Each pill must also have a "color" from that same list
- Each mainNode should have 2-6 pills (sub-concepts / details)
- Each pill needs 2-5 flowSteps
- edges connect mainNodes using their id fields
- Labels: 2-4 words max
- Examples: specific and concrete
- Return ONLY the JSON object, nothing else`;
}

/* ── Main entry point ────────────────────────────────────── */
async function go() {
  const url    = document.getElementById('url-input').value.trim();
  const apiKey = document.getElementById('api-key').value.trim();

  if (!url)    { setStatus('<div class="error-box">Please enter a documentation URL.</div>'); return; }
  if (!apiKey) { setStatus('<div class="error-box">Please enter your Anthropic API key.</div>'); return; }

  const btn = document.getElementById('go-btn');
  btn.disabled = true;
  document.getElementById('output').style.display = 'none';
  setStatus(`<div class="status"><span class="spinner"></span>Fetching and analysing the page — this can take 20–40 seconds…</div>`);

  try {
    const res = await fetch('/api/visualise', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, apiKey, prompt: buildPrompt(url) }),
    });

    if (!res.ok) {
      let msg = `Server error ${res.status}`;
      try { const e = await res.json(); msg = e.error || msg; } catch(_) {}
      throw new Error(msg);
    }

    setStatus(`<div class="status"><span class="spinner"></span>Building your flowchart…</div>`);
    const json = await res.json();
    vizData = json;
    renderViz(json);

  } catch (e) {
    setStatus(`<div class="error-box"><strong>Error:</strong> ${esc(e.message)}<br>
      <span style="opacity:0.75">Make sure the URL is publicly accessible and your API key is correct.</span></div>`);
  }

  btn.disabled = false;
}

/* ── Render top-level SVG ────────────────────────────────── */
function renderViz(json) {
  setStatus('');
  currentMain = 0; currentPill = null;

  document.getElementById('viz-title').textContent = json.title || 'Documentation Flow';
  document.getElementById('viz-desc').textContent  = json.description || '';
  document.getElementById('output').style.display  = 'block';

  const nodes  = json.mainNodes || [];
  const edges  = json.edges     || [];
  const n      = nodes.length;
  const VW     = 680;
  const boxW   = Math.min(130, Math.floor((VW - 80) / n) - 20);
  const spacing = Math.floor((VW - 80) / n);
  const startX  = Math.floor((VW - spacing * (n - 1) - boxW) / 2);

  let svgEdges = '', svgNodes = '';

  nodes.forEach((node, i) => {
    const c   = COLORS[node.color] || COLORS.blue;
    const nx  = startX + i * spacing;
    const cx  = nx + boxW / 2;
    const next = nodes[i + 1];

    if (next) {
      const ex1   = nx + boxW + 2;
      const ex2   = startX + (i + 1) * spacing - 2;
      const midX  = (ex1 + ex2) / 2;
      const edge  = edges.find(e => e.from === node.id && e.to === next.id) || {};
      svgEdges += `<line x1="${ex1}" y1="95" x2="${ex2}" y2="95"
        stroke="#B4B2A9" stroke-width="1" marker-end="url(#ar)" stroke-dasharray="5 3"/>`;
      if (edge.label)
        svgEdges += `<text x="${midX}" y="80" text-anchor="middle"
          font-size="10" fill="#888780" font-family="system-ui,sans-serif">${esc(edge.label)}</text>`;
    }

    const words = (node.label || '').split(' ');
    const line1 = words.slice(0, 2).join(' ');
    const line2 = words.slice(2).join(' ');
    const isCircle = i === 0 || i === n - 1;
    const pillCount = (node.pills || []).length;

    if (isCircle) {
      svgNodes += `<g id="mn${i}" class="mn-node${i===0?' active':''}"
          onclick="selMain(${i})" style="cursor:pointer">
        <circle cx="${cx}" cy="95" r="34" fill="${c.f}" stroke="${c.s}"
          stroke-width="${i === 0 ? 1.5 : 0.5}"/>
        <text x="${cx}" y="90" text-anchor="middle" font-size="11" font-weight="500"
          fill="${c.t}" font-family="system-ui,sans-serif">${esc(line1)}</text>
        <text x="${cx}" y="105" text-anchor="middle" font-size="10"
          fill="${c.u}" font-family="system-ui,sans-serif">${esc(line2)}</text>
      </g>`;
    } else {
      svgNodes += `<g id="mn${i}" class="mn-node"
          onclick="selMain(${i})" style="cursor:pointer;transition:opacity 0.15s">
        <rect x="${nx}" y="67" width="${boxW}" height="56" rx="10"
          fill="${c.f}" stroke="${c.s}" stroke-width="0.5"/>
        <text x="${cx}" y="90" text-anchor="middle" font-size="11" font-weight="500"
          fill="${c.t}" font-family="system-ui,sans-serif">${esc(trunc(node.label, 14))}</text>
        <text x="${cx}" y="107" text-anchor="middle" font-size="10"
          fill="${c.u}" font-family="system-ui,sans-serif">${pillCount} concepts</text>
      </g>`;
    }
  });

  document.getElementById('flow-svg').innerHTML = `
    <svg width="100%" viewBox="0 0 680 180" style="margin-bottom:6px">
      <defs>
        <marker id="ar" viewBox="0 0 10 10" refX="8" refY="5"
          markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke"
            stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </marker>
      </defs>
      ${svgEdges}${svgNodes}
    </svg>`;

  selMain(0);
}

/* ── Select main node ────────────────────────────────────── */
function selMain(i) {
  currentMain = i; currentPill = null;
  document.querySelectorAll('.mn-node').forEach((el, idx) => {
    const c = (vizData.mainNodes[idx] || {}).color;
    const clr = COLORS[c] || COLORS.blue;
    // update stroke-width via attribute on child shape
    const shape = el.querySelector('rect,circle');
    if (shape) shape.setAttribute('stroke-width', idx === i ? '2' : '0.5');
  });
  renderPanel();
}

/* ── Select pill ─────────────────────────────────────────── */
function selPill(i) {
  currentPill = currentPill === i ? null : i;
  renderPanel();
}

/* ── Render info panel ───────────────────────────────────── */
function renderPanel() {
  const nodes = vizData.mainNodes || [];
  const s = nodes[currentMain]; if (!s) return;
  const c = COLORS[s.color] || COLORS.blue;

  const pillsHTML = (s.pills || []).map((p, i) => {
    const on  = currentPill === i;
    const pc  = COLORS[p.color] || COLORS.blue;
    const style = on
      ? `border-color:${pc.s};background:${pc.f};color:${pc.t}`
      : '';
    return `<span class="pill${on?' on':''}" style="${style}" onclick="selPill(${i})">${esc(p.label)}</span>`;
  }).join('');

  let subHTML = '';
  if (currentPill !== null) {
    const p  = (s.pills || [])[currentPill];
    if (p) {
      const pc = COLORS[p.color] || COLORS.blue;
      subHTML = `
        <div class="sub-panel fade" style="border-color:${pc.s};background:${pc.f}18">
          <div class="sub-title" style="color:${pc.t}">${esc(p.label)}</div>
          <div class="sub-desc">${esc(p.description || '')}</div>
          <div class="ex-box" style="background:${pc.f}40;border-color:${pc.s};color:var(--text2)">
            <strong style="color:${pc.t}">Example: </strong>${esc(p.example || '')}
          </div>
          ${buildFlowSVG(p.flowSteps || [], pc)}
          ${buildSteps(p.flowSteps || [], pc)}
          ${p.tip ? `<div class="tip-box">${esc(p.tip)}</div>` : ''}
        </div>`;
    }
  }

  document.getElementById('info-panel').innerHTML = `
    <div class="info-panel fade" style="border-color:${c.s};background:${c.f}22">
      <div class="panel-title" style="color:${c.t}">${esc(s.label)}</div>
      <div class="panel-desc">${esc(s.description || '')}</div>
      ${s.example ? `<div class="ex-box" style="background:${c.f}40;border-color:${c.s};color:var(--text2)">
        <strong style="color:${c.t}">Example: </strong>${esc(s.example)}</div>` : ''}
      <div class="pills-row">${pillsHTML}</div>
      ${subHTML}
    </div>`;
}

/* ── Build sub-flow SVG ──────────────────────────────────── */
function buildFlowSVG(steps, c) {
  if (!steps || !steps.length) return '';
  const n     = steps.length;
  const W     = 640;
  const boxW  = Math.min(130, Math.floor((W - 30 * (n - 1)) / n));
  const gap   = n > 1 ? Math.floor((W - boxW * n) / (n - 1)) : 0;
  const startX = Math.floor((660 - boxW * n - gap * (n - 1)) / 2);
  const H     = 110;
  const cy    = H / 2;

  let s = `<svg width="100%" viewBox="0 0 660 ${H}" style="margin:8px 0 4px;display:block">
    <defs>
      <marker id="ar2" viewBox="0 0 10 10" refX="8" refY="5"
        markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke"
          stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      </marker>
    </defs>`;

  steps.forEach((st, i) => {
    const x = startX + i * (boxW + gap);
    s += `<rect x="${x}" y="${cy-22}" width="${boxW}" height="44" rx="8"
      fill="${c.f}" stroke="${c.s}" stroke-width="0.5"/>`;
    s += `<text x="${x+boxW/2}" y="${cy-4}" text-anchor="middle"
      font-size="11" font-weight="500" fill="${c.t}"
      font-family="system-ui,sans-serif">${esc(trunc(st.node,16))}</text>`;
    s += `<text x="${x+boxW/2}" y="${cy+12}" text-anchor="middle"
      font-size="10" fill="${c.u}"
      font-family="system-ui,sans-serif">Step ${i+1}</text>`;
    if (i < n - 1) {
      const ex1 = x + boxW + 2, ex2 = x + boxW + gap - 2;
      s += `<line x1="${ex1}" y1="${cy}" x2="${ex2}" y2="${cy}"
        stroke="#B4B2A9" stroke-width="1" marker-end="url(#ar2)"
        stroke-dasharray="5 4" style="animation:dash 1.3s linear infinite"/>`;
    }
  });

  return s + '</svg>';
}

/* ── Build step-by-step cards ────────────────────────────── */
function buildSteps(steps, c) {
  if (!steps || !steps.length) return '';
  const items = steps.map((st, i) => `
    <div class="step-item" style="background:${c.f}22">
      <span class="step-num"   style="color:${c.s}">Step ${i+1}</span>
      <span class="step-label" style="color:${c.t}">${esc(st.node)}</span>
      <span class="step-desc">${esc(st.action)}</span>
    </div>`).join('');
  return `<div class="step-row">${items}</div>`;
}
