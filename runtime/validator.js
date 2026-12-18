// Open-Source Open Agentic Web Spec Validator (MVP Profile 0.3 — 18 Nov 2026)
// Zero-dependency isomorphic ES module: runs in any modern browser or Node 20+.
// Validates agent-manifest.json, resolved Neuro SAN *.network.json, and links.json.

export const SPEC_PROFILE = "Worldwide Agentic Web MVP Profile 0.3 (18 Nov 2026)";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const PLACEHOLDER_RE = /<[^>]{2,40}>|\bTODO\b/;

function isObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function isUrlReference(str) {
  return (
    typeof str === "string" &&
    (str.startsWith("https://") ||
      str.startsWith("http://") ||
      str.startsWith("./") ||
      str.startsWith("../") ||
      str.startsWith("/"))
  );
}

export function validatePeerUrl(urlStr) {
  if (typeof urlStr !== "string" || !urlStr.trim()) {
    return { ok: false, reason: "Peer URL must be a non-empty string." };
  }
  if (urlStr.startsWith("./") || urlStr.startsWith("../") || urlStr.startsWith("/")) {
    const parts = urlStr.split("/").filter(Boolean);
    if (parts.length < 1) {
      return { ok: false, reason: `Relative peer URL '${urlStr}' must end with a network name.` };
    }
    return { ok: true, networkName: parts[parts.length - 1], relative: true };
  }
  try {
    const u = new URL(urlStr);
    if (u.protocol !== "https:" && !(u.protocol === "http:" && LOOPBACK_HOSTS.has(u.hostname))) {
      return {
        ok: false,
        reason: `Peer URL '${urlStr}' must use HTTPS (HTTP is only permitted on loopback hosts).`,
      };
    }
    const segs = u.pathname.split("/").filter(Boolean);
    if (segs.length < 1) {
      return {
        ok: false,
        reason: `Peer URL '${urlStr}' must include the published network name as its final path segment.`,
      };
    }
    return { ok: true, networkName: segs[segs.length - 1], origin: u.origin, relative: false };
  } catch {
    return { ok: false, reason: `Malformed peer URL: '${urlStr}'.` };
  }
}

export function validateManifest(manifest) {
  const errors = [];
  const warnings = [];
  const checks = [];

  if (!isObject(manifest)) {
    return {
      valid: false,
      errors: ["agent-manifest.json must be a JSON object."],
      warnings: [],
      checks: [{ id: "manifest-object", pass: false, label: "Manifest is a valid JSON object" }],
    };
  }

  const rawText = JSON.stringify(manifest);
  if (PLACEHOLDER_RE.test(rawText)) {
    errors.push("Manifest contains unresolved template placeholders (<...> or TODO).");
  }
  checks.push({
    id: "no-placeholders",
    pass: !PLACEHOLDER_RE.test(rawText),
    label: "No unresolved template placeholders",
  });

  // 1. networks[]
  const hasNetworks = Array.isArray(manifest.networks) && manifest.networks.length > 0;
  if (!hasNetworks) {
    errors.push("Manifest MUST declare a non-empty 'networks' array.");
  }
  checks.push({ id: "networks-array", pass: hasNetworks, label: "Declares one or more networks[]" });

  const seenNames = new Set();
  if (hasNetworks) {
    for (const [idx, net] of manifest.networks.entries()) {
      if (!isObject(net)) {
        errors.push(`networks[${idx}] must be an object.`);
        continue;
      }
      for (const field of ["name", "front_man", "hocon"]) {
        if (typeof net[field] !== "string" || !net[field].trim()) {
          errors.push(`networks[${idx}] is missing required string field '${field}'.`);
        }
      }
      if (net.name) {
        if (seenNames.has(net.name)) {
          errors.push(`Duplicate network name '${net.name}' in agent-manifest.json.`);
        }
        seenNames.add(net.name);
      }
      if (!net.description) {
        warnings.push(`networks[${idx}] ('${net.name || "?"}') should include a visitor-facing 'description'.`);
      }
    }
  }
  checks.push({
    id: "network-required-fields",
    pass: errors.filter((e) => e.includes("networks[")).length === 0 && hasNetworks,
    label: "Each network declares name, front_man, and hocon",
  });

  // 2. llm_router
  const hasRouter = isObject(manifest.llm_router) && typeof manifest.llm_router.base_url === "string";
  if (!hasRouter) {
    errors.push("Manifest MUST include 'llm_router' with a 'base_url' string.");
  }
  checks.push({ id: "llm-router", pass: hasRouter, label: "Declares top-site llm_router metadata" });

  // 3. peer_policy
  const hasPolicy = isObject(manifest.peer_policy) && typeof manifest.peer_policy.mode === "string";
  if (!hasPolicy) {
    errors.push("Manifest MUST include 'peer_policy' with a 'mode' ('closed' or 'allowlist').");
  } else if (!["closed", "allowlist", "open"].includes(manifest.peer_policy.mode)) {
    warnings.push(`Unrecognized peer_policy.mode '${manifest.peer_policy.mode}'.`);
  }
  checks.push({ id: "peer-policy", pass: hasPolicy, label: "Declares explicit peer_policy metadata" });

  // 4. linking & deployment (recommended)
  if (!isObject(manifest.linking)) {
    warnings.push("Manifest should declare 'linking' metadata (exports/imports/protocol).");
  }
  if (!isObject(manifest.deployment)) {
    warnings.push("Manifest should declare 'deployment' metadata (mode, self_contained_runtime, direct_byok).");
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    checks,
  };
}

