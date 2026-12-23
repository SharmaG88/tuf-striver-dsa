"use strict";
/** out/problemPanel.js: the generated HTML, and its script run under the fake DOM. */
const assert = require("assert");
const { vscode, out } = require("./support");
const { test } = require("../support/harness");
const { Element, createWebview } = require("../support/dom");
const { ProblemPanel } = out("problemPanel.js");

// This panel's script uses element.dataset, which the shared fake DOM does not have.
Object.defineProperty(Element.prototype, "dataset", {
  get() {
    const attribute = (key) => `data-${key}`;
    return new Proxy({}, {
      get: (_, key) => this.getAttribute(attribute(key)) ?? undefined,
      set: (_, key, value) => (this.setAttribute(attribute(key), value), true)
    });
  }
});

const EVIL = `</script><script>alert("x")</script><img src=x onerror='alert(1)'> "quoted" & 'single' <!--`;
const LINKS = { leetcodeUrl: "https://leetcode.com/problems/x/", gfgUrl: "https://www.geeksforgeeks.org/problems/x/1", tufUrl: "https://takeuforward.org/x" };
const CASES = [{ mode: "raw", args: [], raw: "1", expected: "2" }, { mode: "raw", args: [], raw: "3", expected: "4" }];

function show(problem = {}, details = {}, state = {}) {
  const calls = [];
  const handlers = new Proxy({}, { get: (_, name) => async (...args) => void calls.push([name, ...args.slice(1)]) });
  const view = new ProblemPanel(handlers);
  view.show({ id: "x", title: "X", difficulty: "Easy", ...problem }, details, { cases: CASES, ...state });
  return { view, calls, panel: vscode.__state.panels[vscode.__state.panels.length - 1] };
}

/** Parses the page, checks the nonce like a browser would, and runs its script. */
function mount(shown) {
  const page = createWebview(shown.panel.webview.html);
  const csp = page.$("meta[http-equiv]").getAttribute("content");
  for (const script of page.$$("script")) {
    assert.ok(csp.includes(`script-src 'nonce-${script.getAttribute("nonce")}'`), "the nonce matches the CSP");
    page.run(script.textContent);
  }
  return page;
}
const labels = (page) => page.$$("button").map((b) => b.textContent.trim());

test("one script with a fresh nonce; the CSP blocks everything else; no inline handlers", () => {
  const nonces = [show(), show()].map((shown) => {
    const page = mount(shown);
    assert.strictEqual(page.$$("script").length, 1);
    const inline = page.$$("*").flatMap((el) => [...el.attributes.keys()]).filter((name) => /^on/i.test(name));
    assert.deepStrictEqual(inline, []);
    const csp = page.$("meta[http-equiv]").getAttribute("content");
    assert.match(csp, /default-src 'none'/);
    assert.doesNotMatch(/script-src[^;]*/.exec(csp)[0], /unsafe|\*|https?:/);
    return page.$("script").getAttribute("nonce");
  });
  assert.match(nonces[0], /^[0-9a-f]{32}$/);
  assert.notStrictEqual(nonces[0], nonces[1]);
});

test("hostile titles, tags, samples, cases and labels stay text", () => {
  const page = mount(
    show(
      { title: EVIL, difficulty: EVIL, groupName: EVIL, subtopicName: EVIL, duration: EVIL, patternTags: [EVIL], leetcodeId: EVIL },
      { topicTags: [EVIL], samples: [{ input: "1", display: EVIL, output: EVIL }] },
      { cases: [{ mode: "args", args: [EVIL], raw: "", expected: EVIL }], labels: [EVIL], hints: { args: EVIL } }
    )
  );
  assert.strictEqual(page.$$("script").length, 1);
  assert.strictEqual(page.$("img"), null);
  assert.strictEqual(page.$("h1").textContent, EVIL);
  assert.deepStrictEqual(page.$$(".sample-box pre").map((p) => p.textContent), [EVIL, EVIL]);
  assert.deepStrictEqual(page.$$("#tc-root textarea").map((a) => a.value), [EVIL, EVIL]);
});

test("one button per linked platform, a Find button for a missing one", () => {
  const all = labels(mount(show(LINKS)));
  for (const name of ["LeetCode", "GfG", "TUF"]) assert.ok(all.includes(`Open on ${name}`), name);
  assert.ok(!all.some((label) => label.startsWith("Find on")));
  const lcOnly = labels(mount(show({ leetcodeUrl: LINKS.leetcodeUrl })));
  assert.ok(lcOnly.includes("Open on LeetCode") && lcOnly.includes("Find on GfG"));
  assert.ok(!lcOnly.includes("Open on GfG") && !lcOnly.includes("Open on TUF"));
  const tufOnly = mount(show({ tufUrl: LINKS.tufUrl }));
  assert.strictEqual(tufOnly.$(".actions button").textContent, "Open on TUF", "the first button");
  assert.strictEqual(tufOnly.$$("[data-site]").length, 1);
});

