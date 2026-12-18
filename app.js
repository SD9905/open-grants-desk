// Open Grants Desk — Browser UI Controller
import { OpenAgenticWebRuntime } from "./runtime/oaw-runtime.js";
import { validateAgenticSiteBundle } from "./runtime/validator.js";

const $ = (id) => document.getElementById(id);

let latestTrace = [];
let latestDraftMarkdown = "";
let consentResolver = null;

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Reset / update Agent Network Graph nodes
function resetGraph() {
  document.querySelectorAll(".agent-node").forEach((node) => {
    node.classList.remove("active", "done");
    const st = node.querySelector(".node-status");
    if (st) st.textContent = node.classList.contains("peer") ? "Unloaded" : "Waiting";
  });
}

function setNodeState(agentName, state, label) {
  const node = document.querySelector(`.agent-node[data-agent="${agentName}"]`);
  if (!node) return;
  if (state === "active") {
    document.querySelectorAll(".agent-node.active").forEach((n) => {
      n.classList.remove("active");
      n.classList.add("done");
      const s = n.querySelector(".node-status");
      if (s && s.textContent === "Running…") s.textContent = "Completed";
    });
    node.classList.add("active");
    node.classList.remove("done");
  } else if (state === "done") {
    node.classList.remove("active");
    node.classList.add("done");
  }
  const st = node.querySelector(".node-status");
  if (st && label) st.textContent = label;
}

function showConsentCard({ peerLabel, peerHost, peerUrl, requestPreview }) {
  $("consentPeerLabel").textContent = peerLabel;
  $("consentPeerHost").textContent = peerHost;
  $("consentPeerUrl").textContent = peerUrl;
  $("consentPreview").textContent = requestPreview;
  $("consentModal").classList.add("open");

  return new Promise((resolve) => {
    consentResolver = resolve;
  });
}

function closeConsent(decision) {
  $("consentModal").classList.remove("open");
  if (consentResolver) {
    const fn = consentResolver;
    consentResolver = null;
    fn(decision);
  }
}

$("consentAllowBtn").addEventListener("click", () => closeConsent("allow"));
$("consentAlwaysBtn").addEventListener("click", () => closeConsent("always"));
$("consentDenyBtn").addEventListener("click", () => closeConsent("deny"));

// Initialize Open Agentic Web Runtime
const runtime = new OpenAgenticWebRuntime({
  onConsent: showConsentCard,
  onEvent: (evt) => {
    if (evt.type === "runtime_ready") {
      const pill = $("specStatusPill");
      pill.className = "pill ok";
      pill.innerHTML = `<span class="dot"></span> MVP 0.3 Validated (${evt.validation.score}%)`;
    } else if (evt.type === "agent_active") {
      setNodeState(evt.agent, "active", evt.peer ? "Peer Running…" : "Running…");
    } else if (evt.type === "peer_loaded") {
      setNodeState("rules_verifier", "active", `Loaded (${evt.durationMs}ms)`);
    } else if (evt.type === "trace_step") {
      latestTrace.push(evt.step);
      renderTraceList();
    } else if (evt.type === "run_completed") {
      document.querySelectorAll(".agent-node.active").forEach((n) => {
        n.classList.remove("active");
        n.classList.add("done");
        const s = n.querySelector(".node-status");
        if (s) s.textContent = "Completed";
      });
      setNodeState("submission_architect", "done", "Completed");
      if (!evt.result.eligibility?.declined) {
        setNodeState("rules_verifier", "done", "Verified ✓");
      } else {
        setNodeState("rules_verifier", "done", "Declined by user");
      }
    }
  },
});

// Expose runtime for inspection / E2E tests
window.__OAW_RUNTIME__ = runtime;

