# Doc Flow Visualiser

Paste any documentation URL — Claude reads it and builds an interactive flowchart with annotated sub-flows, step-by-step explanations, and real-world examples.

Built with the Claude API (claude-sonnet-4) + web search tool. Zero dependencies — pure Node.js + vanilla JS.

---

## Quick Start (Local)

### Prerequisites
- Node.js 18 or newer — [download here](https://nodejs.org)
- An Anthropic API key — [get one here](https://console.anthropic.com/keys)

### Run

```bash
# 1. Clone / unzip the project folder
cd doc-flow-visualiser

# 2. Start the server (no npm install needed — zero dependencies)
node server.js

# 3. Open in your browser
open http://localhost:3000
```

Enter your Anthropic API key in the input field, paste any documentation URL, and click **Visualise**.

---

## Deploy to Railway (free tier)

1. Push this folder to a GitHub repo
2. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub
3. Select your repo — Railway auto-detects Node.js and runs `npm start`
4. Done — you'll get a public URL like `https://doc-flow-visualiser.up.railway.app`

No environment variables needed — the API key is entered in the browser UI.

---

## Deploy to Render (free tier)

1. Push to GitHub
2. Go to [render.com](https://render.com) → New Web Service → Connect your repo
3. Build command: *(leave empty)*
4. Start command: `node server.js`
5. Deploy — you get a public HTTPS URL

---

## Deploy to Fly.io

```bash
# Install flyctl: https://fly.io/docs/hands-on/install-flyctl/
fly launch        # follow prompts, select a region
fly deploy
```

---

## How It Works

```
Browser → POST /api/visualise → server.js → Anthropic API
                                              ↓ web_search tool fetches the URL
                                              ↓ Claude analyses content
                                              ↓ returns structured JSON
         ← rendered interactive flowchart ←──────────────────────────────
```

1. **You enter a URL** — any publicly accessible documentation page
2. **The server proxies** your request to the Anthropic API (avoids browser CORS)
3. **Claude uses web search** to fetch and read the page content
4. **Claude returns JSON** describing main flow stages, sub-concepts, examples, and step annotations
5. **The browser renders** an interactive SVG flowchart — click nodes and pills to explore

---

## Project Structure

```
doc-flow-visualiser/
├── server.js          # Node.js HTTP server + Anthropic API proxy
├── package.json
├── README.md
└── public/
    ├── index.html     # Full app UI (styles + layout)
    └── app.js         # All visualisation logic (SVG rendering, interactions)
```

---

## Customisation

### Change the port
```bash
PORT=8080 node server.js
```

### Try different documentation sites
- AWS docs: `https://docs.aws.amazon.com/...`
- Stripe: `https://docs.stripe.com/...`
- GitHub: `https://docs.github.com/...`
- Kubernetes: `https://kubernetes.io/docs/...`
- Any publicly accessible HTML page

---

## Security Notes

- Your API key is **never stored** — it lives only in the browser session input field
- The server proxies API calls server-side to avoid CORS issues — the key travels over HTTPS only
- No database, no logs, no persistence

---

## License

MIT
