"use strict";
/** out/gfg/gfgApi.js and the GfG part of out/problemFetcher.js: API answer -> detail -> cache. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { out, net, serve, rowOf, detailOf, example, PROBLEMS, SEPARATOR } = require("./support");
const { test, tempDir } = require("../support/harness");
const api = out("gfg/gfgApi.js");
const { fetchProblemDetails } = out("problemFetcher.js");
const { CacheStore } = out("stores.js");

const clone = (value) => JSON.parse(JSON.stringify(value));

test("detail: the shape every platform has, plus the GfG fields", async () => {
  const detail = await detailOf(PROBLEMS.countBelow);
  assert.strictEqual(detail.platform, "gfg");
  assert.strictEqual(detail.slug, "count-below-limit-9002");
  assert.strictEqual(detail.title, "Count Below Limit");
  assert.strictEqual(detail.difficulty, "Medium");
  assert.deepStrictEqual(detail.topicTags, ["Arrays", "Searching"]);
  assert.match(detail.statementHtml, /<p>Count the elements/);
  assert.match(detail.statementText, /^Count the elements/);
  assert.strictEqual(detail.isFallback, false);
  assert.strictEqual(detail.multipleTestcase, true);
  assert.strictEqual(detail.detailVersion, api.API_DETAIL_VERSION);
  assert.strictEqual((await detailOf(PROBLEMS.singleRun)).multipleTestcase, false);
});

test("languages in the site's order; starter and driver for each, under local ids", async () => {
  const detail = await detailOf(PROBLEMS.scaledSum);
  const source = PROBLEMS.scaledSum.results.extra.initial_user_func;
  assert.deepStrictEqual(detail.languages.map((l) => l.id), ["c", "cpp", "java", "python", "csharp", "javascript"]);
  assert.strictEqual(detail.languages[3].label, "Python3");
  for (const { id } of detail.languages) {
    const site = source[id === "python" ? "python3" : id];
    assert.strictEqual(detail.snippets[id], site.user_code, id);
    assert.strictEqual(detail.initialCode[id], site.initial_code, id);
  }
});

test("samples: judge stdin for one test case, the statement's text, the arguments", async () => {
  assert.deepStrictEqual((await detailOf(PROBLEMS.scaledSum)).samples, [
    { input: "3\n4", output: "15", display: "a = 3, b = 4", args: ["3", "4"] },
    { input: "2\n-5", output: "-8", display: "a = 2, b = -5", args: ["2", "-5"] }
  ]);
  const { samples, inputFormat } = await detailOf(PROBLEMS.countBelow);
  assert.deepStrictEqual(inputFormat, { labels: ["limit", "arr[]"], names: ["limit", "arr"], datatypes: ["INTEGER", "INTEGER_ARRAY"] });
  assert.deepStrictEqual(samples.map((s) => s.input), ["5\n1 9 3", "2\n7 8"], "mapped by name, not by position");
  assert.strictEqual((await detailOf(PROBLEMS.swapCase)).samples[0].input, "Ab, c = d");
  assert.strictEqual((await detailOf(PROBLEMS.rowTotals)).samples[0].input, "[[1, 2, 3], [4, 5, 6]]");
});

test("an example that does not show every argument is refused, not guessed", async () => {
  assert.deepStrictEqual((await detailOf(PROBLEMS.hiddenArgument)).samples, [{ input: "", output: "5", display: "n = 3, arr[] = [4, 5, 6]" }]);
});

test("rowStyles: a judge that reads a matrix as plain rows gets plain rows", async () => {
  for (const [judge, style, expected] of [["1 2\n3 4", "rows", "5 6\n7 8"], ["12\n34", "rows-joined", "56\n78"]]) {
    const fixture = clone(PROBLEMS.rowTotals);
    fixture.results.test_cases = judge;
    fixture.results.problem_question = example("mat[][] = [[5, 6], [7, 8]]", "[11, 15]");
    const detail = await detailOf(fixture);
    assert.deepStrictEqual(detail.inputFormat.rowStyles, [style]);
    assert.strictEqual(detail.samples[0].input, expected);
  }
});

test("the judge's default case; its display form converts to the judge's own stdin", async () => {
  for (const fixture of Object.values(PROBLEMS)) {
    const { defaultCase, inputFormat } = await detailOf(fixture);
    assert.strictEqual(defaultCase.stdin, fixture.results.test_cases.split(SEPARATOR).join("\n"));
    assert.strictEqual(api.argsToStdin(defaultCase.args, inputFormat), defaultCase.stdin, fixture.results.slug);
  }
});

test("parseExamples: only <pre> blocks, several per block, entities decoded", () => {
  const html = "<p>The Input: is here. Output: too.</p><pre>Input: s = &quot;a &lt; b&quot;\nOutput: 1\nInput: s = 2\nOutput: 2\nExplanation: why</pre>";
  assert.deepStrictEqual(api.parseExamples(html).map((e) => [e.input, e.output, e.explanation]), [['s = "a < b"', "1", undefined], ["s = 2", "2", "why"]]);
  assert.deepStrictEqual(api.parseExamples(undefined), []);
});

test("valueToStdin per datatype", () => {
  const rows = [
    ["[1, 2, 3]", "INTEGER_ARRAY", "1 2 3"],
    ["[]", "INTEGER_ARRAY", ""],
    ["{1, 2}", "INTEGER_ARRAY", "1 2"],
    ['["ab", "cd"]', "STRING_ARRAY", "ab cd"],
    ["1 -> 2 -> 3", "LINKED_LIST", "1 2 3"],
    ['"hi there"', "STRING", "hi there"],
    ["ab\r\ncd", "STRING_2D_ARRAY", "ab\ncd"]
  ];
  for (const [value, type, expected] of rows) assert.strictEqual(api.valueToStdin(value, type), expected, `${type} ${value}`);
});

// ---------------------------------------------------------------------------
// The cache
// ---------------------------------------------------------------------------

const row = rowOf(PROBLEMS.scaledSum);
const OLD_GFG = {
  id: row.id, title: "Old title", platform: "gfg", slug: "scaled-sum-9001", statementHtml: "<p>old</p>",
  samples: [], snippets: {}, initialCode: null, isFallback: false, cachedAt: 1
};

function storeWith(problems) {
  const dir = tempDir("store");
  fs.writeFileSync(path.join(dir, "tuf-striver-cache.json"), JSON.stringify({ problems, customMatches: {} }));
  return new CacheStore(dir);
}

test("an old cached GfG detail is fetched again, once", async () => {
  serve();
  const store = storeWith({ [row.id]: OLD_GFG });
  const fresh = await fetchProblemDetails(row, store);
  assert.strictEqual(fresh.title, "Scaled Sum");
  assert.ok(fresh.initialCode.cpp);
  assert.deepStrictEqual(net.requests, ["https://practiceapi.geeksforgeeks.org/api/vr/problems/scaled-sum-9001/"]);
  const again = await fetchProblemDetails(row, new CacheStore(path.dirname(store.filePath)));
  assert.strictEqual(net.requests.length, 1, "the new one is used from disk");
  assert.deepStrictEqual(again.inputFormat, fresh.inputFormat);
  assert.strictEqual(again.detailVersion, api.API_DETAIL_VERSION);
});

test("an old cached GfG detail survives a failed fetch and is still upgraded later", async () => {
  const store = storeWith({ [row.id]: OLD_GFG });
  for (const failure of [undefined, 503, {}]) {
    net.reply = () => failure;
    assert.deepStrictEqual(await fetchProblemDetails(row, store), OLD_GFG);
    assert.deepStrictEqual(await store.getProblem(row.id), OLD_GFG);
  }
  serve();
  assert.strictEqual((await fetchProblemDetails(row, store)).title, "Scaled Sum");
});

test("cached details of other platforms are used as they are", async () => {
  serve();
  const other = {
    lc: { id: "lc", platform: "leetcode", slug: "a-b", samples: [], metaData: null, isFallback: false },
    cf: { id: "cf", platform: "codeforces", slug: "4-A", samples: [], isFallback: false },
    cses: { id: "cses", platform: "cses", slug: "1068", samples: [], isFallback: false },
    blog: { id: "blog", platform: "takeuforward", slug: "", samples: [], isFallback: false }
  };
  const store = storeWith(other);
  const urls = { lc: { leetcodeUrl: "https://leetcode.com/problems/a-b/" }, cf: { codeforcesUrl: "https://codeforces.com/problemset/problem/4/A" }, cses: { csesUrl: "https://cses.fi/problemset/task/1068" }, blog: { blogUrl: "https://takeuforward.org/x" } };
  for (const id of Object.keys(other)) assert.deepStrictEqual(await fetchProblemDetails({ id, title: id, ...urls[id] }, store), other[id]);
  assert.deepStrictEqual(net.requests, []);
});

test("Refresh Statement without network keeps showing the cached statement", async () => {
  serve();
  const store = storeWith({});
  const good = await fetchProblemDetails(row, store);
  net.reply = () => undefined;
  const refreshed = await fetchProblemDetails(row, store, true);
  assert.strictEqual(refreshed.isFallback, false);
  assert.deepStrictEqual(refreshed.inputFormat, good.inputFormat);
});

test("a statement cached from the TUF article is replaced once the problem has a GfG link", async () => {
  const article = { id: row.id, platform: "takeuforward", slug: "", title: "From the article", samples: [], snippets: {}, isFallback: false };
  const store = storeWith({ [row.id]: article });
  const linked = { ...row, blogUrl: "https://takeuforward.org/x" };
  net.reply = () => undefined;
  assert.deepStrictEqual(await fetchProblemDetails(linked, store), article, "offline: the article is still better than nothing");
  serve();
  const fresh = await fetchProblemDetails(linked, store);
  assert.deepStrictEqual([fresh.platform, fresh.title], ["gfg", "Scaled Sum"]);
  assert.strictEqual((await store.getProblem(row.id)).platform, "gfg");
});

test("nothing cached and no network: the fallback page, which is not cached", async () => {
  net.reply = () => undefined;
  const store = storeWith({});
  assert.strictEqual((await fetchProblemDetails(row, store)).isFallback, true);
  assert.strictEqual(await store.getProblem(row.id), null);
});

test("a premium LeetCode link has no statement: the problem is read from its GfG link, and cached that way", async () => {
  serve();
  const serveAll = net.reply;
  const premium = { data: { question: { questionId: "277", questionFrontendId: "277", title: "Find the Celebrity", titleSlug: "find-the-celebrity", difficulty: "Medium", content: null, exampleTestcaseList: [], topicTags: [], codeSnippets: null } } };
  net.reply = (url, body) => (url === "https://leetcode.com/graphql" ? premium : serveAll(url, body));
  const both = { ...row, leetcodeUrl: "https://leetcode.com/problems/find-the-celebrity/" };
  const store = storeWith({});
  const detail = await fetchProblemDetails(both, store);
  assert.deepStrictEqual([detail.platform, detail.slug, detail.title], ["gfg", "scaled-sum-9001", "Scaled Sum"]);
  assert.ok(detail.samples.length && detail.initialCode.cpp, "examples and starter code come with it");
  assert.strictEqual(net.requests.length, 2);
  assert.strictEqual((await fetchProblemDetails(both, new CacheStore(path.dirname(store.filePath)))).title, "Scaled Sum");
  assert.strictEqual(net.requests.length, 2, "the second open reads the cache");
  net.reply = () => undefined;
  assert.strictEqual((await fetchProblemDetails(both, store, true)).title, "Scaled Sum", "a refresh without network keeps it");
  // Without a GfG link there is nothing better to show than what LeetCode gave.
  net.reply = () => premium;
  assert.strictEqual((await fetchProblemDetails({ id: "only-lc", title: "X", leetcodeUrl: both.leetcodeUrl }, null)).platform, "leetcode");
});

test("LeetCode details carry none of the GfG fields", async () => {
  serve();
  const detail = await fetchProblemDetails({ id: "x", title: "X", leetcodeUrl: "https://leetcode.com/problems/x-y/" }, null);
  assert.strictEqual(detail.platform, "leetcode");
  assert.deepStrictEqual(detail.samples, [{ input: "1 2", output: "[1,2]" }]);
  for (const key of ["inputFormat", "multipleTestcase", "defaultCase", "languages", "detailVersion"]) assert.ok(!(key in detail), key);
});

test("LeetCode details carry the parsed metaData; Two Sum's outputs inside <code> are read", async () => {
  serve();
  const detail = await fetchProblemDetails({ id: "x", title: "X", leetcodeUrl: "https://leetcode.com/problems/two-sum/" }, null);
  assert.strictEqual(detail.metaData.name, "twoSum");
  assert.deepStrictEqual(detail.metaData.params.map((p) => p.name), ["nums", "target"]);
  assert.deepStrictEqual(detail.samples[0], { input: "[2,7,11,15]\n9", output: "[0,1]" });
});

test("LeetCode details cached without metaData are upgraded once, and used as they are while offline", async () => {
  const lcRow = { id: "ts", title: "Two Sum", leetcodeUrl: "https://leetcode.com/problems/two-sum/", gfgUrl: row.gfgUrl };
  const old = { id: "ts", title: "Old", platform: "leetcode", slug: "two-sum", samples: [], snippets: {}, isFallback: false };
  const store = storeWith({ ts: old });
  serve();
  const answer = net.reply;
  for (const failure of [undefined, 503]) {
    net.reply = (url, body) => (url.includes("leetcode") ? failure : answer(url, body));
    assert.deepStrictEqual(await fetchProblemDetails(lcRow, store), old, "not replaced by the GfG statement either");
  }
  serve();
  assert.strictEqual((await fetchProblemDetails(lcRow, store)).metaData.name, "twoSum");
  await fetchProblemDetails(lcRow, store);
  assert.strictEqual(net.requests.length, 1, "then the cache is used");
  await fetchProblemDetails({ id: "none", title: "N", leetcodeUrl: "https://leetcode.com/problems/no-meta/" }, store);
  net.requests.length = 0;
  assert.strictEqual((await fetchProblemDetails({ id: "none", title: "N", leetcodeUrl: "https://leetcode.com/problems/no-meta/" }, store)).metaData, null);
  assert.deepStrictEqual(net.requests, [], "a problem without metaData is not asked for again");
});

test("theory items use blog article segments and tutorial info (online and fallback)", async () => {
  const theoryRow = {
    id: "breaking-the-myth",
    title: "Breaking The Myth",
    difficulty: "Easy",
    itemType: "theory",
    duration: "8 min",
    tufUrl: "https://takeuforward.org/learning/dsa/breaking-the-myth",
    url: "https://takeuforward.org/learning/dsa/breaking-the-myth",
    blogUrl: "https://takeuforward.org/blogs/data-structure-and-algorithm/breaking-the-myth",
    youtubeUrl: "https://www.youtube.com/watch?v=1ie4NCszbKQ"
  };

  // Offline fallback still surfaces Tutorial & Blog links from the dataset
  net.reply = () => undefined;
  const offline = await fetchProblemDetails(theoryRow, storeWith({}));
  assert.strictEqual(offline.isFallback, true);
  assert.match(offline.statementHtml, /Watch on YouTube/);
  assert.match(offline.statementHtml, /Read Editorial \/ Blog/);
  assert.match(offline.statementHtml, /Open TUF Lesson/);

  // Online fetch extracts data-article-segment body (stripping SVGs/TOC) + YouTube oEmbed title
  const store = storeWith({});
  net.reply = (url) => {
    if (url.includes("youtube.com/oembed")) {
      return { title: "Programming Language doesn't matter", author_name: "take U forward", thumbnail_url: "https://i.ytimg.com/vi/1ie4NCszbKQ/hqdefault.jpg" };
    }
    if (url.includes("takeuforward.org/blogs/")) {
      return '<article><div class="toc"><svg></svg></div><div data-article-segment="html-0"><h2>Intro</h2><p>Core DSA reasoning transfers across languages cleanly.</p></div></article>';
    }
    return 404;
  };
  const live = await fetchProblemDetails(theoryRow, store);
  assert.strictEqual(live.isFallback, false);
  assert.strictEqual(live.theoryVersion, 4);
  assert.match(live.statementHtml, /tuf-takeaway-card/);
  assert.match(live.statementHtml, /KEY TAKEAWAY/);
  assert.match(live.statementHtml, /https:\/\/www\.youtube-nocookie\.com\/embed\/1ie4NCszbKQ/);
  assert.match(live.statementHtml, /Programming Language doesn&#39;t matter|Programming Language doesn't matter/);
  assert.match(live.statementHtml, /Core DSA reasoning transfers across languages cleanly/);
  assert.doesNotMatch(live.statementHtml, /<svg/i);
  net.requests.length = 0;
  await fetchProblemDetails(theoryRow, store);
  assert.deepStrictEqual(net.requests, [], "theory v4 cache is reused without re-fetching");
});
