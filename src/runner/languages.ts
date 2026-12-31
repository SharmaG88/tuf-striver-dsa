import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";
import { LanguageKey, TufProblem } from "../types";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const solutionFilesLib = require("../../lib/solutionFiles");

export interface LanguageSpec {
  key: LanguageKey;
  label: string;
  extension: string;
  skipCompile: boolean;
  defaultCommand: string;
  defaultArgs: string;
  commentPrefix: string;
  blockComment?: [string, string];
}

export const LANGUAGE_SPECS: Record<LanguageKey, LanguageSpec> = {
  cpp: {
    key: "cpp",
    label: "C++",
    extension: "cpp",
    skipCompile: false,
    defaultCommand: "g++",
    defaultArgs: "-std=gnu++17 -O2",
    commentPrefix: "//",
    blockComment: ["/*", "*/"],
  },
  c: {
    key: "c",
    label: "C",
    extension: "c",
    skipCompile: false,
    defaultCommand: "gcc",
    defaultArgs: "-O2",
    commentPrefix: "//",
    blockComment: ["/*", "*/"],
  },
  python: {
    key: "python",
    label: "Python",
    extension: "py",
    skipCompile: true,
    defaultCommand: "python3",
    defaultArgs: "",
    commentPrefix: "#",
  },
  java: {
    key: "java",
    label: "Java",
    extension: "java",
    skipCompile: false,
    defaultCommand: "javac",
    defaultArgs: "",
    commentPrefix: "//",
    blockComment: ["/*", "*/"],
  },
  javascript: {
    key: "javascript",
    label: "JavaScript (Node.js)",
    extension: "js",
    skipCompile: true,
    defaultCommand: "node",
    defaultArgs: "",
    commentPrefix: "//",
    blockComment: ["/*", "*/"],
  },
  rust: {
    key: "rust",
    label: "Rust",
    extension: "rs",
    skipCompile: false,
    defaultCommand: "rustc",
    defaultArgs: "-O",
    commentPrefix: "//",
    blockComment: ["/*", "*/"],
  },
  go: {
    key: "go",
    label: "Go",
    extension: "go",
    skipCompile: false,
    defaultCommand: "go",
    defaultArgs: "",
    commentPrefix: "//",
    blockComment: ["/*", "*/"],
  },
  ruby: {
    key: "ruby",
    label: "Ruby",
    extension: "rb",
    skipCompile: true,
    defaultCommand: "ruby",
    defaultArgs: "",
    commentPrefix: "#",
  },
  csharp: {
    key: "csharp",
    label: "C#",
    extension: "cs",
    skipCompile: false,
    defaultCommand: "dotnet",
    defaultArgs: "",
    commentPrefix: "//",
    blockComment: ["/*", "*/"],
  },
};

export function detectLanguageFromPath(filePath: string): LanguageKey | null {
  const ext = path.extname(filePath || "").toLowerCase().replace(/^\./, "");
  if (ext === "cc" || ext === "cxx") return "cpp";
  for (const spec of Object.values(LANGUAGE_SPECS)) {
    if (spec.extension === ext) return spec.key;
  }
  return null;
}

export function isSupportedFile(filePath: string): boolean {
  return detectLanguageFromPath(filePath) !== null;
}

export function toPascalCaseIdentifier(id: string): string {
  const cleaned = id
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join("");
  if (!cleaned) return "Solution";
  return /^[0-9]/.test(cleaned) ? `Prob${cleaned}` : cleaned;
}

export function buildTufSolutionPath(
  workspaceRoot: string,
  storageFolder: string,
  problem: TufProblem,
  language: LanguageKey
): string {
  if (["cpp", "java", "python", "javascript", "c"].includes(language)) {
    return solutionFilesLib.buildSolutionPath(workspaceRoot, storageFolder, problem, language);
  }
  const baseCpp = solutionFilesLib.buildSolutionPath(workspaceRoot, storageFolder, problem, "cpp");
  const spec = LANGUAGE_SPECS[language];
  return baseCpp.replace(/\.cpp$/i, `.${spec.extension}`);
}

function getExtraLanguageTemplate(key: LanguageKey, className: string): string {
  switch (key) {
    case "rust":
      return `use std::io::{self, Read};\n\nfn main() {\n    let mut input = String::new();\n    io::stdin().read_to_string(&mut input).unwrap();\n}\n`;
    case "go":
      return `package main\n\nimport (\n\t"bufio"\n\t"os"\n)\n\nfunc main() {\n\tin := bufio.NewReader(os.Stdin)\n\t_ = in\n}\n`;
    case "ruby":
      return `input = $stdin.read\n`;
    case "csharp":
      return `using System;\nusing System.Collections.Generic;\nusing System.Linq;\n\npublic class Solution {\n    public static void Main(string[] args) {\n    }\n}\n`;
    default:
      return solutionFilesLib.generateTemplate({ id: className, title: className, url: "" }, null, key);
  }
}

export function buildStatementComment(key: LanguageKey, problem: TufProblem, details: any): string {
  const spec = LANGUAGE_SPECS[key];
  const text = String(details?.statementText || "").replace(/\r\n/g, "\n").trim();
  const lines = [
    `Problem: ${problem.title}`,
    `Difficulty: ${problem.difficulty}`,
    problem.leetcodeUrl ? `LeetCode: ${problem.leetcodeUrl}` : "",
    problem.gfgUrl ? `GfG: ${problem.gfgUrl}` : "",
    problem.tufUrl ? `TUF: ${problem.tufUrl}` : "",
    "",
    ...text.split("\n").slice(0, 50),
  ].filter((l, idx) => idx < 2 || l !== "" || text.length > 0);

  if (spec.blockComment) {
    const [open, close] = spec.blockComment;
    return `${open}\n${lines.map((l) => ` * ${l.replace(/\*\//g, "* /")}`).join("\n")}\n ${close}\n\n`;
  }
  return lines.map((l) => `${spec.commentPrefix} ${l}`).join("\n") + "\n\n";
}

export function renderTufSolutionContent(
  key: LanguageKey,
  problem: TufProblem,
  details: any,
  options: { templatePath?: string; includeComment?: boolean } = {}
): string {
  const className = toPascalCaseIdentifier(problem.id);
  let body = "";

  if (options.templatePath && options.templatePath.trim()) {
    const tpl = options.templatePath.trim();
    if (fs.existsSync(tpl)) {
      body = fs
        .readFileSync(tpl, "utf8")
        .replace(/CLASS_NAME/g, className)
        .replace(/PROBLEM_NAME/g, problem.title)
        .replace(/PROBLEM_URL/g, problem.leetcodeUrl || problem.gfgUrl || problem.tufUrl || problem.url || "");
    } else {
      vscode.window.showWarningMessage(`Custom template file not found: ${tpl}`);
    }
  }

  if (!body) {
    if (["cpp", "java", "python", "javascript", "c"].includes(key)) {
      body = solutionFilesLib.generateTemplate(problem, details, key);
    } else {
      body = getExtraLanguageTemplate(key, className);
    }
  }

  if (options.includeComment) {
    return buildStatementComment(key, problem, details) + body;
  }
  return body;
}

export function extractSubmissionCode(source: string, key: LanguageKey): string {
  return solutionFilesLib.extractSubmissionCode(source, key);
}

export function isWholeProgram(details: any, key: LanguageKey): boolean {
  return solutionFilesLib.isWholeProgram(details, key);
}
