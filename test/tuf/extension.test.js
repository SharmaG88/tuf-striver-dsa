"use strict";
/** The activated extension on a made-up sheet: manifest, opening, test cases, runs, open-on-site. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { vscode, out, net, serve, gfgUrl, rowOf, solvedTemplate, detailOf, startExtension, PROBLEMS } = require("./support");
const { ROOT, manifest, test, skipIfMissing, waitFor } = require("../support/harness");
const { decodePayload } = out("practice/browserHelper.js");
const { API_DETAIL_VERSION } = out("gfg/gfgApi.js");

const { contributes } = manifest;
const contributed = contributes.commands.map((c) => c.command);
const state = vscode.__state;
const LC = (slug) => `https://leetcode.com/problems/${slug}/`;
const RETURN = { cpp: "return a * b + a;", python: "return a * b + a" };
const DEFAULTS = [
  { mode: "args", args: ["3", "4"], raw: "3\n4", expected: "15", display: "a = 3, b = 4", custom: false },
  { mode: "args", args: ["2", "-5"], raw: "2\n-5", expected: "-8", display: "a = 2, b = -5", custom: false }
];
const own = (args, expected) => ({ mode: "args", args, raw: "", expected, display: "", custom: true });
const oldCase = (raw, expected) => ({ mode: "raw", args: [], raw, expected, custom: true });
const decode = (url) => decodePayload(url.split("#dsa-paste=")[1]);

let app;

test("activation: no network, no messages, old files load", async () => {
  serve();
  app = await startExtension({
    rows: [
      ...["scaledSum", "countBelow", "hiddenArgument", "noExamples", "wholeProgram", "singleRun"].map((name) => rowOf(PROBLEMS[name])),
      { id: "add-two", title: "Add Two", difficulty: "Easy", leetcodeUrl: LC("add-two"), tufUrl: "https://takeuforward.org/add-two" },
      { id: "two-sum", title: "Two Sum", difficulty: "Easy", leetcodeUrl: LC("two-sum") },
      { id: "lru-cache", title: "LRU Cache", difficulty: "Medium", leetcodeUrl: LC("lru-cache") }
    ],
    crossLinks: { "add-two": { gfgUrl: gfgUrl(PROBLEMS.scaledSum) }, "count-below-limit": { leetcodeUrl: LC("count-below") } },
    cache: { problems: {}, customMatches: { "no-examples": { leetcodeUrl: "", gfgUrl: gfgUrl(PROBLEMS.noExamples) } } },
    // What the version before stored for a GfG problem, which had no examples then.
    cases: { "count-below-limit": [oldCase("1\n5\n1 9 3", "2")], "add-two": [oldCase("4 4", "8")] }
  });
  assert.deepStrictEqual(net.requests, []);
  assert.deepStrictEqual(state.messages, []);
});

// ---------------------------------------------------------------------------
// The manifest
// ---------------------------------------------------------------------------

test("commands: contributed = registered; menus and keybindings only use contributed ones", () => {
  const registered = [...state.commands.keys()].filter((id) => id.startsWith("tufStriver."));
  assert.deepStrictEqual(registered.sort(), [...contributed].sort());
  const used = [...Object.values(contributes.menus).flat(), ...contributes.keybindings].map((entry) => entry.command);
  assert.deepStrictEqual(used.filter((id) => !contributed.includes(id)), []);
});

test("settings: every key the code reads is declared, and every declared key is read", () => {
  const read = new Set();
  for (const file of fs.readdirSync(path.join(ROOT, "out"), { recursive: true }).filter((f) => f.endsWith(".js"))) {
    const source = fs.readFileSync(path.join(ROOT, "out", file), "utf8");
    for (const [, key] of source.matchAll(/(?:\bcfg\.get|getConfiguration\([^)]*\)\s*\.get|this\.config)\(\s*["']([\w.]+)["']/g)) read.add(`tufStriver.${key}`);
  }
  assert.deepStrictEqual([...read].sort(), Object.keys(contributes.configuration.properties).sort());
});

// ---------------------------------------------------------------------------
// A GfG problem from opening to solved
// ---------------------------------------------------------------------------

const scaledPath = (ext) => path.join(app.workspace, "Striver", "A2Z", "1. Basics", "01. scaled-sum", `scaled-sum.${ext}`);

test("opening a GfG problem: one request, a file with the driver, a box per argument", async () => {
  await app.open(PROBLEMS.scaledSum);
  assert.deepStrictEqual(net.requests, ["https://practiceapi.geeksforgeeks.org/api/vr/problems/scaled-sum-9001/"]);
  assert.strictEqual(app.activeFile(), scaledPath("cpp"));
  assert.match(fs.readFileSync(scaledPath("cpp"), "utf8"), /Driver Code Starts[\s\S]*class Solution[\s\S]*Driver Code Starts\.[\s\S]*int main/);
  const { html } = app.panel().webview;
  assert.ok(html.includes('"labels":["a","b"]') && html.includes('"args":["3","4"]'));
  assert.ok(html.includes("<pre>a = 3, b = 4</pre>"), "the sample as the statement shows it");
  await app.open(PROBLEMS.scaledSum);
  assert.strictEqual(net.requests.length, 1, "then the cache is used");
});

test("running all cases through the panel marks the problem solved", async () => {
  skipIfMissing("g++");
  fs.writeFileSync(scaledPath("cpp"), solvedTemplate(await detailOf(PROBLEMS.scaledSum), "cpp", RETURN.cpp));
  const { report, indices } = await app.ask({ type: "cases:run", cases: DEFAULTS, indices: [0, 1] }, "cases:result");
  assert.deepStrictEqual(indices, [0, 1]);
  assert.deepStrictEqual(report.results.map((r) => [r.passed, r.actualOutput, r.expectedOutput]), [[true, "15", "15"], [true, "-8", "-8"]]);
  await waitFor(() => app.panel().posted.some((m) => m.type === "state" && m.status === "solved"), "solved");
  assert.strictEqual(app.savedCases()["scaled-sum"], undefined, "untouched examples are not stored");
});

test("chosen cases only: the user's own case is saved, run and reported under its index", async () => {
  skipIfMissing("g++");
  await app.run("markUnsolved", app.problem(PROBLEMS.scaledSum));
  const cases = [...DEFAULTS, own(["5", "5"], "31")];
  const { report, indices } = await app.ask({ type: "cases:run", cases, indices: [0, 2, 99] }, "cases:result");
  assert.deepStrictEqual(indices, [0, 2]);
  assert.deepStrictEqual(report.results.map((r) => [r.passed, r.actualOutput]), [[true, "15"], [false, "30"]]);
  assert.deepStrictEqual(app.savedCases()["scaled-sum"], { v: API_DETAIL_VERSION, cases });
  await waitFor(() => app.readStorage("progress").statuses["scaled-sum"] === "attempted", "attempted, not solved");
});

test("saved cases are back after the panel is re-opened", async () => {
  await app.open(PROBLEMS.scaledSum);
  assert.ok(app.panel().webview.html.includes('"args":["5","5"]'));
});

test("cases:toRaw answers with the judge's stdin", async () => {
  assert.deepStrictEqual(await app.ask({ type: "cases:toRaw", index: 1, args: ["9", " 10 "] }, "cases:rawValue"), { type: "cases:rawValue", index: 1, raw: "9\n10" });
});

test("cases:reset forgets the saved cases and sends the examples with their labels", async () => {
  const answer = await app.ask({ type: "cases:reset" }, "cases:set");
  assert.deepStrictEqual(answer.cases, DEFAULTS);
  assert.deepStrictEqual(answer.labels, ["a", "b"]);
  assert.match(answer.hints.args, /examples show it/);
  assert.strictEqual(app.savedCases()["scaled-sum"], undefined);
});

test("a corrupt saved value falls back to the examples", async () => {
  for (const garbage of ["text", 5, [], {}, { v: API_DETAIL_VERSION, cases: "text" }, null]) {
    await app.context.globalState.update("tufStriver.cases", { "scaled-sum": garbage });
    await app.open(PROBLEMS.scaledSum);
    assert.ok(app.panel().webview.html.includes('"args":["2","-5"]'), JSON.stringify(garbage));
  }
  await app.context.globalState.update("tufStriver.cases", { "count-below-limit": [oldCase("1\n5\n1 9 3", "2")], "add-two": [oldCase("4 4", "8")] });
});

test("cases saved by the previous version stay, next to the examples it did not have", async () => {
  await app.open(PROBLEMS.countBelow);
  const { html } = app.panel().webview;
  assert.ok(html.includes('"args":["5","[1, 9, 3]"]'), "an example");
  assert.ok(html.includes('"raw":"1\\n5\\n1 9 3"'), "the old case, still raw");
  assert.strictEqual(net.requests.filter((url) => url.includes("leetcode")).length, 0, "the cross link does not take over");
});

test("a hand-written main in an existing GfG file gets the case as typed, and is not rewritten", async () => {
  skipIfMissing("g++");
  const source =
    "#include <iostream>\nusing namespace std;\nint main() { int t; cin >> t; while (t--) { int k, x, n = 0; cin >> k; while (cin >> x) n += x < k; cout << n << endl; } }\n";
  fs.writeFileSync(app.activeFile(), source);
  const { report } = await app.ask({ type: "cases:run", cases: [oldCase("1\n5\n1 9 3", "2"), oldCase("1\n5\n1 9 3", "[2]")], indices: [0, 1] }, "cases:result");
  assert.deepStrictEqual(report.results.map((r) => r.passed), [true, false], "and the comparison is exact");
  await app.open(PROBLEMS.countBelow);
  assert.strictEqual(fs.readFileSync(app.activeFile(), "utf8"), source);
});

test("an example that could not be converted asks for its arguments instead of running", async () => {
  skipIfMissing("g++");
  await app.open(PROBLEMS.hiddenArgument);
  const answer = await app.ask({ type: "cases:reset" }, "cases:set");
  assert.deepStrictEqual(answer.cases[0].args, ["", "", ""]);
  fs.writeFileSync(app.activeFile(), "//{ Driver Code Starts\nint main() {}\n// } Driver Code Ends\n");
  const { report } = await app.ask({ type: "cases:run", cases: answer.cases, indices: [0] }, "cases:result");
  assert.deepStrictEqual([report.results[0].skipped, report.results[0].passed], [true, false]);
  assert.match(report.results[0].errorOutput, /Fill in the argument boxes/);
});

test("a statement without examples offers the judge's default case", async () => {
  await app.open(PROBLEMS.noExamples);
  const { cases } = await app.ask({ type: "cases:reset" }, "cases:set");
  assert.deepStrictEqual(cases, [{ mode: "args", args: ["41"], raw: "41", expected: "", display: "", custom: false }]);
});

test("printing nothing for an expected empty list passes but does not mark the problem solved", async () => {
  skipIfMissing("g++");
  await app.open(PROBLEMS.singleRun);
  fs.writeFileSync(app.activeFile(), "//{ Driver Code Starts\nint main() {}\n// } Driver Code Ends\n");
  const { report } = await app.ask({ type: "cases:run", cases: [own(["1"], "[]")], indices: [0] }, "cases:result");
  assert.strictEqual(report.results[0].passed, true);
  await waitFor(() => app.readStorage("progress").statuses["single-run"] === "attempted", "attempted");
});

// ---------------------------------------------------------------------------
// A LeetCode problem with a GfG cross link behaves as before
// ---------------------------------------------------------------------------

test("LeetCode: raw cases for a hand-written main, stored as a plain array, exact comparison", async () => {
  skipIfMissing("g++");
  await app.open("add-two");
  assert.ok(app.panel().webview.html.includes("LeetCode statement of add-two"));
  assert.ok(app.panel().webview.html.includes('"labels":["a","b"]') && app.panel().webview.html.includes('"raw":"4 4"'));
  assert.match(fs.readFileSync(app.activeFile(), "utf8"), /int t;\n {4}cin >> t;/);
  fs.writeFileSync(app.activeFile(), "#include <iostream>\nusing namespace std;\nclass Solution {};\nint main() { int a, b; cin >> a >> b; cout << a << ' ' << b << endl; }\n");
  const cases = [oldCase("1 2", "1 2"), oldCase("1 2", "[1,2]")];
  const { report } = await app.ask({ type: "cases:run", cases, indices: [0, 1] }, "cases:result");
  assert.deepStrictEqual(report.results.map((r) => r.passed), [true, false]);
  assert.deepStrictEqual(app.savedCases()["add-two"], cases);
  const reset = await app.ask({ type: "cases:reset" }, "cases:set");
  assert.deepStrictEqual([reset.labels, reset.cases], [["a", "b"], [{ mode: "raw", args: [], raw: "1 2", expected: "[1,2]", custom: false }]]);
});

test("LeetCode: the examples fill a box per argument and run by writing only the method", async () => {
  skipIfMissing("g++");
  await app.open("two-sum");
  const { html } = app.panel().webview;
  assert.ok(html.includes('"labels":["nums","target"]') && html.includes('"args":["[2,7,11,15]","9"]') && html.includes('"expected":"[0,1]"'));
  assert.match(html, /This is C\+\+ only/);
  const file = app.activeFile();
  const template = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, template.replace(/(int target\) \{)/, "$1 for (int i = 0;; i++) for (int j = 0; j < i; j++) if (nums[i] + nums[j] == target) return {j, i};"));
  const { cases } = await app.ask({ type: "cases:reset" }, "cases:set");
  const { report } = await app.ask({ type: "cases:run", cases, indices: [0, 1, 2] }, "cases:result");
  assert.strictEqual(report.compileError, "");
  assert.deepStrictEqual(report.results.map((r) => [r.passed, r.actualOutput]), [[true, "[0,1]"], [true, "[1,2]"], [true, "[0,1]"]]);
  await waitFor(() => app.status("two-sum") === "solved", "solved");
  assert.strictEqual(app.savedCases()["two-sum"], undefined, "untouched examples are not stored");

  const mine = { mode: "args", args: ["[1,2]", "3"], raw: "", expected: "[9]", custom: true };
  const mixed = await app.ask({ type: "cases:run", cases: [...cases, mine], indices: [3] }, "cases:result");
  assert.deepStrictEqual([mixed.indices, mixed.report.results[0].passed, mixed.report.results[0].actualOutput], [[3], false, "[0,1]"]);
  assert.deepStrictEqual(app.savedCases()["two-sum"], [...cases, mine]);
  assert.deepStrictEqual(await app.ask({ type: "cases:toRaw", index: 0, args: ["[1,2]", "3"] }, "cases:rawValue"), { type: "cases:rawValue", index: 0, raw: "[1,2]\n3" });
});

test("LeetCode: a design problem shows why its cases need a main, and has no argument boxes", async () => {
  await app.open("lru-cache");
  const { html } = app.panel().webview;
  assert.ok(html.includes('"labels":null') && html.includes('"mode":"raw"'));
  assert.match(html, /cannot be run for this problem: it asks for a class with several methods/);
});

test("GfG cases of a problem are kept while another statement of it is shown and edited", async () => {
  // add-two shows LeetCode's statement; pretend its GfG statement was used before
  const gfgCases = [own(["5", "5"], "30")];
  await app.context.globalState.update("tufStriver.cases", { ...app.savedCases(), "add-two": { v: API_DETAIL_VERSION, cases: gfgCases } });
  await app.open("add-two");
  assert.ok(app.panel().webview.html.includes('"raw":"1 2"') && !app.panel().webview.html.includes('"args":["5","5"]'), "LeetCode's own examples are shown");
  const typed = [oldCase("7 8", "15")];
  app.panel().__receive({ type: "cases:save", cases: typed });
  await waitFor(() => app.savedCases()["add-two"].other, "the save");
  assert.deepStrictEqual(app.savedCases()["add-two"], { v: API_DETAIL_VERSION, cases: gfgCases, other: typed });
  await app.ask({ type: "cases:reset" }, "cases:set");
  assert.deepStrictEqual(app.savedCases()["add-two"], { v: API_DETAIL_VERSION, cases: gfgCases });
  const all = { ...app.savedCases() };
  delete all["add-two"];
  await app.context.globalState.update("tufStriver.cases", all);
});

// ---------------------------------------------------------------------------
// Open on the site
// ---------------------------------------------------------------------------

async function openOnSite(site) {
  state.opened.length = 0;
  app.panel().__receive({ type: "openOnSite", site });
  await waitFor(() => state.opened.length, "the browser");
  return state.opened[0];
}

test("open on GfG: the user's code without the driver, in the fragment and on the clipboard", async () => {
  fs.writeFileSync(scaledPath("cpp"), solvedTemplate(await detailOf(PROBLEMS.scaledSum), "cpp", RETURN.cpp));
  await app.open(PROBLEMS.scaledSum);
  const url = await openOnSite("gfg");
  assert.ok(url.startsWith(`${gfgUrl(PROBLEMS.scaledSum)}#dsa-paste=`));
  const { code, lang } = decode(url);
  assert.strictEqual(lang, "cpp");
  assert.match(code, /class Solution \{[\s\S]*return a \* b \+ a;/);
  assert.doesNotMatch(code, /int main|#include|Driver Code/);
  assert.strictEqual(state.clipboard, code);
});

test("a whole-program GfG problem is sent whole", async () => {
  await app.open(PROBLEMS.wholeProgram);
  const { code } = decode(await openOnSite("gfg"));
  assert.strictEqual(code, fs.readFileSync(app.activeFile(), "utf8"));
  assert.match(code, /int main\(\)/);
});

test("each site gets its own link", async () => {
  await app.open("add-two");
  for (const [site, base] of [["leetcode", LC("add-two")], ["gfg", gfgUrl(PROBLEMS.scaledSum)], ["takeuforward", "https://takeuforward.org/add-two"]]) {
    const url = await openOnSite(site);
    assert.ok(url.startsWith(`${base}#dsa-paste=`), url);
    assert.match(decode(url).code, /^class Solution \{\};?$/);
  }
});

test("a program that is only a main is sent whole when stripping would leave nothing", async () => {
  const file = app.activeFile();
  const before = fs.readFileSync(file, "utf8");
  const program = "// Problem: Add Two\n#include <iostream>\nint main() { int a, b; std::cin >> a >> b; std::cout << a + b; }\n";
  fs.writeFileSync(file, program);
  assert.strictEqual(decode(await openOnSite("gfg")).code.trimEnd(), program.trimEnd());
  fs.writeFileSync(file, before);
});

test("with the setting off the plain link is opened; the code is still copied", async () => {
  state.config["tufStriver.autoPasteInBrowser"] = false;
  state.clipboard = "";
  assert.strictEqual(await openOnSite("leetcode"), LC("add-two"));
  delete state.config["tufStriver.autoPasteInBrowser"];
  assert.match(state.clipboard, /^class Solution/);
});

test("Find on GfG searches the bundled list and links the chosen problem", async () => {
  state.inputAnswers = ["array"];
  state.quickPickAnswer = (items) => items[0];
  app.panel().__receive({ type: "findOnPlatform", platform: "gfg" });
  await waitFor(() => app.problem("add-two").gfgUrl !== gfgUrl(PROBLEMS.scaledSum), "the new link");
  state.quickPickAnswer = undefined;
  assert.match(app.problem("add-two").gfgUrl, /^https:\/\/www\.geeksforgeeks\.org\/problems\/[\w-]+\/1$/);
  await waitFor(() => app.panel().webview.html.includes("LeetCode statement of add-two"), "the LeetCode statement stays");
  assert.ok(net.requests.every((url) => !url.includes("search")));
});

test("Refresh Statement without network keeps the GfG statement and the saved arguments", async () => {
  const id = rowOf(PROBLEMS.scaledSum).id;
  const gfgCases = [...DEFAULTS, own(["5", "5"], "30")];
  await app.context.globalState.update("tufStriver.cases", { ...app.savedCases(), [id]: { v: API_DETAIL_VERSION, cases: gfgCases } });
  await app.open(PROBLEMS.scaledSum);
  net.reply = () => undefined;
  const posted = app.panel().posted.length;
  app.panel().__receive({ type: "refreshStatement" });
  await waitFor(() => app.panel().posted.length > posted || app.panel().webview.html.includes('"args":["5","5"]'), "the refreshed panel");
  serve();
  assert.ok(app.panel().webview.html.includes('"args":["5","5"]'), "the arguments are still shown");
  assert.ok(!app.panel().webview.html.includes("Could not load"), "not the offline placeholder");
  assert.deepStrictEqual(app.savedCases()[id], { v: API_DETAIL_VERSION, cases: gfgCases });
});

test("quickOpenPlatform opens directly for single-platform problems and shows QuickPick for multi-platform ones", async () => {
  // Single platform (LeetCode only): opens immediately without QuickPick
  let quickPickCalled = false;
  state.quickPickAnswer = () => { quickPickCalled = true; return undefined; };
  state.opened.length = 0;
  await app.open("two-sum");
  await app.run("quickOpenPlatform");
  await waitFor(() => state.opened.length, "single platform direct open");
  assert.strictEqual(quickPickCalled, false);
  assert.ok(state.opened[0].startsWith(LC("two-sum")));

  // Multi-platform (add-two has TUF + LeetCode + GfG): QuickPick lists only available platforms
  let seenLabels = [];
  state.quickPickAnswer = (items) => {
    seenLabels = items.map((i) => i.label);
    return items.find((i) => i.label.includes("GeeksforGeeks"));
  };
  state.opened.length = 0;
  await app.open("add-two");
  await app.run("quickOpenPlatform");
  await waitFor(() => state.opened.length, "multi platform pick open");
  assert.deepStrictEqual(seenLabels, ["TUF (takeUforward)", "LeetCode", "GeeksforGeeks (GfG)"]);
  assert.strictEqual(state.opened[0].split("#")[0], app.problem("add-two").gfgUrl);
  state.quickPickAnswer = undefined;
});

test("disposing the extension unregisters every command", () => {
  for (const item of app.context.subscriptions) item.dispose();
  assert.deepStrictEqual([...state.commands.keys()].filter((id) => id.startsWith("tufStriver.")), []);
});
