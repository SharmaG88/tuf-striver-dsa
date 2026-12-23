"use strict";
/** The test-case block of the problem webview, executed under the fake DOM. */
const assert = require("assert");
const path = require("path");
require("../support/register");
const { ROOT, test, knownBug } = require("../support/harness");
const { createWebview } = require("../support/dom");
const { renderTestCases, scriptJson } = require(path.join(ROOT, "out/practice/testCaseUi.js"));

const CASES = [
  { mode: "args", args: ["3", "[1, 2]"], raw: "", expected: "5", display: "k = 3, arr[] = [1, 2]" },
  { mode: "args", args: ["4", "[7]"], raw: "", expected: "11" }
];
const SAVE_DELAY_MS = 400;

function mount(init) {
  const block = renderTestCases({ cases: CASES, labels: ["k", "arr"], hints: { args: "ARGS HINT", raw: "RAW HINT", rawLabel: "Raw input" }, ...init });
  const page = createWebview(`<body>${block.html}</body>`);
  page.run(`const vscode = acquireVsCodeApi();\n${block.script}`);
  page.tabs = () => page.$$(".tc-tab").map((tab) => tab.textContent);
  page.areas = () => page.$$("textarea");
  page.verdict = () => page.$(".tc-verdict").textContent;
  page.finish = (indices, ...results) => page.send({ type: "cases:result", indices, report: { results } });
  return page;
}

const result = (over) => ({ passed: true, hasExpected: true, actualOutput: "5", expectedOutput: "5", durationMs: 12, ...over });

test("initial render: one tab per case, a labelled box per argument, expected output", () => {
  const page = mount();
  assert.deepStrictEqual(page.tabs(), ["Case 1", "Case 2", "+"]);
  assert.deepStrictEqual(page.$$(".tc-label").map((l) => l.textContent), ["k =", "arr =", "Expected output (optional)"]);
  assert.deepStrictEqual(page.areas().map((a) => a.value), ["3", "[1, 2]", "5"]);
  assert.match(page.$("#tc-root").textContent, /ARGS HINT/);
  assert.deepStrictEqual(page.posted, [], "rendering alone posts nothing");
});

test("initial render without argument labels falls back to one raw box and shows the example text", () => {
  const page = mount({ labels: null, cases: [{ mode: "raw", raw: "3\n1 2", expected: "", display: "k = 3" }] });
  assert.deepStrictEqual(page.areas().map((a) => a.value), ["3\n1 2", ""]);
  assert.match(page.$("#tc-root").textContent, /Example as shown in the statement: k = 3/);
});

test("no cases at all: a hint and a + button that adds the first one", () => {
  const page = mount({ cases: [] });
  assert.match(page.$("#tc-root").textContent, /No test cases yet/);
  page.button("+").click();
  assert.deepStrictEqual(page.tabs(), ["Case 1", "+"]);
});

test("typing posts one debounced cases:save with the edited values", () => {
  const page = mount();
  page.type(page.areas()[0], "8");
  page.clock.advance(SAVE_DELAY_MS - 100);
  page.type(page.areas()[0], "89");
  page.clock.advance(SAVE_DELAY_MS - 100);
  assert.deepStrictEqual(page.posted, [], "still debouncing");
  page.clock.advance(100);
  assert.strictEqual(page.posted.length, 1);
  assert.strictEqual(page.posted[0].type, "cases:save");
  assert.deepStrictEqual(page.posted[0].cases[0].args, ["89", "[1, 2]"]);
});

test("Run this case posts the active index and the current, unsaved edits", () => {
  const page = mount();
  page.$$(".tc-tab")[1].click();
  page.type(page.areas()[2], "12");
  page.button("Run this case").click();
  page.clock.advance(SAVE_DELAY_MS * 2);
  assert.strictEqual(page.posted.length, 1, "the pending save is folded into the run message");
  assert.strictEqual(page.posted[0].type, "cases:run");
  assert.deepStrictEqual(page.posted[0].indices, [1]);
  assert.strictEqual(page.posted[0].cases[1].expected, "12");
});

test("Run all posts every index; the buttons are disabled while running", () => {
  const page = mount();
  page.button("Run all").click();
  assert.deepStrictEqual(page.posted[0].indices, [0, 1]);
  page.button("Run all").click();
  assert.strictEqual(page.posted.length, 1, "a second click does nothing");
});

test("cases:running marks the tabs and the summary", () => {
  const page = mount();
  page.send({ type: "cases:running", indices: [1] });
  assert.ok(!page.$$(".tc-tab")[0].className.includes("running"));
  assert.ok(page.$$(".tc-tab")[1].className.includes("running"));
  assert.strictEqual(page.$(".tc-summary").textContent, "Running…");
});

test("cases:result, all passed: summary, green tabs, output and time", () => {
  const page = mount();
  page.finish([0, 1], result(), result({ actualOutput: "11", expectedOutput: "11" }));
  assert.strictEqual(page.$(".tc-summary").textContent, "2 / 2 passed");
  assert.ok(page.$(".tc-summary").className.includes("pass"));
  assert.ok(page.$$(".tc-tab")[1].className.includes("pass"));
  assert.match(page.verdict(), /✓ Passed {2}\(12 ms\)/);
});

