"use strict";

const https = require("node:https");

function httpsRequest(url, options = {}, body = null) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method: options.method || "GET",
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) TUF-Striver-DSA/1.0",
          Accept: "application/json, text/plain, */*",
          ...(options.headers || {})
        },
        timeout: options.timeout || 15000
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          resolve({
            status: res.statusCode || 0,
            text
          });
        });
      }
    );
    req.on("timeout", () => {
      req.destroy(new Error(`Request timed out after ${options.timeout || 15000}ms`));
    });
    req.on("error", reject);
    if (body) {
      req.write(body);
    }
    req.end();
  });
}

function parseUrlInfo(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { platform: "other", slug: "" };
  }
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    const parts = u.pathname.split("/").filter(Boolean);
    if (host.includes("leetcode.com")) {
      const idx = parts.indexOf("problems");
      return {
        platform: "leetcode",
        slug: idx >= 0 && parts[idx + 1] ? parts[idx + 1] : parts[0] || ""
      };
    }
    if (host.includes("geeksforgeeks.org")) {
      const idx = parts.indexOf("problems");
      return {
        platform: "gfg",
        slug: idx >= 0 && parts[idx + 1] ? parts[idx + 1] : parts[0] || ""
      };
    }
    if (host.includes("naukri.com") || host.includes("codingninjas.com")) {
      return { platform: "codingninjas", slug: parts[parts.length - 1] || "" };
    }
    if (host.includes("takeuforward.org")) {
      return { platform: "takeuforward", slug: parts[parts.length - 1] || "" };
    }
    if (host.includes("cses.fi")) {
      const idx = parts.indexOf("task");
      return { platform: "cses", slug: idx >= 0 && parts[idx + 1] ? parts[idx + 1] : parts[parts.length - 1] || "" };
    }
    if (host.includes("codeforces.com")) {
      return { platform: "codeforces", slug: parts.slice(-2).join("-") || "" };
    }
  } catch {
    return { platform: "other", slug: "" };
  }
  return { platform: "other", slug: "" };
}

function stripHtmlToText(html) {
  if (!html) {
    return "";
  }
  return html
    .replace(/<pre[^>]*>/gi, "\n```\n")
    .replace(/<\/pre>/gi, "\n```\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeLeetCodeSamples(exampleTestcaseList, contentHtml) {
  const examples = [];
  const rawList = Array.isArray(exampleTestcaseList) ? exampleTestcaseList : [];
  const outputs = [];
  if (contentHtml) {
    const regex = /<strong>Output:<\/strong>\s*(?:<span[^>]*>)?([^<\n]+)/gi;
    let m;
    while ((m = regex.exec(contentHtml)) !== null) {
      outputs.push(stripHtmlToText(m[1]).trim());
    }
  }
  rawList.forEach((input, i) => {
    examples.push({
      input: String(input || "").trim(),
      output: outputs[i] || ""
    });
  });
  return examples;
}

async function fetchLeetCodeProblem(slug) {
  const query = `
    query questionData($titleSlug: String!) {
      question(titleSlug: $titleSlug) {
        questionId
        questionFrontendId
        title
        titleSlug
        difficulty
        content
        exampleTestcaseList
        topicTags {
          name
          slug
        }
        codeSnippets {
          lang
          langSlug
          code
        }
      }
    }
  `;
  const payload = JSON.stringify({
    query,
    variables: { titleSlug: slug }
  });
  const res = await httpsRequest(
    "https://leetcode.com/graphql",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Referer: `https://leetcode.com/problems/${slug}/`
      }
    },
    payload
  );
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`LeetCode HTTP ${res.status}`);
  }
  const json = JSON.parse(res.text);
  const q = json && json.data && json.data.question;
  if (!q) {
    throw new Error("LeetCode question not found");
  }
  const snippets = {};
  if (Array.isArray(q.codeSnippets)) {
    for (const s of q.codeSnippets) {
      if (s && s.langSlug && s.code) {
        const key = s.langSlug === "python3" ? "python" : s.langSlug;
        if (!snippets[key]) {
          snippets[key] = s.code;
        }
      }
    }
  }
  const topicTags = Array.isArray(q.topicTags) ? q.topicTags.map((t) => String(t.name || "").trim()).filter(Boolean) : [];
  return {
    platform: "leetcode",
    questionId: q.questionId ? String(q.questionId) : "",
    frontendQuestionId: q.questionFrontendId ? String(q.questionFrontendId) : "",
    slug,
    title: q.title,
    difficulty: q.difficulty,
    topicTags,
    statementHtml: q.content || "",
    statementText: stripHtmlToText(q.content || ""),
    samples: normalizeLeetCodeSamples(q.exampleTestcaseList, q.content),
    snippets,
    initialCode: null
  };
}

