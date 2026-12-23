"use strict";
/** out/problemTreeProvider.js and the progress store: cross links and favourites. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { out, sheetFolder } = require("./support");
const { ROOT, test, tempDir } = require("../support/harness");
const { ProblemTreeProvider, primaryView } = out("problemTreeProvider.js");
const { ProgressStore } = out("stores.js");

const LC = (slug) => `https://leetcode.com/problems/${slug}/`;
const GFG = (slug) => `https://www.geeksforgeeks.org/problems/${slug}/1`;
const treeFor = (rows, links) => new ProblemTreeProvider(sheetFolder(rows, links), null);

test("cross links fill in missing platforms and never replace a sheet link", () => {
  const tree = treeFor(
    [{ id: "a", title: "A", leetcodeUrl: LC("own") }, { id: "b", title: "B", gfgUrl: GFG("own") }, { id: "c", title: "C", tufUrl: "https://takeuforward.org/c" }],
    { a: { leetcodeUrl: LC("other"), gfgUrl: GFG("a-gfg") }, b: { leetcodeUrl: LC("b-lc"), leetcodeId: "7", gfgUrl: GFG("other") }, c: { gfgUrl: GFG("c-gfg") } }
  );
  const [a, b, c] = tree.getAllProblems();
  assert.deepStrictEqual([a.leetcodeUrl, a.gfgUrl, a.gfgSlug], [LC("own"), GFG("a-gfg"), "a-gfg"]);
  assert.deepStrictEqual([b.leetcodeUrl, b.leetcodeId, b.gfgUrl], [LC("b-lc"), "7", GFG("own")]);
  assert.strictEqual(c.gfgUrl, GFG("c-gfg"));
  // The statement keeps coming from the site the problem had before.
  assert.deepStrictEqual([primaryView(a).leetcodeUrl, primaryView(a).gfgUrl], [LC("own"), ""]);
  assert.deepStrictEqual([primaryView(b).leetcodeUrl, primaryView(b).gfgUrl], ["", GFG("own")]);
  assert.strictEqual(primaryView(c).gfgUrl, GFG("c-gfg"), "a cross link is better than none");
});

test("a custom match wins over a cross link and becomes a link of its own", () => {
  const tree = treeFor([{ id: "b", title: "B", gfgUrl: GFG("own") }], { b: { leetcodeUrl: LC("cross"), leetcodeId: "7", leetcodeQuestionId: "8" } });
  tree.applyCustomMatch("b", { leetcodeUrl: LC("mine") });
  const [b] = tree.getAllProblems();
  assert.deepStrictEqual([b.leetcodeUrl, b.leetcodeId, b.leetcodeQuestionId], [LC("mine"), "", ""]);
  assert.strictEqual(primaryView(b).leetcodeUrl, LC("mine"));
});

test("missing or broken crossLinks.json means no extra links", () => {
  const dir = sheetFolder([{ id: "a", title: "A" }]);
  assert.strictEqual(new ProblemTreeProvider(dir, null).getAllProblems()[0].gfgUrl, "");
  for (const text of ["{oops", "[]", "null"]) {
    fs.writeFileSync(path.join(dir, "data/crossLinks.json"), text);
    assert.strictEqual(new ProblemTreeProvider(dir, null).getAllProblems()[0].gfgUrl, "");
  }
});

test("bundled data: every cross link is used, and no problem that had a link changes its primary site", () => {
  const bare = tempDir("no-cross-links");
  fs.cpSync(path.join(ROOT, "data"), path.join(bare, "data"), { recursive: true });
  fs.rmSync(path.join(bare, "data/crossLinks.json"));
  const before = new ProblemTreeProvider(bare, null).getAllProblems();
  const after = new ProblemTreeProvider(ROOT, null).getAllProblems();
  const links = JSON.parse(fs.readFileSync(path.join(ROOT, "data/crossLinks.json"), "utf8"));
  const target = (q) => q.leetcodeUrl || q.gfgUrl || q.csesUrl || q.codeforcesUrl;
  assert.strictEqual(after.length, before.length);
  after.forEach((q, i) => {
    for (const key of ["leetcodeUrl", "gfgUrl"]) {
      assert.strictEqual(q[key], before[i][key] || (links[q.id] && links[q.id][key]) || "", `${q.id} ${key}`);
    }
    if (target(before[i])) assert.strictEqual(target(primaryView(q)), target(before[i]), q.id);
  });
  assert.deepStrictEqual(Object.keys(links).filter((id) => !after.some((q) => q.id === id)), []);
});

// ---------------------------------------------------------------------------
// Favourites
// ---------------------------------------------------------------------------

const rows = [{ id: "a", title: "A", difficulty: "Easy" }, { id: "b", title: "B", difficulty: "Hard" }];

test("favourites are stored next to the statuses, also in a file from before they existed", async () => {
  const dir = tempDir("progress");
  fs.writeFileSync(path.join(dir, "tuf-striver-progress.json"), JSON.stringify({ statuses: { b: "solved" } }));
  const store = new ProgressStore(dir);
  assert.deepStrictEqual(await store.getAllFavorites(), {});
  await store.setFavorite({ id: "a", title: "A", sheetType: "a2z", stepNumber: 1 }, true);
  const reloaded = new ProgressStore(dir);
  assert.strictEqual(await reloaded.isFavorite("a"), true);
  assert.strictEqual(await reloaded.getStatus("b"), "solved");
  await reloaded.setFavorite({ id: "a" }, false);
  assert.strictEqual(await new ProgressStore(dir).isFavorite("a"), false);
});

test("the tree lists favourites in the order they were starred and marks the row in its sheet", async () => {
  const store = new ProgressStore(tempDir("progress"));
  const tree = new ProblemTreeProvider(sheetFolder(rows), store);
  let [favourites] = await tree.getChildren();
  assert.strictEqual((await tree.getChildren(favourites))[0].contextValue, "message");
  const [a, b] = tree.getAllProblems();
  await store.setFavorite(b, true);
  await new Promise((resolve) => setTimeout(resolve, 5));
  await store.setFavorite(a, true);
  [favourites] = await tree.getChildren();
  assert.strictEqual(favourites.description, "2");
  const items = await tree.getChildren(favourites);
  assert.deepStrictEqual(items.map((item) => item.problem), [b, a]);
  assert.strictEqual(items[0].command.command, "tufStriver.openProblem");
  const inSheet = tree.makeProblemNode(a, 1);
  assert.strictEqual(inSheet.contextValue, "problem-unsolved-favorite");
  assert.match(inSheet.description, /^★ /);
  await store.setFavorite(a, false);
  await tree.reloadStatuses();
  assert.strictEqual(tree.makeProblemNode(a, 1).contextValue, "problem-unsolved");
  // The menus tell the four kinds of row apart by these names.
  const when = (command, group) =>
    new RegExp(require(path.join(ROOT, "package.json")).contributes.menus["view/item/context"].find((m) => m.command === command && m.group.startsWith(group)).when.match(/viewItem =~ \/(.+)\/$/)[1]);
  const kinds = ["problem-unsolved", "problem-solved", "problem-unsolved-favorite", "problem-solved-favorite"];
  const shownOn = (command) => kinds.filter((row) => when(command, "inline").test(row));
  assert.deepStrictEqual(shownOn("tufStriver.markSolved"), ["problem-unsolved", "problem-unsolved-favorite"]);
  assert.deepStrictEqual(shownOn("tufStriver.markUnsolved"), ["problem-solved", "problem-solved-favorite"]);
  assert.deepStrictEqual(shownOn("tufStriver.addFavorite"), ["problem-unsolved", "problem-solved"]);
  assert.deepStrictEqual(shownOn("tufStriver.removeFavorite"), ["problem-unsolved-favorite", "problem-solved-favorite"]);
  await store.setStatus(a.id, "solved");
  await store.setFavorite(a, true);
  await tree.reloadStatuses();
  assert.strictEqual(tree.makeProblemNode(a, 1).contextValue, "problem-solved-favorite");
  await store.setStatus(a.id, "unsolved");
  await store.setFavorite(a, false);
  await tree.reloadStatuses();
});

test("a problem in two sheets is shown from the sheet it was starred in", async () => {
  const dir = sheetFolder(rows);
  fs.writeFileSync(path.join(dir, "data/sdeSheet.json"), JSON.stringify([{ step: 3, name: "Again", questions: rows }]));
  const store = new ProgressStore(tempDir("progress"));
  const tree = new ProblemTreeProvider(dir, store);
  const inSde = tree.getAllProblems().find((q) => q.id === "a" && q.sheetType === "sde");
  await store.setFavorite(inSde, true);
  await tree.reloadStatuses();
  assert.deepStrictEqual(tree.getFavoriteProblems(), [inSde]);
});
