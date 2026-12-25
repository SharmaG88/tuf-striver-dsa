"use strict";
/** out/problemPanel.js: the generated HTML, and its script run under the fake DOM. */
const assert = require("assert");
const { vscode, out } = require("./support");
const { test } = require("../support/harness");
const { Element, Event, createWebview } = require("../support/dom");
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

test("one ghost button per linked platform in OPEN, Find in overflow for missing platforms", () => {
  const pageAll = mount(show(LINKS));
  const openLabels = pageAll.$$(".links-section .btn-ghost").map((b) => b.textContent.trim());
  for (const name of ["LeetCode", "GfG", "TUF"]) assert.ok(openLabels.some((l) => l.startsWith(name)), name);
  assert.ok(!labels(pageAll).some((label) => label.startsWith("Find on")));
  const lcOnly = mount(show({ leetcodeUrl: LINKS.leetcodeUrl }));
  const lcOpen = lcOnly.$$(".links-section .btn-ghost").map((b) => b.textContent.trim());
  const lcOverflow = lcOnly.$$("#moreMenu .menu-item").map((b) => b.textContent.trim());
  assert.ok(lcOpen.some((l) => l.startsWith("LeetCode")) && lcOverflow.includes("Find on GfG"));
  assert.ok(!lcOpen.some((l) => l.startsWith("GfG")) && !lcOpen.some((l) => l.startsWith("TUF")));
  const tufOnly = mount(show({ tufUrl: LINKS.tufUrl }));
  assert.strictEqual(tufOnly.$("#submitPrimaryBtn").textContent, "Submit to takeUforward");
  assert.strictEqual(tufOnly.$$("[data-site]").length, 1);
});

test("site, find and link buttons tell the extension what was clicked", async () => {
  const shown = show({ ...LINKS, gfgUrl: "", youtubeUrl: "https://youtu.be/x" });
  const page = mount(shown);
  for (const label of ["LeetCode ↗", "TUF ↗", "Find on GfG", "Striver Video", "Submit to LeetCode"]) page.button(label).click();
  for (const message of page.posted) await shown.panel.__receive(message);
  assert.deepStrictEqual(shown.calls, [["onOpenOnSite", "leetcode"], ["onOpenOnSite", "takeuforward"], ["onFindOnPlatform", "gfg"], ["onOpenExternalUrl"], ["onSubmitLeetCode"]]);
});

test("the star and the single status toggle pill follow state messages and toggle solved/unsolved", () => {
  const page = mount(show({}, {}, { status: "attempted", favorite: false }));
  assert.strictEqual(page.$("#starBtn").textContent, "☆");
  page.$("#starBtn").click();
  assert.deepStrictEqual(page.posted, [{ type: "toggleFavorite" }]);
  page.send({ type: "state", favorite: true });
  assert.strictEqual(page.$("#starBtn").textContent, "★");
  assert.strictEqual(page.$("#statusToggleBtn").textContent, "◐ Attempted");
  page.$("#statusToggleBtn").click();
  assert.deepStrictEqual(page.posted[1], { type: "markSolved" });
  page.send({ type: "state", status: "solved" });
  assert.strictEqual(page.$("#statusToggleBtn").textContent, "✓ Solved");
  assert.strictEqual(page.$("#statusToggleBtn").className, "status-pill solved");
  page.$("#statusToggleBtn").click();
  assert.deepStrictEqual(page.posted[2], { type: "markUnsolved" });
  page.send({ type: "state", status: "unsolved" });
  assert.strictEqual(page.$("#statusToggleBtn").className, "status-pill unsolved");
  assert.strictEqual(page.$("#statusToggleBtn").textContent, "○ Unsolved");
});

