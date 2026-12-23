"use strict";
/**
 * Runs the test cases of a LeetCode problem. Cases with `args` go through the
 * generated program of lcHarness.js (C++ only); every other case is sent to the
 * user's own program as standard input, like on the other platforms.
 */
const fs = require("node:fs/promises");
const { compileAndPrepare, normalizeOutput, runCommandWithInput, runSamples } = require("../codeRunner");
const { outputsMatch } = require("../gfg/gfgDriver");
const { buildHarness, findSolutionMethod, hasOwnMain, splitOutput } = require("./lcHarness");
const { parseValue } = require("./lcValues");

const CASE_TIME_LIMIT_MS = 10000;
/** The distance LeetCode accepts for decimal answers. */
const TOLERANCE = 1e-5;

function parseOrNull(text) {
  try {
    return parseValue(text);
  } catch {
    return null;
  }
}

function sameValue(actual, expected) {
  if (actual.kind !== expected.kind) return false;
  if (actual.kind === "array") {
    return (
      actual.items.length === expected.items.length && actual.items.every((item, i) => sameValue(item, expected.items[i]))
    );
  }
  if (actual.kind !== "number") return actual.value === expected.value;
  if (actual.text === expected.text) return true;
  if (/^-?\d+$/.test(actual.text) && /^-?\d+$/.test(expected.text)) return BigInt(actual.text) === BigInt(expected.text);
  const [a, e] = [Number(actual.text), Number(expected.text)];
  return Math.abs(a - e) <= TOLERANCE * Math.max(1, Math.abs(e));
}

/**
 * Compares by value when both texts are in LeetCode's format. The GfG comparison
 * drops brackets and quotes, so "(" would equal ")" and [[1],[2]] would equal
 * [[1,2]]; it is only used for expected outputs typed in another notation.
 */
function answersMatch(actual, expected) {
  const a = parseOrNull(actual);
  const e = parseOrNull(expected);
  const comparable = a && e && (a.kind === e.kind || a.kind === "array" || e.kind === "array");
  return comparable ? sameValue(a, e) : outputsMatch(actual, expected);
}

/** Whether two lists hold the same values once every level is sorted. */
function sameInAnyOrder(actual, expected) {
  const sorted = (value) =>
    value.kind === "array" ? `[${value.items.map(sorted).sort().join(",")}]` : JSON.stringify(value.text ?? value.value ?? null);
  const a = parseOrNull(actual);
  const e = parseOrNull(expected);
  return Boolean(a && e && a.kind === "array" && e.kind === "array") && sorted(a) === sorted(e);
}

const ORDER_NOTE =
  "Note: these are the expected values in another order. The statement accepts any order, so this answer may be right on LeetCode.";

function skippedResult(sample, reason) {
  return {
    input: sample.input,
    expected: String(sample.output || ""),
    actual: "",
    stderr: reason,
    exitCode: 0,
    timedOut: false,
    durationMs: 0,
    passed: false,
    skipped: true
  };
}

/** One case's result from its part of the output; `run` is the process that ran it. */
function caseResult(sample, record, run, details) {
  const expected = String(sample.output || "");
  const actual = record.answer ?? "";
  const { finished } = record;
  const passed = finished && (normalizeOutput(expected) === "" || answersMatch(actual, expected));
  const notes = [record.stderr];
  const printed = normalizeOutput(record.printed);
  if (printed) notes.push(`Printed by your code (not part of the answer):\n${printed}`);
  if (!finished && !run.timedOut && run.exitCode === 0) notes.push("The program ended before the method returned.");
  if (!finished && !run.timedOut && run.exitCode !== 0 && !String(record.stderr || "").trim()) {
    // A crash without a message: the usual cause on a fresh file is a method that never returns.
    notes.push("The program crashed inside the method. A missing return statement, an index out of range or a null pointer are the usual causes.");
  }
  if (finished && !passed && /\bany\s+order\b/i.test(details.statementText || "") && sameInAnyOrder(actual, expected)) {
    notes.push(ORDER_NOTE);
  }
  return {
    input: sample.input,
    expected,
    actual,
    stderr: notes.filter(Boolean).join("\n\n"),
    exitCode: finished ? 0 : run.exitCode,
    timedOut: !finished && run.timedOut,
    // The process also ran the cases before this one, so its own time says nothing about a crash.
    durationMs: finished ? record.durationMs : run.timedOut ? CASE_TIME_LIMIT_MS : undefined,
    passed
  };
}