async function searchLeetCodeCandidates(keyword, limit = 15) {
  const query = `
    query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {
      problemsetQuestionList: questionList(
        categorySlug: $categorySlug
        limit: $limit
        skip: $skip
        filters: $filters
      ) {
        questions: data {
          questionId
          frontendQuestionId: questionFrontendId
          title
          titleSlug
          difficulty
          isPaidOnly
          topicTags {
            name
            slug
          }
        }
      }
    }
  `;
  const payload = JSON.stringify({
    query,
    variables: {
      categorySlug: "",
      limit,
      skip: 0,
      filters: keyword ? { searchKeywords: String(keyword).trim() } : {}
    }
  });
  const res = await httpsRequest(
    "https://leetcode.com/graphql",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Referer: "https://leetcode.com/problemset/"
      }
    },
    payload
  );
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`LeetCode search HTTP ${res.status}`);
  }
  const json = JSON.parse(res.text);
  const questions = json?.data?.problemsetQuestionList?.questions;
  if (!Array.isArray(questions)) return [];
  return questions.map((q) => ({
    questionId: String(q.questionId || ""),
    frontendQuestionId: String(q.frontendQuestionId || ""),
    title: String(q.title || ""),
    titleSlug: String(q.titleSlug || ""),
    difficulty: String(q.difficulty || "Medium"),
    isPaidOnly: Boolean(q.isPaidOnly),
    topicTags: Array.isArray(q.topicTags) ? q.topicTags.map((t) => String(t.name || "").trim()).filter(Boolean) : []
  }));
}

async function searchGfgCandidates(keyword, limit = 15) {
  const url = `https://practiceapi.geeksforgeeks.org/api/vr/problems/?search=${encodeURIComponent(String(keyword || "").trim())}&pageMode=explore`;
  const res = await httpsRequest(url, {
    headers: { Referer: "https://www.geeksforgeeks.org/" },
    timeout: 12000
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`GfG search HTTP ${res.status}`);
  }
  const json = JSON.parse(res.text);
  const results = Array.isArray(json?.results) ? json.results : [];
  return results.slice(0, limit).map((r) => ({
    slug: String(r.slug || ""),
    title: String(r.problem_name || r.slug || ""),
    difficulty: String(r.difficulty || "Medium"),
    accuracy: String(r.accuracy || ""),
    url: r.problem_url || `https://www.geeksforgeeks.org/problems/${r.slug}/1`,
    topicTags: Array.isArray(r.tags?.topic_tags) ? r.tags.topic_tags.map((t) => String(t || "").trim()).filter(Boolean) : []
  }));
}

let cachedCfCatalog = null;
let cachedCfFetchedAt = 0;

