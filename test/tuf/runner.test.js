"use strict";
/** out/codeRunner.js with real compilers and interpreters. A missing tool is a SKIP. */
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { out, detailOf, solvedTemplate, PROBLEMS, drivers } = require("./support");
const { test, skipIfMissing, tempDir } = require("../support/harness");
const { runSamples } = out("codeRunner.js");

const TOOLS = { cpp: ["g++"], c: ["gcc"], java: ["javac", "java"], python: ["python3"], javascript: ["node"] };
const EXTENSION = { cpp: "cpp", c: "c", java: "java", python: "py", javascript: "js" };
const COUNT = {
  cpp: "int n = 0; for (int x : arr) n += x < limit; return n;",
  java: "int n = 0; for (int x : arr) if (x < limit) n++; return n;",
  python: "return sum(x < limit for x in arr)",
  javascript: "return arr.filter((x) => x < limit).length;"
};
const LEETCODE = { platform: "leetcode" };

/** Solution files are named after the problem, which is no valid Java class name. */
function write(language, source, dir = tempDir("src")) {
  const file = path.join(dir, `scaled-sum.${EXTENSION[language]}`);
  fs.writeFileSync(file, source);
  return file;
}
const run = (language, source, samples, details) => runSamples(write(language, source), language, samples, {}, details);

function assertAllPassed(report, count) {
  assert.strictEqual(report.compileError, "");
  assert.deepStrictEqual(report.results.filter((r) => !r.passed), []);
  assert.strictEqual(report.results.length, count);
}

for (const language of Object.keys(TOOLS)) {
  test(`${language}: a GfG file with its driver passes the examples, a wrong one fails`, async () => {
    skipIfMissing(...TOOLS[language]);
    const details = await detailOf(PROBLEMS.scaledSum);
    const body = language === "python" ? "return a * b + a" : "return a * b + a;";
    const good = await run(language, solvedTemplate(details, language, body), details.samples, details);
    assertAllPassed(good, 2);
    assert.strictEqual(good.results[0].input, "1\n3\n4\n", "the test count is added for the driver");
    const bad = await run(language, solvedTemplate(details, language, body.replace("+ a", "- a")), details.samples, details);
    assert.deepStrictEqual(bad.results.map((r) => [r.passed, r.actual]), [[false, "9"], [false, "-12"]]);
  });
}

for (const language of Object.keys(COUNT)) {
  test(`${language}: integer + array, driver without the site's position marker, CRLF file, spaces in the path`, async () => {
    skipIfMissing(...TOOLS[language]);
    const details = await detailOf(PROBLEMS.countBelow);
    const dir = path.join(tempDir("spaces"), "My Practice", "1. Learn");
    fs.mkdirSync(dir, { recursive: true });
    const source = solvedTemplate(details, language, COUNT[language]).replace(/\n/g, "\r\n");
    assertAllPassed(await runSamples(write(language, source, dir), language, details.samples, {}, details), 2);
  });
}

test("python: string and matrix answers are compared with the statement's notation", async () => {
  skipIfMissing("python3");
  for (const [name, body, count] of [["swapCase", "return s.swapcase()", 1], ["rowTotals", "return [sum(r) for r in mat]", 2]]) {
    const details = await detailOf(PROBLEMS[name]);
    assertAllPassed(await run("python", solvedTemplate(details, "python", body), details.samples, details), count);
  }
});

test("a driver that reads no test count gets none", async () => {
  skipIfMissing("g++");
  const details = await detailOf(PROBLEMS.singleRun);
  const report = await run("cpp", solvedTemplate(details, "cpp", "int s = 0; while (n--) s++; return s;"), details.samples, details);
  assertAllPassed(report, 1);
  assert.strictEqual(report.results[0].input, "6\n");
});

test("java: a public Solution, an import typed next to it, and a nested class above main", async () => {
  skipIfMissing("javac", "java");
  const details = await detailOf(PROBLEMS.scaledSum);
  const source = solvedTemplate(details, "java", "return Stream.of(a * b, a).mapToInt(x -> x).sum();")
    .replace("class Solution", "import java.util.stream.*;\npublic class Solution");
  assertAllPassed(await run("java", source, details.samples, details), 2);
  const nested = await detailOf(PROBLEMS.otherDrivers);
  nested.initialCode.java = drivers.javaNestedClass;
  assertAllPassed(await run("java", solvedTemplate(nested, "java", "return n + 1;"), nested.samples, nested), 1);
});

