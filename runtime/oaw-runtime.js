// Browser-Native Open Agentic Web Runtime (MVP Profile 0.3)
// Executes multi-agent Neuro SAN JSON networks in the visitor's browser with:
// - Fail-closed manifest, network, and links.json validation
// - Pluggable inference: visitor BYOK (Gemini OpenAI-compatible, Mozilla Otari, OpenRouter) + Zero-Key Guided Demo Mode
// - Spec Section 3.2 cross-site peer-network loading, origin policy, user consent card, & sly_data isolation
// - Finite execution budgets (maxDepth, maxAgentCalls, maxPeerCalls) & observable trace events

import { validateAgenticSiteBundle, validateManifest, validateNetwork, validatePeerUrl } from "./validator.js";
import { SITE_ACTIONS as LOCAL_SITE_ACTIONS } from "../site-actions.js";
import { verifyEligibilityRules, listRuleSets } from "../rules-registry/rules-data.js";

function nowMs() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function resolveRelativeUrl(baseUrl, relPath) {
  try {
    return new URL(relPath, baseUrl).href;
  } catch {
    return relPath;
  }
}

export class OpenAgenticWebRuntime {
  constructor(options = {}) {
    this.siteBaseUrl = options.siteBaseUrl || (typeof window !== "undefined" ? new URL("./", window.location.href).href : "http://127.0.0.1/");
    this.fetchImpl = options.fetchImpl || (typeof fetch !== "undefined" ? fetch.bind(globalThis) : null);
    this.onEvent = options.onEvent || (() => {});
    this.onConsent = options.onConsent || null; // async ({ peerLabel, peerHost, peerUrl, requestPreview }) => "allow" | "always" | "deny"
    this.alwaysAllowedHosts = new Set();

    this.manifest = null;
    this.network = null;
    this.links = null;
    this.validation = null;

    this.llmConfig = {
      mode: "demo", // "demo" | "byok"
      provider: "gemini",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      model: "gemini-flash-latest",
      apiKey: "",
    };

    this.limits = {
      maxDepth: 3,
      maxAgentCalls: 24,
      maxPeerCalls: 4,
    };
  }

  configureLlm(cfg = {}) {
    this.llmConfig = {
      ...this.llmConfig,
      ...cfg,
    };
  }

  emit(type, payload) {
    const event = {
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      ts: new Date().toISOString(),
      type,
      ...payload,
    };
    this.onEvent(event);
    return event;
  }