async function searchCodeforcesCandidates(keyword, limit = 15) {
  if (!cachedCfCatalog || Date.now() - cachedCfFetchedAt > 12 * 60 * 60 * 1000) {
    const res = await httpsRequest("https://codeforces.com/api/problemset.problems", { timeout: 15000 });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`Codeforces API HTTP ${res.status}`);
    }
    const json = JSON.parse(res.text);
    const list = json?.result?.problems;
    if (!Array.isArray(list)) {
      throw new Error("Unexpected Codeforces API response");
    }
    cachedCfCatalog = list;
    cachedCfFetchedAt = Date.now();
  }

  const raw = String(keyword || "").trim();
  const idMatch = /^(\d+)\s*([a-z]\d?)$/i.exec(raw);
  const tokens = raw.toLowerCase().split(/\s+/).filter(Boolean);
  const scored = [];

  for (const p of cachedCfCatalog) {
    const code = `${p.contestId}${String(p.index || "").toUpperCase()}`;
    if (idMatch && Number(idMatch[1]) === p.contestId && String(p.index || "").toUpperCase() === idMatch[2].toUpperCase()) {
      scored.push({ score: 1000, p });
      continue;
    }
    const hay = `${code} ${p.name || ""} ${(p.tags || []).join(" ")}`.toLowerCase();
    if (tokens.length === 0) continue;
    let hits = 0;
    for (const tok of tokens) {
      if (hay.includes(tok)) hits += 1;
    }
    if (hits > 0) {
      const exactTitle = String(p.name || "").toLowerCase() === raw.toLowerCase() ? 50 : 0;
      scored.push({ score: exactTitle + hits, p });
    }
  }

  scored.sort((a, b) => b.score - a.score || (a.p.rating || 9999) - (b.p.rating || 9999));
  return scored.slice(0, limit).map(({ p }) => ({
    contestId: p.contestId,
    index: String(p.index || "").toUpperCase(),
    title: String(p.name || ""),
    rating: p.rating || null,
    tags: Array.isArray(p.tags) ? p.tags : [],
    url: `https://codeforces.com/problemset/problem/${p.contestId}/${String(p.index || "").toUpperCase()}`
  }));
}