test("cases:result jumps to the first failing case", () => {
  const page = mount();
  page.finish([0, 1], result(), result({ passed: false, actualOutput: "10", expectedOutput: "11" }));
  assert.strictEqual(page.$(".tc-summary").textContent, "1 / 2 passed");
  assert.ok(page.$$(".tc-tab")[1].className.includes("active"));
  assert.match(page.verdict(), /✗ Wrong answer/);
  assert.deepStrictEqual(page.$$(".tc-result pre").map((p) => p.textContent), ["10", "11"]);
});

test("a result for one case only touches that case", () => {
  const page = mount();
  page.finish([1], result({ passed: false }));
  assert.ok(!/pass|fail/.test(page.$$(".tc-tab")[0].className));
  assert.ok(page.$$(".tc-tab")[1].className.includes("fail"));
});

const VERDICTS = [
  ["runtime error", { passed: false, errorOutput: "Runtime error (SIGSEGV)" }, /✗ Runtime error/],
  ["time limit", { passed: false, timedOut: true }, /✗ Time limit exceeded/],
  ["no expected output", { hasExpected: false, expectedOutput: "" }, /✓ Ran \(no expected output to compare\)/],
  ["skipped", { passed: false, skipped: true, errorOutput: "because" }, /✗ Not run/]
];
for (const [name, over, pattern] of VERDICTS) {
  test(`verdict: ${name}`, () => {
    const page = mount();
    page.finish([0], result(over));
    assert.match(page.verdict(), pattern);
    if (over.errorOutput) assert.ok(page.$(".tc-result").textContent.includes(over.errorOutput));
  });
}

test("a compile error is shown once, instead of per-case results", () => {
  const page = mount();
  page.send({ type: "cases:result", indices: [0, 1], report: { compileError: "x.cpp:3: error: <boom>", results: [] } });
  assert.strictEqual(page.$(".tc-summary").textContent, "Compilation failed");
  assert.strictEqual(page.$(".tc-compile pre").textContent, "x.cpp:3: error: <boom>");
  assert.strictEqual(page.$(".tc-result"), null);
  assert.ok(!page.button("Run all").disabled, "can run again");
});

test("cases:set replaces cases and clears old results", () => {
  const page = mount();
  page.finish([0, 1], result(), result());
  page.send({ type: "cases:set", cases: [{ mode: "args", args: ["9", "[]"], expected: "" }], labels: ["n", "list"] });
  assert.deepStrictEqual(page.tabs(), ["Case 1", "+"]);
  assert.strictEqual(page.$$(".tc-label")[0].textContent, "n =");
  assert.strictEqual(page.$(".tc-summary").textContent, "");
});

test("raw mode: cases:toRaw is requested, cases:rawValue switches the case, and back", () => {
  const page = mount();
  page.button("Edit as raw input").click();
  assert.deepStrictEqual(page.posted.pop(), { type: "cases:toRaw", index: 0, args: ["3", "[1, 2]"] });
  page.send({ type: "cases:rawValue", index: 0, raw: "3\n1 2" });
  assert.deepStrictEqual(page.areas().map((a) => a.value), ["3\n1 2", "5"]);
  assert.strictEqual(page.posted.pop().cases[0].mode, "raw", "the switch is saved");
  page.button("Edit by argument").click();
  assert.deepStrictEqual(page.areas().map((a) => a.value), ["3", "[1, 2]", "5"]);
  assert.strictEqual(page.posted.pop().cases[0].mode, "args");
});

test("add, delete and reset", () => {
  const page = mount();
  page.button("+").click();
  assert.deepStrictEqual(page.tabs(), ["Case 1", "Case 2", "Case 3", "+"]);
  assert.deepStrictEqual(page.areas().map((a) => a.value), ["", "", ""]);
  assert.deepStrictEqual(page.posted.pop().cases[2], { mode: "args", args: ["", ""], raw: "", expected: "", display: "", custom: true });
  page.$$(".tc-tab")[0].click();
  page.button("Delete case").click();
  assert.deepStrictEqual(page.tabs(), ["Case 1", "Case 2", "+"]);
  assert.deepStrictEqual(page.posted.pop().cases.map((c) => c.args[0]), ["4", ""]);
  page.button("Reset to examples").click();
  assert.deepStrictEqual(page.posted.pop(), { type: "cases:reset" });
});

test("deleting a case while a run is in progress does not attach results to the wrong case",
  () => {
    const page = mount();
    page.button("Run all").click();
    page.button("Delete case").click(); // case 1 goes away; old case 2 is now case 1
    page.finish([0, 1], result({ passed: false, actualOutput: "OLD CASE 1" }), result({ actualOutput: "11", expectedOutput: "11" }));
    const shown = page.$(".tc-result");
    assert.ok(!shown || !shown.textContent.includes("OLD CASE 1"), "the remaining case shows the deleted case's result");
  }
);

test("values from the statement are inserted as text, never as markup", () => {
  const evil = '<img src=x onerror="alert(1)">';
  const page = mount({ labels: [evil], cases: [{ mode: "args", args: [evil], expected: evil, display: evil }] });
  page.finish([0], result({ actualOutput: evil }));
  assert.strictEqual(page.$("img"), null);
  assert.strictEqual(page.areas()[0].value, evil);
});

test("scriptJson neutralises </script>, <!-- and U+2028/2029 and still parses back", () => {
  const value = { a: "</script><script>alert(1)</script>", b: "<!-- x -->", c: "\u2028\u2029", d: "&amp;" };
  const json = scriptJson(value);
  assert.ok(!/[<>&\u2028\u2029]/.test(json), json);
  assert.deepStrictEqual(JSON.parse(json), value);
  assert.strictEqual(scriptJson(undefined), "null");
});
