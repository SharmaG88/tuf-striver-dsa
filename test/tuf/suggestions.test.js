"use strict";
/** Tests for 5. Suggested Practice A2Z (unique unsolved LC + GfG problems per A2Z problem). */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { out } = require("./support");
const { ROOT, test, tempDir } = require("../support/harness");
const { ProblemTreeProvider } = out("problemTreeProvider.js");
const { buildSolutionPath } = out("solutionFiles.js");
const { ProgressStore } = out("stores.js");

const SUGGESTIONS_FILE = path.join(ROOT, "data/a2zSuggestions.json");
const A2Z_FILE = path.join(ROOT, "data/a2zSheet.json");
const CROSS_FILE = path.join(ROOT, "data/crossLinks.json");

test("bundled a2zSuggestions.json has >= 10 unique LC/GfG items per A2Z coding problem with zero duplicates", () => {
  const map = JSON.parse(fs.readFileSync(SUGGESTIONS_FILE, "utf8"));
  const a2z = JSON.parse(fs.readFileSync(A2Z_FILE, "utf8"));
  const cross = JSON.parse(fs.readFileSync(CROSS_FILE, "utf8"));

  const a2zLc = new Set();
  const a2zGfg = new Set();
  for (const st of a2z) {
    for (const sub of st.subtopics || []) {
      for (const q of sub.questions || []) {
        const cl = cross[q.id] || {};
        const lcSlug = (q.leetcodeSlug || cl.leetcodeSlug || "").toLowerCase();
        const gfgSlug = (q.gfgSlug || cl.gfgSlug || "").toLowerCase();
        if (lcSlug) a2zLc.add(lcSlug);
        if (gfgSlug) a2zGfg.add(gfgSlug);
      }
    }
  }

  const seen = new Set();
  const entries = Object.entries(map);
  assert.ok(entries.length >= 460, `Expected >= 460 covered A2Z problems, got ${entries.length}`);
  const diffRank = { Easy: 0, Medium: 1, Hard: 2 };

  for (const [parentId, list] of entries) {
    assert.ok(Array.isArray(list) && list.length >= 10, `${parentId} has < 10 suggestions`);
    let prevDiff = 0;
    for (const s of list) {
      const dr = diffRank[s.difficulty] ?? 1;
      assert.ok(dr >= prevDiff, `${parentId} suggestions not sorted Easy->Medium->Hard`);
      prevDiff = dr;
      const slug = (s.leetcodeSlug || s.gfgSlug || "").toLowerCase();
      assert.ok(slug, `${parentId} has item missing slug`);
      const key = `${s.platform}:${slug}`;
      assert.ok(!seen.has(key), `Duplicate suggestion ${key}`);
      seen.add(key);
      if (s.platform === "leetcode") {
        assert.ok(!a2zLc.has(slug), `LC suggestion ${slug} duplicates A2Z`);
      } else if (s.platform === "gfg") {
        assert.ok(!a2zGfg.has(slug), `GfG suggestion ${slug} duplicates A2Z`);
      }
    }
  }
});

test("ProblemTreeProvider exposes 5. Suggested Practice A2Z hierarchy, lookup, filters, and solution path", async () => {
  const store = new ProgressStore(tempDir("sug-progress"));
  const tree = new ProblemTreeProvider(ROOT, store);
  const roots = await tree.getChildren();
  assert.strictEqual(roots.length, 6, "Should have Favourites + 5 sheets");
  const sugSheet = roots[5];
  assert.strictEqual(sugSheet.nodeType, "suggested-sheet");
  assert.ok(sugSheet.label.startsWith("5. Suggested Practice A2Z"));

  const steps = await tree.getChildren(sugSheet);
  assert.strictEqual(steps.length, 20);
  const step3 = steps.find((s) => s.group.stepNumber === 3);
  const subtopics = await tree.getChildren(step3);
  assert.ok(subtopics.length > 0);
  const anchors = await tree.getChildren(subtopics[0]);
  assert.ok(anchors.length > 0 && anchors[0].nodeType === "suggested-anchor");
  const diffRank = { Easy: 0, Medium: 1, Hard: 2 };
  for (let i = 1; i < anchors.length; i += 1) {
    assert.ok(
      diffRank[anchors[i].anchor.difficulty] >= diffRank[anchors[i - 1].anchor.difficulty],
      "Anchors inside subtopic must be ordered Easy -> Medium -> Hard"
    );
  }

  const suggestedItems = await tree.getChildren(anchors[0]);
  assert.ok(suggestedItems.length >= 10);
  const firstProblem = suggestedItems[0].problem;
  assert.strictEqual(firstProblem.sheetType, "a2z-suggested");
  assert.strictEqual(tree.findProblemById(firstProblem.id).id, firstProblem.id);

  const solPath = buildSolutionPath("C:\\work", "Striver", firstProblem, "cpp");
  assert.ok(solPath.includes(`${path.sep}Suggested Practice${path.sep}`), `Unexpected path: ${solPath}`);
  assert.strictEqual(tree.findProblemByFilePath(solPath).id, firstProblem.id);

  // Solved problems must disappear from default unsolved suggestions view
  await store.setStatus(firstProblem.id, "solved");
  const afterSolved = await tree.getChildren(anchors[0]);
  assert.ok(!afterSolved.some((item) => item.problem.id === firstProblem.id), "Solved problem must be excluded from suggestions");
  tree.setStatusFilter("solved");
  const onlySolved = await tree.getChildren(anchors[0]);
  assert.ok(onlySolved.some((item) => item.problem.id === firstProblem.id));
  tree.clearFilters();
  await store.setStatus(firstProblem.id, "unsolved");
});
