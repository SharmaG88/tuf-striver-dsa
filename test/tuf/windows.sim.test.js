"use strict";
/**
 * SIMULATION, not an execution on Windows: process.platform, path, os, the
 * environment, the file system and child_process.spawn are replaced (see
 * support/win32.js). No compiler runs; the tests check what the extension
 * would start, and how it handles what Windows would answer.
 */
const assert = require("assert");
const fs = require("fs");
const { vscode, out, serve, detailOf, rowOf, solvedTemplate, PROBLEMS } = require("./support");
const { test, waitFor } = require("../support/harness");
const sim = require("../support/win32").install();
// The simulated disk has no rename, which the extension's stores use to save a file.
const rename = fs.promises.rename;
fs.promises.rename = async (from, to) => {
  if (!/^[A-Za-z]:/.test(from)) return rename(from, to);
  sim.disk.write(to, sim.disk.read(from));
  sim.disk.api.rmSync(from);
};

const { resolveCompiler, runSamples } = out("codeRunner.js");
const files = out("solutionFiles.js");

const TEMP = "C:\\Users\\Me\\AppData\\Local\\Temp\\tuf-striver-";
const FOLDER = "C:\\Users\\Me\\My Practice\\Striver\\A2Z";
const crlf = (text) => text.replace(/\r?\n/g, "\r\n");
const isCompiler = (command) => /(g\+\+|gcc|javac)(\.exe)?$/.test(command);
const CASE = [{ input: "3\r\n4", output: "15" }];
const spawnError = (command) => Object.assign(new Error(`spawn ${command} ENOENT`), { code: "ENOENT" });

/** Runs one case with `answer` as the program's behaviour; returns the report and the recorded processes. */
async function runSimulated(name, source, language, answer, details, { samples = CASE, paths = {} } = {}) {
  const file = `${FOLDER}\\${name}`;
  sim.disk.write(file, source);
  sim.spawned.length = 0;
  sim.onSpawn = (call) => (isCompiler(call.command) ? {} : answer);
  const report = await runSamples(file, language, samples, paths, details);
  for (const call of sim.spawned) assert.ok(!call.options.shell, "never through a shell");
  return { file, report, calls: sim.spawned.slice(), result: report.results[0] };
}

test("[win32-sim] compiler lookup: PATH, then MSYS2 and MinGW folders; a configured path wins", async () => {
  assert.deepStrictEqual([await resolveCompiler("cpp"), await resolveCompiler("c")], ["g++", "gcc"]);
  for (const folder of ["MinGW", "msys64\\ucrt64", "msys64\\mingw64"]) {
    sim.disk.write(`C:\\${folder}\\bin\\g++.exe`, "");
    assert.strictEqual(await resolveCompiler("cpp"), `C:\\${folder}\\bin\\g++.exe`);
  }
  assert.strictEqual(await resolveCompiler("c"), "gcc", "gcc is looked up on its own");
  assert.strictEqual(await resolveCompiler("cpp", { cpp: "D:\\tools\\g++.exe" }), "D:\\tools\\g++.exe");
});

test("[win32-sim] Python is python, which is what a standard install has; a configured path wins", async () => {
  assert.strictEqual(await resolveCompiler("python"), "python");
  assert.strictEqual(await resolveCompiler("python", { python: "C:\\Py\\python3.exe" }), "C:\\Py\\python3.exe");
  const details = await detailOf(PROBLEMS.scaledSum);
  const { file, calls, result } = await runSimulated("a b.py", crlf(solvedTemplate(details, "python", "return a * b + a")), "python", { stdout: "15\r\n~\r\n" }, details);
  assert.deepStrictEqual([calls[0].command, calls[0].args], ["python", [file]]);
  assert.strictEqual(result.passed, true);
});

test("[win32-sim] GfG C++: solution.exe in the temp folder, a path with spaces is one argument, CRLF passes", async () => {
  const details = await detailOf(PROBLEMS.scaledSum);
  const { file, calls, result } = await runSimulated("scaled-sum.cpp", crlf(solvedTemplate(details, "cpp", "return a * b + a;")), "cpp", { stdout: "15\r\n~\r\n" }, details);
  const exe = calls[1].command;
  assert.ok(exe.startsWith(TEMP) && exe.endsWith("\\solution.exe"), exe);
  assert.deepStrictEqual(calls[0].args, ["-std=gnu++17", "-O2", file, "-o", exe]);
  assert.strictEqual(calls[1].stdin, "1\n3\n4\n");
  assert.deepStrictEqual([result.passed, result.actual], [true, "15"]);
});

test("[win32-sim] a compiler outside PATH gets its folder on PATH, for its DLLs and the program's", async () => {
  const { calls } = await runSimulated("dll.cpp", "int main() {}", "cpp", { stdout: "15" });
  assert.strictEqual(calls[0].command, "C:\\msys64\\mingw64\\bin\\g++.exe");
  for (const call of calls) assert.ok(call.options.env.PATH.startsWith("C:\\msys64\\mingw64\\bin;C:\\Windows\\System32;"), call.options.env.PATH);
  const plain = await runSimulated("dll.c", "int main() {}", "c", { stdout: "15" });
  for (const call of plain.calls) assert.strictEqual(call.options.env, undefined, "gcc from PATH: nothing changes");
});

