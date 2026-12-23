"use strict";
/**
 * Made-up problems in the JSON shape of the practice API
 * (GET /api/vr/problems/<slug>/ -> { results: {...} }). No real statement is
 * copied. `SOLUTIONS[slug][language]` is a correct answer in place of the
 * starter code.
 */
const drivers = require("./drivers");

const SEPARATOR = "&!//!&";
const LABELS = { c: "C", cpp: "C++ (17)", java: "Java (21)", python3: "Python3", csharp: "C#", javascript: "JavaScript" };

const STARTERS = {
  cpp: (params) => `class Solution {\n  public:\n    int solve(${params}) {\n        // code here\n    }\n};`,
  c: (params) => `int solve(${params}) {\n    // code here\n}`,
  java: (params) => `class Solution {\n    public int solve(${params}) {\n        // code here\n    }\n}\n`,
  python3: (params) => `class Solution:\n    def solve(self, ${params}):\n        # code here`,
  csharp: (params) => `class Solution {\n    public int solve(${params}) {\n        // code here\n    }\n}`,
  javascript: (params) => `class Solution {\n    solve(${params}) {\n        // code here\n    }\n}`
};

const example = (input, output, explanation = "") =>
  `<pre><strong>Input: </strong>${input}\n<strong>Output:</strong> ${output}${explanation && `\n<strong>Explanation:</strong> ${explanation}`}</pre>`;

/** `code` maps a site language to [parameters of solve(), driver]. */
function problem({ slug, name, statement, examples = [], args, judge, display, code, difficulty = "Easy", tags = ["Mathematics"], ...rest }) {
  const languages = Object.keys(code);
  return {
    results: {
      slug,
      problem_name: name,
      difficulty,
      problem_level_text: difficulty,
      multiple_testcase: 1,
      accuracy: "61.20%",
      tags: { topic_tags: tags, company_tags: ["Acme"] },
      problem_question: `<p>${statement}</p>${examples.join("")}<p><strong>Constraints:</strong><br />1 &le; n &le; 10<sup>5</sup></p>`,
      test_cases: judge.join(SEPARATOR),
      extra: {
        problem_languages: Object.fromEntries(languages.map((key) => [key, LABELS[key]])),
        initial_user_func: Object.fromEntries(
          languages.map((key) => [key, { user_code: STARTERS[key](code[key][0]), initial_code: code[key][1] }])
        ),
        input: display.join(SEPARATOR)
      },
      input_format: {
        arguments: args.map(([label]) => label).join(SEPARATOR),
        datatype: args.map(([, type]) => type).join(SEPARATOR)
      },
      ...rest
    }
  };
}