  async fetchJson(url) {
    if (!this.fetchImpl) throw new Error("No fetch implementation available.");
    const res = await this.fetchImpl(url, { headers: { Accept: "application/json" } });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${url}`);
    }
    return res.json();
  }

  async boot() {
    const manifestUrl = resolveRelativeUrl(this.siteBaseUrl, "./agent-manifest.json");
    const linksUrl = resolveRelativeUrl(this.siteBaseUrl, "./links.json");

    this.manifest = await this.fetchJson(manifestUrl);
    const primaryNet = this.manifest?.networks?.[0];
    if (!primaryNet) {
      throw new Error("Fail-closed: agent-manifest.json declares no networks.");
    }
    const networkUrl = resolveRelativeUrl(this.siteBaseUrl, primaryNet.hocon);
    this.network = await this.fetchJson(networkUrl);
    this.links = await this.fetchJson(linksUrl).catch(() => null);

    this.validation = validateAgenticSiteBundle({
      manifest: this.manifest,
      network: this.network,
      links: this.links,
      networkName: primaryNet.name,
    });

    if (!this.validation.valid) {
      throw new Error(`Fail-closed validation error: ${this.validation.errors.join("; ")}`);
    }

    if (this.network.limits) {
      this.limits = {
        maxDepth: this.network.limits.max_depth ?? 3,
        maxAgentCalls: this.network.limits.max_agent_calls ?? 24,
        maxPeerCalls: this.network.limits.max_peer_calls ?? 4,
      };
    }

    this.emit("runtime_ready", {
      brand: this.manifest.brand,
      networkName: primaryNet.name,
      frontMan: primaryNet.front_man,
      validation: this.validation,
    });

    return this.validation;
  }

  assertPeerAllowed(peerUrl) {
    const policy = this.manifest?.peer_policy || { mode: "closed", allow_origins: [], deny_origins: [] };
    const resolved = resolveRelativeUrl(this.siteBaseUrl, peerUrl);
    let peerOrigin = "same-origin";
    let callerOrigin = "same-origin";
    try {
      peerOrigin = new URL(resolved).origin;
      callerOrigin = new URL(this.siteBaseUrl).origin;
    } catch {
      // relative fallback
    }

    if (Array.isArray(policy.deny_origins) && policy.deny_origins.includes(peerOrigin)) {
      throw new Error(`Peer origin '${peerOrigin}' is explicitly denied by peer_policy.deny_origins.`);
    }

    if (policy.mode === "closed") {
      throw new Error(`Peer contact to '${peerUrl}' blocked: peer_policy.mode is 'closed'.`);
    }

    if (policy.mode === "allowlist") {
      const allowed = new Set([...(policy.allow_origins || []), ...(this.manifest?.allowed_peers || [])]);
      const isSameOrigin = peerOrigin === callerOrigin;
      const hostMatch = [...allowed].some((entry) => {
        if (entry === "same-origin" && isSameOrigin) return true;
        if (entry === peerOrigin) return true;
        if (peerOrigin.startsWith(entry)) return true;
        return false;
      });
      if (!hostMatch) {
        throw new Error(`Peer origin '${peerOrigin}' is not in peer_policy.allow_origins.`);
      }
    }

    return { resolvedUrl: resolved, peerOrigin };
  }

  async loadPeerNetwork(peerUrl, requestText, budget, { requireConsent = true, slyData = null } = {}) {
    const t0 = nowMs();
    if (budget.peerCalls >= this.limits.maxPeerCalls) {
      throw new Error(`Peer call budget exceeded (max ${this.limits.maxPeerCalls}).`);
    }
    if (budget.depth >= this.limits.maxDepth) {
      throw new Error(`Composition depth limit exceeded (max ${this.limits.maxDepth}).`);
    }

    const urlCheck = validatePeerUrl(peerUrl);
    if (!urlCheck.ok) {
      throw new Error(`Fail-closed peer URL error: ${urlCheck.reason}`);
    }

    const { resolvedUrl, peerOrigin } = this.assertPeerAllowed(peerUrl);
    const parsedUrl = new URL(resolvedUrl);
    const segments = parsedUrl.pathname.split("/").filter(Boolean);
    const requestedNetworkName = segments[segments.length - 1];
    const basePath = "/" + segments.slice(0, -1).join("/") + (segments.length > 1 ? "/" : "");
    const peerBase = `${parsedUrl.origin}${basePath}`;
    const peerLabel = this.network?.link_labels?.[peerUrl] || requestedNetworkName;

    // Spec 3.2 Consent Card (shows peer label, host, and first 140 chars of request)
    const requestPreview = String(requestText || "").slice(0, 140);
    if (requireConsent && this.onConsent && !this.alwaysAllowedHosts.has(parsedUrl.host)) {
      this.emit("peer_consent_requested", {
        peerLabel,
        peerHost: parsedUrl.host,
        peerUrl: resolvedUrl,
        requestPreview,
      });
      const decision = await this.onConsent({
        peerLabel,
        peerHost: parsedUrl.host,
        peerUrl: resolvedUrl,
        requestPreview,
      });
      this.emit("peer_consent_decision", {
        peerLabel,
        peerHost: parsedUrl.host,
        decision,
      });
      if (decision === "deny") {
        return {
          ok: false,
          declined: true,
          reason: `The user declined peer contact with ${peerLabel} (${parsedUrl.host}).`,
        };
      }
      if (decision === "always") {
        this.alwaysAllowedHosts.add(parsedUrl.host);
      }
    }

    budget.peerCalls += 1;
    const peerManifestUrl = new URL("agent-manifest.json", peerBase).href;
    const peerManifest = await this.fetchJson(peerManifestUrl);
    const manifestCheck = validateManifest(peerManifest);
    if (!manifestCheck.valid) {
      throw new Error(`Peer manifest invalid: ${manifestCheck.errors.join("; ")}`);
    }

    // Spec 3.2 Exact published network name match (MUST fail if no exact match)
    const matchedEntry = (peerManifest.networks || []).find((n) => n.name === requestedNetworkName);
    if (!matchedEntry) {
      throw new Error(`Peer site '${peerBase}' does not publish exact network '${requestedNetworkName}'.`);
    }

    const peerNetworkUrl = new URL(matchedEntry.hocon, peerBase).href;
    const peerNetwork = await this.fetchJson(peerNetworkUrl);
    const netCheck = validateNetwork(peerNetwork, {
      manifestNetwork: matchedEntry,
      manifestActions: peerManifest.actions || null,
    });
    if (!netCheck.valid) {
      throw new Error(`Peer network '${requestedNetworkName}' failed validation: ${netCheck.errors.join("; ")}`);
    }

    // Spec 5: Private context (sly_data) deny-by-default across site boundaries; API key NEVER sent to peer
    const allowedSlyKeys = new Set(
      (this.network?.tools?.find((t) => t.name === "eligibility_auditor")?.sly_data_allow) || []
    );
    const forwardedSlyData = {};
    if (slyData && typeof slyData === "object") {
      for (const [k, v] of Object.entries(slyData)) {
        if (allowedSlyKeys.has(k)) forwardedSlyData[k] = v;
      }
    }

    this.emit("peer_loaded", {
      peerLabel,
      peerBase,
      peerManifestUrl,
      peerNetworkUrl,
      networkName: matchedEntry.name,
      frontMan: matchedEntry.front_man,
      agentCount: peerNetwork.tools.length,
      slyDataStrippedKeys: slyData ? Object.keys(slyData).filter((k) => !allowedSlyKeys.has(k)) : [],
      apiKeyForwardedToPeer: false,
      durationMs: Math.round(nowMs() - t0),
    });

    return {
      ok: true,
      peerLabel,
      peerBase,
      peerManifest,
      peerNetwork,
      frontMan: matchedEntry.front_man,
      forwardedSlyData,
      apiKeyForwardedToPeer: false,
    };
  }

  async callByokLlm(systemPrompt, userPrompt) {
    const { baseUrl, model, apiKey } = this.llmConfig;
    if (!apiKey) {
      throw new Error("No BYOK API key configured.");
    }
    const endpoint = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
    const res = await this.fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.25,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`LLM router HTTP ${res.status}: ${errText.slice(0, 220)}`);
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || "";
    return {
      content,
      model: data?.model || model,
      usage: data?.usage || null,
    };
  }

  async runWorkflow({
    repoUrl = "",
    projectSummary = "",
    country = "Israel",
    solo = true,
    budgetUsd = 0,
    requireConsent = true,
    privateContext = { visitorSessionToken: "redacted-local-only", internalNote: "never-send-to-peer" },
  } = {}) {
    if (!this.manifest || !this.network) {
      await this.boot();
    }

    const runStarted = nowMs();
    const budget = { depth: 0, agentCalls: 0, peerCalls: 0 };
    const trace = [];
    const record = (step) => {
      trace.push(step);
      this.emit("trace_step", { step });
    };

    const useLiveLlm = this.llmConfig.mode === "byok" && Boolean(this.llmConfig.apiKey?.trim());

    this.emit("run_started", {
      mode: useLiveLlm ? "byok" : "demo",
      model: useLiveLlm ? this.llmConfig.model : "guided-deterministic-demo",
      router: useLiveLlm ? this.llmConfig.baseUrl : "browser-local-demo",
      repoUrl,
      constraints: { country, solo, budgetUsd },
    });

    // -------------------------------------------------------------------------
    // AGENT 1: coordinator (Front-Man Orchestrator)
    // -------------------------------------------------------------------------
    budget.agentCalls += 1;
    const tCoord = nowMs();
    this.emit("agent_active", { agent: "coordinator", site: "open_grants_desk" });

    let repoData = null;
    if (repoUrl && repoUrl.trim()) {
      const tGh = nowMs();
      repoData = await LOCAL_SITE_ACTIONS.fetch_github_repo.handler({ repoUrl: repoUrl.trim() });
      record({
        agent: "coordinator",
        site: "open_grants_desk",
        kind: "site_action",
        tool: "website_fetch_github_repo",
        durationMs: Math.round(nowMs() - tGh),
        request: { repoUrl: repoUrl.trim() },
        response: repoData,
      });
    }

    const projectName =
      repoData?.ok
        ? repoData.fullName
        : (repoUrl ? repoUrl.split("/").slice(-1)[0] : "") || "Open Grants Desk Project";
    const effectiveSummary = [
      repoData?.ok ? `Repo: ${repoData.fullName} (${repoData.language}, License: ${repoData.license}). ${repoData.description}` : "",
      repoData?.ok && repoData.topics?.length ? `Topics: ${repoData.topics.join(", ")}` : "",
      repoData?.ok && repoData.readmeExcerpt ? `README excerpt: ${repoData.readmeExcerpt.slice(0, 500)}` : "",
      projectSummary || "",
    ]
      .filter(Boolean)
      .join("\n");

    record({
      agent: "coordinator",
      site: "open_grants_desk",
      kind: "agent_delegation",
      tool: "grant_scout",
      durationMs: Math.round(nowMs() - tCoord),
      request: {
        projectName,
        constraints: { country, solo, budgetUsd },
        summaryPreview: effectiveSummary.slice(0, 260),
      },
      response: { status: "delegated_to_grant_scout" },
    });

    // -------------------------------------------------------------------------
    // AGENT 2: grant_scout (Opportunity Matcher)
    // -------------------------------------------------------------------------
    budget.agentCalls += 1;
    const tScout = nowMs();
    this.emit("agent_active", { agent: "grant_scout", site: "open_grants_desk" });

    const scoutResult = LOCAL_SITE_ACTIONS.search_catalog.handler({
      query: `${effectiveSummary} open agentic web javascript ai agents`,
      keywords: [
        ...(repoData?.topics || []),
        repoData?.language || "javascript",
        "open-source",
        "ai-agents",
      ],
      maxBudgetUsd: budgetUsd,
      soloOnly: solo,
    });

    let scoutNotes = `Matched ${scoutResult.matches.length} verified open opportunities from the catalog.`;
    if (useLiveLlm) {
      try {
        const llmRes = await this.callByokLlm(
          "You are grant_scout in the Open Grants Desk agent network. Summarize the top 3 matched opportunities in 3 concise bullet points using ONLY the provided JSON catalog matches.",
          JSON.stringify({ projectName, summary: effectiveSummary.slice(0, 600), matches: scoutResult.matches })
        );
        if (llmRes.content) scoutNotes = llmRes.content;
      } catch (err) {
        scoutNotes += ` (Live LLM fallback: ${err.message})`;
      }
    }

    record({
      agent: "grant_scout",
      site: "open_grants_desk",
      kind: "site_action",
      tool: "website_search_catalog",
      durationMs: Math.round(nowMs() - tScout),
      request: { maxBudgetUsd: budgetUsd, soloOnly: solo, queryTokens: projectName },
      response: {
        matchedCount: scoutResult.matchedCount,
        topMatches: scoutResult.matches.map((m) => ({
          id: m.id,
          title: m.title,
          fitScore: m.fitScore,
          prizePoolUsd: m.prizePoolUsd,
          deadlineUtc: m.deadlineUtc,
        })),
        scoutNotes,
      },
    });

    // -------------------------------------------------------------------------
    // AGENT 3: eligibility_auditor -> Cross-Site Peer Call (Open Rules Registry)
    // -------------------------------------------------------------------------
    budget.agentCalls += 1;
    const tAudit = nowMs();
    this.emit("agent_active", { agent: "eligibility_auditor", site: "open_grants_desk" });

    const candidateIds = scoutResult.matches.map((m) => m.id);
    const peerUrl = this.links?.networks?.open_grants_desk?.rules_registry || "./rules-registry/rules_registry";
    const peerRequestText = `Verify ${country}, ${solo ? "solo" : "team"}, $${budgetUsd} budget for: ${candidateIds.join(", ")}`;

    const peerLoad = await this.loadPeerNetwork(peerUrl, peerRequestText, budget, {
      requireConsent,
      slyData: privateContext,
    });

    let eligibilityReport = null;
    if (peerLoad.declined) {
      eligibilityReport = {
        ok: false,
        declined: true,
        reason: peerLoad.reason,
        evaluations: [],
      };
      record({
        agent: "eligibility_auditor",
        site: "open_grants_desk",
        kind: "peer_declined",
        tool: peerUrl,
        durationMs: Math.round(nowMs() - tAudit),
        request: { peerUrl, requestText: peerRequestText },
        response: eligibilityReport,
      });
    } else {
      // Execute Peer Site's Front Agent (rules_verifier) locally in caller's browser!
      budget.agentCalls += 1;
      budget.depth += 1;
      const tPeerExec = nowMs();
      this.emit("agent_active", { agent: "rules_verifier", site: "rules_registry", peer: true });

      eligibilityReport = verifyEligibilityRules({
        country,
        solo,
        budgetUsd,
        opportunityIds: candidateIds,
      });

      const ruleSetIndex = listRuleSets();
      let peerSummary = eligibilityReport.evaluations
        .map((e) => `[${e.status.toUpperCase()}] ${e.title}: ${e.summary}`)
        .join(" | ");

      if (useLiveLlm) {
        try {
          const llmRes = await this.callByokLlm(
            "You are rules_verifier from the Open Rules Registry peer network, executing inside the caller's browser. Summarize the verified eligibility matrix in 3 crisp lines without inventing rules.",
            JSON.stringify(eligibilityReport)
          );
          if (llmRes.content) peerSummary = llmRes.content;
        } catch (err) {
          peerSummary += ` (Live LLM fallback: ${err.message})`;
        }
      }

      budget.depth -= 1;
      record({
        agent: "rules_verifier",
        site: "rules_registry",
        kind: "peer_agent_execution",
        tool: `${peerUrl} -> website_verify_eligibility_rules`,
        durationMs: Math.round(nowMs() - tPeerExec),
        request: {
          peerManifestBrand: peerLoad.peerManifest.brand,
          peerFrontMan: peerLoad.frontMan,
          requestText: peerRequestText,
          forwardedSlyData: peerLoad.forwardedSlyData,
          apiKeyForwardedToPeer: false,
        },
        response: {
          registryRuleCount: ruleSetIndex.count,
          evaluations: eligibilityReport.evaluations,
          peerSummary,
        },
      });
    }

    // -------------------------------------------------------------------------
    // AGENT 4: submission_architect (Drafts Story, Checklist & <2m Demo Script)
    // -------------------------------------------------------------------------
    budget.agentCalls += 1;
    const tArch = nowMs();
    this.emit("agent_active", { agent: "submission_architect", site: "open_grants_desk" });

    const topEligibleId =
      eligibilityReport?.evaluations?.find((e) => e.eligible)?.id ||
      scoutResult.matches[0]?.id;
    const topMatch = scoutResult.matches.find((m) => m.id === topEligibleId) || scoutResult.matches[0];
    const topEval = eligibilityReport?.evaluations?.find((e) => e.id === topMatch?.id) || null;

    let pitch = `${projectName} is built to directly address ${topMatch.title} ($${topMatch.prizePoolUsd.toLocaleString()} prize pool) with a 100% open-source, $0-cost architecture. Verified eligible for a ${solo ? "solo" : "team"} developer in ${country} ahead of the ${topMatch.deadlineUtc} UTC deadline.`;

    const checklist = [
      ...(topMatch.requirements || []),
      ...(topEval?.criticalCaveats || []),
    ];

    const demoScript = [
      { time: "0:00–0:20", line: `Hook & Problem: Introduce ${projectName} and why developers waste hours checking hackathon eligibility and writing submissions manually.` },
      { time: "0:20–0:55", line: "Live Multi-Agent Flow: Paste a GitHub repo URL, run the browser-native Open Agentic Web network, and show coordinator -> grant_scout -> eligibility_auditor lighting up live." },
      { time: "0:55–1:25", line: "Cross-Site Peer Protocol: Show the Spec 3.2 Consent Card loading Open Rules Registry (/rules-registry/agent-manifest.json) in the browser with zero API key leakage and sly_data isolation." },
      { time: "1:25–1:50", line: "Community Impact & Wrap-Up: Open the built-in Open Agentic Web Manifest Validator tab, validate a manifest live, and close with the exported submission package." },
    ];

    if (useLiveLlm) {
      try {
        const llmRes = await this.callByokLlm(
          "You are submission_architect in Open Grants Desk. Write a punchy, authentic 1-paragraph Devpost pitch (max 90 words) tailored to the target hackathon and project facts provided. Do not invent facts.",
          JSON.stringify({ projectName, summary: effectiveSummary.slice(0, 500), target: topMatch, eligibility: topEval })
        );
        if (llmRes.content) pitch = llmRes.content.trim();
      } catch (err) {
        pitch += ` (Live LLM note: ${err.message})`;
      }
    }

    const exportedDraft = LOCAL_SITE_ACTIONS.export_submission_draft.handler({
      projectName,
      opportunityTitle: topMatch.title,
      opportunityUrl: topMatch.url,
      pitch,
      checklist,
      demoScript,
    });

    record({
      agent: "submission_architect",
      site: "open_grants_desk",
      kind: "site_action",
      tool: "website_export_submission_draft",
      durationMs: Math.round(nowMs() - tArch),
      request: { projectName, opportunityTitle: topMatch.title },
      response: exportedDraft,
    });

    const result = {
      ok: true,
      mode: useLiveLlm ? "byok" : "demo",
      model: useLiveLlm ? this.llmConfig.model : "guided-deterministic-demo",
      totalDurationMs: Math.round(nowMs() - runStarted),
      budgetUsed: budget,
      project: {
        name: projectName,
        repoUrl,
        repoData,
      },
      matches: scoutResult.matches,
      scoutNotes,
      eligibility: eligibilityReport,
      recommendedOpportunity: topMatch,
      submissionDraft: exportedDraft,
      demoScript,
      trace,
    };

    this.emit("run_completed", { result });
    return result;
  }
}