/**
 * Runs the harness's cases in one process. When a case crashes or hangs, that
 * is its result, and a new process continues with the case after it.
 */
async function runHarness(prep, harness, samples, details) {
  const results = new Map(); // number in the program -> result
  let next = 0;
  while (next < samples.length) {
    const run = await runCommandWithInput(
      prep.runCmd,
      [...prep.runArgs, String(next)],
      prep.runCwd,
      "",
      CASE_TIME_LIMIT_MS,
      prep.runEnv,
      { marker: `${harness.delimiter} case `, limit: samples.length - next }
    );
    const records = splitOutput(run.stdout, run.stderr, harness.delimiter);
    if (!records.has(next)) {
      // It ended before the first case (a crash in a global, a program that cannot start): so will the others.
      const nothing = { printed: run.stdout, stderr: run.stderr.trim(), finished: false };
      for (; next < samples.length; next += 1) results.set(next, caseResult(samples[next], nothing, run, details));
      break;
    }
    let stopped = false;
    while (!stopped && next < samples.length && records.has(next)) {
      results.set(next, caseResult(samples[next], records.get(next), run, details));
      stopped = !records.get(next).finished;
      next += 1;
    }
  }
  return results;
}

/** codeRunner's report for samples `{ input, output, args? }` of a LeetCode problem. */
async function runLeetCodeSamples(filePath, language, samples, compilerPaths = {}, details = {}) {
  if (language !== "cpp" || !samples.some((s) => s.args)) {
    return runSamples(filePath, language, samples, compilerPaths, details);
  }
  const source = await fs.readFile(filePath, "utf8");
  const results = new Array(samples.length);
  const called = samples.map((s, i) => i).filter((i) => samples[i].args);
  let typed = samples.map((s, i) => i).filter((i) => !samples[i].args);

  const starter = findSolutionMethod((details.snippets || {}).cpp, null);
  const harness = buildHarness(source, called.map((i) => samples[i].args), {
    metaData: details.metaData,
    methodName: starter.method && starter.method.name,
    fileName: filePath
  });

  let note = "";
  if (harness.unsupported && hasOwnMain(source)) {
    // The user reads the input themselves: these cases are plain input for that program.
    typed = samples.map((_, i) => i);
    note = `Your own main() was run, because the Solution method could not be called: ${harness.unsupported}.`;
  } else if (harness.unsupported) {
    const reason =
      `This case cannot be run in LeetCode's format: ${harness.unsupported}.\n` +
      'Write a main() that reads the input, and choose "Edit as raw input instead" for this case.';
    for (const i of called) results[i] = skippedResult(samples[i], reason);
  } else {
    const runnable = [];
    harness.cases.forEach((planned, k) => {
      if (planned.error) results[called[k]] = skippedResult(samples[called[k]], planned.error);
      else runnable.push(called[k]);
    });
    if (harness.program) {
      const prep = await compileAndPrepare(filePath, "cpp", compilerPaths, null, harness.program);
      try {
        if (!prep.ok) return { compiled: false, compileError: prep.error, results: [] };
        const answers = await runHarness(prep, harness, runnable.map((i) => samples[i]), details);
        for (const [number, result] of answers) results[runnable[number]] = result;
      } finally {
        await fs.rm(prep.tempDir, { recursive: true, force: true }).catch(() => {});
      }
    }
  }

  if (typed.length) {
    const report = await runSamples(filePath, language, typed.map((i) => samples[i]), compilerPaths, details);
    if (!report.compiled) return report;
    report.results.forEach((result, k) => {
      const shown = note && samples[typed[k]].args;
      results[typed[k]] = shown ? { ...result, stderr: [result.stderr, note].filter(Boolean).join("\n\n") } : result;
    });
  }
  return { compiled: true, compileError: "", results: results.map((result, i) => ({ ...result, index: i + 1 })) };
}

module.exports = { answersMatch, runLeetCodeSamples };
