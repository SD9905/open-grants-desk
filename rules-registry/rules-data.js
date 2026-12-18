// Open Rules Registry (Site 2) — Grounded eligibility rules database & site actions
// Independently published by /rules-registry/ for cross-site Open Agentic Web calls.

export const RULE_SETS = {
  "open-agentic-web-2026": {
    id: "open-agentic-web-2026",
    title: "Open Agentic Web Challenge (Cognizant)",
    officialRulesUrl: "https://cognizant-agenticweb.devpost.com/rules",
    deadlineUtc: "2027-01-11T16:00:00Z",
    soloAllowed: true,
    minAge: 18,
    zeroCostVerified: true,
    excludedCountries: ["cuba", "iran", "north korea", "syria", "crimea", "donetsk", "luhansk", "russia", "belarus"],
    identityCheck: "Standard Devpost winner tax/eligibility verification after judging.",
    criticalCaveats: [
      "Demo video MUST be under 2 minutes and feature the human entrant explaining the project (no AI voiceover).",
      "Public site MUST expose a conforming .json agent-network manifest and browser-runnable runtime with CORS.",
      "Community tools (e.g., open-source spec validator) directly boost the Potential Impact criterion."
    ]
  },
  "stellar-hacks-full-orbit": {
    id: "stellar-hacks-full-orbit",
    title: "Stellar Hacks: Full Orbit",
    officialRulesUrl: "https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail",
    deadlineUtc: "2026-12-29T20:00:00Z",
    soloAllowed: true,
    minAge: 18,
    zeroCostVerified: true,
    excludedCountries: ["cuba", "iran", "north korea", "syria", "crimea", "russia", "belarus"],
    identityCheck: "Winners must complete Didit KYC verification and provide a Stellar wallet for XLM payout.",
    criticalCaveats: [
      "Deploy on Stellar Testnet for $0 cost.",
      "10 winning places ($3,000 down to $400 in XLM), increasing odds of payout.",
      "Short timeline: closes Dec 29, 2026 at 20:00 UTC."
    ]
  },
  "twilio-voice-ai-2026": {
    id: "twilio-voice-ai-2026",
    title: "Twilio Voice AI Hackathon",
    officialRulesUrl: "https://twilio.devpost.com/rules",
    deadlineUtc: "2027-01-26T01:00:00Z",
    soloAllowed: true,
    minAge: 18,
    zeroCostVerified: true,
    excludedCountries: ["cuba", "iran", "north korea", "syria", "crimea", "russia", "belarus"],
    identityCheck: "Didit identity verification required to claim the $25 Twilio promo credit.",
    criticalCaveats: [
      "Twilio free trial blocks ConversationRelay; must upgrade using the hackathon $25 promo code with Auto Recharge disabled.",
      "Promo code fulfillment pauses between Dec 23 and Jan 4."
    ]
  },
  "c9-jetbrains-skys-the-limit": {
    id: "c9-jetbrains-skys-the-limit",
    title: "Cloud9 x JetBrains: Sky's the Limit Hackathon",
    officialRulesUrl: "https://devpost.com/",
    deadlineUtc: "2027-01-12T19:00:00Z",
    soloAllowed: true,
    minAge: 18,
    zeroCostVerified: true,
    excludedCountries: ["cuba", "iran", "north korea", "syria", "crimea", "russia", "belarus"],
    identityCheck: "Standard Devpost winner verification.",
    criticalCaveats: [
      "Separate $1,000 Best AI-Powered Workflow Story bonus prize available."
    ]
  },
  "nlnet-ngi0-commons": {
    id: "nlnet-ngi0-commons",
    title: "NLnet NGI0 Commons Fund",
    officialRulesUrl: "https://nlnet.nl/commonsfund/",
    deadlineUtc: "2027-02-01T12:00:00Z",
    soloAllowed: true,
    minAge: 18,
    zeroCostVerified: true,
    excludedCountries: ["north korea", "iran", "syria", "cuba", "russia", "belarus"],
    identityCheck: "Standard grant agreement & milestone verification with NLnet Foundation.",
    criticalCaveats: [
      "All deliverables must be released under an OSI/FSF-approved open-source license.",
      "Rolling bi-monthly call; next cutoff Feb 1, 2027 12:00 UTC."
    ]
  }
};

