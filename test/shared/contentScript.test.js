"use strict";
/** browser-helper/: the manifest, and content.js executed in a vm context against fake editors. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
require("../support/register");
const { ROOT, test, knownBug } = require("../support/harness");
const { Event, createClock, createDocument } = require("../support/dom");
const { encodePayload } = require(path.join(ROOT, "out/practice/browserHelper.js"));

const SOURCE = fs.readFileSync(path.join(ROOT, "browser-helper/content.js"), "utf8");
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, "browser-helper/manifest.json"), "utf8"));
const CODE = "class Solution {\n  int f() { return 1; } // ≤ 😀\n};\n";
const DRAFT = "// the site's saved draft";
const CHECK_MS = 500;

const fragment = (payload) => `#dsa-paste=${payload}`;
const encodeRaw = (object) => Buffer.from(JSON.stringify(object)).toString("base64url");

/** Runs content.js on a page with the given hash and body; returns what it did. */
function visit({ hash, body = "", globals = {} }) {
  const clock = createClock();
  const document = createDocument(`<body>${body}</body>`);
  const page = { clock, document, replaced: [], domReads: 0 };
  const window = {};
  page.window = window;
  Object.assign(window, globals);
  const location = { hash, pathname: "/problems/x/1", search: "?a=b", href: `https://example.org/problems/x/1?a=b${hash}` };
  const countingDocument = new Proxy(document, {
    get(target, name) {
      page.domReads += 1;
      return target[name];
    }
  });
  const context = vm.createContext({
    window,
    location,
    document: countingDocument,
    history: { state: { router: 1 }, replaceState: (...args) => page.replaced.push(args) },
    navigator: { platform: "Linux x86_64" },
    atob,
    TextDecoder,
    Event,
    Date: { now: () => clock.now },
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    setInterval: clock.setInterval,
    clearInterval: clock.clearInterval
  });
  new vm.Script(SOURCE).runInContext(context);
  page.toast = () => {
    const toast = document.querySelector("[role='status']");
    return toast ? toast.textContent : "";
  };
  return page;
}

/** Each fake editor: page body + globals, and get/set of its text the way the site itself would do it. */
const EDITORS = {
  Monaco(language) {
    const model = { text: DRAFT, getValue: () => model.text, getFullModelRange: () => "all", getLanguageId: () => language };
    const editor = {
      writes: 0,
      getModel: () => model,
      getOption: () => false,
      getDomNode: () => ({ getClientRects: () => [{}] }),
      hasTextFocus: () => false,
      pushUndoStop() {},
      executeEdits(_source, edits) {
        editor.writes += 1;
        model.text = edits[0].text;
      }
    };
    const monaco = { editor: { getModels: () => [model], getEditors: () => [editor], EditorOption: { readOnly: 1 } } };
    return { globals: { monaco }, get: () => model.text, siteSets: (text) => (model.text = text), writes: () => editor.writes };
  },
  Ace(language) {
    let text = DRAFT;
    let writes = 0;
    const ace = {
      getReadOnly: () => false,
      getValue: () => text,
      setValue(value) {
        writes += 1;
        text = value;
      },
      session: { getMode: () => ({ $id: `ace/mode/${language === "cpp" ? "c_cpp" : language}` }) }
    };
    return {
      body: '<div class="ace_editor"></div>',
      globals: { ace: { edit: () => ace } },
      get: () => text,
      siteSets: (value) => (text = value),
      writes: () => writes
    };
  },
  "CodeMirror 5"(language) {
    let text = DRAFT;
    let writes = 0;
    const cm = {
      getOption: (name) => (name === "mode" ? { cpp: "text/x-c++src", java: "text/x-java" }[language] : false),
      getValue: () => text,
      setValue(value) {
        writes += 1;
        text = value;
      }
    };
    return {
      body: '<div class="CodeMirror"></div>',
      attach: (page) => (page.document.querySelector(".CodeMirror").CodeMirror = cm),
      get: () => text,
      siteSets: (value) => (text = value),
      writes: () => writes
    };
  },
  "Codeforces textarea"() {
    const site = { body: '<textarea id="sourceCodeTextarea"></textarea>' };
    let writes = 0;
    site.attach = (page) => {
      site.area = page.document.querySelector("textarea");
      site.area.value = DRAFT;
      site.area.addEventListener("input", () => (writes += 1));
    };
    site.get = () => site.area.value;
    site.siteSets = (value) => (site.area.value = value);
    site.writes = () => writes;
    return site;
  }
};