export function validateNetwork(network, { manifestNetwork = null, manifestActions = null, links = null, maxInstructions = 5000 } = {}) {
  const errors = [];
  const warnings = [];
  const checks = [];

  if (!isObject(network)) {
    return {
      valid: false,
      errors: ["Network definition must be a JSON object."],
      warnings: [],
      checks: [{ id: "network-object", pass: false, label: "Resolved network JSON is an object" }],
    };
  }

  if (network.demo_mode) {
    errors.push("Network definition MUST NOT enable 'demo_mode' in published Neuro SAN profile.");
  }

  const hasDesc = isObject(network.metadata) && typeof network.metadata.description === "string" && network.metadata.description.trim().length > 0;
  if (!hasDesc) {
    errors.push("Network definition MUST include 'metadata.description'.");
  }
  checks.push({ id: "metadata-description", pass: hasDesc, label: "Declares metadata.description" });

  const hasTools = Array.isArray(network.tools) && network.tools.length > 0;
  if (!hasTools) {
    errors.push("Network definition MUST include a non-empty 'tools' array of agents.");
    return { valid: false, errors, warnings, checks };
  }

  const agentNames = new Set();
  const agentsByName = new Map();
  for (const [idx, agent] of network.tools.entries()) {
    if (!isObject(agent) || typeof agent.name !== "string" || !agent.name.trim()) {
      errors.push(`tools[${idx}] is missing a valid string 'name'.`);
      continue;
    }
    if (agentNames.has(agent.name)) {
      errors.push(`Duplicate agent name '${agent.name}' within network definition.`);
    }
    agentNames.add(agent.name);
    agentsByName.set(agent.name, agent);

    if (!isObject(agent.function) || typeof agent.function.description !== "string" || !agent.function.description.trim()) {
      errors.push(`Agent '${agent.name}' is missing 'function.description'.`);
    }
    if (typeof agent.instructions !== "string" || !agent.instructions.trim()) {
      errors.push(`Agent '${agent.name}' is missing 'instructions'.`);
    } else if (agent.instructions.length > maxInstructions) {
      warnings.push(`Agent '${agent.name}' instructions exceed ${maxInstructions} chars (${agent.instructions.length}).`);
    }
  }
  checks.push({
    id: "unique-agents",
    pass: errors.filter((e) => e.includes("Duplicate agent") || e.includes("is missing")).length === 0,
    label: `All ${agentNames.size} agents have unique names, function schemas, and instructions`,
  });

  // Validate front_man exists
  const expectedFrontMan = manifestNetwork?.front_man || network.tools[0]?.name;
  const frontManValid = expectedFrontMan && agentNames.has(expectedFrontMan);
  if (!frontManValid) {
    errors.push(`Declared front_man '${expectedFrontMan}' does not exist in network.tools[].`);
  }
  checks.push({
    id: "front-man-exists",
    pass: Boolean(frontManValid),
    label: `Front agent '${expectedFrontMan}' exists in network.tools[]`,
  });

  // Validate tool references, website_* bindings, MCP descriptors, and peer URLs
  const allowedWebsiteTools = new Set(
    Array.isArray(manifestActions?.agentTools)
      ? manifestActions.agentTools.map((a) => `website_${a}`)
      : []
  );
  const netLinks = (manifestNetwork?.name && links?.networks?.[manifestNetwork.name]) || {};
  const peerRefs = [];
  let refErrorsBefore = errors.length;

  for (const agent of network.tools) {
    if (!agent || !Array.isArray(agent.tools)) continue;
    for (const ref of agent.tools) {
      if (typeof ref === "string") {
        if (agentNames.has(ref)) continue;
        if (ref.startsWith("website_")) {
          if (allowedWebsiteTools.size > 0 && !allowedWebsiteTools.has(ref)) {
            errors.push(`Agent '${agent.name}' references undeclared site action '${ref}' (not in manifest actions.agentTools).`);
          }
          continue;
        }
        if (isUrlReference(ref)) {
          const check = validatePeerUrl(ref);
          if (!check.ok) {
            errors.push(`Agent '${agent.name}': ${check.reason}`);
          } else {
            peerRefs.push(ref);
            if (!network.link_labels || !network.link_labels[ref]) {
              warnings.push(`Peer network '${ref}' should have a human-readable label in 'link_labels' for consent cards.`);
            }
          }
          continue;
        }
        if (netLinks[ref]) {
          peerRefs.push(netLinks[ref]);
          continue;
        }
        errors.push(`Agent '${agent.name}' references unknown tool or agent '${ref}'.`);
      } else if (isObject(ref) && typeof ref.url === "string") {
        // MCP descriptor
        if (!ref.url.startsWith("https://") && !ref.url.startsWith("http://localhost") && !ref.url.startsWith("http://127.0.0.1")) {
          errors.push(`Agent '${agent.name}' MCP descriptor URL '${ref.url}' must use HTTPS.`);
        }
      } else {
        errors.push(`Agent '${agent.name}' has an invalid tool entry.`);
      }
    }
  }
  checks.push({
    id: "references-resolved",
    pass: errors.length === refErrorsBefore,
    label: "All internal agent, website_*, MCP, and peer references resolve cleanly",
  });

  // Check reachability from front_man & detect static cycles
  const reachable = new Set();
  const stack = expectedFrontMan && agentNames.has(expectedFrontMan) ? [expectedFrontMan] : [];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (reachable.has(cur)) continue;
    reachable.add(cur);
    const ag = agentsByName.get(cur);
    for (const t of ag?.tools || []) {
      if (typeof t === "string" && agentNames.has(t) && !reachable.has(t)) {
        stack.push(t);
      }
    }
  }
  for (const name of agentNames) {
    if (!reachable.has(name)) {
      warnings.push(`Agent '${name}' is unreachable from front_man '${expectedFrontMan}'.`);
    }
  }
  checks.push({
    id: "all-reachable",
    pass: reachable.size === agentNames.size,
    label: `All ${agentNames.size} agents are reachable from '${expectedFrontMan}'`,
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    checks,
    stats: {
      agentCount: agentNames.size,
      frontMan: expectedFrontMan,
      peerRefs,
      websiteTools: [...allowedWebsiteTools],
    },
  };
}