test("breadcrumbs, deduplicated tags, split submit dropdown, and Escape/outside-click close menus", () => {
  const page = mount(show(
    {
      sheetType: "a2z",
      stepNumber: 3,
      groupName: "Arrays",
      subtopicNumber: 2,
      subtopicName: "Logic Building",
      duration: "13 min",
      leetcodeUrl: LINKS.leetcodeUrl,
      leetcodeId: "283",
      patternTags: ["Pattern: Two Pointer"]
    },
    { topicTags: ["Array", "Arrays", "Two Pointers"] }
  ));
  assert.strictEqual(page.$(".breadcrumb").textContent, "Striver A2Z › 3. Arrays › 2. Logic Building");
  const chips = page.$$(".tag-chip").map((el) => el.textContent);
  assert.deepStrictEqual(chips, ["Two Pointers"]);
  assert.strictEqual(mount(show({ groupName: "Arrays" }, { topicTags: ["Array", "Arrays"] })).$(".tag-row"), null);

  // Fallback primary submit when unlinked is Match & Submit on CF
  const unlinked = mount(show({}));
  assert.strictEqual(unlinked.$("#submitPrimaryBtn").textContent, "Match & Submit on CF");

  // Dropdown open/close via caret, outside click, and Escape
  assert.strictEqual(page.$("#submitMenu").hidden, true);
  page.$("#submitCaretBtn").click();
  assert.strictEqual(page.$("#submitMenu").hidden, false);
  page.$(".title").dispatchEvent(new Event("click", { bubbles: true }));
  assert.strictEqual(page.$("#submitMenu").hidden, true);

  page.$("#moreMenuBtn").click();
  assert.strictEqual(page.$("#moreMenu").hidden, false);
  page.document.body.dispatchEvent(new Event("keydown", { bubbles: true, key: "Escape" }));
  assert.strictEqual(page.$("#moreMenu").hidden, true);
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

test("theory mode renders reading layout, promotes video/editorial CTAs, hides coding controls, and toggles Unread/Completed", async () => {
  const shown = show(
    {
      id: "breaking-the-myth",
      title: "Breaking The Myth",
      difficulty: "Easy",
      itemType: "theory",
      duration: "8 min",
      tufUrl: "https://takeuforward.org/learning/dsa/breaking-the-myth",
      blogUrl: "https://takeuforward.org/blogs/x",
      youtubeUrl: "https://www.youtube.com/watch?v=1ie4NCszbKQ"
    },
    { samples: [], statementHtml: '<div class="tuf-takeaway-card"><p>Core idea</p></div>' },
    { cases: [], status: "unsolved" }
  );
  const page = mount(shown);

  // Header swaps
  assert.strictEqual(page.$(".diff-badge.theory").textContent, "Theory");
  assert.strictEqual(page.$(".meta-inline").textContent, "~8 min read");
  assert.strictEqual(page.$("#statusToggleBtn").textContent, "○ Unread");
  assert.strictEqual(page.$("#theoryFooterCompleteBtn").textContent, "Mark as Completed");

  // Coding controls hidden
  assert.strictEqual(page.$("#runAllBtn"), null);
  assert.strictEqual(page.$("#submitPrimaryBtn"), null);
  assert.strictEqual(page.$("#tc-root"), null);
  assert.ok(!page.$$("h3").some((h) => h.textContent === "Sample Testcases"));
  assert.ok(!page.$$(".row-label").some((l) => l.textContent === "LEARN"));

  // Primary 2-col theory CTAs & OPEN row
  assert.strictEqual(page.$("#theoryVideoBtn").textContent, "▶ Watch Video");
  assert.strictEqual(page.$("#theoryBlogBtn").textContent, "▤ Read Editorial / Blog");
  const openLabels = page.$$(".links-section .btn-ghost").map((b) => b.textContent.trim());
  assert.deepStrictEqual(openLabels, ["TUF ↗", "Copy Link"]);

  // Toggle status & copy link wiring
  page.$("#theoryFooterCompleteBtn").click();
  page.send({ type: "state", status: "solved" });
  assert.strictEqual(page.$("#statusToggleBtn").textContent, "✓ Completed");
  assert.strictEqual(page.$("#theoryFooterCompleteBtn").textContent, "Completed ✓");
  page.button("Copy Link").click();
  assert.deepStrictEqual(page.posted[0], { type: "markSolved" });
  assert.deepStrictEqual(page.posted[1], { type: "copyLink", url: "https://takeuforward.org/learning/dsa/breaking-the-myth" });
  for (const message of page.posted) await shown.panel.__receive(message);
  assert.deepStrictEqual(shown.calls, [["onMarkStatus", "solved"], ["onCopyLink", "https://takeuforward.org/learning/dsa/breaking-the-myth"]]);

  // Automatic detection without explicit itemType (no judge link & no testcases), and no-video fallback
  const autoBlogOnly = mount(show({ blogUrl: "https://takeuforward.org/blogs/x", youtubeUrl: "" }, { samples: [] }, { cases: [] }));
  assert.strictEqual(autoBlogOnly.$(".diff-badge.theory").textContent, "Theory");
  assert.strictEqual(autoBlogOnly.$("#theoryEditorialBtn").textContent, "▤ Read Editorial");
  assert.deepStrictEqual(autoBlogOnly.$$(".links-section .btn-ghost").map((b) => b.textContent.trim()), ["Copy Link"]);
  assert.strictEqual(mount(show({}, { samples: [] }, { cases: [] })).$(".links-section"), null);
});