function visitEditor(make, siteLanguage, payload = encodePayload(CODE, "cpp")) {
  const site = make(siteLanguage);
  const page = visit({ hash: fragment(payload), body: site.body, globals: site.globals });
  if (site.attach) site.attach(page); // like a site whose editor mounts after document_start
  page.clock.advance(CHECK_MS);
  return { site, page };
}

test("without our fragment: no timers, no DOM access, no history change", () => {
  for (const hash of ["", "#", "#section-2", "#dsa-paste", "#dsa-paste=", "#dsa-paste=%%%", "#x#dsa-paste=abc"]) {
    const page = visit({ hash });
    assert.strictEqual(page.clock.created(), 0, hash);
    assert.strictEqual(page.domReads, 0, hash);
    assert.deepStrictEqual(page.replaced, [], hash);
  }
});

test("with a fragment: the address bar loses exactly the fragment, history state is kept", () => {
  for (const separator of ["=", "%3D"]) {
    const page = visit({ hash: `#dsa-paste${separator}${encodePayload(CODE, "cpp")}` });
    assert.deepStrictEqual(page.replaced, [[{ router: 1 }, "", "/problems/x/1?a=b"]]);
  }
});

for (const [name, make] of Object.entries(EDITORS)) {
  test(`${name}: sets the code, re-applies it when the site restores its draft, then stops`, () => {
    const { site, page } = visitEditor(make, "cpp");
    assert.strictEqual(site.get(), CODE);
    site.siteSets(DRAFT);
    page.clock.advance(CHECK_MS);
    assert.strictEqual(site.get(), CODE, "re-applied");
    assert.strictEqual(site.writes(), 2);
    page.clock.advance(20000);
    assert.strictEqual(site.writes(), 2, "stable code is not written again");
    assert.strictEqual(page.clock.pending(), 0, "no timers left");
    assert.match(page.toast(), /Code pasted/);
    site.siteSets("my own edit");
    page.clock.advance(60000);
    assert.strictEqual(site.get(), "my own edit", "later edits by the user are left alone");
  });

  if (name === "Codeforces textarea") continue; // has no language to compare
  test(`${name}: another language is not overwritten, a warning is shown, switching then pastes`, () => {
    const { site, page } = visitEditor(make, "java");
    page.clock.advance(CHECK_MS * 6);
    assert.strictEqual(site.get(), DRAFT);
    assert.strictEqual(site.writes(), 0);
    assert.match(page.toast(), /Editor is set to .*Java.*your code is C\+\+/i);
  });
}

test("Undo in the notice puts back what the editor held before, and it stays", () => {
  const { site, page } = visitEditor(EDITORS.Ace, "cpp");
  page.clock.advance(CHECK_MS * 4);
  const undo = page.document.querySelector("[role='status'] button");
  assert.deepStrictEqual([undo.textContent, undo.style.display], ["Undo", ""]);
  undo.click();
  page.clock.advance(60000);
  assert.strictEqual(site.get(), DRAFT);
  assert.strictEqual(undo.style.display, "none");
});

test("typing in the editor stops the helper at once; page scripts and other fields do not", () => {
  const typeIn = (selector, init) => {
    const { site, page } = visitEditor(EDITORS.Ace, "cpp");
    const search = page.document.createElement("input");
    page.document.body.appendChild(search);
    page.document.querySelector(selector).dispatchEvent(new Event("keydown", { bubbles: true, isTrusted: true, key: "a", ...init }));
    site.siteSets("typed text");
    page.clock.advance(CHECK_MS);
    return site.get();
  };
  assert.strictEqual(typeIn(".ace_editor"), "typed text");
  assert.strictEqual(typeIn(".ace_editor", { isTrusted: false }), CODE, "an event made by the page");
  assert.strictEqual(typeIn(".ace_editor", { ctrlKey: true, key: "c" }), CODE, "copying is not editing");
  assert.strictEqual(typeIn("input"), CODE, "typing in a search box");
});