test("[win32-sim] other files: input as typed, CRLF output still compares equal", async () => {
  const { calls, result } = await runSimulated("lc.cpp", "int main() {}", "cpp", { stdout: "1 2\r\n3\r\n" }, { platform: "leetcode" }, { samples: [{ input: "3\r\n4", output: "1 2\n3" }] });
  assert.strictEqual(calls[1].stdin, "3\r\n4");
  assert.strictEqual(result.passed, true);
});

/** Answers like the generated LeetCode program: "\\r\\n" line ends, one block per case from the given number on. */
const lcAnswer = (answers) => (call) => {
  if (isCompiler(call.command)) return {};
  const delimiter = /"(##lc-[0-9a-f]+) case "/.exec(lcProgram)[1];
  let stdout = "";
  for (let i = Number(call.args[0]); i < answers.length; i += 1) {
    stdout += `\n${delimiter} case ${i}\n`;
    if (answers[i] === null) return { code: 0xc0000005, stdout: crlf(stdout), stderr: crlf(`\n${delimiter} case ${i}\nboom\n`) };
    stdout += `\n${delimiter} result ${i}\n${answers[i]}\n\n${delimiter} end ${i} 1\n`;
  }
  return { stdout: crlf(stdout) };
};
let lcProgram = "";

test("[win32-sim] LeetCode C++: the generated program is compiled in the temp folder; a crash continues with the next case", async () => {
  const { runLeetCodeSamples } = out("leetcode/lcRunner.js");
  const file = `${FOLDER}\\two-sum.cpp`;
  sim.disk.write(file, crlf("class Solution {\npublic:\n    int f(vector<int>& nums) {\n        return 1;\n    }\n};\nint main()\n{\n}\n"));
  sim.spawned.length = 0;
  const answer = lcAnswer(["1", null, "3"]);
  sim.onSpawn = (call) => {
    if (isCompiler(call.command)) lcProgram = sim.disk.read(call.args[4]);
    return answer(call);
  };
  const samples = ["[1]", "[2]", "[3]"].map((text) => ({ input: text, args: [text], output: text.slice(1, -1) }));
  const { results } = await runLeetCodeSamples(file, "cpp", samples, {}, { platform: "leetcode" });
  const [compile, first, second] = sim.spawned;
  const exe = first.command;
  const dir = exe.slice(0, -"\\solution.exe".length);
  assert.ok(exe.startsWith(TEMP) && exe.endsWith("\\solution.exe"), exe);
  assert.deepStrictEqual(compile.args, ["-std=gnu++17", "-O2", "-iquote", FOLDER, `${dir}\\generated.cpp`, "-o", exe]);
  assert.ok(lcProgram.includes(`#line 1 "${file.replace(/\\/g, "\\\\")}"`), "backslashes are escaped");
  assert.ok(!lcProgram.includes("\r") && !/^int main/m.test(lcProgram));
  assert.deepStrictEqual([first.args, second.args, second.command], [["0"], ["2"], exe]);
  for (const call of sim.spawned) {
    assert.ok(!call.options.shell && !call.options.detached);
    assert.ok(call.options.env.PATH.startsWith("C:\\msys64\\mingw64\\bin;"), "the program needs the compiler's DLLs");
  }
  assert.deepStrictEqual(results.map((r) => [r.passed, r.actual, r.exitCode]), [[true, "1", 0], [false, "", 0xc0000005], [true, "3", 0]]);
  assert.strictEqual(results[1].stderr, "boom");
});

test("[win32-sim] GfG Java: compiled under the public class name in the temp folder, the driver class started", async () => {
  const details = await detailOf(PROBLEMS.scaledSum);
  const template = solvedTemplate(details, "java", "return a * b + a;");
  for (const [source, fileName] of [[template, "scaled-sum.java"], [template.replace("class Solution", "public class Solution"), "Solution.java"]]) {
    const { calls, result } = await runSimulated("scaled-sum.java", crlf(source), "java", { stdout: "15\r\n~\r\n" }, details);
    const [compile, run] = calls;
    const dir = compile.args[3];
    assert.ok(dir.startsWith(TEMP));
    assert.deepStrictEqual([compile.command, compile.args], ["javac", ["-encoding", "UTF-8", "-d", dir, `${dir}\\${fileName}`]]);
    assert.deepStrictEqual([run.command, run.args], ["java", ["-cp", dir, "GFG"]]);
    assert.strictEqual(result.passed, true);
  }
});

