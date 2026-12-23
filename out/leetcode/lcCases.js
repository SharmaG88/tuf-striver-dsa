"use strict";
/**
 * Test cases of LeetCode problems for the panel's test-case block: one box per
 * argument, holding the value as LeetCode writes it. lcRunner.js runs them.
 */
const { DESIGN, findSolutionMethod, isDesignProblem, unsupportedReason } = require("./lcHarness");

const LC_CASE_HINTS = {
  args:
    'LeetCode format, one value per box, e.g. [2,7,11,15], 9 or "abc". Your Solution method is called directly, no main() needed. ' +
    "This is C++ only: in other languages the values are sent to your program as lines of input.",
  rawLabel: "Input (stdin)",
  rawPlaceholder: "What your program reads from standard input",
  raw:
    "Sent to your program exactly as typed, so main() has to read it in this format. " +
    "To have your C++ Solution method called without a main(), edit by argument instead."
};

const linesOf = (text) => {
  const trimmed = String(text ?? "").replace(/\r\n/g, "\n").trim();
  return trimmed ? trimmed.split("\n") : [];
};

/**
 * How a LeetCode problem's input is made up: { labels } with the name of each
 * argument, { labels: null, reason } when its method cannot be called locally,
 * or { labels: null } when nothing is known about it. Null for other platforms.
 */
function lcFormat(details) {
  if (!details || details.platform !== "leetcode") return null;
  const meta = details.metaData || null;
  if (isDesignProblem(meta)) return { labels: null, reason: DESIGN };
  const metaNames = ((meta && meta.params) || []).map((p) => String(p.name));
  const sampleLines = linesOf(details.samples && details.samples[0] && details.samples[0].input);

  const snippet = (details.snippets || {}).cpp;
  if (!snippet) {
    const labels = metaNames.length ? metaNames : sampleLines.map((_, i) => `arg${i + 1}`);
    return { labels: labels.length ? labels : null };
  }
  const { method, unsupported } = findSolutionMethod(snippet, meta && meta.name);
  const reason = unsupported || unsupportedReason(method, meta);
  if (reason) return { labels: null, reason };
  return { labels: metaNames.length ? metaNames : method.params.map((p) => p.name) };
}

/** Labels and hints of the test-case block. */
function lcCasesView(details) {
  const { labels, reason } = lcFormat(details);
  if (!reason) return { labels, hints: LC_CASE_HINTS };
  const raw =
    `Test cases in LeetCode's format cannot be run for this problem: ${reason}.\n` +
    "The input is sent to your program exactly as typed, so write a main() that reads it.";
  return { labels: null, hints: { ...LC_CASE_HINTS, raw } };
}

function lcSanitizeCases(details, cases) {
  const { labels } = lcFormat(details);
  return cases.map((c) => {
    const given = Array.isArray(c && c.args) ? c.args.map((v) => String(v ?? "")) : [];
    let raw = String((c && c.raw) || "");
    let mode = c && c.mode === "args" ? "args" : "raw";
    let args = labels ? given : [];
    if (mode === "args" && !labels) {
      // Saved when the arguments were known: keep the values.
      mode = "raw";
      raw = given.join("\n");
    } else if (mode === "args") {
      args = labels.map((_, i) => given[i] || "");
    } else if (labels && given.length !== labels.length) {
      // Ready for "Edit by argument" when the text has one line per argument.
      const lines = linesOf(raw);
      args = lines.length === labels.length ? lines : [];
    }
    return { mode, args, raw, expected: String((c && c.expected) || ""), custom: Boolean(c && c.custom) };
  });
}

/** The statement's examples as editable cases, or one blank case when there are none. */
function lcDefaultCases(details) {
  const { labels } = lcFormat(details);
  const samples = Array.isArray(details.samples) ? details.samples : [];
  if (!samples.length) {
    return lcSanitizeCases(details, [{ mode: labels ? "args" : "raw", custom: true }]);
  }
  const cases = samples.map((s) => {
    const raw = String((s && s.input) || "");
    const args = linesOf(raw);
    const byArgument = labels && args.length === labels.length;
    return { mode: byArgument ? "args" : "raw", args: byArgument ? args : [], raw, expected: s && s.output };
  });
  return lcSanitizeCases(details, cases);
}

const lcArgsToRaw = (args) => args.join("\n");

/** A panel case as a sample for lcRunner: `args` when the method is to be called with them. */
function lcCaseToSample(testCase) {
  if (testCase.mode !== "args") return { input: testCase.raw, output: testCase.expected };
  return { input: lcArgsToRaw(testCase.args), output: testCase.expected, args: testCase.args };
}

module.exports = { lcFormat, lcCasesView, lcSanitizeCases, lcDefaultCases, lcArgsToRaw, lcCaseToSample };
