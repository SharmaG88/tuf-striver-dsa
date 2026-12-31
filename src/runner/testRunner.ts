import { ChildProcess, spawn } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as vscode from "vscode";
import { JudgeCaseItem, LanguageKey, TestCaseRunResult, VerdictCode } from "../types";
import { detectLanguageFromPath, LANGUAGE_SPECS } from "./languages";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { runSamples, normalizeOutput } = require("../../lib/codeRunner");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { runLeetCodeSamples } = require("../../lib/leetcode/lcRunner");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { lcFormat, lcCasesView, lcDefaultCases, lcSanitizeCases, lcCaseToSample, lcArgsToRaw } = require("../../lib/leetcode/lcCases");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { gfgDefaultCases, gfgSanitizeCases, gfgCaseToSample, GFG_CASE_HINTS } = require("../../lib/gfg/gfgCases");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { argsToStdin } = require("../../lib/gfg/gfgApi");

const activeChildren = new Set<ChildProcess>();

export function killAllRunning(): void {
  for (const child of activeChildren) {
    try {
      child.kill("SIGKILL");
    } catch {
      try {
        child.kill();
      } catch {
        // ignore
      }
    }
  }
  activeChildren.clear();
}

export function getCompilerPaths(): Record<string, string> {
  const cfg = vscode.workspace.getConfiguration("tuf");
  const base = { ...(cfg.get<Record<string, string>>("compilerPaths", {}) || {}) };
  for (const key of Object.keys(LANGUAGE_SPECS) as LanguageKey[]) {
    const cmd = cfg.get<string>(`language.${key}.Command`, "").trim();
    if (cmd && !base[key]) {
      base[key] = cmd;
    }
  }
  return base;
}

export function gfgVersion(details: any): string | undefined {
  return (details && details.platform === "gfg" && details.detailVersion) || undefined;
}

export function buildDefaultCases(details: any): JudgeCaseItem[] {
  let rawList: any[] = [];
  if (gfgVersion(details)) {
    rawList = gfgDefaultCases(details);
  } else if (lcFormat(details)) {
    rawList = lcDefaultCases(details);
  } else {
    const samples = Array.isArray(details?.samples) ? details.samples : [];
    rawList = samples.length
      ? samples.map((s: any) => ({
          mode: "raw",
          args: [],
          raw: String(s?.input || ""),
          expected: String(s?.output || ""),
          custom: false,
        }))
      : [{ mode: "raw", args: [], raw: "", expected: "", custom: true }];
  }
  const now = Date.now();
  return rawList.map((c, idx) => ({
    id: now + idx,
    mode: c.mode === "args" ? "args" : "raw",
    args: Array.isArray(c.args) ? c.args.map(String) : [],
    raw: String(c.raw ?? ""),
    expected: String(c.expected ?? ""),
    display: c.display ? String(c.display) : "",
    custom: Boolean(c.custom),
  }));
}

export function getCasesMetaView(details: any): {
  argLabels: string[] | null;
  argHint?: string;
  rawHint?: string;
} {
  if (lcFormat(details)) {
    const v = lcCasesView(details);
    return {
      argLabels: v.labels || null,
      argHint: v.hints?.args,
      rawHint: v.hints?.raw,
    };
  }
  if (gfgVersion(details)) {
    return {
      argLabels: details.inputFormat ? details.inputFormat.labels : null,
      argHint: GFG_CASE_HINTS.args,
      rawHint: GFG_CASE_HINTS.raw,
    };
  }
  return {
    argLabels: null,
    rawHint: "Standard input (stdin)",
  };
}

export function convertArgsToRaw(details: any, args: string[]): string {
  const vals = args.map((v) => String(v ?? ""));
  if (lcFormat(details)) return lcArgsToRaw(vals);
  return argsToStdin(vals, details?.inputFormat);
}

function caseToRunnerSample(details: any, testCase: JudgeCaseItem): any {
  if (gfgVersion(details)) {
    return gfgCaseToSample(details, testCase);
  }
  if (lcFormat(details)) {
    return lcCaseToSample(testCase);
  }
  return { input: testCase.raw, output: testCase.expected };
}

