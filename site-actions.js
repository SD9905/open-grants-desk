// Site 1 (Open Grants Desk) — Registered local site actions
// Implements Open Agentic Web MVP Profile 0.3 Section 3.1 (typed local site actions with effect classification).

import { GRANTS_CATALOG } from "./data/grants-catalog.js";

function parseGitHubRepoUrl(url) {
  if (!url || typeof url !== "string") return null;
  const match = url.trim().match(/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git|\/|#|$)/i);
  if (!match) return null;
  return { owner: match[1], repo: match[2] };
}

function decodeBase64Utf8(b64) {
  const clean = b64.replace(/\s+/g, "");
  if (typeof Buffer !== "undefined") {
    return Buffer.from(clean, "base64").toString("utf8");
  }
  const binary = atob(clean);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8").decode(bytes);
}

export async function fetchGitHubRepo({ repoUrl } = {}) {
  const parsed = parseGitHubRepoUrl(repoUrl);
  if (!parsed) {
    return {
      ok: false,
      reason: "Invalid GitHub URL. Expected format: https://github.com/<owner>/<repo>",
    };
  }

  const { owner, repo } = parsed;
  const apiBase = `https://api.github.com/repos/${owner}/${repo}`;

  try {
    const [metaRes, readmeRes] = await Promise.all([
      fetch(apiBase, { headers: { Accept: "application/vnd.github+json" } }),
      fetch(`${apiBase}/readme`, { headers: { Accept: "application/vnd.github+json" } }),
    ]);

    if (!metaRes.ok) {
      return {
        ok: false,
        reason: `GitHub API returned HTTP ${metaRes.status} for ${owner}/${repo}`,
        owner,
        repo,
      };
    }

    const meta = await metaRes.json();
    let readmeExcerpt = "";
    if (readmeRes.ok) {
      const readmeJson = await readmeRes.json();
      if (readmeJson.content) {
        readmeExcerpt = decodeBase64Utf8(readmeJson.content).slice(0, 1800);
      }
    }

    return {
      ok: true,
      source: "github-api-live",
      fullName: meta.full_name,
      htmlUrl: meta.html_url,
      description: meta.description || "No repository description provided.",
      language: meta.language || "JavaScript",
      topics: Array.isArray(meta.topics) ? meta.topics : [],
      license: meta.license?.spdx_id || "Unspecified",
      stars: meta.stargazers_count ?? 0,
      updatedAt: meta.updated_at,
      readmeExcerpt,
    };
  } catch (err) {
    return {
      ok: false,
      reason: `Live GitHub fetch failed (${err?.message || "network error"}). You can still paste a project summary directly.`,
      owner,
      repo,
    };
  }
}

export function searchCatalog({ query = "", keywords = [], maxBudgetUsd = 0, soloOnly = true } = {}) {
  const tokens = [
    ...String(query || "").toLowerCase().split(/[^a-z0-9]+/),
    ...(Array.isArray(keywords) ? keywords.map((k) => String(k).toLowerCase()) : []),
  ].filter((t) => t.length >= 2);

  const scored = GRANTS_CATALOG.filter((item) => {
    if (soloOnly && !item.soloAllowed) return false;
    if (maxBudgetUsd === 0 && !item.zeroCostFeasible) return false;
    return true;
  }).map((item) => {
    const haystack = [
      item.title,
      item.category,
      item.organizer,
      ...item.tags,
      ...item.requirements,
    ]
      .join(" ")
      .toLowerCase();

    let matchHits = 0;
    for (const tok of tokens) {
      if (haystack.includes(tok)) matchHits += 1;
    }

    // Score combines keyword fit + prize pool signal + zero-cost readiness
    const fitScore = Math.min(99, 62 + matchHits * 7 + (item.zeroCostFeasible ? 6 : 0));
    return {
      ...item,
      fitScore,
      matchHits,
    };
  });

  scored.sort((a, b) => b.matchHits - a.matchHits || b.fitScore - a.fitScore || b.prizePoolUsd - a.prizePoolUsd);

  return {
    ok: true,
    totalCatalogSize: GRANTS_CATALOG.length,
    matchedCount: scored.length,
    matches: scored.slice(0, 4),
  };
}

export function exportSubmissionDraft({ projectName, opportunityTitle, opportunityUrl, pitch, checklist = [], demoScript = [] } = {}) {
  const markdown = [
    `# ${projectName || "Project"} — Submission Draft for ${opportunityTitle || "Hackathon"}`,
    "",
    `**Target Opportunity:** ${opportunityTitle || "N/A"} (${opportunityUrl || ""})`,
    "",
    "## Project Story",
    pitch || "",
    "",
    "## Judging-Criteria Checklist",
    ...checklist.map((item) => `- [x] ${item}`),
    "",
    "## <2-Minute Human-Voice Demo Script",
    ...demoScript.map((seg) => `- **${seg.time}** — ${seg.line}`),
  ].join("\n");

  return {
    ok: true,
    exportedAtUtc: new Date().toISOString(),
    projectName,
    opportunityTitle,
    markdown,
    wordCount: markdown.split(/\s+/).filter(Boolean).length,
  };
}

export const SITE_ACTIONS = {
  fetch_github_repo: {
    name: "fetch_github_repo",
    effect: "read",
    description: "Fetch live public metadata and README excerpt for a GitHub repository via CORS-enabled GitHub API.",
    parameters: {
      type: "object",
      properties: {
        repoUrl: { type: "string", description: "Public GitHub repository URL." },
      },
      required: ["repoUrl"],
    },
    handler: fetchGitHubRepo,
  },
  search_catalog: {
    name: "search_catalog",
    effect: "read",
    description: "Search and rank verified open online hackathons and open-source grants.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string" },
        keywords: { type: "array", items: { type: "string" } },
        maxBudgetUsd: { type: "number" },
        soloOnly: { type: "boolean" },
      },
    },
    handler: searchCatalog,
  },
  export_submission_draft: {
    name: "export_submission_draft",
    effect: "write",
    description: "Package the final submission pitch, checklist, and <2 minute demo script as a downloadable Markdown draft.",
    parameters: {
      type: "object",
      properties: {
        projectName: { type: "string" },
        opportunityTitle: { type: "string" },
        opportunityUrl: { type: "string" },
        pitch: { type: "string" },
        checklist: { type: "array", items: { type: "string" } },
        demoScript: { type: "array" },
      },
      required: ["projectName", "opportunityTitle", "pitch"],
    },
    handler: exportSubmissionDraft,
  },
};
