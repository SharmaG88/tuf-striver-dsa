"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const {
  DRIVER_REGION_RE,
  DRIVER_MARKER_LINE_RE,
  composeWithHarness,
  hasCode,
  hasEntryPoint,
  usableHarness
} = require("./gfg/gfgDriver");

const LANGUAGE_EXT = {
  cpp: "cpp",
  java: "java",
  python: "py",
  javascript: "js",
  c: "c"
};

const EXT_TO_LANGUAGE = {
  ".cpp": "cpp",
  ".cc": "cpp",
  ".cxx": "cpp",
  ".java": "java",
  ".py": "python",
  ".js": "javascript",
  ".c": "c"
};

function normalizeDifficulty(difficulty) {
  const val = String(difficulty || "").trim().toLowerCase();
  if (val === "school" || val === "basic" || val === "easy") {
    return "Easy";
  }
  if (val === "hard") {
    return "Hard";
  }
  return "Medium";
}

function sanitizeSegment(name) {
  return String(name || "General")
    .replace(/[<>:"/\\|?*]+/g, " ")
    .replace(/\s+/g, " ")
    .trim() || "General";
}

const SHEET_FOLDERS = {
  a2z: "A2Z",
  sde: "SDE Sheet",
  "planly-mark": "Planly",
  "pattern-mastery": "Pattern Mastery",
  "a2z-suggested": "Suggested Practice"
};

const SEQUENTIAL_FOLDER_SHEETS = new Set(["a2z", "planly-mark", "pattern-mastery", "a2z-suggested"]);
const FLAT_FOLDER_SHEETS = new Set(["planly-mark", "pattern-mastery"]);

function buildSolutionPath(workspaceRoot, storageFolder, problem, language = "cpp") {
  const ext = LANGUAGE_EXT[language] || "cpp";
  const sheetFolder = SHEET_FOLDERS[problem.sheetType] || "A2Z";
  const stepPrefix = problem.stepNumber ? `${problem.stepNumber}. ` : "";
  const groupFolder = sanitizeSegment(`${stepPrefix}${problem.groupName}`);
  const subtopicFolder = problem.subtopicName
    ? sanitizeSegment(`${problem.subtopicNumber ? `${problem.subtopicNumber}. ` : ""}${problem.subtopicName}`)
    : null;
  const difficultyFolder = normalizeDifficulty(problem.difficulty);
  const problemFolder = sanitizeSegment(problem.id);
  const rootFolder = sanitizeSegment(storageFolder || "Striver");

  const parts = [workspaceRoot, rootFolder, sheetFolder];
  if (FLAT_FOLDER_SHEETS.has(problem.sheetType)) {
    const seqPrefix = problem.orderIndex ? `${String(problem.orderIndex).padStart(3, "0")}. ` : "";
    parts.push(sanitizeSegment(`${seqPrefix}${problem.id}`), `${problemFolder}.${ext}`);
  } else {
    parts.push(groupFolder);
    if (subtopicFolder) {
      parts.push(subtopicFolder);
    }
    if (SEQUENTIAL_FOLDER_SHEETS.has(problem.sheetType)) {
      const seqPrefix = problem.orderIndex ? `${String(problem.orderIndex).padStart(2, "0")}. ` : "";
      parts.push(sanitizeSegment(`${seqPrefix}${problem.id}`), `${problemFolder}.${ext}`);
    } else {
      parts.push(difficultyFolder, problemFolder, `${problemFolder}.${ext}`);
    }
  }
  return path.join(...parts);
}

function cppHeaderComment(problem) {
  const headerLines = [
    `Problem: ${problem.title}`,
    `Source: ${problem.tufUrl || problem.url || "takeUforward Striver DSA"}`
  ];
  if (problem.leetcodeUrl) {
    headerLines.push(`LeetCode: ${problem.leetcodeUrl}`);
  }
  headerLines.push(`Difficulty: ${normalizeDifficulty(problem.difficulty)}`);
  return `/*\n${headerLines.join("\n")}\n*/`;
}

function ensureStandaloneCpp(snippet, problem) {
  const raw = String(snippet || "").trim();
  const headerComment = cppHeaderComment(problem);

  const defaultMain = `int main()
{
    ios_base::sync_with_stdio(false);
    cin.tie(nullptr);
    cout.tie(nullptr);
    int t;
    cin >> t;
    while (t--)
    {
        // code here

    }
    return 0;
}`;

  if (!raw) {
    return `#include <bits/stdc++.h>
using namespace std;
${headerComment}
class Solution {
  public:
    void solve() {
        // Write your solution here
    }
};

${defaultMain}
`;
  }

  if (/\bint\s+main\s*\(/.test(raw)) {
    const hasInclude = /#include\s*<bits\/stdc\+\+\.h>/.test(raw);
    const hasNamespace = /using\s+namespace\s+std\s*;/.test(raw);
    const prefix = [
      hasInclude ? "" : "#include <bits/stdc++.h>",
      hasNamespace ? "" : "using namespace std;",
      headerComment
    ]
      .filter(Boolean)
      .join("\n");
    return `${prefix}\n${raw}\n`;
  }

  return `#include <bits/stdc++.h>
using namespace std;
${headerComment}
${raw}

${defaultMain}
`;
}

/** GfG "write the whole program" problems: the site's starter code already has its own main. */
function isWholeProgram(details, language) {
  return Boolean(details && details.platform === "gfg") && hasEntryPoint((details.snippets || {})[language], language);
}

/** The complete program for a GfG problem: the starter code inside the site's driver; null when there is none. */
function gfgProgram(details, language) {
  if (!details || details.platform !== "gfg") return null;
  const starter = String((details.snippets || {})[language] || "").replace(/\r\n/g, "\n");
  if (isWholeProgram(details, language)) return `${starter.trimEnd()}\n`;
  const driver = usableHarness(details, language);
  if (!starter.trim() || !driver) return null;
  if (language !== "cpp") return composeWithHarness(driver, starter, language);
  if (!hasEntryPoint(driver, "cpp")) return null;
  const code = starter
    .replace(/^\s*#include[^\n]*\n/gm, "")
    .replace(/^\s*using\s+namespace\s+std;\s*\n?/gm, "");
  return composeWithHarness(driver, code, "cpp", { fastIo: true });
}

function generateTemplate(problem, details, language = "cpp") {
  const snippets = (details && details.snippets) || {};
  const rawSnippet = snippets[language] || "";

  const program = gfgProgram(details, language);
  if (program) {
    const mark = language === "python" ? "#" : "//";
    const header =
      language === "cpp"
        ? cppHeaderComment(problem)
        : `${mark} Problem: ${problem.title}\n${mark} Source: ${problem.url}`;
    return `${header}\n\n${program}`;
  }

  if (language === "cpp") {
    return ensureStandaloneCpp(rawSnippet, problem);
  }
  if (language === "python") {
    return rawSnippet
      ? `# Problem: ${problem.title}\n# Source: ${problem.url}\n\n${rawSnippet}\n\nif __name__ == "__main__":\n    pass\n`
      : `# Problem: ${problem.title}\n# Source: ${problem.url}\n\nclass Solution:\n    def solve(self):\n        pass\n\nif __name__ == "__main__":\n    Solution().solve()\n`;
  }
  if (language === "java") {
    return rawSnippet
      ? `// Problem: ${problem.title}\n// Source: ${problem.url}\nimport java.util.*;\n\n${rawSnippet}\n`
      : `// Problem: ${problem.title}\n// Source: ${problem.url}\nimport java.util.*;\n\nclass Solution {\n    public static void main(String[] args) {\n        // Write your solution here\n    }\n}\n`;
  }
  if (language === "javascript") {
    return rawSnippet
      ? `// Problem: ${problem.title}\n// Source: ${problem.url}\n\n${rawSnippet}\n`
      : `// Problem: ${problem.title}\n// Source: ${problem.url}\n\nfunction solve() {\n    // Write your solution here\n}\n\nsolve();\n`;
  }
  if (language === "c") {
    return rawSnippet
      ? `// Problem: ${problem.title}\n// Source: ${problem.url}\n#include <stdio.h>\n\n${rawSnippet}\n`
      : `// Problem: ${problem.title}\n// Source: ${problem.url}\n#include <stdio.h>\n\nint main(void) {\n    return 0;\n}\n`;
  }
  return ensureStandaloneCpp(rawSnippet, problem);
}

async function ensureSolutionFile(workspaceRoot, storageFolder, problem, details, language = "cpp") {
  const filePath = buildSolutionPath(workspaceRoot, storageFolder, problem, language);
  try {
    await fs.access(filePath);
    return { filePath, created: false };
  } catch {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const content = generateTemplate(problem, details, language);
    await fs.writeFile(filePath, content, "utf8");
    return { filePath, created: true };
  }
}

function extractBalancedClassBlock(source) {
  const match = /\bclass\s+Solution\b/.exec(source);
  if (!match) {
    return null;
  }
  const braceStart = source.indexOf("{", match.index);
  if (braceStart < 0) {
    return null;
  }
  let depth = 0;
  let inString = false;
  let quote = "";
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = braceStart; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1] || "";

    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }
    if (inString) {
      if (ch === "\\") {
        i += 1;
        continue;
      }
      if (ch === quote) inString = false;
      continue;
    }

    if (ch === "/" && next === "/") {
      inLineComment = true;
      i += 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      quote = ch;
      continue;
    }
    if (ch === "{") depth += 1;
    if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        let end = i + 1;
        if (source[end] === ";") {
          end += 1;
        }
        return source.slice(match.index, end).trim();
      }
    }
  }
  return null;
}

