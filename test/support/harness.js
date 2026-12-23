"use strict";
/**
 * A tiny test runner. A test file calls test(name, fn) and the queue starts by
 * itself once the file has loaded. The last line of output is a machine-readable
 * summary for run-all.js.
 *
 *   test(name, fn)            normal test
 *   knownBug(name, why, fn)   a correct test the product currently fails; it is
 *                             reported as FAIL until the product is fixed
 *   skipIfMissing("g++")      inside a test: SKIP when that tool is not usable
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const RESULT_PREFIX = "##RESULT ";
const TEST_TIMEOUT_MS = 60000;

// Bound now: the Windows simulation speeds up the global timers later.
const realSetTimeout = setTimeout;
const realClearTimeout = clearTimeout;

const queue = [];
const counts = { pass: 0, fail: 0, skip: 0, known: 0 };
const strayErrors = [];

class Skip extends Error {}

function enqueue(entry) {
  if (queue.length === 0) setImmediate(runQueue);
  queue.push(entry);
}

function test(name, fn) {
  enqueue({ name, fn });
}

function knownBug(name, why, fn) {
  enqueue({ name, fn, why });
}

function skip(reason) {
  throw new Skip(reason);
}

const toolCache = new Map();
/** Runs the tool once: a stub on the PATH that cannot run (macOS java, Windows python3) counts as missing. */
function hasTool(command) {
  if (!toolCache.has(command)) {
    const versionFlag = /^javac?$/.test(command) ? "-version" : "--version";
    const probe = spawnSync(command, [versionFlag], { stdio: "ignore", timeout: 20000 });
    toolCache.set(command, !probe.error && probe.status === 0);
  }
  return toolCache.get(command);
}

function skipIfMissing(...commands) {
  for (const command of commands) {
    if (!hasTool(command)) skip(`${command} is not installed`);
  }
}

process.on("unhandledRejection", (error) => strayErrors.push(error));

function withTimeout(fn) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = realSetTimeout(() => reject(new Error(`test did not finish within ${TEST_TIMEOUT_MS} ms`)), TEST_TIMEOUT_MS);
  });
  return Promise.race([Promise.resolve().then(fn), limit]).finally(() => realClearTimeout(timer));
}

function describe(error) {
  const text = error && error.stack ? error.stack : String(error);
  return text.split("\n").slice(0, 14).map((line) => `      ${line}`).join("\n");
}

async function runQueue() {
  for (const { name, fn, why } of queue) {
    let error;
    try {
      await withTimeout(fn);
    } catch (e) {
      error = e;
    }
    // Let rejections nobody awaited surface while we still know which test caused them.
    // They are usually the reason for a failed assertion, so they are reported first.
    await new Promise((resolve) => setImmediate(resolve));
    if (strayErrors.length) error = strayErrors[0];
    strayErrors.length = 0;
    if (error instanceof Skip) {
      counts.skip += 1;
      console.log(`  SKIP  ${name} (${error.message})`);
    } else if (error) {
      counts.fail += 1;
      if (why) counts.known += 1;
      console.log(`  FAIL  ${name}`);
      if (why) console.log(`      KNOWN BUG: ${why}`);
      console.log(describe(error));
    } else {
      counts.pass += 1;
      console.log(`  ok    ${name}`);
      if (why) console.log("      This known bug looks fixed: turn knownBug() into test().");
    }
  }
  process.stdout.write(`${RESULT_PREFIX}${JSON.stringify(counts)}\n`, () => process.exit(counts.fail ? 1 : 0));
}

// ---------------------------------------------------------------------------
// Small helpers shared by the test files
// ---------------------------------------------------------------------------

let tempCounter = 0;
/** A fresh folder inside the sandbox created by register.js (removed on exit). */
function tempDir(name = "dir") {
  tempCounter += 1;
  const dir = path.join(process.env.TMPDIR, `t${tempCounter}-${name}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const wait = (ms) => new Promise((resolve) => realSetTimeout(resolve, ms));

/** Polls until `probe` returns something truthy and returns it. */
async function waitFor(probe, what = "condition", timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await probe();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await wait(10);
  }
}

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));

/** The command prefix ("abc" of "abc.openProblem") and settings section of the extension under test. */
function extensionIds() {
  const commandPrefix = manifest.contributes.commands[0].command.split(".")[0];
  const block = [].concat(manifest.contributes.configuration || [])[0] || {};
  const firstSetting = Object.keys(block.properties || {})[0];
  return { commandPrefix, configSection: firstSetting ? firstSetting.split(".")[0] : commandPrefix };
}

module.exports = {
  ROOT,
  RESULT_PREFIX,
  manifest,
  extensionIds,
  test,
  knownBug,
  skip,
  hasTool,
  skipIfMissing,
  tempDir,
  wait,
  waitFor
};
