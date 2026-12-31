"use strict";

const fs = require("node:fs");
const https = require("node:https");
const path = require("node:path");
const { API_DETAIL_VERSION, buildDetailFromApiResult } = require("./gfg/gfgApi");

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
    const regex = /<strong>Output:<\/strong>\s*(?:<(?:span|code)[^>]*>)?([^<\n]+)/gi;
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

/** LeetCode's description of the method (name, params, return), a JSON string in its API; null when there is none. */
function parseLeetCodeMetaData(text) {
  try {
    const meta = JSON.parse(text);
    return meta && typeof meta === "object" && !Array.isArray(meta) ? meta : null;
  } catch {
    return null;
  }
}

async function fetchLeetCodeProblem(slug, timeout = undefined) {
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
        metaData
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
      timeout,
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
    metaData: parseLeetCodeMetaData(q.metaData),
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

const GFG_CATALOG_FILE = path.join(__dirname, "..", "data", "gfgCatalog.json");
const TITLE_STOPWORDS = new Set(["a", "an", "and", "by", "for", "from", "in", "is", "of", "on", "or", "the", "to", "with"]);
let gfgCatalog = null;

function searchWords(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/['\u2019`]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * The bundled list of GfG problems, read once, with the words to search in.
 * One row of the file is [slug, title, difficulty, accuracy, [topic tags]].
 */
function loadGfgCatalog() {
  if (!gfgCatalog) {
    gfgCatalog = JSON.parse(fs.readFileSync(GFG_CATALOG_FILE, "utf8")).map(([slug, title, difficulty, accuracy, tags]) => {
      const titleWords = searchWords(title);
      return {
        problem: {
          slug,
          title,
          difficulty: difficulty || "Medium",
          accuracy: accuracy || "",
          url: `https://www.geeksforgeeks.org/problems/${slug}/1`,
          topicTags: tags || []
        },
        titleWords,
        name: titleWords.join(" "),
        nameWords: [...titleWords, ...searchWords(slug)],
        tagWords: searchWords((tags || []).join(" "))
      };
    });
  }
  return gfgCatalog;
}

/**
 * Finds GfG problems in the bundled catalogue (the site's API has no search).
 * Order: the exact title; titles with every search word (as a phrase, then as
 * whole words, then the shortest title); then
 * problems sharing the most words, counting the title or slug above a tag.
 */
async function searchGfgCandidates(keyword, limit = 15) {
  const words = [...new Set(searchWords(keyword))];
  if (!words.length) return [];
  const name = searchWords(keyword).join(" ");
  const telling = words.filter((w) => !TITLE_STOPWORDS.has(w));
  const wanted = telling.length ? telling : words;
  // "queens" finds "queen", "sort" finds "sorting", but "n" does not find "number".
  const singular = (word) => (word.length > 3 ? word.replace(/s$/, "") : word);
  const startsIn = (list, word) =>
    list.some((w) => w === word || (word.length > 2 && w.startsWith(singular(word))));

  const found = [];
  for (const item of loadGfgCatalog()) {
    if (item.name === name) {
      found.push({ item, tier: 0, score: 0 });
    } else if (words.every((w) => startsIn(item.titleWords, w))) {
      const phrase = ` ${item.name} `.includes(` ${name} `);
      const whole = words.filter((w) => item.titleWords.includes(w)).length;
      found.push({ item, tier: 1, score: (phrase ? 1000 : 0) + whole * 100 - item.titleWords.length });
    } else {
      let score = 0;
      for (const w of wanted) {
        if (startsIn(item.nameWords, w)) score += 2;
        else if (item.tagWords.includes(w)) score += 1;
      }
      if (score) found.push({ item, tier: 2, score });
    }
  }
  found.sort(
    (a, b) => a.tier - b.tier || b.score - a.score || a.item.titleWords.length - b.item.titleWords.length
  );
  return found.slice(0, limit).map(({ item }) => ({ ...item.problem, topicTags: [...item.problem.topicTags] }));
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

/** Statement, starter code, driver and examples of a GfG problem, all from one API call. */
async function fetchGfgProblem(slug) {
  const res = await httpsRequest(`https://practiceapi.geeksforgeeks.org/api/vr/problems/${encodeURIComponent(slug)}/`, {
    headers: { Referer: "https://www.geeksforgeeks.org/" }
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`GeeksforGeeks HTTP ${res.status}`);
  }
  const json = JSON.parse(res.text);
  const result = (json && (json.results || json)) || {};
  if (!result.problem_question && !result.extra) {
    throw new Error("GeeksforGeeks API returned empty problem data");
  }
  const detail = buildDetailFromApiResult(result, slug);
  return {
    platform: "gfg",
    slug,
    title: detail.title,
    difficulty: detail.difficulty,
    topicTags: detail.tags,
    statementHtml: detail.descriptionHtml,
    statementText: stripHtmlToText(detail.descriptionHtml),
    // `input` is what the judge reads for one test case ("" when the example could not be
    // converted; it has no `args` then), `display` is the example as the statement shows it.
    samples: detail.samples.map((s) => ({
      input: s.stdin ?? "",
      output: s.output,
      display: s.input,
      ...(s.args ? { args: s.args } : {})
    })),
    snippets: detail.starterCode,
    initialCode: detail.testHarness || null,
    inputFormat: detail.inputFormat,
    multipleTestcase: detail.multipleTestcase,
    defaultCase: detail.defaultCase,
    languages: detail.languages,
    detailVersion: detail.apiVersion
  };
}

/** GfG details cached before the driver and judge input were read from the API. */
function isOutdatedGfgDetail(details) {
  return details.platform === "gfg" && details.detailVersion !== API_DETAIL_VERSION;
}

/** LeetCode details cached before `metaData` was fetched (it is null when the site has none). */
function isOutdatedLeetCodeDetail(details) {
  return details.platform === "leetcode" && details.metaData === undefined;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const TUF_THEORY_VERSION = 4;

function extractBalancedDiv(html, startIdx) {
  if (startIdx < 0) return "";
  const tagRe = /<\/?div\b[^>]*>/gi;
  tagRe.lastIndex = startIdx;
  let depth = 0;
  let match;
  while ((match = tagRe.exec(html)) !== null) {
    if (match[0].startsWith("</")) {
      depth -= 1;
      if (depth <= 0) return html.slice(startIdx, tagRe.lastIndex);
    } else {
      depth += 1;
    }
  }
  return html.slice(startIdx);
}

function cleanBlogHtml(raw) {
  return String(raw || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<svg[\s\S]*?<\/svg>/gi, "")
    .replace(/<button[\s\S]*?<\/button>/gi, "")
    .replace(/<nav[\s\S]*?<\/nav>/gi, "")
    .replace(/<div[^>]*data-blog-ad-break[^>]*>\s*<\/div>/gi, "")
    .trim();
}

function extractBlogSummaryHtml(html) {
  if (!html) return "";
  const segMatches = [...html.matchAll(/<div\b[^>]*data-article-segment=/gi)];
  if (segMatches.length > 0) {
    const joined = segMatches
      .map((m) => cleanBlogHtml(extractBalancedDiv(html, m.index)))
      .filter(Boolean)
      .join("\n");
    if (stripHtmlToText(joined).length > 40) return joined;
  }
  const articleMatch = /<article[\s\S]*?<\/article>/i.exec(html);
  const rawBlock = articleMatch ? articleMatch[0] : "";
  if (!rawBlock) return "";
  const cleaned = cleanBlogHtml(rawBlock);
  return cleaned.length > 100 ? cleaned : "";
}

function extractYouTubeVideoId(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.toLowerCase();
    if (host.includes("youtu.be")) {
      return u.pathname.split("/").filter(Boolean)[0] || "";
    }
    if (host.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return v;
      const parts = u.pathname.split("/").filter(Boolean);
      const idx = parts.findIndex((p) => p === "embed" || p === "shorts" || p === "live");
      if (idx >= 0 && parts[idx + 1]) return parts[idx + 1];
    }
  } catch {
    return "";
  }
  return "";
}

async function fetchYouTubeTutorialInfo(youtubeUrl) {
  const cleanUrl = String(youtubeUrl || "").trim();
  const videoId = extractYouTubeVideoId(cleanUrl);
  const fallback = {
    videoId,
    url: cleanUrl,
    title: "",
    author: "take U forward",
    thumbnailUrl: videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : "",
    fetched: false
  };
  if (!cleanUrl) return fallback;
  const watchUrl = videoId ? `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}` : cleanUrl;
  try {
    const res = await httpsRequest(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
      { timeout: 4000 }
    );
    if (res.status >= 200 && res.status < 300 && res.text) {
      const json = JSON.parse(res.text);
      return {
        videoId,
        url: cleanUrl,
        title: String(json.title || "").trim(),
        author: String(json.author_name || "take U forward").trim(),
        thumbnailUrl: String(json.thumbnail_url || fallback.thumbnailUrl).trim(),
        fetched: true
      };
    }
  } catch {
    // Fall back gracefully to dataset URL & derived thumbnail
  }
  return fallback;
}

function extractYouTubeStartSeconds(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return 0;
  try {
    const u = new URL(rawUrl.trim());
    const t = u.searchParams.get("t") || u.searchParams.get("start") || "";
    if (!t) return 0;
    if (/^\d+$/.test(t)) return Number(t);
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(t);
    if (!m) return 0;
    return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
  } catch {
    return 0;
  }
}

function formatIntroTakeawayHtml(articleHtml) {
  const html = String(articleHtml || "").trim();
  if (!html) return "";
  // Wrap an explicit Introduction / Overview section into a subtle Key Takeaway callout without altering text.
  const introRe = /(<h2\b[^>]*>\s*(?:Introduction|Intro|Overview|Summary|Key Takeaway)\s*<\/h2>\s*(?:<p\b[^>]*>[\s\S]*?<\/p>\s*)+)/i;
  if (introRe.test(html)) {
    return html.replace(
      introRe,
      '<div class="tuf-takeaway-card"><div class="tuf-theory-kicker">KEY TAKEAWAY</div>$1</div>'
    );
  }
  return html;
}
function buildTheorySummaryHtml(problem, tutorialInfo = null, hasBlogBody = false) {
  const blocks = [];
  if (problem.youtubeUrl) {
    const videoId = (tutorialInfo && tutorialInfo.videoId) || extractYouTubeVideoId(problem.youtubeUrl);
    const startSec = extractYouTubeStartSeconds(problem.youtubeUrl);
    const yt = tutorialInfo || {
      videoId,
      url: problem.youtubeUrl,
      title: "",
      author: "take U forward",
      thumbnailUrl: ""
    };
    const videoTitle = yt.title || problem.title || "Video Tutorial";
    const meta = [yt.author || "take U forward", problem.duration ? `~${String(problem.duration).replace(/^~/, "")}` : ""].filter(Boolean).join(" · ");
    const embedSrc = videoId
      ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0${startSec > 0 ? `&start=${startSec}` : ""}`
      : "";
    const playerHtml = embedSrc
      ? `<div class="tuf-video-wrap"><iframe src="${escapeHtml(embedSrc)}" title="${escapeHtml(videoTitle)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`
      : "";
    blocks.push(
      `<div class="tuf-tutorial-card">${playerHtml}<div class="tuf-tutorial-meta"><div class="tuf-theory-kicker">TUTORIAL VIDEO</div><div class="tuf-tutorial-title">${escapeHtml(videoTitle)}</div><div class="muted">${escapeHtml(meta)}</div><div class="tuf-theory-links"><a href="${escapeHtml(problem.youtubeUrl)}">Watch on YouTube \u2197</a></div></div></div>`
    );
  }
  if (!hasBlogBody) {
    const sourceLinks = [];
    if (problem.blogUrl) sourceLinks.push(`<a href="${escapeHtml(problem.blogUrl)}">Read Editorial / Blog \u2197</a>`);
    if (problem.tufUrl && problem.tufUrl !== problem.blogUrl) {
      sourceLinks.push(`<a href="${escapeHtml(problem.tufUrl)}">Open TUF Lesson \u2197</a>`);
    }
    const topicSummary = problem.topic
      ? `Conceptual lesson in ${problem.topic}${problem.duration ? ` (~${String(problem.duration).replace(/^~/, "")})` : ""}.`
      : "Conceptual takeUforward lesson.";
    const note = `<p class="muted">${escapeHtml(topicSummary)} ${escapeHtml(
      problem.blogUrl
        ? "Could not load the full article body offline; use Read Editorial / Blog above or open in browser."
        : "Open TUF or Watch Video above to view the complete lesson."
    )}</p>`;
    const linksHtml = sourceLinks.length ? `<div class="tuf-theory-links">${sourceLinks.join(" · ")}</div>` : "";
    blocks.push(`<div class="tuf-takeaway-card"><div class="tuf-theory-kicker">KEY TAKEAWAY</div>${note}${linksHtml}</div>`);
  }
  return blocks.join("\n");
}

async function fetchTufTheoryDetails(problem) {
  const blogCandidates = [problem.blogUrl, problem.tufUrl, problem.url].filter(
    (u, idx, arr) => u && arr.indexOf(u) === idx
  );
  const blogPromise = (async () => {
    for (const candidate of blogCandidates) {
      if (!/takeuforward\.org/i.test(candidate)) continue;
      try {
        return await fetchTufBlogProblem(candidate);
      } catch {
        // try next URL
      }
    }
    return null;
  })();
  const ytPromise = problem.youtubeUrl ? fetchYouTubeTutorialInfo(problem.youtubeUrl) : Promise.resolve(null);
  const [blog, tutorialInfo] = await Promise.all([blogPromise, ytPromise]);

  if (!blog && (!tutorialInfo || !tutorialInfo.fetched)) {
    return null;
  }

  const headerHtml = buildTheorySummaryHtml(problem, tutorialInfo, Boolean(blog));
  const bodyHtml = blog ? formatIntroTakeawayHtml(blog.statementHtml) : "";
  const combinedHtml = [headerHtml, bodyHtml].filter(Boolean).join("\n");
  const textParts = [];
  if (tutorialInfo && (tutorialInfo.title || problem.youtubeUrl)) {
    textParts.push(`Tutorial: ${tutorialInfo.title || problem.title} (${problem.youtubeUrl})`);
  }
  if (problem.blogUrl) textParts.push(`Blog: ${problem.blogUrl}`);
  if (blog && blog.statementText) textParts.push(blog.statementText);

  return {
    platform: "takeuforward",
    slug: (blog && blog.slug) || parseUrlInfo(problem.tufUrl || problem.blogUrl || "").slug || "",
    statementHtml: combinedHtml,
    statementText: textParts.join("\n\n"),
    samples: [],
    snippets: {},
    initialCode: null,
    theoryVersion: TUF_THEORY_VERSION
  };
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

  const theoryHtml =
    problem.itemType === "theory" ? buildTheorySummaryHtml(problem, null, false) : "";
  const kindNote =
    problem.itemType === "theory"
      ? "This item is a takeUforward theory/article lesson."
      : problem.itemType === "contest"
        ? "This item is a takeUforward timed contest module."
        : "Practice this problem locally in your editor and use the platform links above to view examples or submit online.";

  const fallbackMetaHtml = metaRows.length ? `<ul>${metaRows.join("")}</ul>` : "";
  const statementHtml = theoryHtml
    ? `${theoryHtml}${fallbackMetaHtml}`
    : `<p><strong>${escapeHtml(problem.title)}</strong></p>${fallbackMetaHtml}<p>${escapeHtml(kindNote)}</p>`;

  return {
    id: problem.id,
    title: problem.title,
    difficulty: problem.difficulty || "Medium",
    url: targetUrl,
    platform,
    slug,
    statementHtml,
    statementText: `${problem.title}\n${problem.blogUrl ? `Blog: ${problem.blogUrl}\n` : ""}${problem.youtubeUrl ? `Tutorial: ${problem.youtubeUrl}\n` : ""}URL: ${targetUrl}`,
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

  const targetUrl =
    effectiveProblem.leetcodeUrl ||
    effectiveProblem.gfgUrl ||
    effectiveProblem.csesUrl ||
    effectiveProblem.codeforcesUrl ||
    effectiveProblem.url ||
    "";
  const { platform, slug } = parseUrlInfo(targetUrl);

  // What to show when the site cannot be reached: the cached statement, never an empty one.
  let outdated = null;
  // A cached statement that only lacks metaData is complete enough: a slow network must not hold it up.
  let timeout;
  if (cacheStore) {
    const cached = await cacheStore.getProblem(effectiveProblem.id);
    if (cached && !cached.isFallback) {
      const targetSlug = parseUrlInfo(effectiveProblem.leetcodeUrl || "").slug;
      // A problem that got a GfG link later (cross links) may still have its older statement cached.
      const otherThanGfgTarget = platform === "gfg" && Boolean(slug) && (cached.platform !== "gfg" || cached.slug !== slug);
      // A premium LeetCode link has no statement to read: such a problem is served from its GfG link (see below).
      const gfgSlugOfProblem = parseUrlInfo(effectiveProblem.gfgUrl || "").slug;
      const servedFromGfg =
        platform === "leetcode" && cached.insteadOfLeetCode === true && cached.platform === "gfg" && cached.slug === gfgSlugOfProblem;
      if (servedFromGfg) {
        if (!forceRefresh && !isOutdatedGfgDetail(cached)) return cached;
        outdated = cached;
      }
      const current = (!targetSlug || cached.slug === targetSlug) && !otherThanGfgTarget;
      const outdatedTheory = effectiveProblem.itemType === "theory" && cached.theoryVersion !== TUF_THEORY_VERSION;
      if (current && !forceRefresh) {
        if (platform === "leetcode" && isOutdatedLeetCodeDetail(cached)) timeout = 4000;
        else if (!isOutdatedGfgDetail(cached) && !outdatedTheory) return cached;
      }
      if (current || otherThanGfgTarget) outdated = cached;
    }
  }
  let fetched = null;

  try {
    if (effectiveProblem.itemType === "theory" && !effectiveProblem.leetcodeUrl && !effectiveProblem.gfgUrl) {
      fetched = await fetchTufTheoryDetails(effectiveProblem);
    } else if (platform === "leetcode" && slug) {
      fetched = await fetchLeetCodeProblem(slug, timeout);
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

  // LeetCode answers for a premium problem, but without a statement, examples or code.
  let insteadOfLeetCode = false;
  if (fetched && fetched.platform === "leetcode" && !String(fetched.statementHtml || "").trim() && effectiveProblem.gfgUrl) {
    try {
      const gfgInfo = parseUrlInfo(effectiveProblem.gfgUrl);
      const fromGfg = gfgInfo.slug ? await fetchGfgProblem(gfgInfo.slug) : null;
      if (fromGfg) {
        fetched = fromGfg;
        insteadOfLeetCode = true;
      }
    } catch {
      // GfG could not be read either: what LeetCode gave is still shown
    }
  }

  if (!fetched && !outdated && effectiveProblem.gfgUrl && platform !== "gfg") {
    try {
      const gfgInfo = parseUrlInfo(effectiveProblem.gfgUrl);
      if (gfgInfo.slug) {
        fetched = await fetchGfgProblem(gfgInfo.slug);
      }
    } catch {
      fetched = null;
    }
  }

  if (!fetched && outdated) return outdated;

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
        ...(fetched.platform === "gfg"
          ? {
              inputFormat: fetched.inputFormat,
              multipleTestcase: fetched.multipleTestcase,
              defaultCase: fetched.defaultCase,
              languages: fetched.languages,
              detailVersion: fetched.detailVersion
            }
          : {}),
        ...(fetched.platform === "leetcode" ? { metaData: fetched.metaData } : {}),
        ...(fetched.theoryVersion ? { theoryVersion: fetched.theoryVersion } : {}),
        ...(insteadOfLeetCode ? { insteadOfLeetCode: true } : {}),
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
  fetchGfgProblem,
  searchLeetCodeCandidates,
  searchGfgCandidates,
  searchCodeforcesCandidates,
  stripHtmlToText
};
