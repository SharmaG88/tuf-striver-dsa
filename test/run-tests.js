"use strict";

const assert = require("assert");
const { execFileSync } = require("child_process");
const fs = require("fs");
const Module = require("module");
const os = require("os");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const TEST_TMP = fs.mkdtempSync(path.join(os.tmpdir(), "tuf-solver-test-"));
const COMPILED_DIR = path.join(TEST_TMP, "compiled");
fs.mkdirSync(COMPILED_DIR, { recursive: true });

execFileSync(
  process.execPath,
  [
    path.join(ROOT, "node_modules", "typescript", "bin", "tsc"),
    "-p",
    path.join(ROOT, "tsconfig.json"),
    "--outDir",
    COMPILED_DIR,
    "--noEmit",
    "false",
  ],
  { stdio: "inherit" }
);

const mockConfigStore = {
  hideSolved: false,
  colorizeProblems: true,
  "problems.sortStrategy": "Default",
  "general.timeOut": 3000,
  "general.saveLocation": "",
  "timer.enabled": true,
  "timer.idleMinutes": 5,
  "session.defaultMinutes": 60,
  "session.defaultTarget": 10,
  "session.showStartButton": true,
};

const vscodeMock = {
  TreeItem: class TreeItem {
    constructor(label, collapsibleState) {
      this.label = label;
      this.collapsibleState = collapsibleState;
    }
  },
  TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
  ThemeIcon: class ThemeIcon {
    constructor(id) {
      this.id = id;
    }
  },
  ThemeColor: class ThemeColor {
    constructor(id) {
      this.id = id;
    }
  },
  MarkdownString: class MarkdownString {
    constructor(value) {
      this.value = value;
    }
  },
  EventEmitter: class EventEmitter {
    constructor() {
      this.listeners = [];
      this.event = (fn) => {
        this.listeners.push(fn);
        return { dispose: () => {} };
      };
    }
    fire(val) {
      for (const fn of this.listeners) fn(val);
    }
  },
  Uri: {
    file: (fsPath) => ({ scheme: "file", fsPath }),
    from: (obj) => ({ ...obj, toString: () => `${obj.scheme}://${obj.authority}${obj.path}?${obj.query}` }),
    joinPath: (base, ...parts) => ({ fsPath: path.join(base.fsPath || ROOT, ...parts) }),
  },
  StatusBarAlignment: { Left: 1, Right: 2 },
  ConfigurationTarget: { Global: 1 },
  workspace: {
    getConfiguration: () => ({
      get: (key, fallback) => (key in mockConfigStore ? mockConfigStore[key] : fallback),
      update: async (key, val) => {
        mockConfigStore[key] = val;
      },
    }),
    onDidChangeTextDocument: () => ({ dispose: () => {} }),
  },
  window: {
    createStatusBarItem: () => ({
      text: "",
      tooltip: "",
      show() {},
      hide() {},
      dispose() {},
    }),
    onDidChangeTextEditorSelection: () => ({ dispose: () => {} }),
    onDidChangeActiveTextEditor: () => ({ dispose: () => {} }),
    onDidChangeWindowState: () => ({ dispose: () => {} }),
    showInformationMessage: async () => undefined,
    showWarningMessage: async () => undefined,
    showErrorMessage: async () => undefined,
    showInputBox: async () => undefined,
    showQuickPick: async () => undefined,
  },
  commands: {
    registerCommand: () => ({ dispose: () => {} }),
  },
};
vscodeMock.ThemeIcon.Folder = new vscodeMock.ThemeIcon("folder");

const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "vscode") return vscodeMock;
  if (!request.startsWith(".") && !path.isAbsolute(request)) {
    try {
      const resolved = require.resolve(request, { paths: [ROOT] });
      return origLoad.call(this, resolved, parent, isMain);
    } catch {
      // ignore
    }
  }
  return origLoad.apply(this, arguments);
};

// Re-map ../../lib/* requires inside compiled temp dir to ROOT/lib/*
const realResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (parent && parent.filename.startsWith(COMPILED_DIR) && request.includes("/lib/")) {
    const idx = request.indexOf("/lib/");
    const target = path.join(ROOT, request.slice(idx + 1));
    return realResolveFilename.call(this, target, parent, isMain, options);
  }
  return realResolveFilename.call(this, request, parent, isMain, options);
};

function createMockContext() {
  const store = new Map();
  const storageDir = path.join(TEST_TMP, "globalStorage");
  fs.mkdirSync(storageDir, { recursive: true });
  return {
    extensionPath: ROOT,
    asAbsolutePath: (rel) => path.join(ROOT, rel),
    extensionUri: vscodeMock.Uri.file(ROOT),
    globalStorageUri: vscodeMock.Uri.file(storageDir),
    subscriptions: [],
    globalState: {
      get: (k) => store.get(k),
      update: async (k, v) => store.set(k, v),
    },
  };
}