test("site, find and link buttons tell the extension what was clicked", async () => {
  const shown = show({ ...LINKS, gfgUrl: "", youtubeUrl: "https://youtu.be/x" });
  const page = mount(shown);
  for (const label of ["Open on LeetCode", "Open on TUF", "Find on GfG", "Striver Video"]) page.button(label).click();
  for (const message of page.posted) await shown.panel.__receive(message);
  assert.deepStrictEqual(shown.calls, [["onOpenOnSite", "leetcode"], ["onOpenOnSite", "takeuforward"], ["onFindOnPlatform", "gfg"], ["onOpenExternalUrl"]]);
});

test("the star and the solved badge follow the state messages", () => {
  const page = mount(show({}, {}, { status: "attempted", favorite: false }));
  assert.strictEqual(page.$("#starBtn").textContent, "☆");
  page.$("#starBtn").click();
  assert.deepStrictEqual(page.posted, [{ type: "toggleFavorite" }]);
  page.send({ type: "state", favorite: true });
  assert.strictEqual(page.$("#starBtn").textContent, "★");
  assert.strictEqual(page.$("#statusBadge").textContent, "ATTEMPTED", "the other half is unchanged");
  page.send({ type: "state", status: "solved" });
  assert.strictEqual(page.$("#statusBadge").textContent, "SOLVED");
  assert.strictEqual(page.$("#statusBadge").className, "badge solved");
  assert.deepStrictEqual([page.$("#solveBtn").disabled, page.$("#unsolveBtn").disabled], [true, false]);
  page.send({ type: "state", status: "unsolved" });
  assert.strictEqual(page.$("#statusBadge").className, "badge unsolved");
  assert.deepStrictEqual([page.$("#solveBtn").disabled, page.$("#unsolveBtn").disabled], [false, true]);
  assert.strictEqual(page.$("#solveBtn").textContent, "Mark as Solved");
});

test("the timer badge ticks, shows a pause, and is hidden when the timer is off", () => {
  const page = mount(show({}, {}, { seconds: 65, running: true, timerEnabled: true }));
  assert.match(page.$("#timerBadge").textContent, /01:05$/);
  page.send({ type: "tick", seconds: 3700, running: false, timerEnabled: true });
  assert.match(page.$("#timerBadge").textContent, /1:01:40$/);
  assert.match(page.$("#timerBadge").className, /paused/);
  page.$("#timerBadge").click();
  assert.deepStrictEqual(page.posted, [{ type: "toggleTimer" }]);
  assert.strictEqual(mount(show({}, {}, { timerEnabled: false })).$("#timerBadge").hidden, true);
});

test("Run All Test Cases runs the cases on the screen, including an edit not saved yet", () => {
  const page = mount(show());
  page.type(page.$("#tc-root textarea"), "42");
  page.button("Run All Test Cases").click();
  const run = page.posted.filter((m) => m.type === "cases:run");
  assert.strictEqual(run.length, 1);
  assert.deepStrictEqual(run[0].cases.map((c) => c.raw), ["42", "3"]);
  assert.deepStrictEqual(run[0].indices, [0, 1]);
  assert.ok(!page.posted.some((m) => m.type === "runSamples"));
});

test("samples show the statement's text when there is one, the raw input otherwise", () => {
  const samples = [{ input: "3\n4", display: "a = 3, b = 4", output: "15" }, { input: "7", output: "8" }];
  const page = mount(show({}, { samples }));
  assert.deepStrictEqual(page.$$(".sample-box pre").map((p) => p.textContent), ["a = 3, b = 4", "15", "7", "8"]);
});

test("argument boxes are labelled and 'Edit as raw input' reaches the extension with the values", async () => {
  const shown = show({}, {}, { cases: [{ mode: "args", args: ["3", "[1]"], raw: "", expected: "" }], labels: ["n", "arr[]"] });
  const page = mount(shown);
  assert.deepStrictEqual(page.$$(".tc-field .tc-label").slice(0, 2).map((l) => l.textContent), ["n =", "arr[] ="]);
  page.button("Edit as raw input").click();
  await shown.panel.__receive(page.posted[0]);
  assert.deepStrictEqual(shown.calls[0].slice(0, 1).concat(shown.calls[0].slice(2)), ["onCasesToRaw", 0, ["3", "[1]"]]);
});

test("nothing inside the statement can act as one of the panel's buttons", () => {
  const page = mount(show({}, { statementHtml: '<p><button id="trap" data-send="markSolved">x</button></p>' }));
  page.$("#trap").click();
  assert.deepStrictEqual(page.posted, []);
});