test("[win32-sim] a configured javac brings its own java", async () => {
  const { calls } = await runSimulated("candy.java", "class candy {}", "java", { stdout: "15" }, null, { paths: { java: "C:\\Program Files\\Java\\bin\\javac.exe" } });
  assert.deepStrictEqual([calls[1].command, calls[1].args[2]], ["C:\\Program Files\\Java\\bin\\java", "candy"]);
});

test("[win32-sim] time limit: taskkill ends the whole tree, nothing is started detached", async () => {
  const realSetTimeout = global.setTimeout;
  global.setTimeout = (fn, ms, ...args) => realSetTimeout(fn, ms / 100, ...args);
  try {
    const { calls, result } = await runSimulated("loop.cpp", "int main() { for (;;); }", "cpp", { hang: true });
    assert.ok(calls.every((call) => !call.options.detached), "a detached process would open a console window");
    assert.deepStrictEqual([calls[2].command, calls[2].args], ["taskkill", ["/pid", "1002", "/T", "/F"]]);
    assert.deepStrictEqual([result.timedOut, result.passed], [true, false]);
  } finally {
    global.setTimeout = realSetTimeout;
  }
});

test("[win32-sim] a crash and a missing interpreter are reported", async () => {
  const crash = await runSimulated("crash.cpp", "int main() {}", "cpp", { code: 0xc0000005 });
  assert.deepStrictEqual([crash.result.exitCode, crash.result.passed], [3221225477, false]);
  const missing = await runSimulated("x.py", "", "python", { error: spawnError("python") });
  assert.match(missing.result.stderr, /python ENOENT/);
});

test("[win32-sim] the temporary folders are removed", () => {
  assert.deepStrictEqual(fs.readdirSync("C:\\Users\\Me\\AppData\\Local\\Temp"), []);
});

test("[win32-sim] CRLF files give the same submission as LF files", async () => {
  const details = await detailOf(PROBLEMS.countBelow);
  for (const language of ["cpp", "java", "python", "javascript"]) {
    const template = solvedTemplate(details, language, "return 1");
    assert.strictEqual(files.extractSubmissionCode(crlf(template), language), files.extractSubmissionCode(template, language), language);
  }
});

test("[win32-sim] solution paths: backslashes, no characters Windows forbids", () => {
  const problem = { ...rowOf(PROBLEMS.scaledSum), id: 'what?*"', sheetType: "a2z", stepNumber: 1, groupName: "I/O: <basics>", orderIndex: 1 };
  assert.strictEqual(files.buildSolutionPath("C:\\ws", "Striver", problem, "java"), "C:\\ws\\Striver\\A2Z\\1. I O basics\\01. what\\what.java");
});

test("[win32-sim] an open file is recognised whatever the letter case of its path", async () => {
  serve();
  const EXTENSION = "C:\\ext\\tuf";
  const rows = [rowOf(PROBLEMS.scaledSum), rowOf(PROBLEMS.countBelow)];
  sim.disk.write(`${EXTENSION}\\data\\a2zSheet.json`, JSON.stringify([{ step: 1, name: "Basics", questions: rows }]));
  for (const name of ["sdeSheet", "planlyMarkSheet", "patternMasterySheet"]) sim.disk.write(`${EXTENSION}\\data\\${name}.json`, "[]");
  const memory = new Map();
  const context = {
    subscriptions: [], extensionPath: EXTENSION, globalStorageUri: vscode.Uri.file("C:\\Users\\Me\\storage"),
    globalState: { get: (key, fallback) => memory.get(key) ?? fallback, update: async (key, value) => void memory.set(key, value) }
  };
  vscode.workspace.workspaceFolders = [{ uri: vscode.Uri.file("C:\\Users\\Me\\ws") }];
  out("extension.js").activate(context);
  const run = (name, ...args) => vscode.commands.executeCommand(`tufStriver.${name}`, ...args);
  await run("openProblem", { ...rows[0], sheetType: "a2z", stepNumber: 1, groupName: "Basics", orderIndex: 1 });
  const stored = vscode.window.activeTextEditor.document.uri.fsPath;
  assert.strictEqual(stored, "c:\\Users\\Me\\ws\\Striver\\A2Z\\1. Basics\\01. scaled-sum\\scaled-sum.cpp");

  const shouted = `C:${stored.slice(2).toUpperCase()}`;
  vscode.window.activeTextEditor = { document: { uri: { scheme: "file", fsPath: shouted }, getText: () => sim.disk.read(shouted), save: async () => true } };
  sim.spawned.length = 0;
  sim.onSpawn = (call) => (isCompiler(call.command) ? {} : { stdout: call.stdin.includes("-5") ? "-8\r\n~\r\n" : "15\r\n~\r\n" });
  await run("runSample");
  const panel = vscode.__state.panels.pop();
  const result = await waitFor(() => panel.posted.find((m) => m.type === "cases:result"), "the result");
  assert.deepStrictEqual(result.report.results.map((r) => r.passed), [true, true]);
  assert.strictEqual(sim.spawned[0].args[2], shouted, "that very file was compiled");
  for (const item of context.subscriptions) item.dispose();
});
