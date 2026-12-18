import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  validateAgenticSiteBundle,
  validateManifest,
  validateNetwork,
  validateLinks,
  validatePeerUrl,
} from "../runtime/validator.js";
import { OpenAgenticWebRuntime } from "../runtime/oaw-runtime.js";
import { verifyEligibilityRules } from "../rules-registry/rules-data.js";
import { searchCatalog } from "../site-actions.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

async function readJson(relPath) {
  return JSON.parse(await readFile(path.join(rootDir, relPath), "utf8"));
}

// Local mock fetch backed by filesystem for deterministic Node tests
function createLocalFetch(baseUrl = "http://127.0.0.1:4173/") {
  return async (url) => {
    const u = new URL(url, baseUrl);
    if (u.origin !== new URL(baseUrl).origin) {
      return { ok: false, status: 404, json: async () => ({}) };
    }
    const rel = u.pathname.replace(/^\/+/, "");
    try {
      const text = await readFile(path.join(rootDir, rel), "utf8");
      return {
        ok: true,
        status: 200,
        text: async () => text,
        json: async () => JSON.parse(text),
      };
    } catch {
      return { ok: false, status: 404, json: async () => ({}) };
    }
  };
}

test("Site 1 (Open Grants Desk) conforms 100% to Open Agentic Web MVP Profile 0.3", async () => {
  const [manifest, network, links] = await Promise.all([
    readJson("agent-manifest.json"),
    readJson("open_grants_desk.network.json"),
    readJson("links.json"),
  ]);
  const report = validateAgenticSiteBundle({
    manifest,
    network,
    links,
    networkName: "open_grants_desk",
  });
  assert.equal(report.valid, true, `Unexpected errors: ${report.errors.join("; ")}`);
  assert.equal(report.errors.length, 0);
  assert.equal(report.warnings.length, 0, `Unexpected warnings: ${report.warnings.join("; ")}`);
  assert.equal(report.score, 100);
  assert.equal(report.summary.frontMan, "coordinator");
  assert.equal(report.summary.agentCount, 4);
  assert.equal(report.summary.peerCount, 1);
});

test("Site 2 (Open Rules Registry) conforms 100% to Open Agentic Web MVP Profile 0.3", async () => {
  const [manifest, network, links] = await Promise.all([
    readJson("rules-registry/agent-manifest.json"),
    readJson("rules-registry/rules_registry.network.json"),
    readJson("rules-registry/links.json"),
  ]);
  const report = validateAgenticSiteBundle({
    manifest,
    network,
    links,
    networkName: "rules_registry",
  });
  assert.equal(report.valid, true, `Unexpected errors: ${report.errors.join("; ")}`);
  assert.equal(report.errors.length, 0);
  assert.equal(report.warnings.length, 0);
  assert.equal(report.score, 100);
  assert.equal(report.summary.frontMan, "rules_verifier");
  assert.equal(report.summary.agentCount, 2);
});

test("Validator rejects broken manifests, demo_mode, missing front_man, and unknown tools", () => {
  const brokenManifest = {
    brand: "<Site name>",
    networks: [{ name: "broken", front_man: "ghost", hocon: "./broken.network.json" }],
  };
  const brokenNetwork = {
    demo_mode: true,
    metadata: { description: "" },
    tools: [
      {
        name: "real_agent",
        function: { description: "Has unknown tool" },
        instructions: "Run",
        tools: ["nonexistent_tool", "http://insecure.example/net"],
      },
    ],
  };

  const mRes = validateManifest(brokenManifest);
  assert.equal(mRes.valid, false);
  assert.ok(mRes.errors.some((e) => e.includes("placeholders")));
  assert.ok(mRes.errors.some((e) => e.includes("llm_router")));
  assert.ok(mRes.errors.some((e) => e.includes("peer_policy")));

  const nRes = validateNetwork(brokenNetwork, { manifestNetwork: brokenManifest.networks[0] });
  assert.equal(nRes.valid, false);
  assert.ok(nRes.errors.some((e) => e.includes("demo_mode")));
  assert.ok(nRes.errors.some((e) => e.includes("front_man")));
  assert.ok(nRes.errors.some((e) => e.includes("unknown tool")));
  assert.ok(nRes.errors.some((e) => e.includes("HTTPS")));
});

test("links.json validator enforces version 1 and valid HTTPS/relative peer URLs", () => {
  assert.equal(validateLinks({ version: 2, networks: {} }).valid, false);
  assert.equal(validatePeerUrl("http://evil.example/net").ok, false);
  assert.equal(validatePeerUrl("https://sd9905.github.io/open-grants-desk/rules-registry/rules_registry").ok, true);
  assert.equal(validatePeerUrl("./rules-registry/rules_registry").ok, true);
});

