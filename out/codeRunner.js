"use strict";

const { spawn, execFile } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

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

function runCommandWithInput(cmd, args, cwd, stdinText = "", timeoutMs = 10000) {
  return new Promise((resolve) => {
    const start = Date.now();
    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const child = spawn(cmd, args, {
      cwd,
      windowsHide: true
    });

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({
        exitCode: -1,
        stdout,
        stderr: stderr || err.message,
        timedOut,
        durationMs: Date.now() - start
      });
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({
        exitCode: typeof code === "number" ? code : -1,
        stdout,
        stderr,
        timedOut,
        durationMs: Date.now() - start
      });
    });

    if (stdinText) {
      child.stdin.write(stdinText);
    }
    child.stdin.end();
  });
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

async function compileAndPrepare(filePath, language, compilerPaths = {}) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "tuf-striver-"));
  const sourceDir = path.dirname(filePath);

  if (language === "cpp" || language === "c") {
    const compiler = await resolveCompiler(language, compilerPaths);
    const outBinary = path.join(tempDir, process.platform === "win32" ? "solution.exe" : "solution");
    const stdFlag = language === "cpp" ? "-std=gnu++17" : "-std=c11";
    const compileResult = await runCommandWithInput(
      compiler,
      [stdFlag, "-O2", filePath, "-o", outBinary],
      sourceDir,
      "",
      20000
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
      runCwd: sourceDir
    };
  }

  if (language === "java") {
    const javac = await resolveCompiler("java", compilerPaths);
    const javaBin = javac === "javac" ? "java" : path.join(path.dirname(javac), "java");
    const compileResult = await runCommandWithInput(
      javac,
      ["-d", tempDir, filePath],
      sourceDir,
      "",
      20000
    );
    if (compileResult.exitCode !== 0) {
      return {
        tempDir,
        ok: false,
        error: compileResult.stderr || compileResult.stdout || "Java compilation failed"
      };
    }
    const baseName = path.basename(filePath, ".java");
    return {
      tempDir,
      ok: true,
      runCmd: javaBin,
      runArgs: ["-cp", tempDir, baseName],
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

async function runSamples(filePath, language, samples = [], compilerPaths = {}) {
  const prep = await compileAndPrepare(filePath, language, compilerPaths);
  const casesToRun = Array.isArray(samples) && samples.length > 0
    ? samples
    : [{ input: "", output: "" }];

  if (!prep.ok) {
    await fs.rm(prep.tempDir, { recursive: true, force: true });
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
      const input = String(sample.input || "");
      const expected = String(sample.output || "");
      const run = await runCommandWithInput(prep.runCmd, prep.runArgs, prep.runCwd, input, 10000);
      const actualNorm = normalizeOutput(run.stdout);
      const expectedNorm = normalizeOutput(expected);
      const passed =
        !run.timedOut &&
        run.exitCode === 0 &&
        (expectedNorm === "" ? true : actualNorm === expectedNorm);

      results.push({
        index: i + 1,
        input,
        expected,
        actual: run.stdout,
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
    await fs.rm(prep.tempDir, { recursive: true, force: true });
  }
}

module.exports = {
  resolveCompiler,
  runSamples,
  normalizeOutput
};
