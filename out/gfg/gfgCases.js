"use strict";
/**
 * Test cases of GeeksforGeeks problems for the panel's test-case block: one box
 * per function argument, converted to the judge's stdin when they are run.
 */
const { argsToStdin } = require("./gfgApi");

const GFG_CASE_HINTS = {
  args: "Type each value the way the examples show it, e.g. 5, [1, 2, 3] or abc.",
  rawLabel: "Raw input (stdin)",
  rawPlaceholder: "One test case, as the judge reads it",
  raw:
    "One test case exactly as the judge reads it: each argument on its own line, arrays as space-separated values. " +
    "GfG's driver gets the number of test cases automatically; a main() you wrote yourself reads exactly this text."
};
const UNFILLED =
  "This example could not be converted to the judge's input format automatically. Fill in the argument boxes for this case and run it again.";

/** The statement's examples as editable cases (or the judge's default case when there are none). */
function gfgDefaultCases(details) {
  const format = details.inputFormat;
  const emptyArgs = () => (format ? format.labels.map(() => "") : []);
  const cases = (details.samples || []).map((sample) => ({
    // An example that could not be mapped onto the arguments gets empty boxes for the user to fill.
    mode: format ? "args" : "raw",
    args: format && Array.isArray(sample.args) ? sample.args.map(String) : emptyArgs(),
    raw: sample.input || "",
    expected: sample.output || "",
    display: sample.display || ""
  }));
  if (!cases.length && details.defaultCase) {
    const { args, stdin } = details.defaultCase;
    const byArgument = Boolean(format && Array.isArray(args));
    cases.push({
      mode: byArgument ? "args" : "raw",
      args: byArgument ? args.map(String) : emptyArgs(),
      raw: stdin || "",
      expected: ""
    });
  }
  if (!cases.length) {
    cases.push({ mode: format ? "args" : "raw", args: emptyArgs(), raw: "", expected: "", custom: true });
  }
  return gfgSanitizeCases(details, cases);
}

function gfgSanitizeCases(details, cases) {
  const format = details.inputFormat;
  return cases.map((c) => {
    const args = Array.isArray(c?.args) ? c.args : [];
    return {
      mode: c?.mode === "args" && format ? "args" : "raw",
      args: format ? format.labels.map((_, i) => String(args[i] ?? "")) : [],
      raw: String(c?.raw ?? ""),
      expected: String(c?.expected ?? ""),
      display: c?.display ? String(c.display) : "",
      custom: Boolean(c?.custom)
    };
  });
}

/** A panel case as codeRunner's sample: the judge's stdin for one test case and the expected output. */
function gfgCaseToSample(details, testCase) {
  const format = details.inputFormat;
  if (testCase.mode !== "args" || !format) {
    return { input: testCase.raw, output: testCase.expected };
  }
  // All boxes empty normally means "not filled in yet"; for a lone string argument of an
  // example (or a case with an expected output) the empty string is the input.
  const blankIsInput =
    format.datatypes.every((d) => /^(STRING|CHAR|CHARACTER)$/i.test(d || "")) &&
    Boolean(testCase.display || testCase.expected.trim());
  if (!blankIsInput && testCase.args.every((a) => a.trim() === "")) {
    return { input: "", output: testCase.expected, skipReason: UNFILLED };
  }
  return { input: argsToStdin(testCase.args, format), output: testCase.expected, judgeCase: true };
}

module.exports = { GFG_CASE_HINTS, gfgDefaultCases, gfgSanitizeCases, gfgCaseToSample };
