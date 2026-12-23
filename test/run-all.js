"use strict";
/** Runs every test/**\/*.test.js in its own process. `node test/run-all.js runner` runs only files matching "runner". */
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { RESULT_PREFIX } = require("./support/harness");

const FILE_TIMEOUT_MS = 180000;
const filters = process.argv.slice(2);

function findTests(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return findTests(full);
    return entry.name.endsWith(".test.js") ? [full] : [];
  });
}

function runFile(file) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [file], { stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, FILE_TIMEOUT_MS);
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("close", (code) => {
      clearTimeout(timer);
      const lines = output.split("\n");
      const summary = lines.find((line) => line.startsWith(RESULT_PREFIX));
      // No summary means the file crashed or hung before finishing: that is a failure.
      const counts = summary ? JSON.parse(summary.slice(RESULT_PREFIX.length)) : { pass: 0, fail: 1, skip: 0, known: 0 };
      if (!summary) lines.push(`  FAIL  the file ${timedOut ? "timed out" : `exited early (code ${code})`}`);
      const details = lines.filter((line) => line && !line.startsWith(RESULT_PREFIX) && !line.startsWith("  ok    "));
      resolve({ counts, details, seconds: (Date.now() - started) / 1000 });
    });
  });
}

(async () => {
  const files = findTests(__dirname)
    .sort()
    .filter((file) => !filters.length || filters.some((text) => file.includes(text)));
  const total = { pass: 0, fail: 0, skip: 0, known: 0 };
  const started = Date.now();
  for (const file of files) {
    const { counts, details, seconds } = await runFile(file);
    for (const key of Object.keys(total)) total[key] += counts[key];
    const verdict = counts.fail ? "FAIL" : "PASS";
    const name = path.relative(__dirname, file).split(path.sep).join("/");
    console.log(`${verdict}  ${name}: ${counts.pass} passed, ${counts.fail} failed, ${counts.skip} skipped (${seconds.toFixed(1)}s)`);
    if (details.length) console.log(details.join("\n"));
  }
  console.log(
    `\nTotal: ${total.pass} passed, ${total.fail} failed (${total.known} of them known bugs), ${total.skip} skipped` +
      ` in ${files.length} files, ${((Date.now() - started) / 1000).toFixed(1)}s`
  );
  process.exitCode = total.fail || !files.length ? 1 : 0;
})();
