"use strict";

const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {
  cleanProgramOutput,
  hasSiteDriver,
  hoistJavaImports,
  javaMainClass,
  javaPublicClass,
  needsTestCount,
  outputsMatch
} = require("./gfg/gfgDriver");

/** Far above any real answer; keeps a program that prints forever from filling the memory. */
const MAX_OUTPUT_CHARS = 10000000;

const WINDOWS_CPP_CANDIDATES = [
  "C:\\msys64\\mingw64\\bin\\g++.exe",
  "C:\\msys64\\ucrt64\\bin\\g++.exe",
  "C:\\MinGW\\bin\\g++.exe"
];

const WINDOWS_GCC_CANDIDATES = [
  "C:\\msys64\\mingw64\\bin\\gcc.exe",
  "C:\\msys64\\ucrt64\\bin\\gcc.exe",
  "C:\\MinGW\\bin\\gcc.exe"
];

async function fileExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

/** Kills the process and everything it started (a launcher shim leaves the real program running otherwise). */
function killProcessTree(child) {
  try {
    if (process.platform === "win32") {
      const killer = spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
      killer.on("error", () => {
        try {
          child.kill();
        } catch {
          // already gone
        }
      });
    } else {
      process.kill(-child.pid, "SIGKILL"); // the child leads its own process group (detached)
    }
  } catch {
    try {
      child.kill("SIGKILL");
    } catch {
      // already gone
    }
  }
}

/**
 * `progress` = { marker, limit }: the time limit starts again whenever the program
 * prints `marker` (at most `limit` times), for a program that runs several cases.
 */
function runCommandWithInput(cmd, args, cwd, stdinText = "", timeoutMs = 10000, env = undefined, progress = null) {
  return new Promise((resolve) => {
    const start = Date.now();
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    let timer;
    let graceTimer;

    const finish = (exitCode) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(graceTimer);
      resolve({ exitCode, stdout, stderr, timedOut, durationMs: Date.now() - start });
    };

    let child;
    try {
      child = spawn(cmd, args, {
        cwd,
        env,
        detached: process.platform !== "win32",
        windowsHide: true
      });
    } catch (err) {
      stderr = err.message;
      finish(-1);
      return;
    }

    const onTimeout = () => {
      timedOut = true;
      killProcessTree(child);
      // Don't wait for "close" forever: a grandchild may still hold the pipes open.
      graceTimer = setTimeout(() => finish(-1), 1500);
    };
    timer = setTimeout(onTimeout, timeoutMs);

    let restartsLeft = progress ? progress.limit : 0;
    let searchFrom = 0;
    const restartTimerOnProgress = () => {
      if (settled || timedOut || restartsLeft <= 0) return;
      const at = stdout.indexOf(progress.marker, searchFrom);
      if (at < 0) {
        // The marker may be split between two chunks.
        searchFrom = Math.max(searchFrom, stdout.length - progress.marker.length);
        return;
      }
      searchFrom = stdout.lastIndexOf(progress.marker) + progress.marker.length;
      restartsLeft -= 1;
      clearTimeout(timer);
      timer = setTimeout(onTimeout, timeoutMs);
    };

    // Decode as a stream: a multi-byte character can be split between two chunks.
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      if (stdout.length < MAX_OUTPUT_CHARS) stdout += chunk;
      if (progress) restartTimerOnProgress();
    });
    child.stderr.on("data", (chunk) => {
      if (stderr.length < MAX_OUTPUT_CHARS) stderr += chunk;
    });

    child.on("error", (err) => {
      stderr = stderr || err.message;
      finish(-1);
    });
    child.on("close", (code) => finish(typeof code === "number" ? code : -1));

    child.stdin.on("error", () => {}); // the program ended without reading all of its input
    if (stdinText) {
      child.stdin.write(stdinText);
    }
    child.stdin.end();
  });
}

/**
 * On Windows a compiler given by full path is usually not on PATH, and neither
 * are the runtime DLLs that it and the compiled program need: its folder goes
 * in front of PATH. Everywhere else the environment stays as it is.
 */
function envForCompiler(compiler) {
  if (process.platform !== "win32" || !path.isAbsolute(compiler)) return undefined;
  const env = { ...process.env };
  const key = Object.keys(env).find((k) => k.toUpperCase() === "PATH") || "PATH";
  const dir = path.dirname(compiler);
  env[key] = env[key] ? `${dir}${path.delimiter}${env[key]}` : dir;
  return env;
}

