"use strict";
/**
 * Require this before any extension module. It
 *  - points HOME / USERPROFILE / TMPDIR at a throw-away folder (removed on
 *    exit), so no test can touch the real home directory;
 *  - makes require("vscode") resolve to the fake API in ./vscode.js;
 *  - replaces the network libraries with offline stubs, always, so the suite
 *    behaves the same before and after `npm install`;
 *  - uses the real sanitize-html when it is installed, a tiny stand-in otherwise.
 */
const fs = require("fs");
const Module = require("module");
const os = require("os");
const path = require("path");

const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "dsa-ext-test-"));
const home = path.join(sandbox, "home");
const tmp = path.join(sandbox, "tmp");
fs.mkdirSync(home);
fs.mkdirSync(tmp);
Object.assign(process.env, { HOME: home, USERPROFILE: home, TMPDIR: tmp, TEMP: tmp, TMP: tmp, CCACHE_DISABLE: "1" });

// Bound now: the Windows simulation later replaces parts of `fs` and `process.platform`.
const removeTree = fs.rmSync.bind(fs);
process.on("exit", () => {
  try {
    removeTree(sandbox, { recursive: true, force: true });
  } catch {
    // a leftover temp folder must not turn a green run red
  }
});

const stub = (name) => path.join(__dirname, "stubs", `${name}.js`);
const ALWAYS = {
  vscode: path.join(__dirname, "vscode.js"),
  "node-fetch": stub("node-fetch"),
  "puppeteer-core": stub("puppeteer"),
  puppeteer: stub("puppeteer")
};
const WHEN_MISSING = { "sanitize-html": stub("sanitize-html") };

const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (Object.prototype.hasOwnProperty.call(ALWAYS, request)) return ALWAYS[request];
  if (Object.prototype.hasOwnProperty.call(WHEN_MISSING, request)) {
    try {
      return resolveFilename.call(this, request, ...rest);
    } catch {
      return WHEN_MISSING[request];
    }
  }
  return resolveFilename.call(this, request, ...rest);
};

// Offline by default; a test that needs responses installs its own global.fetch.
global.fetch = async (url) => {
  throw new Error(`The test tried to use the network: ${url}`);
};

module.exports = { vscode: require("./vscode.js"), sandbox, home, tmp };