test("a page that keeps changing the editor is not fought forever", () => {
  const { site, page } = visitEditor(EDITORS.Ace, "cpp");
  for (let i = 0; i < 20; i += 1) {
    site.siteSets(`${DRAFT} ${i}`);
    page.clock.advance(CHECK_MS);
  }
  assert.strictEqual(site.writes(), 4);
  assert.match(page.toast(), /keeps changing the editor/);
});

test("Monaco: once the user switches to the right language the code is pasted", () => {
  const { site, page } = visitEditor(EDITORS.Monaco, "java");
  site.globals.monaco.editor.getModels()[0].getLanguageId = () => "cpp";
  page.clock.advance(CHECK_MS);
  assert.strictEqual(site.get(), CODE);
});

test("read-only and invisible editors are not touched", () => {
  const readOnly = EDITORS.Monaco("cpp");
  readOnly.globals.monaco.editor.getEditors()[0].getOption = () => true;
  const page = visit({ hash: fragment(encodePayload(CODE, "cpp")), globals: readOnly.globals });
  page.clock.advance(5000);
  assert.strictEqual(readOnly.get(), DRAFT);

  const hidden = EDITORS.Ace("cpp");
  const other = visit({ hash: fragment(encodePayload(CODE, "cpp")), body: hidden.body, globals: hidden.globals });
  const before = hidden.writes();
  hidden.siteSets(DRAFT);
  other.document.querySelector(".ace_editor").rendered = false;
  other.clock.advance(5000);
  assert.strictEqual(hidden.writes(), before);
});

test("no editor ever appears: gives up and leaves no timer behind", () => {
  const page = visit({ hash: fragment(encodePayload(CODE, "cpp")) });
  page.clock.advance(41000);
  assert.strictEqual(page.clock.pending(), 0);
});

test("malformed and non-v1 payloads are ignored", () => {
  const bad = {
    "not base64 JSON": "AAAA",
    "impossible base64 length": "A",
    "version 2": encodeRaw({ v: 2, code: CODE, lang: "cpp" }),
    "no version": encodeRaw({ code: CODE, lang: "cpp" }),
    "code is not a string": encodeRaw({ v: 1, code: { a: 1 }, lang: "cpp" }),
    "empty code": encodeRaw({ v: 1, code: "", lang: "cpp" }),
    "null payload": encodeRaw(null)
  };
  for (const [name, payload] of Object.entries(bad)) {
    const { site, page } = visitEditor(EDITORS["CodeMirror 5"], "cpp", payload);
    page.clock.advance(5000);
    assert.strictEqual(site.get(), DRAFT, name);
    assert.strictEqual(page.clock.created(), 0, `${name}: no timer`);
  }
});

test("an oversized payload is ignored",
  () => {
    const { site } = visitEditor(EDITORS["CodeMirror 5"], "cpp", encodePayload("x".repeat(3 * 1024 * 1024), "cpp"));
    assert.ok(site.get() === DRAFT, `the editor received ${site.get().length} characters`);
  }
);

test("the script cannot reach the network, storage or a submit button", () => {
  const banned = ["fetch(", "XMLHttpRequest", "WebSocket", "sendBeacon", ".click(", "localStorage", "document.cookie", "innerHTML"];
  for (const word of banned) assert.ok(!SOURCE.includes(word), `content.js must not contain ${word}`);
});

test("manifest: MV3, exactly the four sites, MAIN world at document_start, no privileges", () => {
  assert.strictEqual(MANIFEST.manifest_version, 3);
  assert.strictEqual(MANIFEST.content_scripts.length, 1);
  const [script] = MANIFEST.content_scripts;
  assert.deepStrictEqual([...script.matches].sort(), [
    "https://codeforces.com/*",
    "https://leetcode.com/*",
    "https://takeuforward.org/*",
    "https://www.geeksforgeeks.org/*"
  ]);
  assert.deepStrictEqual(script.js, ["content.js"]);
  assert.strictEqual(script.world, "MAIN");
  assert.strictEqual(script.run_at, "document_start");
  for (const key of ["permissions", "optional_permissions", "host_permissions", "background"]) assert.ok(!(key in MANIFEST), key);
});