async function resolveCompiler(language, configuredPaths = {}) {
  if (configuredPaths && configuredPaths[language]) {
    return configuredPaths[language];
  }
  if (process.platform === "win32") {
    if (language === "cpp") {
      for (const candidate of WINDOWS_CPP_CANDIDATES) {
        if (await fileExists(candidate)) return candidate;
      }
      return "g++";
    }
    if (language === "c") {
      for (const candidate of WINDOWS_GCC_CANDIDATES) {
        if (await fileExists(candidate)) return candidate;
      }
      return "gcc";
    }
    if (language === "python") {
      return "python";
    }
  }
  if (language === "cpp") return "g++";
  if (language === "c") return "gcc";
  if (language === "python") return "python3";
  if (language === "javascript") return "node";
  if (language === "java") return "javac";
  return "g++";
}

function normalizeOutput(text) {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
}

/**
 * `siteSource` is the text of a file built around GfG's driver, otherwise null.
 * `generatedCpp` is a C++ program made from the file, compiled in its place.
 */
async function compileAndPrepare(filePath, language, compilerPaths = {}, siteSource = null, generatedCpp = null) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "tuf-striver-"));
  const sourceDir = path.dirname(filePath);

  if (language === "cpp" || language === "c") {
    const compiler = await resolveCompiler(language, compilerPaths);
    const outBinary = path.join(tempDir, process.platform === "win32" ? "solution.exe" : "solution");
    const env = envForCompiler(compiler);
    // gnu11, not c11: GfG's C drivers use POSIX calls such as getline. -lm goes after the source for the linker.
    const stdFlag = language === "cpp" ? "-std=gnu++17" : "-std=gnu11";
    let sourceArgs = [filePath];
    if (generatedCpp !== null) {
      const generatedPath = path.join(tempDir, "generated.cpp");
      await fs.writeFile(generatedPath, generatedCpp, "utf8");
      sourceArgs = ["-iquote", sourceDir, generatedPath]; // #include "x.h" still means the file next to the solution
    }
    const compileResult = await runCommandWithInput(
      compiler,
      [stdFlag, "-O2", ...sourceArgs, "-o", outBinary, ...(language === "c" ? ["-lm"] : [])],
      sourceDir,
      "",
      20000,
      env
    );
    if (compileResult.exitCode !== 0) {
      return {
        tempDir,
        ok: false,
        error: compileResult.stderr || compileResult.stdout || "Compilation failed"
      };
    }
    return {
      tempDir,
      ok: true,
      runCmd: outBinary,
      runArgs: [],
      runCwd: sourceDir,
      runEnv: env
    };
  }

  if (language === "java") {
    const javac = await resolveCompiler("java", compilerPaths);
    const javaBin = javac === "javac" ? "java" : path.join(path.dirname(javac), "java");
    let sourcePath = filePath;
    let mainClass = path.basename(filePath, ".java");
    if (siteSource !== null) {
      // javac wants the file named after its public class, and imports typed next to the
      // solution above the driver's classes; the driver's class is the one to start.
      const source = hoistJavaImports(siteSource);
      sourcePath = path.join(tempDir, `${javaPublicClass(source) || mainClass}.java`);
      mainClass = javaMainClass(source);
      await fs.writeFile(sourcePath, source, "utf8");
    } else {
      // The file is named after the problem ("two-sum.java"), not after its classes: start the
      // class that holds main, and give javac a copy named after the public class if there is one.
      const source = await fs.readFile(filePath, "utf8");
      const publicClass = javaPublicClass(source);
      mainClass = javaMainClass(source);
      if (publicClass && publicClass !== path.basename(filePath, ".java")) {
        sourcePath = path.join(tempDir, `${publicClass}.java`);
        await fs.writeFile(sourcePath, source, "utf8");
      }
    }
    const compileResult = await runCommandWithInput(
      javac,
      // Sources are UTF-8; before JDK 18 javac on Windows assumes the local code page.
      ["-encoding", "UTF-8", "-d", tempDir, sourcePath],
      sourceDir,
      "",
      20000
    );
    if (compileResult.exitCode !== 0) {
      return {
        tempDir,
        ok: false,
        error: (compileResult.stderr || compileResult.stdout || "Java compilation failed")
          .split(sourcePath)
          .join(filePath)
      };
    }
    return {
      tempDir,
      ok: true,
      runCmd: javaBin,
      runArgs: ["-cp", tempDir, mainClass],
      runCwd: sourceDir
    };
  }

  if (language === "python") {
    const pythonCmd = await resolveCompiler("python", compilerPaths);
    return {
      tempDir,
      ok: true,
      runCmd: pythonCmd,
      runArgs: [filePath],
      runCwd: sourceDir
    };
  }

  if (language === "javascript") {
    const nodeCmd = await resolveCompiler("javascript", compilerPaths);
    return {
      tempDir,
      ok: true,
      runCmd: nodeCmd,
      runArgs: [filePath],
      runCwd: sourceDir
    };
  }

  return {
    tempDir,
    ok: false,
    error: `Unsupported language: ${language}`
  };
}