function renderTraceList() {
  const list = $("traceList");
  list.innerHTML = "";
  latestTrace.forEach((step, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "trace-item";
    const peerBadge = step.site === "rules_registry" ? '<span class="badge pass">PEER SITE 2</span>' : '<span class="badge info">SITE 1</span>';
    btn.innerHTML = `
      <div>
        ${peerBadge}
        <strong style="margin-left:6px;font-family:var(--mono);">${escapeHtml(step.agent)}</strong>
        <span class="muted"> → ${escapeHtml(step.tool)}</span>
      </div>
      <span class="muted" style="font-family:var(--mono);">${step.durationMs} ms</span>
    `;
    btn.addEventListener("click", () => {
      list.querySelectorAll(".trace-item").forEach((el) => el.classList.remove("selected"));
      btn.classList.add("selected");
      $("payloadInspectorWrap").style.display = "block";
      $("payloadTitle").textContent = `Step ${idx + 1}: ${step.agent} (${step.kind}) — ${step.tool}`;
      $("payloadInspector").textContent = JSON.stringify(
        { request: step.request, response: step.response },
        null,
        2
      );
    });
    list.appendChild(btn);
  });
}

function renderResults(result) {
  $("resultsSection").style.display = "block";
  $("runMetaBadge").className = "badge pass";
  $("runMetaBadge").textContent = `${result.mode === "byok" ? "Live BYOK (" + result.model + ")" : "Zero-Key Guided Demo"} • ${result.totalDurationMs} ms • ${result.budgetUsed.agentCalls} agent calls / ${result.budgetUsed.peerCalls} peer call`;

  const grid = $("matchGrid");
  grid.innerHTML = "";

  const evalMap = new Map(
    (result.eligibility?.evaluations || []).map((e) => [e.id, e])
  );

  for (const m of result.matches) {
    const ev = evalMap.get(m.id);
    const status = ev ? ev.status : result.eligibility?.declined ? "warn" : "info";
    const statusLabel = ev
      ? ev.status === "pass"
        ? "ELIGIBLE ✓"
        : ev.status.toUpperCase()
      : result.eligibility?.declined
      ? "PEER DECLINED"
      : "UNAUDITED";

    const card = document.createElement("div");
    card.className = "match-card";
    card.innerHTML = `
      <div class="match-top">
        <div>
          <strong style="font-size:14px;">${escapeHtml(m.title)}</strong>
          <div class="muted" style="font-size:12px;">${escapeHtml(m.organizer)} • ${escapeHtml(m.platform)}</div>
        </div>
        <span class="badge ${status}">${statusLabel}</span>
      </div>
      <div style="margin-top:8px;font-size:12px;">
        <strong>Prize:</strong> $${Number(m.prizePoolUsd).toLocaleString()} (${escapeHtml(m.prizeType)})<br/>
        <strong>Deadline (UTC):</strong> <code>${escapeHtml(m.deadlineUtc)}</code><br/>
        <strong>Fit Score:</strong> ${m.fitScore}/100
      </div>
      ${ev ? `<div class="muted" style="margin-top:8px;font-size:12px;">${escapeHtml(ev.summary)}</div>` : ""}
      ${ev?.criticalCaveats?.[0] ? `<div style="margin-top:6px;font-size:11px;color:#fcd34d;">⚠ ${escapeHtml(ev.criticalCaveats[0])}</div>` : ""}
    `;
    grid.appendChild(card);
  }

  latestDraftMarkdown = result.submissionDraft?.markdown || "";
  $("draftOutput").textContent = latestDraftMarkdown;

  // Auto-select the peer step if present so judges immediately see the JSON payload
  const peerIdx = latestTrace.findIndex((s) => s.site === "rules_registry");
  const targetIdx = peerIdx >= 0 ? peerIdx : latestTrace.length - 1;
  const items = $("traceList").querySelectorAll(".trace-item");
  if (items[targetIdx]) items[targetIdx].click();
}