test("java: a file named after a LeetCode problem (two-sum.java) runs, with or without a public class", async () => {
  skipIfMissing("javac", "java");
  const body = "import java.util.*;\n\nCLASS {\n    public static void main(String[] args) {\n        Scanner in = new Scanner(System.in);\n        System.out.println(in.nextInt() + in.nextInt());\n    }\n}\n";
  for (const declaration of ["class Solution", "public class Main"]) {
    const report = await run("java", body.replace("CLASS", declaration), [{ input: "2 3", output: "5" }], LEETCODE);
    assertAllPassed(report, 1);
  }
});

test("a compile error names the user's file, not the temporary copy", async () => {
  skipIfMissing("javac");
  const details = await detailOf(PROBLEMS.scaledSum);
  const report = await run("java", solvedTemplate(details, "java", "return undefinedName;"), details.samples, details);
  assert.strictEqual(report.compiled, false);
  assert.match(report.compileError, /scaled-sum\.java:\d+: error[\s\S]*undefinedName/);
  assert.ok(!report.compileError.includes("tuf-striver-"));
});

test("a whole-program GfG problem runs on the judge's input", async () => {
  skipIfMissing("g++");
  const details = await detailOf(PROBLEMS.wholeProgram);
  assertAllPassed(await run("cpp", solvedTemplate(details, "cpp", "cout << 2 * n;"), details.samples, details), 1);
});

test("a case that could not be converted is reported as skipped, the others run", async () => {
  skipIfMissing("python3");
  const details = await detailOf(PROBLEMS.scaledSum);
  const samples = [{ input: "", output: "1", skipReason: "why" }, details.samples[0]];
  const { results } = await run("python", solvedTemplate(details, "python", "return a * b + a"), samples, details);
  assert.deepStrictEqual(results.map((r) => [Boolean(r.skipped), r.passed, r.stderr]), [[true, false, "why"], [false, true, ""]]);
});

// ---------------------------------------------------------------------------
// Everything that is not a GfG driver: raw stdin, exact comparison
// ---------------------------------------------------------------------------

const ECHO = "import sys\nprint(sys.stdin.buffer.read())\n";

test("other files get the input byte for byte, whatever the platform", async () => {
  skipIfMissing("python3");
  const gfg = await detailOf(PROBLEMS.scaledSum);
  for (const details of [undefined, null, LEETCODE, { platform: "codeforces" }, { platform: "cses" }, gfg]) {
    const { results } = await run("python", ECHO, [{ input: "3 \r\n4\n\n", output: "" }], details);
    assert.strictEqual(results[0].actual.trim(), "b'3 \\r\\n4\\n\\n'");
    assert.strictEqual(results[0].input, "3 \r\n4\n\n");
  }
});

test("other files must print exactly the expected text", async () => {
  skipIfMissing("python3");
  const cases = [["1 2", "[1, 2]", false], ["1", "true", false], ["5\n~", "5", false], ["1 2  \n\n", "1 2", true], ["[1,2]", "[1,2]", true]];
  for (const details of [undefined, LEETCODE, await detailOf(PROBLEMS.scaledSum)]) {
    for (const [printed, expected, passed] of cases) {
      const { results } = await run("python", `print(${JSON.stringify(printed)})\n`, [{ input: "", output: expected }], details);
      assert.strictEqual(results[0].passed, passed, `${printed} against ${expected}`);
    }
  }
});

test("a file with driver markers under another platform's detail is not treated as GfG", async () => {
  skipIfMissing("python3");
  const details = await detailOf(PROBLEMS.scaledSum);
  const { results } = await run("python", solvedTemplate(details, "python", "return a * b + a"), [{ input: "1\n3\n4", output: "15\n~" }], LEETCODE);
  assert.deepStrictEqual([results[0].input, results[0].passed], ["1\n3\n4", true]);
});