export function validateLinks(links) {
  const errors = [];
  const warnings = [];
  const checks = [];

  if (!isObject(links)) {
    return {
      valid: false,
      errors: ["links.json must be a JSON object."],
      warnings: [],
      checks: [{ id: "links-object", pass: false, label: "links.json is a valid JSON object" }],
    };
  }
  if (links.version !== 1) {
    errors.push("links.json MUST declare 'version': 1.");
  }
  if (!isObject(links.networks)) {
    errors.push("links.json MUST declare a 'networks' object.");
  } else {
    for (const [netName, bindings] of Object.entries(links.networks)) {
      if (!isObject(bindings)) {
        errors.push(`links.json networks['${netName}'] must be an object.`);
        continue;
      }
      for (const [sym, targetUrl] of Object.entries(bindings)) {
        const res = validatePeerUrl(targetUrl);
        if (!res.ok) {
          errors.push(`links.json '${netName}.${sym}': ${res.reason}`);
        }
      }
    }
  }
  checks.push({
    id: "links-valid",
    pass: errors.length === 0,
    label: "links.json conforms to version 1 peer-link schema",
  });

  return { valid: errors.length === 0, errors, warnings, checks };
}

export function validateAgenticSiteBundle({ manifest, network, links = null, networkName = null }) {
  const mRes = validateManifest(manifest);
  const selectedNet =
    (manifest?.networks || []).find((n) => (networkName ? n.name === networkName : true)) || null;
  const nRes = validateNetwork(network, {
    manifestNetwork: selectedNet,
    manifestActions: manifest?.actions || null,
    links,
  });
  const lRes = links ? validateLinks(links) : { valid: true, errors: [], warnings: [], checks: [] };

  const errors = [...mRes.errors, ...nRes.errors, ...lRes.errors];
  const warnings = [...mRes.warnings, ...nRes.warnings, ...lRes.warnings];
  const checks = [...mRes.checks, ...nRes.checks, ...lRes.checks];
  const passed = checks.filter((c) => c.pass).length;
  const score = checks.length > 0 ? Math.round((passed / checks.length) * 100) : 0;

  return {
    valid: errors.length === 0,
    score,
    specProfile: SPEC_PROFILE,
    errors,
    warnings,
    checks,
    summary: {
      brand: manifest?.brand || "Unknown",
      networkName: selectedNet?.name || network?.metadata?.name || "Unknown",
      frontMan: selectedNet?.front_man || nRes.stats?.frontMan || "Unknown",
      agentCount: nRes.stats?.agentCount || 0,
      peerCount: nRes.stats?.peerRefs?.length || 0,
      passedChecks: passed,
      totalChecks: checks.length,
    },
  };
}
