"use strict";
/** browser-helper/content.js on a LeetCode-like page: what Undo restores, and moving to another problem. The rest is in contentScript.test.js. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
require("../support/register");
const { ROOT, test } = require("../support/harness");
const { Event, createClock, createDocument } = require("../support/dom");
const { encodePayload } = require(path.join(ROOT, "out/practice/browserHelper.js"));

const SOURCE = fs.readFileSync(path.join(ROOT, "browser-helper/content.js"), "utf8");
const CODE = "class Solution {};";
const CHECK_MS = 500;

/** The page of one problem with a fake Monaco editor, which can also mount later. */
function visit({ mounted = true } = {}) {
  const clock = createClock();
  const document = createDocument("<body></body>");
  const hash = `#dsa-paste=${encodePayload(CODE, "cpp")}`;
  const location = { origin: "https://leetcode.com", hash };
  const goTo = (pathname) => Object.assign(location, { pathname, search: "", href: `https://leetcode.com${pathname}` });
  goTo("/problems/two-sum/");
  const model = { text: "", getValue: () => model.text, getFullModelRange: () => "all", getLanguageId: () => "cpp" };
  const editor = {
    getModel: () => model,
    getOption: () => false,
    getDomNode: () => ({ getClientRects: () => [{}] }),
    hasTextFocus: () => false,
    pushUndoStop() {},
    executeEdits: (_source, [edit]) => (model.text = edit.text)
  };
  const window = { location };
  const page = {
    clock,
    model,
    goTo,
    mount: () => (window.monaco = { editor: { getModels: () => [model], getEditors: () => [editor], EditorOption: { readOnly: 1 } } }),
    undo: () => document.querySelector("[role='status'] button").click()
  };
  if (mounted) page.mount();
  const { setTimeout, clearTimeout, setInterval, clearInterval } = clock;
  const history = { state: null, replaceState: (_state, _title, url) => Object.assign(location, { hash: "", href: `https://leetcode.com${url}` }) };
  const globals = { window, location, document, history, navigator: { platform: "Linux" }, atob, TextDecoder, Event, Date: { now: () => clock.now } };
  new vm.Script(SOURCE).runInNewContext({ ...globals, setTimeout, clearTimeout, setInterval, clearInterval });
  return page;
}

test("Undo restores the draft the site loaded after the first paste", () => {
  const page = visit();
  assert.strictEqual(page.model.text, CODE);
  page.model.text = "// my saved draft";
  page.clock.advance(CHECK_MS * 8);
  assert.strictEqual(page.model.text, CODE, "pasted again over the draft");
  page.undo();
  assert.strictEqual(page.model.text, "// my saved draft");
});

test("moving to another problem before the editor appears: nothing is pasted there", () => {
  const page = visit({ mounted: false });
  page.clock.advance(CHECK_MS * 2);
  page.goTo("/problems/valid-anagram/");
  page.model.text = "// another problem";
  page.mount();
  page.clock.advance(60000);
  assert.strictEqual(page.model.text, "// another problem");
  assert.strictEqual(page.clock.pending(), 0, "no timers left");
});

test("moving to another problem right after the paste: its editor is left alone", () => {
  const page = visit();
  page.goTo("/problems/valid-anagram/");
  page.model.text = "// another problem";
  page.clock.advance(60000);
  assert.strictEqual(page.model.text, "// another problem");
});

test("another tab of the same problem (LeetCode adds /description/) still gets the code", () => {
  const page = visit({ mounted: false });
  page.goTo("/problems/two-sum/description/");
  page.mount();
  page.clock.advance(CHECK_MS * 2);
  assert.strictEqual(page.model.text, CODE);
});