async function runTests() {
  let passed = 0;
  async function test(name, fn) {
    try {
      await fn();
      passed++;
      console.log(`PASS: ${name}`);
    } catch (err) {
      console.error(`FAIL: ${name}`);
      console.error(err);
      process.exitCode = 1;
    }
  }

  const { globalState } = require(path.join(COMPILED_DIR, "state/globalState.js"));
  const { sheetCatalog } = require(path.join(COMPILED_DIR, "data/sheetCatalog.js"));
  const { LANGUAGE_SPECS, renderTufSolutionContent, buildTufSolutionPath } = require(path.join(COMPILED_DIR, "runner/languages.js"));
  const { saveJudgeMeta, loadJudgeMeta, deleteJudgeMeta } = require(path.join(COMPILED_DIR, "runner/judgeStore.js"));
  const { runTufCases, buildDefaultCases } = require(path.join(COMPILED_DIR, "runner/testRunner.js"));
  const { PracticeTracker, computePace } = require(path.join(COMPILED_DIR, "tracker/practiceTracker.js"));
  const { TufTreeDataProvider, TufDecorationProvider, sortTufProblems } = require(path.join(COMPILED_DIR, "explorer/explorerTreeProvider.js"));

  const ctx = createMockContext();
  globalState.initialize(ctx);
  sheetCatalog.initialize(ROOT);

  await test("Sheets: all 5 TUF sheets load cleanly with cross-links", () => {
    assert.strictEqual(sheetCatalog.a2zGroups.length, 20);
    assert.strictEqual(sheetCatalog.sdeGroups.length, 29);
    assert.ok(sheetCatalog.planlyMarkGroups.length > 0);
    assert.ok(sheetCatalog.patternMasteryGroups.length > 0);
    assert.ok(sheetCatalog.a2zSuggestedGroups.length > 0);
    const p = sheetCatalog.findProblemById("find-the-smallest-divisor");
    assert.ok(p);
    const solPath = buildTufSolutionPath("C:\\ws", "Striver", p, "cpp");
    assert.ok(solPath.includes("Striver"));
    assert.ok(solPath.endsWith("find-the-smallest-divisor.cpp"));
    const matched = sheetCatalog.findProblemByFilePath(solPath);
    assert.ok(matched && matched.id === "find-the-smallest-divisor");
  });

  await test("Languages: 9 languages & custom template + file comment mode", () => {
    assert.strictEqual(Object.keys(LANGUAGE_SPECS).length, 9);
    const p = sheetCatalog.findProblemById("find-the-smallest-divisor");
    const tplFile = path.join(TEST_TMP, "tpl.java");
    fs.writeFileSync(tplFile, "// PROBLEM_NAME\npublic class CLASS_NAME {}\n", "utf8");
    const rendered = renderTufSolutionContent("java", p, null, {
      templatePath: tplFile,
      includeComment: true,
    });
    assert.ok(rendered.includes("public class FindTheSmallestDivisor"));
    assert.ok(rendered.includes(p.title));
    assert.ok(rendered.includes("/*"));
  });

  await test("JudgeStore: save, load, and delete .tuf-judge/*.prob metadata", () => {
    const f = path.join(TEST_TMP, "sol.cpp");
    fs.writeFileSync(f, "int main(){return 0;}", "utf8");
    saveJudgeMeta(f, {
      problemId: "two-sum",
      title: "Two Sum",
      platform: "leetcode",
      url: "https://leetcode.com/problems/two-sum/",
      srcPath: f,
      timeLimit: 3000,
      argLabels: ["nums", "target"],
      cases: [{ id: 1, mode: "args", args: ["[2,7,11,15]", "9"], raw: "", expected: "[0,1]" }],
    });
    const loaded = loadJudgeMeta(f);
    assert.ok(loaded);
    assert.strictEqual(loaded.problemId, "two-sum");
    deleteJudgeMeta(f);
    assert.strictEqual(loadJudgeMeta(f), null);
  });

  await test("Runner: C++ raw stdin AC/WA/CE + LeetCode class Solution harness", async () => {
    const cppRaw = path.join(TEST_TMP, "raw_sum.cpp");
    fs.writeFileSync(
      cppRaw,
      `#include <iostream>\nusing namespace std;\nint main(){int a,b;if(cin>>a>>b)cout<<(a+b)<<endl;return 0;}\n`,
      "utf8"
    );
    const resRaw = await runTufCases(
      cppRaw,
      [
        { id: 1, mode: "raw", args: [], raw: "3 4\n", expected: "7\n" },
        { id: 2, mode: "raw", args: [], raw: "3 4\n", expected: "8\n" },
      ],
      { platform: "tuf" }
    );
    assert.strictEqual(resRaw.compiled, true);
    assert.strictEqual(resRaw.results[0].verdict, "AC");
    assert.strictEqual(resRaw.results[1].verdict, "WA");

    const cppBad = path.join(TEST_TMP, "bad.cpp");
    fs.writeFileSync(cppBad, `int main(){ bad syntax }`, "utf8");
    const resCe = await runTufCases(cppBad, [{ id: 1, mode: "raw", args: [], raw: "", expected: "" }], {});
    assert.strictEqual(resCe.compiled, false);

    // LeetCode class Solution harness execution
    const lcCpp = path.join(TEST_TMP, "two_sum.cpp");
    fs.writeFileSync(
      lcCpp,
      `#include <bits/stdc++.h>
using namespace std;
class Solution {
public:
    vector<int> twoSum(vector<int>& nums, int target) {
        return {0, 1};
    }
};`,
      "utf8"
    );
    const lcDetails = {
      platform: "leetcode",
      metaData: {
        name: "twoSum",
        params: [
          { name: "nums", type: "integer[]" },
          { name: "target", type: "integer" },
        ],
        return: { type: "integer[]" },
      },
      snippets: { cpp: "class Solution { public: vector<int> twoSum(vector<int>& nums, int target) {} };" },
      samples: [{ input: "[2,7,11,15]\n9", output: "[0,1]" }],
    };
    const cases = buildDefaultCases(lcDetails);
    assert.strictEqual(cases[0].mode, "args");
    const lcRes = await runTufCases(lcCpp, cases, lcDetails);
    assert.strictEqual(lcRes.compiled, true);
    assert.strictEqual(lcRes.results[0].verdict, "AC");
  });

  await test("Runner: Python and JS execution", async () => {
    const py = path.join(TEST_TMP, "p.py");
    fs.writeFileSync(py, "import sys\na,b=map(int,sys.stdin.read().split())\nprint(a*b)\n", "utf8");
    const pyRes = await runTufCases(py, [{ id: 1, mode: "raw", args: [], raw: "6 7", expected: "42" }], {});
    assert.strictEqual(pyRes.results[0].verdict, "AC");

    const js = path.join(TEST_TMP, "p.js");
    fs.writeFileSync(js, "const fs=require('fs');const [a,b]=fs.readFileSync(0,'utf8').trim().split(/\\s+/).map(Number);console.log(a*b);", "utf8");
    const jsRes = await runTufCases(js, [{ id: 1, mode: "raw", args: [], raw: "6 7", expected: "42" }], {});
    assert.strictEqual(jsRes.results[0].verdict, "AC");
  });

  await test("PracticeTracker: timer, idle auto-pause, and session pace", async () => {
    let fakeNow = 1000000;
    const tracker = new PracticeTracker(ctx, {
      configSection: "tuf",
      commandPrefix: "tuf-test",
      label: "TUF",
      autoTick: false,
      now: () => fakeNow,
    });
    tracker.setActiveProblem({ id: "two-sum", title: "Two Sum" });
    fakeNow += 4000;
    tracker.tick();
    assert.strictEqual(tracker.getSeconds("two-sum"), 4);

    fakeNow += 6 * 60000;
    tracker.tick();
    assert.strictEqual(tracker.isAutoPaused(), true);

    tracker.noteActivity();
    assert.strictEqual(tracker.isAutoPaused(), false);

    tracker.startSession(60, 4);
    tracker.markSolved("two-sum", "Two Sum");
    assert.strictEqual(tracker.getSession().solved.length, 1);
    assert.strictEqual(computePace({ target: 4, solved: 2, elapsedSec: 1800, durationSec: 3600 }).level, "green");
    await tracker.endSession("ended", true);
    tracker.dispose();
  });

  await test("ExplorerTree: roots, favorites, hideSolved, sort, and decorations", async () => {
    const p = sheetCatalog.findProblemById("find-the-smallest-divisor");
    await globalState.setStatus(p.id, "solved");
    await globalState.setFavorite(p, true);

    const tree = new TufTreeDataProvider();
    tree.initialize(ctx);
    const roots = tree.getChildren();
    assert.ok(roots.some((r) => r.label.startsWith("1. Striver's A2Z")));
    assert.ok(roots.some((r) => r.label === "By Difficulty"));

    const favRoot = roots.find((r) => r.kind === "favorites");
    assert.strictEqual(tree.getChildren(favRoot).length, 1);

    mockConfigStore.hideSolved = true;
    assert.strictEqual(tree.getChildren(favRoot)[0].kind, "message");
    mockConfigStore.hideSolved = false;

    const sorted = sortTufProblems(
      [
        { id: "1", title: "Z", difficulty: "Hard" },
        { id: "2", title: "A", difficulty: "Easy" },
      ],
      "Difficulty (Easy -> Hard)"
    );
    assert.strictEqual(sorted[0].id, "2");

    const dec = new TufDecorationProvider();
    const d = dec.provideFileDecoration(
      vscodeMock.Uri.from({ scheme: "tuf", authority: "problems", path: "/a2z/x", query: "difficulty=Hard" })
    );
    assert.strictEqual(d.badge, "HD");
  });

  fs.rmSync(TEST_TMP, { recursive: true, force: true });
  console.log(`\nAll ${passed} test suites completed.`);
}

runTests();
