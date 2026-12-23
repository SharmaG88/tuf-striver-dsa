"use strict";
/** searchGfgCandidates: the bundled catalogue, its ranking and the shape of a result. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { out, net } = require("./support");
const { ROOT, test } = require("../support/harness");

const FILE = path.join(ROOT, "data/gfgCatalog.json");
const catalog = JSON.parse(fs.readFileSync(FILE, "utf8"));

/** A copy of the fetcher that reads `rows` instead of the bundled file. */
function searchIn(rows) {
  const id = require.resolve(path.join(ROOT, "out/problemFetcher.js"));
  delete require.cache[id];
  const { searchGfgCandidates } = require(id);
  delete require.cache[id];
  let reads = 0;
  const search = async (...args) => {
    const { readFileSync } = fs;
    fs.readFileSync = (file, ...rest) => {
      if (path.basename(String(file)) !== "gfgCatalog.json") return readFileSync(file, ...rest);
      reads += 1;
      return JSON.stringify(rows);
    };
    try {
      return await searchGfgCandidates(...args);
    } finally {
      fs.readFileSync = readFileSync;
    }
  };
  return { search, slugs: async (...args) => (await search(...args)).map((r) => r.slug), reads: () => reads };
}

const ROWS = [
  ["a-tagged", "Unrelated Title", "Easy", "1%", ["Red Kites"]],
  ["b-red-only", "Red Things", "Easy", "1%", []],
  ["c-longer", "Flying Two Red Kites Home", "Hard", "2%", ["Wind"]],
  ["d-scattered", "Red Balloons, Two Kites", "Hard", "2%", []],
  ["e-exact-12", "Two Red-Kites", "Medium", "50.5%", ["Wind", "Air"]],
  ["f-two-red-kites77", "Renamed Later", "Easy", "3%", []],
  ["g-none", "Something Else", "Easy", "3%", []]
];

test("ranking: exact title, all words in the title, then shared words in slug or tags", async () => {
  const { slugs } = searchIn(ROWS);
  assert.deepStrictEqual(await slugs("two red kites"), ["e-exact-12", "c-longer", "d-scattered", "f-two-red-kites77", "a-tagged", "b-red-only"]);
  assert.strictEqual((await slugs("  TWO  red_kites! "))[0], "e-exact-12", "case, spaces and punctuation do not matter");
});

test("filler words, plural forms and single letters", async () => {
  const { slugs } = searchIn([["a", "N-Crow Puzzle", "Easy", "", []], ["b", "Number of Cats", "Easy", "", []], ["c", "The Dog in a House", "Easy", "", []]]);
  assert.deepStrictEqual(await slugs("N Crows"), ["a"], "'n' does not match 'number'");
  assert.deepStrictEqual(await slugs("the zebra in a zoo"), [], "'the', 'in' and 'a' alone are no match");
});

test("the shape of a result, and the limit", async () => {
  const { search, reads } = searchIn(ROWS);
  assert.deepStrictEqual(await search("two red kites", 1), [
    { slug: "e-exact-12", title: "Two Red-Kites", difficulty: "Medium", accuracy: "50.5%", url: "https://www.geeksforgeeks.org/problems/e-exact-12/1", topicTags: ["Wind", "Air"] }
  ]);
  assert.strictEqual((await search("red", 3)).length, 3);
  assert.strictEqual(reads(), 1, "the file is read once");
});

test("an empty keyword finds nothing and does not read the file", async () => {
  const { search, reads } = searchIn(ROWS);
  for (const keyword of ["", "   ", undefined, null, "!?"]) assert.deepStrictEqual(await search(keyword), []);
  assert.strictEqual(reads(), 0);
});

test("the bundled catalogue: compact, sorted by slug, unique, complete rows", () => {
  assert.ok(fs.statSync(FILE).size < 400 * 1024);
  assert.ok(catalog.length > 2900);
  const slugs = catalog.map(([slug]) => slug);
  assert.deepStrictEqual(slugs, [...new Set(slugs)].sort());
  for (const [slug, title, difficulty, accuracy, tags] of catalog) {
    assert.ok(slug && title && ["School", "Basic", "Easy", "Medium", "Hard"].includes(difficulty) && typeof accuracy === "string" && Array.isArray(tags), slug);
  }
});

test("the bundled catalogue finds a problem by its own title, without the network", async () => {
  const { searchGfgCandidates } = out("problemFetcher.js");
  for (const [, title] of catalog.filter((_, i) => i % 400 === 0)) {
    assert.strictEqual((await searchGfgCandidates(title))[0].title.toLowerCase(), title.toLowerCase());
  }
  assert.strictEqual((await searchGfgCandidates("array")).length, 15);
  assert.deepStrictEqual(net.requests, []);
});
