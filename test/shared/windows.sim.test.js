"use strict";
/**
 * SIMULATION, not an execution on Windows: process.platform, path, os, the
 * environment and the file system are replaced (see support/win32.js) so that
 * the shared modules take their Windows branches.
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { vscode } = require("../support/register");
const { ROOT, test, extensionIds } = require("../support/harness");
const bundledManifest = fs.readFileSync(path.join(ROOT, "browser-helper/manifest.json"), "utf8");
const sim = require("../support/win32").install();
const helper = require(path.join(ROOT, "out/practice/browserHelper.js"));

const { commandPrefix, configSection } = extensionIds();
const EXTENSION = "C:\\Users\\Me\\.vscode\\extensions\\practice";
const HELPER_HOME = "C:\\Users\\Me\\.dsa-practice\\browser-helper";
const URL_BASE = "https://example.org/problems/made-up/1";
const state = vscode.__state;

sim.disk.write(`${EXTENSION}\\browser-helper\\manifest.json`, bundledManifest);
sim.disk.write(`${EXTENSION}\\browser-helper\\content.js`, "// helper");

const context = { extensionPath: EXTENSION, globalState: { get: () => true, update: async () => {} } };
const open = (code) =>
  helper.openOnSite(vscode, context, { url: URL_BASE, code, language: "cpp", siteName: "Example", configSection, commandPrefix, label: "LBL" });

test("[win32-sim] HELPER_HOME is under %USERPROFILE%", () => {
  assert.strictEqual(helper.HELPER_HOME, HELPER_HOME);
});

test("[win32-sim] the URL cap is the short Windows one", () => {
  assert.strictEqual(helper.MAX_URL_LENGTH, 2000);
});

test("[win32-sim] openOnSite sends short code in a valid URL", async () => {
  state.opened.length = 0;
  const code = "int main() {\r\n\treturn 0;\r\n}\r\n";
  assert.strictEqual((await open(code)).fragmentSent, true);
  const url = new URL(state.opened[0]);
  assert.strictEqual(url.origin + url.pathname, URL_BASE);
  assert.strictEqual(helper.decodePayload(url.hash.replace("#dsa-paste=", "")).code, code);
});

test("[win32-sim] code over the cap: plain URL, code on the clipboard, user is told", async () => {
  state.opened.length = 0;
  state.messages.length = 0;
  const code = "int x;\n".repeat(400);
  assert.deepStrictEqual(await open(code), { opened: true, copied: true, fragmentSent: false });
  assert.deepStrictEqual(state.opened, [URL_BASE]);
  assert.strictEqual(state.clipboard, code);
  assert.match(state.messages[0].text, /too long/);
});

test("[win32-sim] set-up copies the helper to the Windows path and reveals it", async () => {
  state.messageAnswer = "Open the folder";
  const info = await helper.setupBrowserHelper(vscode, context, "LBL");
  assert.deepStrictEqual({ ...info, version: 0 }, { targetDir: HELPER_HOME, version: 0, copied: true });
  assert.strictEqual(sim.disk.read(`${HELPER_HOME}\\content.js`), "// helper");
  assert.strictEqual(state.clipboard, HELPER_HOME);
  const reveal = state.executed.find((c) => c.id === "revealFileInOS");
  assert.strictEqual(reveal.args[0].toString(true), "file:///C:/Users/Me/.dsa-practice/browser-helper/manifest.json");
});

test("[win32-sim] a second set-up keeps the installed copy", async () => {
  sim.disk.write(`${HELPER_HOME}\\content.js`, "// already there");
  const info = await helper.setupBrowserHelper(vscode, context, "LBL");
  assert.strictEqual(info.copied, false);
  assert.strictEqual(sim.disk.read(`${HELPER_HOME}\\content.js`), "// already there");
});