test("c: a program that uses getline and the math library compiles", async () => {
  skipIfMissing("gcc");
  const source = "#include <stdio.h>\n#include <stdlib.h>\n#include <math.h>\nint main(void) { char *line = NULL; size_t cap = 0; getline(&line, &cap, stdin); double x = atof(line); printf(\"%.0f\\n\", pow(x, 2.0) + sqrt(x)); free(line); return 0; }\n";
  assertAllPassed(await run("c", source, [{ input: "9", output: "84" }], LEETCODE), 1);
});

test("a hand-written main that reads the number of tests gets it for a case built from the argument boxes", async () => {
  skipIfMissing("g++");
  const details = await detailOf(PROBLEMS.scaledSum);
  const source = "#include <iostream>\nusing namespace std;\nint main() { int t; cin >> t; while (t--) { long long a, b; cin >> a >> b; cout << a * b + a << endl; } }\n";
  const { results } = await run("cpp", source, [{ input: "3\n4", output: "15", judgeCase: true }, { input: "1\n3\n4", output: "15" }], details);
  assert.deepStrictEqual(results.map((r) => [r.input, r.passed]), [["1\n3\n4\n", true], ["1\n3\n4", true]], "typed input goes in as typed");
});

test("an empty last string argument is still a line of input", async () => {
  skipIfMissing("python3");
  const details = await detailOf(PROBLEMS.scaledSum);
  const source = "a = input()\nb = input()\nprint(len(a) + len(b))\n";
  const { results } = await run("python", source, [{ input: "abc\n", output: "3", judgeCase: true }], details);
  assert.deepStrictEqual([results[0].input, results[0].passed, results[0].stderr], ["abc\n\n", true, ""]);
});

// ---------------------------------------------------------------------------
// Processes
// ---------------------------------------------------------------------------

test("the time limit ends the program and its children, which hold the output open", async () => {
  skipIfMissing("python3");
  const pidFile = path.join(tempDir("pid"), "pid");
  const child = `import os, time; open(${JSON.stringify(pidFile)}, 'w').write(str(os.getpid())); time.sleep(40)`;
  const started = Date.now();
  const { results } = await run("python", `import subprocess, sys\nsubprocess.run([sys.executable, '-c', ${JSON.stringify(child)}])\n`, [{ input: "", output: "1" }]);
  assert.deepStrictEqual([results[0].timedOut, results[0].passed], [true, false]);
  assert.ok(Date.now() - started < 13000);
  if (process.platform !== "win32") {
    const pid = Number(fs.readFileSync(pidFile, "utf8"));
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.throws(() => process.kill(pid, 0), /ESRCH/, "the grandchild is gone");
  }
});

test("a multi-byte character split between two chunks is decoded correctly", async () => {
  skipIfMissing("python3");
  const source = "import sys, time\nw = sys.stdout.buffer\nw.write(b'\\xc3'); w.flush(); time.sleep(0.3); w.write(b'\\xa9')\n";
  const { results } = await run("python", source, [{ input: "", output: "\u00e9" }]);
  assert.deepStrictEqual([results[0].actual, results[0].passed], ["\u00e9", true]);
});

test("a program that ends without reading a large input is no error", async () => {
  skipIfMissing("python3");
  const { results } = await run("python", "print(1)\n", [{ input: "9 ".repeat(500000), output: "1" }]);
  assert.strictEqual(results[0].passed, true);
});

test("a missing interpreter and a missing compiler are reported, not thrown", async () => {
  const python = await runSamples(write("python", "print(1)\n"), "python", [{ input: "", output: "1" }], { python: "no-such-python" });
  assert.match(python.results[0].stderr, /no-such-python/);
  assert.strictEqual(python.results[0].passed, false);
  const cpp = await runSamples(write("cpp", "int main() {}\n"), "cpp", [], { cpp: "no-such-compiler" });
  assert.match(cpp.compileError, /no-such-compiler/);
});

test("the temporary build folder is removed", () => {
  assert.deepStrictEqual(fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith("tuf-striver-")), []);
});
