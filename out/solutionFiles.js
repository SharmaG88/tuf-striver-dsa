"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");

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
  "planly-mark": "Planly Mark",
  gfg: "GfG DSA",
  cses: "CSES",
  cp31: "Codeforces CP-31",
  a2oj: "Codeforces A2OJ"
};

const SEQUENTIAL_FOLDER_SHEETS = new Set(["a2z", "planly-mark", "cses", "cp31", "a2oj"]);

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

  const parts = [workspaceRoot, rootFolder, sheetFolder, groupFolder];
  if (subtopicFolder) {
    parts.push(subtopicFolder);
  }
  if (SEQUENTIAL_FOLDER_SHEETS.has(problem.sheetType)) {
    const seqPrefix = problem.orderIndex ? `${String(problem.orderIndex).padStart(2, "0")}. ` : "";
    parts.push(sanitizeSegment(`${seqPrefix}${problem.id}`), `${problemFolder}.${ext}`);
  } else {
    parts.push(difficultyFolder, problemFolder, `${problemFolder}.${ext}`);
  }
  return path.join(...parts);
}

function ensureStandaloneCpp(snippet, problem) {
  const raw = String(snippet || "").trim();
  const headerLines = [
    `Problem: ${problem.title}`,
    `Source: ${problem.tufUrl || problem.url || "takeUforward Striver DSA"}`
  ];
  if (problem.leetcodeUrl) {
    headerLines.push(`LeetCode: ${problem.leetcodeUrl}`);
  }
  headerLines.push(`Difficulty: ${normalizeDifficulty(problem.difficulty)}`);
  const headerComment = `/*\n${headerLines.join("\n")}\n*/`;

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
    if (problem.sheetType === "cses" || problem.sheetType === "cp31" || problem.sheetType === "a2oj") {
      return `#include <bits/stdc++.h>
using namespace std;
${headerComment}
int main()
{
    ios_base::sync_with_stdio(false);
    cin.tie(nullptr);
    cout.tie(nullptr);
    // code here

    return 0;
}
`;
    }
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

function generateTemplate(problem, details, language = "cpp") {
  const snippets = (details && details.snippets) || {};
  const rawSnippet = snippets[language] || "";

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
  detectLanguageFromPath
};