const PROBLEMS = {
  /** Integer arguments; every language; drivers with the marker. */
  scaledSum: problem({
    slug: "scaled-sum-9001",
    name: "Scaled Sum",
    statement: "Given <b>a</b> and <b>b</b>, return a * b + a.",
    examples: [example("a = 3, b = 4", "15", "3 * 4 + 3"), example("a = 2, b = -5", "-8")],
    args: [["a = ", "INTEGER"], ["b =", "INTEGER"]],
    judge: ["3", "4"],
    display: ["3", "4"],
    code: {
      javascript: ["a, b", drivers.javascriptTwoInts],
      python3: ["a, b", drivers.pythonTwoInts],
      cpp: ["int a, int b", drivers.cppTwoInts],
      csharp: ["int a, int b", drivers.csharpTwoInts],
      c: ["int a, int b", drivers.cTwoInts],
      java: ["int a, int b", drivers.javaTwoInts]
    }
  }),
  /** Integer and array arguments; drivers without the marker. */
  countBelow: problem({
    slug: "count-below-limit-9002",
    name: "Count Below Limit",
    statement: "Count the elements of arr[] smaller than limit.",
    examples: [example("limit = 5, arr[] = [1, 9, 3]", "2"), example("arr[] = [7, 8], limit = 2", "0")],
    args: [["limit =", "INTEGER"], ["arr[] = ", "INTEGER_ARRAY"]],
    judge: ["5", "1 9 3"],
    display: ["5", "[1, 9, 3]"],
    difficulty: "Medium",
    tags: ["Arrays", "Searching"],
    code: {
      cpp: ["int limit, vector<int>& arr", drivers.cppIntAndArray],
      java: ["int limit, int[] arr", drivers.javaIntAndArray],
      python3: ["limit, arr", drivers.pythonIntAndArray],
      javascript: ["limit, arr", drivers.javascriptIntAndArray]
    }
  }),
  /** String argument. */
  swapCase: problem({
    slug: "swap-case-9003",
    name: "Swap Case",
    statement: "Swap the case of every letter of s.",
    examples: [example('s = "Ab, c = d"', '"aB, C = D"')],
    args: [["s = ", "STRING"]],
    judge: ["Ab, c = d"],
    display: ["Ab, c = d"],
    tags: ["Strings"],
    code: { python3: ["s", drivers.pythonText] }
  }),
  /** 2D array argument, list result. */
  rowTotals: problem({
    slug: "row-totals-9004",
    name: "Row Totals",
    statement: "Return the total of each row of mat[][].",
    examples: [example("mat[][] = [[1, 2, 3], [4, 5, 6]]", "[6, 15]"), example("mat[][] = [[-1], [1]]", "[-1, 1]")],
    args: [["mat[][] = ", "INTEGER_2D_ARRAY"]],
    judge: ["[[1, 2, 3], [4, 5, 6]]"],
    display: ["[[1, 2, 3], [4, 5, 6]]"],
    tags: ["Matrix"],
    code: { python3: ["mat", drivers.pythonMatrix] }
  }),
  /** No example in the statement: only the judge's default case exists. */
  noExamples: problem({
    slug: "no-examples-9005",
    name: "No Examples",
    statement: "Read the input format, then return n + 1.",
    args: [["n =", "INTEGER"]],
    judge: ["41"],
    display: ["41"],
    code: { cpp: ["int n", drivers.cppOneInt] }
  }),
  /** The function takes an argument the example does not show. */
  hiddenArgument: problem({
    slug: "hidden-argument-9006",
    name: "Hidden Argument",
    statement: "Find the element at a position only the driver knows.",
    examples: [example("n = 3, arr[] = [4, 5, 6]", "5")],
    args: [["n =", "INTEGER"], ["arr[] =", "INTEGER_ARRAY"], ["pos =", "INTEGER"]],
    judge: ["3", "4 5 6", "1"],
    display: ["3", "[4, 5, 6]", "1"],
    code: { cpp: ["int n, vector<int>& arr, int pos", drivers.cppIntAndArray] }
  }),
  /** Drivers that read the number of test cases in the site's other common ways. */
  otherDrivers: problem({
    slug: "plus-one-9007",
    name: "Plus One",
    statement: "Return n + 1.",
    examples: [example("n = 6", "7")],
    args: [["n = ", "INTEGER"]],
    judge: ["6"],
    display: ["6"],
    code: {
      java: ["int n", drivers.javaForLoop],
      python3: ["n", drivers.pythonSplitLines],
      javascript: ["n", drivers.javascriptForLoop]
    }
  }),
  /** multiple_testcase = 0: the driver reads one case and no count. */
  singleRun: problem({
    slug: "single-run-9008",
    name: "Single Run",
    statement: "Return the number of steps from n to zero.",
    examples: [example("n = 6", "6")],
    args: [["n = ", "INTEGER"]],
    judge: ["6"],
    display: ["6"],
    multiple_testcase: 0,
    code: { cpp: ["int n", drivers.cppOneIntSingleRun] }
  })
};

/** "Write the whole program": the starter has its own main and the driver is only a comment. */
PROBLEMS.wholeProgram = problem({
  slug: "whole-program-9009",
  name: "Whole Program",
  statement: "Read n and print twice its value.",
  examples: [example("n = 6", "12")],
  args: [["n = ", "INTEGER"]],
  judge: ["6"],
  display: ["6"],
  multiple_testcase: 0,
  code: { cpp: ["", "//"], python3: ["", "#"] }
});
Object.assign(PROBLEMS.wholeProgram.results.extra.initial_user_func, {
  cpp: { user_code: "#include <iostream>\nusing namespace std;\n\nint main() {\n    int n;\n    cin >> n;\n    // code here\n    return 0;\n}", initial_code: "//" },
  python3: { user_code: "n = int(input())\n# code here", initial_code: "#" }
});

const inClass = (starter, body) => starter.replace(/(\/\/|#) code here/, body);

/** The starter code of a problem with its placeholder replaced by `body`. */
function solve(fixture, siteLanguage, body) {
  return inClass(fixture.results.extra.initial_user_func[siteLanguage].user_code, body);
}

module.exports = { PROBLEMS, SEPARATOR, example, problem, solve, drivers };
