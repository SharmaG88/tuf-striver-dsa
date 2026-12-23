"use strict";
/** "Open on the site with my code": payload, URL, helper installation, messages. HOME is a temp folder (register.js). */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { vscode, home } = require("../support/register");
const { ROOT, test, tempDir, extensionIds } = require("../support/harness");
const helper = require(path.join(ROOT, "out/practice/browserHelper.js"));

const { commandPrefix, configSection } = extensionIds();
const BUNDLED = path.join(ROOT, "browser-helper");
const URL_BASE = "https://example.org/problems/made-up/1";
const state = vscode.__state;

const SAMPLES = {
  plain: "class Solution {\n  public:\n    int f(int n) { return n + 1; }\n};\n",
  unicode: "// naïve — ≤ ≥ → 日本語 😀\nstring s = \"héllo\";\n",
  "tabs and CRLF": "int main() {\r\n\tif (a < b && c > d) {\r\n\t\tprintf(\"%d\\n\", x);\r\n\t}\r\n}\r\n",
  symbols: "a+b/c==d?e:f; #include <x> // 100% & \"quotes\" 'single' `tick` \\ back",
  long: "int x = 0; // filler\n".repeat(2500)
};

const readVersion = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")).version;

for (const [name, code] of Object.entries(SAMPLES)) {
  test(`payload round trip: ${name}`, () => {
    const payload = helper.encodePayload(code, "cpp");
    assert.match(payload, /^[A-Za-z0-9_-]+$/, "base64url alphabet only");
    assert.deepStrictEqual(helper.decodePayload(payload), { v: 1, code, lang: "cpp" });
  });

  test(`the URL reaches the OS byte for byte: ${name}`, async () => {
    for (const base of [URL_BASE, "https://example.org/p/x?source=a-b&n=1"]) {
      const url = helper.buildPasteUrl(base, code, "cpp", Infinity);
      const uri = helper.toExternalUri(vscode, url);
      state.opened.length = 0;
      await vscode.env.openExternal(uri);
      assert.deepStrictEqual(state.opened, [url]);
      assert.match(uri.toString(), /#dsa-paste%3D[A-Za-z0-9_-]+$/, "even the strict spelling is one the helper accepts");
    }
  });
}

test("buildPasteUrl replaces an existing fragment", () => {
  const url = helper.buildPasteUrl(`${URL_BASE}#old`, "x", "cpp");
  assert.ok(url.startsWith(`${URL_BASE}#dsa-paste=`));
  assert.ok(!url.includes("#old"));
});

test("buildPasteUrl: exactly at the cap is allowed, one over gives null", () => {
  const url = helper.buildPasteUrl(URL_BASE, "abc", "cpp");
  assert.strictEqual(helper.buildPasteUrl(URL_BASE, "abc", "cpp", url.length), url);
  assert.strictEqual(helper.buildPasteUrl(URL_BASE, "abc", "cpp", url.length - 1), null);
});

test("toExternalUri without a fragment is a plain parse", () => {
  assert.strictEqual(helper.toExternalUri(vscode, URL_BASE).toString(true), URL_BASE);
});

test("compareVersions compares numerically", () => {
  assert.strictEqual(helper.compareVersions("1.0.10", "1.0.9"), 1);
  assert.strictEqual(helper.compareVersions("1.0", "1.0.0"), 0);
  assert.strictEqual(helper.compareVersions("0.9", "1"), -1);
  assert.strictEqual(helper.compareVersions(null, "0.0.1"), -1);
});

test("the helper folder is under the home directory", () => {
  assert.strictEqual(helper.HELPER_HOME, path.join(home, ".dsa-practice", "browser-helper"));
});

test("installHelperFiles copies once, keeps an equal or newer copy, replaces an older one", () => {
  const target = path.join(tempDir("helper"), "installed");
  const content = path.join(target, "content.js");
  assert.strictEqual(helper.installHelperFiles(BUNDLED, target).copied, true);
  assert.strictEqual(fs.readFileSync(content, "utf8"), fs.readFileSync(path.join(BUNDLED, "content.js"), "utf8"));

  const setVersion = (version) => {
    const manifest = JSON.parse(fs.readFileSync(path.join(target, "manifest.json"), "utf8"));
    fs.writeFileSync(path.join(target, "manifest.json"), JSON.stringify({ ...manifest, version }));
    fs.writeFileSync(content, "// installed earlier");
  };
  for (const version of [readVersion(BUNDLED), "999.0.0"]) {
    setVersion(version);
    assert.deepStrictEqual(helper.installHelperFiles(BUNDLED, target), { targetDir: target, version, copied: false });
    assert.strictEqual(fs.readFileSync(content, "utf8"), "// installed earlier");
  }
  setVersion("0.0.1");
  assert.deepStrictEqual(helper.installHelperFiles(BUNDLED, target), { targetDir: target, version: readVersion(BUNDLED), copied: true });
  assert.notStrictEqual(fs.readFileSync(content, "utf8"), "// installed earlier");
});

test("installHelperFiles explains a missing bundle", () => {
  assert.throws(() => helper.installHelperFiles(tempDir("empty"), tempDir("target")), /browser helper is missing/);
});

function setup() {
  state.messages.length = 0;
  state.opened.length = 0;
  state.executed.length = 0;
  state.messageAnswer = undefined;
  state.clipboard = "before";
  state.config = {};
  return vscode.makeContext(tempDir("ctx"), ROOT);
}

const open = (context, over) =>
  helper.openOnSite(vscode, context, {
    url: URL_BASE, code: "int x;", language: "cpp", siteName: "Example", configSection, commandPrefix, label: "LBL", ...over
  });

test("openOnSite: clipboard, paste URL, and the set-up hint the first time only", async () => {
  const context = setup();
  assert.deepStrictEqual(await open(context), { opened: true, copied: true, fragmentSent: true });
  assert.strictEqual(state.clipboard, "int x;");
  const [base, payload] = state.opened[0].split("#dsa-paste=");
  assert.strictEqual(base, URL_BASE);
  assert.deepStrictEqual(helper.decodePayload(payload), { v: 1, code: "int x;", lang: "cpp" });
  assert.match(state.messages[0].text, /set up the browser helper once/);
  await open(context);
  assert.strictEqual(state.messages.length, 2);
  assert.doesNotMatch(state.messages[1].text, /set up the browser helper once/);
});

test("openOnSite: accepting the hint starts the set-up command", async () => {
  const context = setup();
  state.messageAnswer = "Set up auto-paste";
  await open(context);
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(state.executed.some((c) => c.id === `${commandPrefix}.setupBrowserHelper`));
});

test("openOnSite: setting off opens the plain URL and still copies", async () => {
  const context = setup();
  state.config[`${configSection}.autoPasteInBrowser`] = false;
  assert.deepStrictEqual(await open(context), { opened: true, copied: true, fragmentSent: false });
  assert.deepStrictEqual(state.opened, [URL_BASE]);
  assert.strictEqual(state.clipboard, "int x;");
});

test("openOnSite: without code the clipboard is left alone", async () => {
  for (const code of [null, "", "  \n"]) {
    const context = setup();
    assert.deepStrictEqual(await open(context, { code }), { opened: true, copied: false, fragmentSent: false });
    assert.deepStrictEqual(state.opened, [URL_BASE]);
    assert.strictEqual(state.clipboard, "before");
  }
});

test("openOnSite: code beyond the URL cap falls back to the clipboard and says so", async () => {
  const context = setup();
  const code = "x".repeat(helper.MAX_URL_LENGTH);
  assert.strictEqual((await open(context, { code })).fragmentSent, false);
  assert.deepStrictEqual(state.opened, [URL_BASE]);
  assert.strictEqual(state.clipboard, code);
  assert.match(state.messages[0].text, /too long/);
});

test("setupBrowserHelper installs under HOME, copies the path and can reveal the folder", async () => {
  const context = setup();
  state.messageAnswer = "Open the folder";
  const info = await helper.setupBrowserHelper(vscode, context, "LBL");
  assert.strictEqual(info.targetDir, helper.HELPER_HOME);
  assert.ok(fs.existsSync(path.join(helper.HELPER_HOME, "content.js")));
  assert.strictEqual(state.clipboard, helper.HELPER_HOME);
  assert.ok(/Load unpacked/.test(state.messages[0].text) && state.messages[0].text.includes(helper.HELPER_HOME));
  const reveal = state.executed.find((c) => c.id === "revealFileInOS");
  assert.strictEqual(reveal.args[0].fsPath, path.join(helper.HELPER_HOME, "manifest.json"));
});
