# Open Agentic Web Specification Compliance Matrix

This project implements the **Minimum Viable Specification for a Worldwide Agentic Web — MVP Profile 0.3 (18 November 2026, Cognizant AI Lab)** across two independently conforming static agentic websites:

1. **Site 1 — Open Grants Desk** (`/`)
2. **Site 2 — Open Rules Registry** (`/rules-registry/`)

## Core Artifacts & Normative Requirements

| Spec Requirement (MVP Profile 0.3) | Implementation in This Repo | Verified |
| --- | --- | --- |
| Public `agent-manifest.json` declaring `networks[]` (`name`, `front_man`, `hocon`), `llm_router`, `peer_policy`, `linking`, `deployment`, `actions` | `agent-manifest.json` (Site 1) & `rules-registry/agent-manifest.json` (Site 2) | Automated test + UI Validator |
| Resolved, data-only Neuro SAN network definition serialized as JSON (no local includes or substitutions) | `open_grants_desk.network.json` (4 agents) & `rules-registry/rules_registry.network.json` (2 agents) | Automated test + UI Validator |
| Peer-network link map `links.json` (`version: 1`) | `links.json` & `rules-registry/links.json` | Automated test |
| Browser-native JavaScript runtime with fail-closed validation | `runtime/oaw-runtime.js` + `runtime/validator.js` | Automated test + Live Chrome E2E |
| Pluggable inference + visitor BYOK (OpenAI-compatible router, e.g., Google Gemini free tier / Mozilla Otari / OpenRouter) + zero-key guided demo mode | `runtime/oaw-runtime.js` (`callByokLlm`) + BYOK Settings Modal in `index.html` | Live Gemini BYOK + Demo Mode E2E |
| Spec §3.2 Cross-site peer loading: exact network name match, origin allowlist, interactive Consent Card (peer label, host, first 140 chars), local execution in caller browser | `OpenAgenticWebRuntime.loadPeerNetwork()` + Consent Card modal | Automated test + Live Chrome E2E |
| Spec §5 Privacy & Trust Boundary: visitor API key never forwarded to peer; `sly_data` deny-by-default across site boundaries | `sly_data_allow: []` enforced in `loadPeerNetwork()`; `apiKeyForwardedToPeer: false` | Automated test |
| Spec §3.1 Execution budgets & fail-closed error reporting | `maxDepth`, `maxAgentCalls`, `maxPeerCalls` enforced in runtime | Automated test |
| CORS-enabled static hosting | GitHub Pages sends `Access-Control-Allow-Origin: *` on public `.json` artifacts (verified via `HEAD https://pages.github.com/versions.json`) | Verified via HTTP HEAD |

## Section 6 MVP Interoperability Checks

- [x] Publish multi-agent Neuro SAN JSON networks + manifests from an ordinary HTTPS static web host (GitHub Pages).
- [x] Load and run the network directly in a standard web browser with both zero-key demo mode and visitor BYOK.
- [x] Call internal specialist agents (`coordinator` → `grant_scout` → `eligibility_auditor` → `submission_architect`) and registered local site actions (`website_fetch_github_repo`, `website_search_catalog`, `website_export_submission_draft`).
- [x] After explicit user approval on the Consent Card, load an exact named network (`rules_registry`) from a peer site (`/rules-registry/`) and run `rules_verifier` locally in the caller's browser.
- [x] Prove that visitor API keys are never sent to the peer site and private `sly_data` is stripped by default.
- [x] Stop invalid manifests, non-existent peer networks, denied origins, and over-budget peer calls with visible fail-closed errors.