function spawnSimple(
  cmd: string,
  args: string[],
  cwd: string,
  stdinText: string,
  timeoutMs: number
): Promise<{ stdout: string; stderr: string; code: number | null; time: number; timeOut: boolean; err?: string }> {
  return new Promise((resolve) => {
    const start = Date.now();
    let stdout = "";
    let stderr = "";
    let timeOut = false;
    let settled = false;
    let child: ChildProcess;

    try {
      child = spawn(cmd, args, { cwd, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    } catch (e: any) {
      resolve({ stdout: "", stderr: e?.message || String(e), code: -1, time: 0, timeOut: false, err: e?.message });
      return;
    }

    activeChildren.add(child);
    const timer = setTimeout(() => {
      timeOut = true;
      try {
        child.kill("SIGKILL");
      } catch {
        // ignore
      }
    }, timeoutMs);

    child.stdout?.on("data", (d) => (stdout += d.toString("utf8")));
    child.stderr?.on("data", (d) => (stderr += d.toString("utf8")));
    child.on("error", (e) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      activeChildren.delete(child);
      resolve({ stdout, stderr: stderr || e.message, code: -1, time: Date.now() - start, timeOut, err: e.message });
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      activeChildren.delete(child);
      resolve({ stdout, stderr, code, time: Date.now() - start, timeOut });
    });

    try {
      child.stdin?.write(stdinText);
    } catch {
      // ignore
    }
    try {
      child.stdin?.end();
    } catch {
      // ignore
    }
  });
}

async function runExtraLanguageCases(
  filePath: string,
  lang: LanguageKey,
  cases: JudgeCaseItem[],
  timeoutMs: number
): Promise<{ compiled: boolean; compileError?: string; results: TestCaseRunResult[] }> {
  const cfg = vscode.workspace.getConfiguration("tuf");
  const spec = LANGUAGE_SPECS[lang];
  const cmd = (cfg.get<string>(`language.${lang}.Command`, spec.defaultCommand) || spec.defaultCommand).trim();
  const extraArgs = (cfg.get<string>(`language.${lang}.Args`, spec.defaultArgs) || "")
    .split(/\s+/)
    .filter(Boolean);
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "tuf-extra-"));
  const isWin = process.platform === "win32";
  const binPath = path.join(workDir, isWin ? "sol.exe" : "sol.bin");

  let execCmd = cmd;
  let execArgs: string[] = [];

  try {
    if (lang === "ruby") {
      execCmd = cmd;
      execArgs = [filePath, ...extraArgs];
    } else if (lang === "rust") {
      const comp = await spawnSimple(cmd, [filePath, "-o", binPath, ...extraArgs], path.dirname(filePath), "", 25000);
      if (comp.code !== 0) return { compiled: false, compileError: comp.stderr || comp.stdout || "Rust compile failed", results: [] };
      execCmd = binPath;
    } else if (lang === "go") {
      const comp = await spawnSimple(cmd, ["build", "-o", binPath, filePath, ...extraArgs], path.dirname(filePath), "", 25000);
      if (comp.code !== 0) return { compiled: false, compileError: comp.stderr || comp.stdout || "Go build failed", results: [] };
      execCmd = binPath;
    } else if (lang === "csharp") {
      if (cmd.includes("dotnet")) {
        const proj = path.join(workDir, "tuf_run.csproj");
        fs.writeFileSync(
          proj,
          `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework></PropertyGroup></Project>`,
          "utf8"
        );
        fs.copyFileSync(filePath, path.join(workDir, "Program.cs"));
        const outDir = path.join(workDir, "out");
        const comp = await spawnSimple(cmd, ["build", proj, "-c", "Release", "-o", outDir, ...extraArgs], workDir, "", 30000);
        if (comp.code !== 0) return { compiled: false, compileError: comp.stderr || comp.stdout || "dotnet build failed", results: [] };
        execCmd = path.join(outDir, isWin ? "tuf_run.exe" : "tuf_run");
      } else {
        const exe = path.join(workDir, "sol.exe");
        const comp = await spawnSimple(cmd, [filePath, `-out:${exe}`, ...extraArgs], path.dirname(filePath), "", 25000);
        if (comp.code !== 0) return { compiled: false, compileError: comp.stderr || comp.stdout || "C# compile failed", results: [] };
        execCmd = isWin ? exe : "mono";
        execArgs = isWin ? [] : [exe];
      }
    }

    const results: TestCaseRunResult[] = [];
    for (const tc of cases) {
      const run = await spawnSimple(execCmd, execArgs, path.dirname(filePath), tc.raw, timeoutMs);
      let verdict: VerdictCode = "AC";
      let pass = true;
      if (run.timeOut) {
        verdict = "TLE";
        pass = false;
      } else if (run.code !== 0) {
        verdict = "RE";
        pass = false;
      } else if (normalizeOutput(tc.expected) !== "" && normalizeOutput(run.stdout) !== normalizeOutput(tc.expected)) {
        verdict = "WA";
        pass = false;
      }
      results.push({
        id: tc.id,
        verdict,
        pass,
        stdout: run.stdout,
        expected: tc.expected,
        stderr: run.stderr,
        time: run.time,
        timeOut: run.timeOut,
      });
    }
    return { compiled: true, results };
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

export async function runTufCases(
  filePath: string,
  cases: JudgeCaseItem[],
  details: any,
  options: { timeoutMs?: number } = {}
): Promise<{ compiled: boolean; compileError?: string; results: TestCaseRunResult[] }> {
  const lang = detectLanguageFromPath(filePath);
  if (!lang) {
    return { compiled: false, compileError: `Unsupported file extension: ${path.basename(filePath)}`, results: [] };
  }
  const timeoutMs = options.timeoutMs ?? Math.max(250, Number(vscode.workspace.getConfiguration("tuf").get("general.timeOut", 3000)) || 3000);

  if (["rust", "go", "ruby", "csharp"].includes(lang)) {
    return runExtraLanguageCases(filePath, lang, cases, timeoutMs);
  }

  const samples = cases.map((c) => caseToRunnerSample(details, c));
  const useLc = lcFormat(details);
  const runner = useLc ? runLeetCodeSamples : runSamples;
  const compilerPaths = getCompilerPaths();

  const report = await runner(filePath, lang, samples, compilerPaths, details || {});
  if (!report.compiled) {
    return {
      compiled: false,
      compileError: report.compileError || "Compilation failed",
      results: [],
    };
  }

  const results: TestCaseRunResult[] = (report.results || []).map((r: any, idx: number) => {
    const tc = cases[idx];
    let verdict: VerdictCode = "AC";
    if (r.skipped) verdict = "RE";
    else if (r.timedOut) verdict = "TLE";
    else if (r.exitCode !== 0 && !r.passed) verdict = "RE";
    else if (!r.passed) verdict = "WA";

    return {
      id: tc.id,
      verdict,
      pass: Boolean(r.passed),
      skipped: Boolean(r.skipped),
      stdout: String(r.actual ?? ""),
      expected: String(r.expected ?? ""),
      stderr: String(r.stderr ?? ""),
      time: Number(r.durationMs ?? 0),
      timeOut: Boolean(r.timedOut),
    };
  });

  return { compiled: true, results };
}
