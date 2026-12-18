// Verified catalog of open online hackathons & open-source grants (Dec 2026 – Feb 2027)
// All entries are grounded in official public pages; no invented prizes or deadlines.

export const GRANTS_CATALOG = [
  {
    id: "open-agentic-web-2026",
    title: "Open Agentic Web Challenge (Cognizant)",
    organizer: "Cognizant AI Lab & Mozilla.ai",
    platform: "Devpost",
    url: "https://cognizant-agenticweb.devpost.com/",
    category: "AI Agents & Open Web",
    prizePoolUsd: 10000,
    topPrizeUsd: 5000,
    prizeType: "Cash + Mozilla Otari credits",
    deadlineUtc: "2027-01-11T16:00:00Z",
    soloAllowed: true,
    zeroCostFeasible: true,
    tags: ["ai-agents", "web", "browser", "javascript", "open-source", "llm", "mcp", "multi-agent", "static-site"],
    requirements: [
      "Public conforming agent-manifest.json & resolved Neuro SAN .network.json",
      "Browser-native runtime running the agent network in JavaScript",
      "Interactive UI + optional BYOK LLM key configuration",
      "Cross-site or site-interactive agent capabilities",
      "YouTube demo video (<2 minutes) with human entrant voice (non-AI)",
      "Open-source community tools encouraged for Potential Impact"
    ],
    judgingCriteria: [
      "Technological Implementation (spec conformance & build quality)",
      "Design (complete, coherent product experience)",
      "Potential Impact (real problem, real audience, community tools)",
      "Quality of the Idea (creative, non-obvious use of open agentic web)"
    ]
  },
  {
    id: "stellar-hacks-full-orbit",
    title: "Stellar Hacks: Full Orbit",
    organizer: "Stellar Development Foundation",
    platform: "DoraHacks",
    url: "https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail",
    category: "Web3, Payments & Developer Tools",
    prizePoolUsd: 10000,
    topPrizeUsd: 3000,
    prizeType: "XLM (10 winning places: $3,000 down to $400)",
    deadlineUtc: "2026-12-29T20:00:00Z",
    soloAllowed: true,
    zeroCostFeasible: true,
    tags: ["stellar", "soroban", "rust", "typescript", "payments", "x402", "dev-tools", "testnet", "open-source"],
    requirements: [
      "Working prototype deployed on Stellar Testnet ($0 cost)",
      "Public GitHub repository with open-source license",
      "Demo video optional; winners complete Didit KYC & Stellar wallet payout"
    ],
    judgingCriteria: [
      "Technical execution on Stellar / Soroban",
      "Developer or ecosystem utility",
      "Originality & completeness"
    ]
  },
  {
    id: "twilio-voice-ai-2026",
    title: "Twilio Voice AI Hackathon",
    organizer: "Twilio",
    platform: "Devpost",
    url: "https://twilio.devpost.com/",
    category: "Voice AI & Real-Time Communications",
    prizePoolUsd: 30000,
    topPrizeUsd: 7500,
    prizeType: "Cash ($7,500 first place per track)",
    deadlineUtc: "2027-01-26T01:00:00Z",
    soloAllowed: true,
    zeroCostFeasible: true,
    tags: ["voice-ai", "twilio", "websocket", "fastapi", "python", "gemini", "realtime", "telephony"],
    requirements: [
      "Uses Twilio ConversationRelay or Media Streams",
      "Promo code ($25 hackathon credit via Didit verification) upgrades trial without card",
      "Live phone call demo video (<3 minutes) & public GitHub repo"
    ],
    judgingCriteria: [
      "Voice AI conversation quality & latency",
      "Effective use of Twilio Voice APIs",
      "Real-world usefulness & polish"
    ]
  },
  {
    id: "c9-jetbrains-skys-the-limit",
    title: "Cloud9 x JetBrains: Sky's the Limit Hackathon",
    organizer: "Cloud9 & JetBrains",
    platform: "Devpost",
    url: "https://devpost.com/",
    category: "Esports Analytics & AI Workflows",
    prizePoolUsd: 25000,
    topPrizeUsd: 7500,
    prizeType: "Cash + $1,000 Best AI Workflow Story",
    deadlineUtc: "2027-01-12T19:00:00Z",
    soloAllowed: true,
    zeroCostFeasible: true,
    tags: ["esports", "analytics", "python", "nextjs", "react", "ai-workflow", "data-science", "visualization"],
    requirements: [
      "Working analytics tool for League of Legends or VALORANT",
      "Public repository with methodology documentation",
      "Demo video & optional AI Workflow Story write-up"
    ],
    judgingCriteria: [
      "Analytical rigor & coach usability",
      "Software craftsmanship & visualization",
      "AI-assisted engineering workflow"
    ]
  },
  {
    id: "nlnet-ngi0-commons",
    title: "NLnet NGI0 Commons Fund (Open-Source Grant)",
    organizer: "NLnet Foundation",
    platform: "NLnet",
    url: "https://nlnet.nl/commonsfund/",
    category: "Open Internet Infrastructure & Standards",
    prizePoolUsd: 50000,
    topPrizeUsd: 50000,
    prizeType: "Non-dilutive open-source grant (€5,000–€50,000)",
    deadlineUtc: "2027-02-01T12:00:00Z",
    soloAllowed: true,
    zeroCostFeasible: true,
    tags: ["open-source", "standards", "web", "privacy", "protocols", "developer-tools", "ai-agents", "security"],
    requirements: [
      "Open-source license (OSI/FSF approved) for all funded deliverables",
      "Clear milestone plan benefiting the open internet commons",
      "Open to individual developers worldwide"
    ],
    judgingCriteria: [
      "Public-interest impact on open web standards",
      "Technical feasibility & milestone clarity",
      "Long-term sustainability"
    ]
  }
];
