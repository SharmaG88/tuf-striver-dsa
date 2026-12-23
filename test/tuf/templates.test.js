"use strict";
/** out/solutionFiles.js and out/gfg/gfgDriver.js: new files, submission code, driver detection. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { out, detailOf, rowOf, solvedTemplate, PROBLEMS, drivers } = require("./support");
const { test, tempDir } = require("../support/harness");
const files = out("solutionFiles.js");
const driver = out("gfg/gfgDriver.js");

const problem = { ...rowOf(PROBLEMS.scaledSum), tufUrl: "https://takeuforward.org/made-up", sheetType: "a2z", groupName: "G" };
const header = (language) =>
  language === "cpp"
    ? `/*\nProblem: Scaled Sum\nSource: ${problem.tufUrl}\nDifficulty: Easy\n*/`
    : `${language === "python" ? "#" : "//"} Problem: Scaled Sum\n${language === "python" ? "#" : "//"} Source: ${problem.url}`;
const crlf = (text) => text.replace(/\n/g, "\r\n");

for (const name of ["scaledSum", "countBelow"]) {
  for (const language of ["cpp", "java", "python", "javascript"]) {
    test(`${name}, ${language}: header, starter inside the driver; extraction gives header and starter back`, async () => {
      const details = await detailOf(PROBLEMS[name]);
      const template = files.generateTemplate(problem, details, language);
      assert.ok(template.startsWith(header(language)));
      assert.match(template, /^(\/\/|#)\{ Driver Code Starts/m);
      assert.ok(template.includes(details.snippets[language].trim()));
      assert.ok(driver.hasDriver(template, language) && driver.hasSiteDriver(template, language, details));
      assert.doesNotMatch(template, /Position this line/);
      const expected = `${header(language)}\n\n${details.snippets[language].trim()}`;
      assert.strictEqual(files.extractSubmissionCode(template, language).replace(/\n{3,}/g, "\n\n"), expected);
      assert.strictEqual(files.extractSubmissionCode(crlf(template), language).replace(/\n{3,}/g, "\n\n"), expected, "CRLF");
    });
  }
}

test("extraction keeps helpers and imports the user added outside the marked regions", async () => {
  const template = solvedTemplate(await detailOf(PROBLEMS.scaledSum), "cpp", "return help(a);")
    .replace("class Solution", "#include <map>\nint help(int x) { return x; }\n\nclass Solution");
  const code = files.extractSubmissionCode(template, "cpp");
  assert.match(code, /#include <map>\nint help/);
  assert.doesNotMatch(code, /int main|bits\/stdc|Driver Code/);
});

test("a damaged marker file never gives an empty submission", async () => {
  const template = solvedTemplate(await detailOf(PROBLEMS.scaledSum), "cpp", "return 1;");
  // The first "Ends" is gone, so the first region now reaches over the user's code.
  const damaged = template.replace(/^\/\/ \} Driver Code Ends\n/m, "");
  assert.match(files.extractSubmissionCode(damaged, "cpp"), /^class Solution[\s\S]*return 1;/);
});

test("java: the driver class is not public, whatever the file is called", async () => {
  assert.match(drivers.javaTwoInts, /public class GFG/);
  assert.doesNotMatch(files.generateTemplate(problem, await detailOf(PROBLEMS.scaledSum), "java"), /public\s+class/);
});

test("a starter with its own main is used as it is", async () => {
  const details = await detailOf(PROBLEMS.wholeProgram);
  assert.strictEqual(files.isWholeProgram(details, "cpp"), true);
  assert.strictEqual(files.isWholeProgram(details, "python"), false);
  assert.strictEqual(files.generateTemplate(problem, details, "cpp"), `${header("cpp")}\n\n${details.snippets.cpp}\n`);
});

test("without a driver, and for other platforms, the template is the one from before", async () => {
  const details = await detailOf(PROBLEMS.scaledSum);
  const starter = details.snippets.cpp;
  const generic = files.generateTemplate(problem, { platform: "leetcode", snippets: { cpp: starter } }, "cpp");
  assert.ok(generic.startsWith("#include <bits/stdc++.h>\nusing namespace std;\n/*\nProblem: Scaled Sum"));
  assert.match(generic, /int t;\n {4}cin >> t;\n {4}while \(t--\)/);
  for (const initialCode of [null, {}, { cpp: "//" }, { cpp: "// only a comment\n" }]) {
    assert.strictEqual(files.generateTemplate(problem, { ...details, initialCode }, "cpp"), generic);
  }
  assert.strictEqual(files.generateTemplate(problem, { ...details, platform: "leetcode" }, "cpp"), generic, "a driver alone is not enough");
  assert.strictEqual(files.extractSubmissionCode(generic, "cpp"), starter, "and so is the extraction");
});

test("extraction without markers: header, includes, main and the __main__ guard are dropped", () => {
  const python = files.generateTemplate(problem, { snippets: { python: "class Solution:\n    pass" } }, "python");
  assert.match(files.extractSubmissionCode(python, "python"), /class Solution:\n {4}pass$/);
  assert.strictEqual(files.extractSubmissionCode("#include <x>\nint f() { return 1; }\nint main() {\n  f();\n}\n", "cpp"), "int f() { return 1; }");
  assert.strictEqual(files.extractSubmissionCode("// Problem: x\nfunction f() {}\n", "javascript"), "function f() {}");
});

test("ensureSolutionFile: a new file gets the driver, an existing one is left byte for byte", async () => {
  const root = tempDir("ws");
  const details = await detailOf(PROBLEMS.scaledSum);
  const first = await files.ensureSolutionFile(root, "Striver", problem, details, "cpp");
  assert.strictEqual(first.created, true);
  assert.strictEqual(fs.readFileSync(first.filePath, "utf8"), files.generateTemplate(problem, details, "cpp"));
  assert.strictEqual(path.relative(root, first.filePath), path.join("Striver", "A2Z", "G", "scaled-sum", "scaled-sum.cpp"));
  for (const content of [Buffer.from("int main(){}\r\n// \u00e9"), Buffer.alloc(0)]) {
    fs.writeFileSync(first.filePath, content);
    assert.strictEqual((await files.ensureSolutionFile(root, "Striver", problem, details, "cpp")).created, false);
    assert.ok(fs.readFileSync(first.filePath).equals(content));
  }
});

test("a driver is recognised with its markers removed, a hand-written main is not", async () => {
  const details = await detailOf(PROBLEMS.countBelow);
  const template = solvedTemplate(details, "cpp", "return 1;");
  assert.strictEqual(driver.hasSiteDriver(template.replace(/^\/\/.*Driver Code.*\n/gm, ""), "cpp", details), true);
  assert.strictEqual(driver.hasSiteDriver("int main() { int t; cin >> t; while (t--) {} }", "cpp", details), false);
});

test("needsTestCount: the API decides for the site's driver, the code for a hand-written main", async () => {
  const many = await detailOf(PROBLEMS.scaledSum);
  const single = await detailOf(PROBLEMS.singleRun);
  assert.strictEqual(driver.needsTestCount(solvedTemplate(many, "cpp", ""), "cpp", many), true);
  assert.strictEqual(driver.needsTestCount(solvedTemplate(single, "cpp", "while (n--) {}"), "cpp", single), false);
  assert.strictEqual(driver.needsTestCount("int main() { int t; cin >> t; }", "cpp", single), true);
  assert.strictEqual(driver.needsTestCount("int main() { int n; cin >> n; }", "cpp", many), false);
});

const SAME = [["15\n~\n", "15"], ["1 2 3", "[1, 2, 3]"], ["1 2\r\n3 4\r\n", "[[1, 2], [3, 4]]"], ["1", "true"], ["aB", '"aB"'], ["0.3333333", "0.33333334"], ["", "[]"]];
const DIFFERENT = [["16", "15"], ["3 2 1", "[1, 2, 3]"], ["0.3334", "0.3333"], ["12", "1 2"], ["", "15"], ["1 2 3\n4", "[[1, 2], [3, 4]]"]];
for (const [list, verdict] of [[SAME, true], [DIFFERENT, false]]) {
  for (const [actual, expected] of list) {
    test(`outputsMatch(${JSON.stringify(actual)}, ${JSON.stringify(expected)}) is ${verdict}`, () => assert.strictEqual(driver.outputsMatch(actual, expected), verdict));
  }
}
