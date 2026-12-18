# Open Grants Desk + Open Rules Registry

**Two linked, browser-native Open Agentic Web (MVP Profile 0.3) sites** built for the [Open Agentic Web Challenge (Cognizant)](https://cognizant-agenticweb.devpost.com/) — 100% static HTML/CSS/ES-modules, `$0` hosting cost on GitHub Pages, zero build step, and an open-source **Open Agentic Web Spec Validator** for the community.

![Open Grants Desk Live Multi-Agent UI](./docs/screenshots/01-agent-desk-results.png)

## What It Solves

Independent developers spend hours digging through hackathon rules to answer three questions: *"Does my repo fit? Am I eligible from my country as a solo builder on a $0 budget? What do I need to submit?"*

**Open Grants Desk** turns that entire workflow into two composable, browser-native agentic websites:

1. **Site 1 — Open Grants Desk (`/`):** Publishes `agent-manifest.json`, `open_grants_desk.network.json` (4 specialized agents: `coordinator`, `grant_scout`, `eligibility_auditor`, `submission_architect`), and `links.json`.
   - Fetches live public GitHub repository metadata & README directly in the browser via CORS-enabled `api.github.com`.
   - Runs either in **instant Zero-Key Guided Demo Mode** (so any judge can test it in one click) or **Live BYOK Mode** using the visitor's own free `GEMINI_API_KEY` (via Gemini's OpenAI-compatible CORS endpoint), Mozilla Otari, or OpenRouter.
2. **Site 2 — Open Rules Registry (`/rules-registry/`):** An independently conforming Open Agentic Web peer site publishing `rules-registry/agent-manifest.json` and `rules_registry.network.json` (`rules_verifier` + `jurisdiction_checker`).
   - Invoked cross-site by `eligibility_auditor` using **Spec §3.2**: exact network name resolution, `peer_policy` allowlist check, interactive **Consent Card** (showing peer label, host, and first 140 chars of request), **`sly_data` deny-by-default stripping**, and **zero API key forwarding**.
3. **Open-Source Community Tool — Spec Manifest Validator (Tab 2 & `runtime/validator.js`):**
   - Zero-dependency ES module usable in any browser or Node.js CI pipeline to validate any site's `agent-manifest.json`, `.network.json`, and `links.json` against **Worldwide Agentic Web MVP Profile 0.3**.

## Architecture

```
Visitor Browser (Open Agentic Web Runtime — runtime/oaw-runtime.js)
├── Site 1: Open Grants Desk (/agent-manifest.json)
│   ├── coordinator (front_man) ──► website_fetch_github_repo (live GitHub API)
│   ├── grant_scout             ──► website_search_catalog
│   ├── eligibility_auditor     ──► [Spec §3.2 Consent Card + sly_data strip]
│   │                                     │
│   │                                     ▼
│   │   Site 2: Open Rules Registry (/rules-registry/agent-manifest.json)
│   │   └── rules_verifier (front_man) ──► website_verify_eligibility_rules
│   │                                     │
│   └── submission_architect    ──► website_export_submission_draft (Markdown + <2m script)
└── Open-Source Validator (runtime/validator.js) ──► Validates any live site URL or JSON
```

## Quick Start (Local)

Requires Node.js 20+ (tested on Node 24; zero `npm install` needed):

```bash
# 1. Run the full conformance & runtime test suite
node --test tests/conformance.test.mjs

# 2. Serve both linked agentic sites locally with CORS headers
node scripts/serve.mjs
# Open http://127.0.0.1:4173/ (Site 1) and http://127.0.0.1:4173/rules-registry/ (Site 2)
```

## Deploy Free on GitHub Pages ($0)

GitHub Pages serves static `.json` artifacts with `Access-Control-Allow-Origin: *` out of the box:

1. Push this repository to `https://github.com/SD9905/open-grants-desk`.
2. In **Settings → Pages**, set **Source** to **Deploy from a branch** → `main` / `/ (root)`.
3. Your two linked conforming agentic websites go live automatically at:
   - Site 1: `https://sd9905.github.io/open-grants-desk/`
   - Site 2: `https://sd9905.github.io/open-grants-desk/rules-registry/`

## <2-Minute Human-Voice Demo Script (For Sara)

> **Reminder from Official Rules:** The YouTube demo video must be **under 2 minutes** and narrated in **your own voice (no AI voiceover)** showing the project running live in a web browser.

- **0:00–0:20 (Hook):** *"Hi, I'm Sara, and this is Open Grants Desk — two linked, browser-native agentic websites built to the Open Agentic Web MVP 0.3 specification. Developers waste hours checking whether their repo fits an open hackathon and whether they're eligible from their country on a zero-dollar budget."*
- **0:20–0:55 (Live Multi-Agent Run):** *"Here in the browser, I paste a public GitHub repo URL, set my constraints — Israel, solo developer, $0 budget — and click Run. Everything runs right in my browser with no backend server. Watch the agent graph light up: coordinator fetches the live GitHub README, grant_scout ranks matching open opportunities, and eligibility_auditor prepares a cross-site call."*
- **0:55–1:25 (Spec §3.2 Peer Site + Privacy):** *"Before contacting Site 2 — my independently conforming Open Rules Registry — the runtime pops up a Spec 3.2 Consent Card showing the peer host and request preview. My API key is never forwarded to the peer, and private sly_data is stripped by default. I click Allow, rules_verifier loads from Site 2's agent-manifest.json and runs locally in my browser, and submission_architect generates a complete Devpost draft and checklist."*
- **1:25–1:50 (Community Tool & Close):** *"Finally, I also built an open-source Open Agentic Web Manifest Validator right into Tab 2 — anyone can paste a live site URL or JSON to validate conformance, or test a broken manifest to see fail-closed errors. It's 100% static, MIT-licensed, and $0 to host on GitHub Pages. Thanks for watching!"*

## License

MIT — see [LICENSE](./LICENSE).