export function verifyEligibilityRules({ country = "Israel", solo = true, budgetUsd = 0, opportunityIds = [] } = {}) {
  const normalizedCountry = String(country || "").trim().toLowerCase();
  const ids = Array.isArray(opportunityIds) && opportunityIds.length > 0
    ? opportunityIds
    : Object.keys(RULE_SETS);

  const evaluations = ids.map((id) => {
    const rule = RULE_SETS[id];
    if (!rule) {
      return {
        id,
        status: "unknown",
        eligible: false,
        reason: `Opportunity '${id}' is not in the verified Open Rules Registry.`,
      };
    }

    const countryExcluded = rule.excludedCountries.some(
      (c) => normalizedCountry === c || normalizedCountry.includes(c)
    );
    const soloPass = !solo || rule.soloAllowed;
    const budgetPass = budgetUsd > 0 || rule.zeroCostVerified;

    let status = "pass";
    const reasons = [];
    if (countryExcluded) {
      status = "fail";
      reasons.push(`Jurisdiction '${country}' is on the excluded regions list.`);
    } else {
      reasons.push(`Jurisdiction '${country}' is eligible.`);
    }

    if (!soloPass) {
      status = "fail";
      reasons.push("Solo participation is not permitted.");
    } else {
      reasons.push("Solo participation is permitted.");
    }

    if (!budgetPass) {
      status = status === "fail" ? "fail" : "warn";
      reasons.push("Requires paid infrastructure beyond $0 budget.");
    } else {
      reasons.push("$0 cost path is verified.");
    }

    return {
      id: rule.id,
      title: rule.title,
      status,
      eligible: status !== "fail",
      countryEligible: !countryExcluded,
      soloEligible: soloPass,
      zeroCostEligible: budgetPass,
      deadlineUtc: rule.deadlineUtc,
      identityCheck: rule.identityCheck,
      criticalCaveats: rule.criticalCaveats,
      officialRulesUrl: rule.officialRulesUrl,
      summary: reasons.join(" "),
    };
  });

  return {
    ok: true,
    registry: "Open Rules Registry (rules_registry)",
    checkedAtUtc: new Date().toISOString(),
    constraints: { country, solo, budgetUsd },
    evaluations,
  };
}

export function listRuleSets() {
  return {
    ok: true,
    registry: "Open Rules Registry (rules_registry)",
    count: Object.keys(RULE_SETS).length,
    ruleSets: Object.values(RULE_SETS).map((r) => ({
      id: r.id,
      title: r.title,
      deadlineUtc: r.deadlineUtc,
      soloAllowed: r.soloAllowed,
      zeroCostVerified: r.zeroCostVerified,
      officialRulesUrl: r.officialRulesUrl,
    })),
  };
}

export const SITE_ACTIONS = {
  verify_eligibility_rules: {
    name: "verify_eligibility_rules",
    effect: "read",
    description: "Evaluate country, solo, and $0 budget eligibility for one or more opportunity IDs.",
    parameters: {
      type: "object",
      properties: {
        country: { type: "string" },
        solo: { type: "boolean" },
        budgetUsd: { type: "number" },
        opportunityIds: { type: "array", items: { type: "string" } },
      },
      required: ["country"],
    },
    handler: verifyEligibilityRules,
  },
  list_rule_sets: {
    name: "list_rule_sets",
    effect: "read",
    description: "List all verified hackathon and grant rule sets published by Open Rules Registry.",
    parameters: { type: "object", properties: {} },
    handler: listRuleSets,
  },
};