function extractSubmissionCode(sourceText, language = "cpp") {
  const source = String(sourceText || "");
  // A file built around GfG's driver: everything outside the marked regions is the user's.
  const unmarked = source.replace(/\r\n/g, "\n");
  const withoutDriver = unmarked.replace(DRIVER_REGION_RE, "");
  if (withoutDriver !== unmarked) {
    const own = withoutDriver.replace(DRIVER_MARKER_LINE_RE, "").trim();
    if (hasCode(own, language)) return own;
  }
  if (language === "cpp" || language === "java") {
    const classBlock = extractBalancedClassBlock(source);
    if (classBlock) {
      return classBlock;
    }
  }

  const lines = source.split(/\r?\n/);
  const filtered = [];
  let skipMain = false;
  let mainDepth = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!skipMain) {
      if (
        trimmed.startsWith("// Problem:") ||
        trimmed.startsWith("// Source:") ||
        trimmed.startsWith("// Difficulty:") ||
        /^#include\b/.test(trimmed) ||
        /^using\s+namespace\s+std\s*;/.test(trimmed)
      ) {
        continue;
      }
      if (/^int\s+main\s*\(/.test(trimmed)) {
        skipMain = true;
        for (const ch of line) {
          if (ch === "{") mainDepth += 1;
          if (ch === "}") mainDepth -= 1;
        }
        if (mainDepth <= 0 && trimmed.includes("}")) {
          skipMain = false;
        }
        continue;
      }
      if (/^if\s+__name__\s*==\s*['"]__main__['"]\s*:/.test(trimmed)) {
        break;
      }
      filtered.push(line);
    } else {
      for (const ch of line) {
        if (ch === "{") mainDepth += 1;
        if (ch === "}") mainDepth -= 1;
      }
      if (mainDepth <= 0) {
        skipMain = false;
      }
    }
  }

  return filtered.join("\n").trim() || source.trim();
}

function detectLanguageFromPath(filePath) {
  const ext = path.extname(filePath || "").toLowerCase();
  return EXT_TO_LANGUAGE[ext] || "cpp";
}

module.exports = {
  LANGUAGE_EXT,
  normalizeDifficulty,
  sanitizeSegment,
  buildSolutionPath,
  generateTemplate,
  ensureSolutionFile,
  extractSubmissionCode,
  isWholeProgram,
  detectLanguageFromPath
};