// Form submission
$("deskForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("runDeskBtn");
  btn.disabled = true;
  btn.textContent = "Running Multi-Agent Network…";
  latestTrace = [];
  resetGraph();
  $("runMetaBadge").className = "badge info";
  $("runMetaBadge").textContent = "Executing in browser…";

  try {
    const result = await runtime.runWorkflow({
      repoUrl: $("repoUrl").value.trim(),
      projectSummary: $("projectSummary").value.trim(),
      country: $("countryInput").value.trim() || "Israel",
      solo: $("soloCheck").checked,
      budgetUsd: Number($("budgetInput").value || 0),
      requireConsent: $("consentCheck").checked,
    });
    renderResults(result);
  } catch (err) {
    $("runMetaBadge").className = "badge fail";
    $("runMetaBadge").textContent = `Error: ${err.message}`;
  } finally {
    btn.disabled = false;
    btn.textContent = "▶ Run Live Multi-Agent Demo";
  }
});

// Preset repo buttons
document.querySelectorAll(".preset-repo").forEach((btn) => {
  btn.addEventListener("click", () => {
    $("repoUrl").value = btn.dataset.repo || "";
  });
});

// Copy draft markdown
$("copyDraftBtn").addEventListener("click", async () => {
  if (!latestDraftMarkdown) return;
  try {
    await navigator.clipboard.writeText(latestDraftMarkdown);
    $("copyDraftBtn").textContent = "Copied ✓";
    setTimeout(() => { $("copyDraftBtn").textContent = "Copy Markdown Draft"; }, 1800);
  } catch {
    $("copyDraftBtn").textContent = "Selected below";
  }
});

// Tabs
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    $(`tab-${btn.dataset.tab}`).classList.add("active");
  });
});

// Settings Modal (BYOK)
$("openSettingsBtn").addEventListener("click", () => $("settingsModal").classList.add("open"));
$("closeSettingsBtn").addEventListener("click", () => $("settingsModal").classList.remove("open"));
$("llmRouterSelect").addEventListener("change", () => {
  const [baseUrl, model] = $("llmRouterSelect").value.split("|");
  $("llmBaseUrl").value = baseUrl;
  $("llmModel").value = model;
});
$("saveSettingsBtn").addEventListener("click", () => {
  const mode = $("llmModeSelect").value;
  const baseUrl = $("llmBaseUrl").value.trim();
  const model = $("llmModel").value.trim();
  const apiKey = $("llmApiKey").value.trim();
  runtime.configureLlm({ mode, baseUrl, model, apiKey });
  $("modeBadgeLabel").textContent = mode === "byok" && apiKey ? `Live BYOK (${model})` : "Zero-Key Demo";
  $("settingsModal").classList.remove("open");
});

// Tab 2: Open-Source Manifest Validator
function renderValidationReport(report) {
  const badge = $("validatorScoreBadge");
  badge.className = report.valid ? "badge pass" : "badge fail";
  badge.textContent = report.valid ? `CONFORMING • ${report.score}%` : `NON-CONFORMING • ${report.errors.length} error(s)`;

  const html = `
    <div class="muted" style="font-size:12px;">
      <strong>Spec Profile:</strong> ${escapeHtml(report.specProfile)}<br/>
      <strong>Brand:</strong> ${escapeHtml(report.summary.brand)} •
      <strong>Network:</strong> <code>${escapeHtml(report.summary.networkName)}</code> •
      <strong>Front Man:</strong> <code>${escapeHtml(report.summary.frontMan)}</code> •
      <strong>Agents:</strong> ${report.summary.agentCount} •
      <strong>Peers:</strong> ${report.summary.peerCount}
    </div>
    <ul class="check-list">
      ${report.checks.map((c) => `<li><span>${c.pass ? "✅" : "❌"}</span><span>${escapeHtml(c.label)}</span></li>`).join("")}
    </ul>
    ${report.errors.length ? `<div class="code-box" style="border-color:var(--rose);color:#fda4af;"><strong>Errors (Fail-Closed):</strong>\n${report.errors.map((e) => "• " + escapeHtml(e)).join("\n")}</div>` : ""}
    ${report.warnings.length ? `<div class="code-box" style="border-color:var(--amber);color:#fcd34d;"><strong>Warnings:</strong>\n${report.warnings.map((w) => "• " + escapeHtml(w)).join("\n")}</div>` : ""}
  `;
  $("validatorReport").innerHTML = html;
}