/**
 * Runs the file on each sample `{ input, output, skipReason? }`. `details` is
 * the problem's detail: when the file is built around GfG's driver, an input is
 * one test case in the judge's format, and the output is compared with the
 * statement's notation. Any other program gets exactly the given input and has
 * to print exactly the expected output.
 */
async function runSamples(filePath, language, samples = [], compilerPaths = {}, details = null) {
  let siteSource = null;
  let ownMainReadsCount = false;
  if (details && details.platform === "gfg") {
    const source = await fs.readFile(filePath, "utf8");
    if (hasSiteDriver(source, language, details)) siteSource = source;
    // A hand-written main (the template of earlier versions has one) that reads the number of tests.
    else ownMainReadsCount = needsTestCount(source, language, details);
  }
  const testCount = siteSource !== null && needsTestCount(siteSource, language, details) ? "1\n" : "";

  const prep = await compileAndPrepare(filePath, language, compilerPaths, siteSource);
  // A program killed a moment ago can still lock its file on Windows; a leftover temp folder is no failure.
  const cleanUp = () => fs.rm(prep.tempDir, { recursive: true, force: true }).catch(() => {});
  const casesToRun = Array.isArray(samples) && samples.length > 0
    ? samples
    : [{ input: "", output: "" }];

  if (!prep.ok) {
    await cleanUp();
    return {
      compiled: false,
      compileError: prep.error,
      results: []
    };
  }

  try {
    const results = [];
    for (let i = 0; i < casesToRun.length; i += 1) {
      const sample = casesToRun[i] || {};
      const expected = String(sample.output || "");
      if (sample.skipReason) {
        results.push({
          index: i + 1,
          input: "",
          expected,
          actual: "",
          stderr: sample.skipReason,
          exitCode: 0,
          timedOut: false,
          durationMs: 0,
          passed: false,
          skipped: true
        });
        continue;
      }
      let input = String(sample.input || "");
      // `judgeCase`: the input was built from the argument boxes and is one test case in the judge's
      // format. It is sent as built (an empty last string argument is a line of its own); typed
      // input loses its trailing blank lines.
      const oneCase = sample.judgeCase ? input.replace(/\r\n/g, "\n") : input.replace(/\r\n/g, "\n").replace(/\s+$/, "");
      const judged = siteSource !== null || Boolean(sample.judgeCase && details && details.platform === "gfg");
      if (siteSource !== null) {
        input = `${testCount}${oneCase}\n`;
      } else if (judged) {
        input = `${ownMainReadsCount ? "1\n" : ""}${oneCase}\n`;
      }
      const run = await runCommandWithInput(prep.runCmd, prep.runArgs, prep.runCwd, input, 10000, prep.runEnv);
      const expectedNorm = normalizeOutput(expected);
      const matches = judged ? outputsMatch(run.stdout, expected) : normalizeOutput(run.stdout) === expectedNorm;
      const passed = !run.timedOut && run.exitCode === 0 && (expectedNorm === "" || matches);

      results.push({
        index: i + 1,
        input,
        expected,
        actual: judged ? cleanProgramOutput(run.stdout) : run.stdout,
        stderr: run.stderr,
        exitCode: run.exitCode,
        timedOut: run.timedOut,
        durationMs: run.durationMs,
        passed
      });
    }
    return {
      compiled: true,
      compileError: "",
      results
    };
  } finally {
    await cleanUp();
  }
}

module.exports = {
  compileAndPrepare,
  resolveCompiler,
  runCommandWithInput,
  runSamples,
  normalizeOutput
};