test("Eligibility rules engine evaluates Israel solo $0 as PASS and excluded country as FAIL", () => {
  const passRes = verifyEligibilityRules({
    country: "Israel",
    solo: true,
    budgetUsd: 0,
    opportunityIds: ["open-agentic-web-2026", "stellar-hacks-full-orbit"],
  });
  assert.equal(passRes.ok, true);
  assert.equal(passRes.evaluations.length, 2);
  assert.equal(passRes.evaluations[0].status, "pass");
  assert.equal(passRes.evaluations[0].eligible, true);

  const failRes = verifyEligibilityRules({
    country: "North Korea",
    solo: true,
    budgetUsd: 0,
    opportunityIds: ["open-agentic-web-2026"],
  });
  assert.equal(failRes.evaluations[0].status, "fail");
  assert.equal(failRes.evaluations[0].eligible, false);
});

test("Catalog search ranks matching open-agentic-web opportunities first", () => {
  const res = searchCatalog({
    query: "browser-native open agentic web multi-agent javascript",
    maxBudgetUsd: 0,
    soloOnly: true,
  });
  assert.equal(res.ok, true);
  assert.ok(res.matches.length >= 3);
  assert.equal(res.matches[0].id, "open-agentic-web-2026");
});

test("Runtime executes full 4-agent + Peer Site 2 workflow with consent, sly_data isolation, and 0 key leakage", async () => {
  let consentPrompted = false;
  const events = [];
  const runtime = new OpenAgenticWebRuntime({
    siteBaseUrl: "http://127.0.0.1:4173/",
    fetchImpl: createLocalFetch(),
    onConsent: async (info) => {
      consentPrompted = true;
      assert.equal(info.peerLabel, "Open Rules Registry");
      assert.ok(info.requestPreview.length <= 140);
      return "allow";
    },
    onEvent: (evt) => events.push(evt),
  });

  const result = await runtime.runWorkflow({
    repoUrl: "",
    projectSummary: "Open Agentic Web browser-native multi-agent desk in vanilla JS",
    country: "Israel",
    solo: true,
    budgetUsd: 0,
    requireConsent: true,
    privateContext: { secretToken: "DO_NOT_LEAK" },
  });

  assert.equal(result.ok, true);
  assert.equal(consentPrompted, true);
  assert.equal(result.budgetUsed.peerCalls, 1);
  assert.ok(result.budgetUsed.agentCalls >= 5);
  assert.ok(result.submissionDraft.markdown.includes("Open Agentic Web Challenge"));

  const peerStep = result.trace.find((s) => s.site === "rules_registry");
  assert.ok(peerStep, "Expected peer execution step for rules_registry");
  assert.deepEqual(peerStep.request.forwardedSlyData, {});
  assert.equal(peerStep.request.apiKeyForwardedToPeer, false);

  const peerLoadedEvt = events.find((e) => e.type === "peer_loaded");
  assert.ok(peerLoadedEvt);
  assert.deepEqual(peerLoadedEvt.slyDataStrippedKeys, ["secretToken"]);
});

test("Runtime fails closed when user denies peer consent card", async () => {
  const runtime = new OpenAgenticWebRuntime({
    siteBaseUrl: "http://127.0.0.1:4173/",
    fetchImpl: createLocalFetch(),
    onConsent: async () => "deny",
  });

  const result = await runtime.runWorkflow({
    repoUrl: "",
    projectSummary: "Test consent denial",
    country: "Israel",
    solo: true,
    budgetUsd: 0,
    requireConsent: true,
  });

  assert.equal(result.ok, true);
  assert.equal(result.budgetUsed.peerCalls, 0);
  assert.equal(result.eligibility.declined, true);
});

test("Runtime enforces peer_policy deny_origins and exact network name match", async () => {
  const runtime = new OpenAgenticWebRuntime({
    siteBaseUrl: "http://127.0.0.1:4173/",
    fetchImpl: createLocalFetch(),
  });
  await runtime.boot();

  // Non-existent network name at valid peer site MUST fail closed
  await assert.rejects(
    () => runtime.loadPeerNetwork("./rules-registry/nonexistent_net", "test", { depth: 0, peerCalls: 0 }, { requireConsent: false }),
    /does not publish exact network/
  );

  // Disallowed origin MUST fail closed
  await assert.rejects(
    () => runtime.loadPeerNetwork("https://untrusted.example/some_net", "test", { depth: 0, peerCalls: 0 }, { requireConsent: false }),
    /not in peer_policy.allow_origins/
  );

  // Exceeding peer call budget MUST fail closed
  await assert.rejects(
    () => runtime.loadPeerNetwork("./rules-registry/rules_registry", "test", { depth: 0, peerCalls: 4 }, { requireConsent: false }),
    /budget exceeded/
  );
});