async function fetchAndValidateBase(basePath) {
  const baseUrl = new URL(basePath.endsWith("/") ? basePath : basePath + "/", window.location.href).href;
  const manifestRes = await fetch(new URL("agent-manifest.json", baseUrl));
  if (!manifestRes.ok) throw new Error(`Could not fetch ${baseUrl}agent-manifest.json (HTTP ${manifestRes.status})`);
  const manifest = await manifestRes.json();
  const hoconPath = manifest?.networks?.[0]?.hocon;
  const networkRes = await fetch(new URL(hoconPath, baseUrl));
  if (!networkRes.ok) throw new Error(`Could not fetch network definition ${hoconPath}`);
  const network = await networkRes.json();
  let links = null;
  try {
    const linksRes = await fetch(new URL("links.json", baseUrl));
    if (linksRes.ok) links = await linksRes.json();
  } catch { /* optional */ }

  $("valManifestJson").value = JSON.stringify(manifest, null, 2);
  $("valNetworkJson").value = JSON.stringify(network, null, 2);
  const report = validateAgenticSiteBundle({ manifest, network, links });
  renderValidationReport(report);
}

$("validateUrlBtn").addEventListener("click", async () => {
  try {
    await fetchAndValidateBase($("validatorUrl").value.trim() || "./");
  } catch (err) {
    $("validatorScoreBadge").className = "badge fail";
    $("validatorScoreBadge").textContent = "Fetch Error";
    $("validatorReport").innerHTML = `<div class="code-box" style="color:#fda4af;">${escapeHtml(err.message)}</div>`;
  }
});

$("validateJsonBtn").addEventListener("click", () => {
  try {
    const manifest = JSON.parse($("valManifestJson").value);
    const network = JSON.parse($("valNetworkJson").value);
    const report = validateAgenticSiteBundle({ manifest, network });
    renderValidationReport(report);
  } catch (err) {
    $("validatorScoreBadge").className = "badge fail";
    $("validatorScoreBadge").textContent = "JSON Syntax Error";
    $("validatorReport").innerHTML = `<div class="code-box" style="color:#fda4af;">${escapeHtml(err.message)}</div>`;
  }
});

document.querySelectorAll(".val-preset").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const preset = btn.dataset.preset;
    if (preset === "site1") {
      $("validatorUrl").value = "./";
      await fetchAndValidateBase("./");
    } else if (preset === "site2") {
      $("validatorUrl").value = "./rules-registry/";
      await fetchAndValidateBase("./rules-registry/");
    } else if (preset === "broken") {
      const brokenManifest = {
        brand: "Broken Example",
        networks: [{ name: "broken_net", front_man: "missing_agent", hocon: "./broken.network.json" }],
      };
      const brokenNetwork = {
        demo_mode: true,
        metadata: { description: "" },
        tools: [{ name: "orphan_agent", function: { description: "Does something" }, instructions: "", tools: ["nonexistent_tool"] }],
      };
      $("valManifestJson").value = JSON.stringify(brokenManifest, null, 2);
      $("valNetworkJson").value = JSON.stringify(brokenNetwork, null, 2);
      renderValidationReport(validateAgenticSiteBundle({ manifest: brokenManifest, network: brokenNetwork }));
    }
  });
});

// Tab 3: Public Artifacts viewer
document.querySelectorAll(".artifact-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const p = btn.dataset.path;
    try {
      const res = await fetch(p);
      const txt = await res.text();
      $("artifactViewer").textContent = txt;
    } catch (err) {
      $("artifactViewer").textContent = `Error loading ${p}: ${err.message}`;
    }
  });
});

// Boot runtime & pre-load Site 1 artifact preview
runtime.boot().then(() => {
  fetchAndValidateBase("./").catch(() => {});
  fetch("./agent-manifest.json")
    .then((r) => r.text())
    .then((t) => { $("artifactViewer").textContent = t; })
    .catch(() => {});
}).catch((err) => {
  $("specStatusPill").className = "pill";
  $("specStatusPill").textContent = `Boot Error: ${err.message}`;
});