async function fetchGfgProblem(slug) {
  const metaUrl = `https://practiceapi.geeksforgeeks.org/api/latest/problems/${slug}/metainfo/`;
  const vrUrl = `https://practiceapi.geeksforgeeks.org/api/vr/problems/${slug}/`;
  const [metaRes, vrRes] = await Promise.allSettled([
    httpsRequest(metaUrl, { headers: { Referer: "https://www.geeksforgeeks.org/" } }),
    httpsRequest(vrUrl, { headers: { Referer: "https://www.geeksforgeeks.org/" } })
  ]);

  let metaJson = null;
  if (metaRes.status === "fulfilled" && metaRes.value.status >= 200 && metaRes.value.status < 300) {
    try {
      metaJson = JSON.parse(metaRes.value.text);
    } catch {
      metaJson = null;
    }
  }

  let vrJson = null;
  if (vrRes.status === "fulfilled" && vrRes.value.status >= 200 && vrRes.value.status < 300) {
    try {
      vrJson = JSON.parse(vrRes.value.text);
    } catch {
      vrJson = null;
    }
  }

  const vrResult = (vrJson && (vrJson.results || vrJson)) || {};
  const metaResult = (metaJson && (metaJson.results || metaJson)) || {};
  const statementHtml = vrResult.problem_question || metaResult.problem_question || "";
  const userCode = metaResult.user_code || {};
  const initialCode = metaResult.initial_code || {};

  if (!statementHtml && !userCode.cpp && !vrResult.problem_name) {
    throw new Error("GeeksforGeeks API returned empty problem data");
  }

  const gfgTags = Array.isArray(vrResult?.tags?.topic_tags)
    ? vrResult.tags.topic_tags
    : Array.isArray(metaResult?.tags?.topic_tags)
      ? metaResult.tags.topic_tags
      : [];

  const snippets = {};
  if (userCode.cpp) snippets.cpp = userCode.cpp;
  if (userCode.java) snippets.java = userCode.java;
  if (userCode.python3 || userCode.python) snippets.python = userCode.python3 || userCode.python;
  if (userCode.javascript) snippets.javascript = userCode.javascript;
  if (userCode.c) snippets.c = userCode.c;

  const samples = [];
  if (vrResult.sample_testcases && Array.isArray(vrResult.sample_testcases)) {
    for (const tc of vrResult.sample_testcases) {
      samples.push({
        input: String(tc.input || "").trim(),
        output: String(tc.output || "").trim()
      });
    }
  }

  return {
    platform: "gfg",
    slug,
    title: vrResult.problem_name || metaResult.problem_name || slug,
    difficulty: vrResult.difficulty || metaResult.difficulty || "",
    topicTags: gfgTags.map((t) => String(t || "").trim()).filter(Boolean),
    statementHtml,
    statementText: stripHtmlToText(statementHtml),
    samples,
    snippets,
    initialCode: initialCode.cpp ? { cpp: initialCode.cpp } : null
  };
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function extractBlogSummaryHtml(html) {
  if (!html) return "";
  const articleMatch = /<article[\s\S]*?<\/article>/i.exec(html);
  const rawBlock = articleMatch ? articleMatch[0] : "";
  if (!rawBlock) return "";
  const cleaned = rawBlock
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .trim();
  return cleaned.length > 100 ? cleaned : "";
}

async function fetchTufBlogProblem(blogUrl) {
  const res = await httpsRequest(blogUrl, {
    headers: {
      Accept: "text/html,application/xhtml+xml",
      Referer: "https://takeuforward.org/"
    },
    timeout: 10000
  });
  if (res.status < 200 || res.status >= 300 || !res.text) {
    throw new Error(`TUF Blog HTTP ${res.status}`);
  }
  const statementHtml = extractBlogSummaryHtml(res.text);
  if (!statementHtml) {
    throw new Error("TUF Blog article body not found");
  }
  return {
    platform: "takeuforward",
    slug: "",
    statementHtml,
    statementText: stripHtmlToText(statementHtml),
    samples: [],
    snippets: {},
    initialCode: null
  };
}

function decodeEntities(s) {
  return String(s || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

async function fetchCsesProblem(taskUrl, slug) {
  const res = await httpsRequest(taskUrl, {
    headers: { Accept: "text/html,application/xhtml+xml", Referer: "https://cses.fi/problemset/" },
    timeout: 12000
  });
  if (res.status < 200 || res.status >= 300 || !res.text) {
    throw new Error(`CSES HTTP ${res.status}`);
  }
  const html = res.text;
  const contentMatch = /<div class="content">([\s\S]*?)<\/div>\s*(?:<div class="nav|<\/div>)/i.exec(html);
  const rawBody = contentMatch ? contentMatch[1] : html;
  const cleanHtml = rawBody
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .trim();

  const samples = [];
  const exIdx = rawBody.search(/<h\d[^>]*>\s*Example\s*<\/h\d>/i);
  if (exIdx >= 0) {
    const afterEx = rawBody.slice(exIdx);
    const codeBlocks = [...afterEx.matchAll(/<pre[^>]*>([\s\S]*?)<\/pre>/gi)].map((m) =>
      decodeEntities(m[1].replace(/<[^>]+>/g, "")).replace(/\r\n/g, "\n").trim()
    );
    for (let i = 0; i + 1 < codeBlocks.length; i += 2) {
      samples.push({ input: codeBlocks[i], output: codeBlocks[i + 1] });
    }
  }

  return {
    platform: "cses",
    slug: String(slug || ""),
    statementHtml: cleanHtml,
    statementText: stripHtmlToText(cleanHtml),
    samples,
    snippets: {},
    initialCode: null
  };
}

async function fetchCodeforcesProblem(problem, targetUrl, slug) {
  let cfInfo = null;
  if (problem.contestId && problem.problemIndex) {
    try {
      const apiRes = await httpsRequest("https://codeforces.com/api/problemset.problems", { timeout: 12000 });
      if (apiRes.status === 200) {
        const json = JSON.parse(apiRes.text);
        const found = (json?.result?.problems || []).find(
          (p) => Number(p.contestId) === Number(problem.contestId) && String(p.index).toUpperCase() === String(problem.problemIndex).toUpperCase()
        );
        const stat = (json?.result?.problemStatistics || []).find(
          (s) => Number(s.contestId) === Number(problem.contestId) && String(s.index).toUpperCase() === String(problem.problemIndex).toUpperCase()
        );
        if (found) {
          cfInfo = {
            name: found.name,
            rating: found.rating || problem.rating || null,
            tags: Array.isArray(found.tags) ? found.tags : [],
            solvedCount: stat ? stat.solvedCount : null
          };
        }
      }
    } catch {
      // ignore CF API errors
    }
  }

  let statementHtml = "";
  let samples = [];
  let blocked = false;
  try {
    const res = await httpsRequest(targetUrl, {
      headers: { Accept: "text/html,application/xhtml+xml", Referer: "https://codeforces.com/" },
      timeout: 10000
    });
    if (res.status === 200 && res.text.includes("problem-statement")) {
      const stmtMatch = /<div class="problem-statement">([\s\S]*?)<\/div>\s*<script/i.exec(res.text);
      statementHtml = stmtMatch ? stmtMatch[1] : "";
    } else if (res.status === 403 || res.status === 429 || res.status === 503) {
      blocked = true;
    }
  } catch {
    // ignore HTTP error
  }

  const tags = (cfInfo && cfInfo.tags.length ? cfInfo.tags : problem.topicTags) || [];
  if (!statementHtml) {
    const rows = [
      problem.contestId ? `<li><strong>Contest / Index:</strong> ${escapeHtml(`${problem.contestId}${problem.problemIndex || ""}`)}</li>` : "",
      (cfInfo?.rating || problem.rating) ? `<li><strong>Codeforces Rating:</strong> ${escapeHtml(String(cfInfo?.rating || problem.rating))}</li>` : "",
      cfInfo?.solvedCount !== null && cfInfo?.solvedCount !== undefined ? `<li><strong>Solved Count:</strong> ${escapeHtml(Number(cfInfo.solvedCount).toLocaleString("en-US"))}</li>` : "",
      tags.length ? `<li><strong>Tags:</strong> ${escapeHtml(tags.join(", "))}</li>` : ""
    ].filter(Boolean).join("");
    const note = blocked
      ? "Codeforces blocked direct HTML download (HTTP 403 Cloudflare check). Use Open Codeforces above to read the statement in your browser or use CF Pilot / Competitive Companion to import testcases."
      : "Open Codeforces above to view the full problem statement and examples, or run local stdin tests below.";
    statementHtml = `<p><strong>${escapeHtml(problem.title)}</strong></p><ul>${rows}</ul><p>${escapeHtml(note)}</p>`;
  }

  return {
    platform: "codeforces",
    slug: String(slug || ""),
    topicTags: tags,
    statementHtml,
    statementText: stripHtmlToText(statementHtml),
    samples,
    snippets: {},
    initialCode: null
  };
}

function buildFallbackDetails(problem) {
  const targetUrl = problem.leetcodeUrl || problem.tufUrl || problem.url || "";
  const { platform, slug } = parseUrlInfo(targetUrl);
  const metaRows = [];
  if (problem.groupName) {
    metaRows.push(`<li><strong>Step:</strong> ${escapeHtml(`${problem.stepNumber ? `${problem.stepNumber}. ` : ""}${problem.groupName}`)}</li>`);
  }
  if (problem.subtopicName) {
    metaRows.push(`<li><strong>Subtopic:</strong> ${escapeHtml(`${problem.subtopicNumber ? `${problem.subtopicNumber}. ` : ""}${problem.subtopicName}`)}</li>`);
  }
  if (problem.duration) {
    metaRows.push(`<li><strong>Estimated Time:</strong> ${escapeHtml(problem.duration)}</li>`);
  }
  if (Array.isArray(problem.topicTags) && problem.topicTags.length > 0) {
    metaRows.push(`<li><strong>Topics:</strong> ${escapeHtml(problem.topicTags.join(", "))}</li>`);
  }
  if (Array.isArray(problem.patternTags) && problem.patternTags.length > 0) {
    metaRows.push(`<li><strong>Patterns:</strong> ${escapeHtml(problem.patternTags.join(", "))}</li>`);
  }

  const kindNote =
    problem.itemType === "theory"
      ? "This item is a takeUforward theory/article lesson. Open TUF Prep Hub or Editorial Blog above to study the full guide."
      : problem.itemType === "contest"
        ? "This item is a takeUforward timed contest module."
        : "Practice this problem locally in your editor and use the platform links above to view examples or submit online.";

  return {
    id: problem.id,
    title: problem.title,
    difficulty: problem.difficulty || "Medium",
    url: targetUrl,
    platform,
    slug,
    statementHtml: `<p><strong>${escapeHtml(problem.title)}</strong></p><ul>${metaRows.join("")}</ul><p>${escapeHtml(kindNote)}</p>`,
    statementText: `${problem.title}\nURL: ${targetUrl}`,
    samples: [],
    snippets: {},
    initialCode: null,
    isFallback: true
  };
}

async function fetchProblemDetails(problem, cacheStore, forceRefresh = false) {
  const customMatch = cacheStore && typeof cacheStore.getLeetCodeMatch === "function"
    ? await cacheStore.getLeetCodeMatch(problem.id)
    : null;
  const effectiveProblem = customMatch ? { ...problem, ...customMatch } : problem;

  if (!forceRefresh && cacheStore) {
    const cached = await cacheStore.getProblem(effectiveProblem.id);
    if (cached && !cached.isFallback) {
      const targetSlug = parseUrlInfo(effectiveProblem.leetcodeUrl || "").slug;
      if (!targetSlug || cached.slug === targetSlug) {
        return cached;
      }
    }
  }

  const targetUrl =
    effectiveProblem.leetcodeUrl ||
    effectiveProblem.gfgUrl ||
    effectiveProblem.csesUrl ||
    effectiveProblem.codeforcesUrl ||
    effectiveProblem.url ||
    "";
  const { platform, slug } = parseUrlInfo(targetUrl);
  let fetched = null;

  try {
    if (platform === "leetcode" && slug) {
      fetched = await fetchLeetCodeProblem(slug);
    } else if (platform === "gfg" && slug) {
      fetched = await fetchGfgProblem(slug);
    } else if (platform === "cses" && targetUrl) {
      fetched = await fetchCsesProblem(targetUrl, slug);
    } else if (platform === "codeforces" && targetUrl) {
      fetched = await fetchCodeforcesProblem(effectiveProblem, targetUrl, slug);
    } else if (effectiveProblem.blogUrl) {
      fetched = await fetchTufBlogProblem(effectiveProblem.blogUrl);
    }
  } catch {
    fetched = null;
  }

  if (!fetched && effectiveProblem.gfgUrl && platform !== "gfg") {
    try {
      const gfgInfo = parseUrlInfo(effectiveProblem.gfgUrl);
      if (gfgInfo.slug) {
        fetched = await fetchGfgProblem(gfgInfo.slug);
      }
    } catch {
      fetched = null;
    }
  }

  const details = fetched
    ? {
        id: effectiveProblem.id,
        title: fetched.title || effectiveProblem.title,
        difficulty: effectiveProblem.difficulty || fetched.difficulty || "Medium",
        url: targetUrl,
        platform: fetched.platform,
        slug: fetched.slug,
        questionId: fetched.questionId || effectiveProblem.leetcodeQuestionId || "",
        frontendQuestionId: fetched.frontendQuestionId || effectiveProblem.leetcodeId || "",
        topicTags: Array.isArray(fetched.topicTags) && fetched.topicTags.length ? fetched.topicTags : (effectiveProblem.topicTags || []),
        statementHtml: fetched.statementHtml,
        statementText: fetched.statementText,
        samples: Array.isArray(fetched.samples) ? fetched.samples : [],
        snippets: fetched.snippets || {},
        initialCode: fetched.initialCode || null,
        isFallback: false
      }
    : buildFallbackDetails(effectiveProblem);

  if (cacheStore && !details.isFallback) {
    await cacheStore.setProblem(effectiveProblem.id, details);
  }
  return details;
}

module.exports = {
  parseUrlInfo,
  fetchProblemDetails,
  fetchLeetCodeProblem,
  searchLeetCodeCandidates,
  searchGfgCandidates,
  searchCodeforcesCandidates,
  stripHtmlToText
};
