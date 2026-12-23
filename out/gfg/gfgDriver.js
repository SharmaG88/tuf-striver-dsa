"use strict";
/**
 * GeeksforGeeks drivers: putting the user's code into the site's driver, telling
 * the two apart again, and running the result the way the judge does.
 * No VS Code and no processes here. `details` is a problem detail from
 * problemFetcher.js: `initialCode` maps a language to its driver.
 */

const C_MAIN_SRC = "(?:int|signed|int32_t|auto)\\s+main\\s*\\(";

const C_MAIN_RE = new RegExp(`\\b${C_MAIN_SRC}`);

const USER_CODE_MARKER_RE =
  /^[ \t]*(?:\/\/|#)[ \t]*(?:\/\/)?[ \t]*Position this line where user code will be pasted\.?[ \t]*\r?\n?/m;

const DRIVER_REGION_RE =
  /^[ \t]*(?:\/\/|#)[ \t]*\{[ \t]*Driver Code Starts[\s\S]*?^[ \t]*(?:\/\/|#)[ \t]*\}[ \t]*Driver Code Ends[ \t]*\r?\n?/gm;

const DRIVER_MARKER_LINE_RE = /^[ \t]*(?:\/\/|#)[ \t]*[{}][ \t]*Driver Code (?:Starts|Ends)\.?[ \t]*\r?\n?/gm;

/**
 * Same text with comments and the insides of string literals replaced by
 * spaces (offsets are unchanged), so that searching for "main" or counting
 * braces is not fooled by a comment such as "// helper class for input".
 */
function blankCommentsAndStrings(source, language) {
  const src = String(source || "");
  const out = src.split("");
  const blank = (from, to) => {
    for (let k = from; k < to && k < out.length; k += 1) {
      if (out[k] !== "\n") out[k] = " ";
    }
  };
  const python = language === "python";
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    const next = src[i + 1] || "";
    if (python && ch === "#") {
      const nl = src.indexOf("\n", i);
      const end = nl < 0 ? src.length : nl;
      blank(i, end);
      i = end;
      continue;
    }
    if (!python && ch === "/" && next === "/") {
      const nl = src.indexOf("\n", i);
      const end = nl < 0 ? src.length : nl;
      blank(i, end);
      i = end;
      continue;
    }
    if (!python && ch === "/" && next === "*") {
      const close = src.indexOf("*/", i + 2);
      const end = close < 0 ? src.length : close + 2;
      blank(i, end);
      i = end;
      continue;
    }
    if (python && (src.startsWith('"""', i) || src.startsWith("'''", i))) {
      const quote = src.slice(i, i + 3);
      const close = src.indexOf(quote, i + 3);
      const end = close < 0 ? src.length : close + 3;
      blank(i + 3, end - 3);
      i = end;
      continue;
    }
    if (ch === '"' || ch === "'" || (!python && ch === "`")) {
      let j = i + 1;
      while (j < src.length && src[j] !== ch && (ch === "`" || src[j] !== "\n")) {
        if (src[j] === "\\") j += 1;
        j += 1;
      }
      blank(i + 1, j);
      i = j + 1;
      continue;
    }
    i += 1;
  }
  return out.join("");
}

/** Whether the text contains anything besides comments and whitespace. */
function hasCode(text, language) {
  return blankCommentsAndStrings(text, language).trim() !== "";
}

/** Whether the source has its own entry point that reads the input (a main, a __main__ guard, a stdin reader). */
function hasEntryPoint(source, language) {
  const raw = String(source || "");
  const text = blankCommentsAndStrings(raw, language);
  switch (language) {
    case "cpp":
    case "c":
      return C_MAIN_RE.test(text);
    case "java":
      return /\bstatic\s+void\s+main\s*\(/.test(text);
    case "csharp":
      return /\bstatic\s+(?:async\s+)?(?:void|int|Task)\s+Main\s*\(/.test(text);
    case "python": {
      // the string "__main__" itself was blanked: look for the guard outside comments, then confirm its text
      const guard = /^if\s+__name__\s*==\s*['"]/m.exec(text);
      return Boolean(guard) && /^if\s+__name__\s*==\s*['"]__main__['"]/.test(raw.slice(guard.index));
    }
    case "javascript":
      return (
        /process\.stdin/.test(text) ||
        (/\brequire\s*\(/.test(text) && /require\(\s*['"](?:node:)?(?:readline|fs)['"]\s*\)/.test(raw))
      );
    default:
      return false;
  }
}

/** GfG's driver for this language, unless it is empty or only a comment (some problems ship just "//"). */
function usableHarness(details, language) {
  const harness = details?.initialCode?.[language];
  return harness && hasCode(harness, language) ? harness : undefined;
}

/**
 * Whether the file ends with the site's driver, even if it carries no
 * "Driver Code" markers (templates written by older versions don't).
 * Compares the end of the driver with whitespace removed.
 */
function containsHarnessTail(source, harness, language) {
  const squash = (text) =>
    String(text || "")
      .replace(DRIVER_MARKER_LINE_RE, "")
      .replace(/\s+/g, "");
  const { before, after } = splitHarness(harness, language);
  // The part below the user's code is the driver proper. When it is only a line or two
  // ("if __name__ == '__main__': main()"), the part above holds the driver; a short one
  // (just the includes) would match anybody's file, so it has to be substantial.
  let tail = squash(after);
  if (tail.length < 40) {
    tail = squash(before);
    if (tail.length < 120) {
      return false;
    }
  }
  return squash(source).includes(tail.slice(-120));
}

/** Top-level class-like declarations of a Java / C# source: [{ name, start, end }] (end is exclusive). */
function topLevelClasses(source) {
  const text = blankCommentsAndStrings(source);
  const found = [];
  const declRe = /(?:class|interface|enum|record)\s+([A-Za-z_]\w*)/y;
  let depth = 0;
  let pending = null;
  let current = null;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (depth === 0 && !pending && /[cier]/.test(ch) && (i === 0 || !/[\w$]/.test(text[i - 1]))) {
      declRe.lastIndex = i;
      const m = declRe.exec(text);
      if (m) {
        pending = { name: m[1], start: text.lastIndexOf("\n", i) + 1 };
        i += m[0].length - 1;
        continue;
      }
    }
    if (ch === ";" && depth === 0) {
      pending = null;
    } else if (ch === "{") {
      if (depth === 0 && pending) {
        current = pending;
        pending = null;
      }
      depth += 1;
    } else if (ch === "}") {
      depth = Math.max(0, depth - 1);
      if (depth === 0 && current) {
        found.push({ name: current.name, start: current.start, end: i + 1 });
        current = null;
      }
    }
  }
  return found;
}

/** Moves `import x.y;` lines that sit after the first type to the top of a Java source (they are only legal there). */
function hoistJavaImports(source) {
  const text = String(source || "").replace(/\r\n/g, "\n");
  const firstType = topLevelClasses(text)[0];
  if (!firstType) {
    return text;
  }
  const head = text.slice(0, firstType.start);
  const imports = [];
  const rest = text.slice(firstType.start).replace(/^[ \t]*import\s+(?:static\s+)?[\w.]+(?:\.\*)?\s*;[ \t]*\n?/gm, (line) => {
    imports.push(line.trim());
    return "";
  });
  if (imports.length === 0) {
    return text;
  }
  const known = new Set(head.split("\n").map((l) => l.trim()));
  const extra = imports.filter((line, i) => !known.has(line) && imports.indexOf(line) === i);
  return `${extra.join("\n")}${extra.length ? "\n" : ""}${head}${rest}`;
}

function injectFastIo(code) {
  if (/\bsync_with_stdio\b/.test(code) || /\b(scanf|printf|gets)\b/.test(code)) {
    return code;
  }
  return code.replace(
    new RegExp(`(${C_MAIN_SRC}[^)]*\\)\\s*(?:->\\s*int\\s*)?\\{\\s*\\r?\\n)`),
    "$1    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n"
  );
}

/**
 * Splits GfG's driver into the part that goes above the user's code and the
 * part that goes below it. The site marks the spot with a comment; when it
 * doesn't, the split point depends on the language.
 */
function splitHarness(harness, language) {
  const text = String(harness || "").replace(/\r\n/g, "\n");
  const marker = USER_CODE_MARKER_RE.exec(text);
  if (marker) {
    return { before: text.slice(0, marker.index), after: text.slice(marker.index + marker[0].length) };
  }
  if (language === "cpp" || language === "c") {
    const main = new RegExp(`^[ \\t]*${C_MAIN_SRC}`, "m").exec(text);
    if (main) {
      return { before: text.slice(0, main.index), after: text.slice(main.index) };
    }
  }
  if (language === "python") {
    const main = /^if\s+__name__\s*==\s*['"]__main__['"]\s*:/m.exec(text);
    if (main) {
      return { before: text.slice(0, main.index), after: text.slice(main.index) };
    }
    // A driver that runs at module level: imports and definitions stay above the
    // user's code, the statements that read the input and call it go below.
    const lines = text.split("\n");
    const isDefinition = (line) => /^(?:import\s|from\s|def\s|class\s|async\s+def\s|@)/.test(line);
    const isTopLevelStatement = (line) => /^\S/.test(line) && !/^#/.test(line) && !/^[)\]}]/.test(line);
    let lastDefinition = -1;
    lines.forEach((line, i) => {
      if (/^(?:def\s|class\s|async\s+def\s|@)/.test(line)) lastDefinition = i;
    });
    for (let i = lastDefinition + 1; i < lines.length; i += 1) {
      if (isTopLevelStatement(lines[i]) && !isDefinition(lines[i])) {
        return { before: i > 0 ? `${lines.slice(0, i).join("\n")}\n` : "", after: lines.slice(i).join("\n") };
      }
    }
  }
  // Java, JavaScript, C#: declarations can follow the driver, so the user's code goes last.
  return { before: text, after: "" };
}

/**
 * Puts the user's code into GfG's driver so the result is a complete program.
 * With `markers`, the driver parts are wrapped in the site's familiar
 * "Driver Code Starts / Ends" comments, which is also how the submission code
 * is later told apart from the driver.
 */
function composeWithHarness(harness, userCode, language, options) {
  const markers = options?.markers !== false;
  const comment = language === "python" ? "#" : "//";
  let { before, after } = splitHarness(harness, language);
  // Some drivers already carry the site's markers; nested ones would leave a stray line in the submission.
  before = before.replace(DRIVER_MARKER_LINE_RE, "");
  after = after.replace(DRIVER_MARKER_LINE_RE, "");
  if (language === "java") {
    // The file is named after the problem, so the driver class must not be public.
    before = before.replace(/^([ \t]*)public\s+((?:final\s+)?class\s+)/gm, "$1$2");
    after = after.replace(/^([ \t]*)public\s+((?:final\s+)?class\s+)/gm, "$1$2");
  }
  if (language === "cpp" && !/#include/.test(before)) {
    before = `#include <bits/stdc++.h>\nusing namespace std;\n\n${before}`;
  }
  if (language === "cpp" && options?.fastIo && !/\b(scanf|printf|gets)\b/.test(before)) {
    after = injectFastIo(after);
  }
  const wrap = (text, opener) => {
    const body = text.replace(/^\s*\n/, "").trimEnd();
    if (!body) return "";
    return markers ? `${comment}{ ${opener}\n${body}\n${comment} } Driver Code Ends\n` : `${body}\n`;
  };
  const parts = [
    wrap(before, "Driver Code Starts"),
    `${String(userCode || "")
      .replace(/\r\n/g, "\n")
      .trim()}\n`,
    wrap(after, "Driver Code Starts.")
  ].filter(Boolean);
  const composed = parts.join("\n");
  // A code-only Java file may start with imports; they must come before the driver's classes.
  return language === "java" && !markers ? hoistJavaImports(composed) : composed;
}

const TEST_COUNT_NAMES = "(?:t|tc|tt|tests?|test_?cases?)";

/** Whether the file already contains the code that reads stdin and calls the solution. */
function hasDriver(source, language) {
  const src = String(source || "");
  // Templates written by this extension wrap the site's driver in these markers (some
  // Python drivers have no __main__ guard, so the markers are the only sign).
  if (/^[ \t]*(?:\/\/|#)[ \t]*\{[ \t]*Driver Code Starts/m.test(src)) {
    return true;
  }
  return hasEntryPoint(src, language);
}

/**
 * Whether a hand-written main starts by reading how many test cases follow.
 * Only looks at the main part and only at the usual variable names, so a
 * `while (n--)` or `while (k--)` in the solution is not mistaken for it.
 * (For the site's own drivers the API says whether there is a count.)
 */
function readsTestCount(source, language) {
  const raw = String(source || "");
  if (language === "python") {
    const guard = /^if\s+__name__\s*==\s*['"]__main__['"]\s*:/m.exec(raw);
    let scope = guard ? raw.slice(guard.index) : raw;
    // "if __name__ == '__main__': main()": the reading happens in that function
    const called = guard ? /^\s+(\w+)\(\)\s*$/m.exec(scope) : null;
    const body = called
      ? new RegExp(`^def\\s+${called[1]}\\s*\\([^)]*\\)\\s*:[^\\n]*\\n((?:[ \\t]+[^\\n]*\\n|[ \\t]*\\n)*)`, "m").exec(raw)
      : null;
    if (body) scope = `${body[1]}\n${scope}`;
    return (
      new RegExp(`\\b${TEST_COUNT_NAMES}\\s*=\\s*int\\s*\\(\\s*(?:input|sys\\.stdin\\.readline)\\s*\\(\\s*\\)`, "i").test(
        scope
      ) || /for\s+\w+\s+in\s+range\s*\(\s*int\s*\(\s*(?:input|sys\.stdin\.readline)\s*\(\s*\)/.test(scope)
    );
  }
  const text = blankCommentsAndStrings(raw, language);
  let from = 0;
  if (language === "cpp" || language === "c") {
    from = Math.max(0, text.search(/\b(?:int|signed|int32_t|auto)\s+main\s*\(/));
  } else if (language === "java") {
    from = Math.max(0, text.search(/\bstatic\s+void\s+main\s*\(/));
  }
  const src = text.slice(from);
  const N = TEST_COUNT_NAMES;
  return (
    new RegExp(`\\bwhile\\s*\\(\\s*${N}\\s*--`, "i").test(src) ||
    new RegExp(`\\bwhile\\s*\\(\\s*--\\s*${N}\\b`, "i").test(src) ||
    new RegExp(`\\bcin\\s*>>\\s*${N}\\b`, "i").test(src) ||
    new RegExp(`\\bscanf\\s*\\(\\s*"[^"]*"\\s*,\\s*&\\s*${N}\\s*\\)`, "i").test(src) ||
    new RegExp(`\\b${N}\\s*=\\s*(?:Integer\\.parseInt|Number|parseInt|\\w+\\.nextInt)\\s*\\(`, "i").test(src) ||
    new RegExp(`;\\s*\\w+\\s*<\\s*${N}\\s*;`, "i").test(src) ||
    /\bstoi\s*\(\s*ts\s*\)/.test(src)
  );
}

/**
 * Whether the file is built around the site's driver: it carries the "Driver
 * Code" markers, or the driver itself with the markers removed.
 */
function hasSiteDriver(source, language, details) {
  const harness = usableHarness(details, language);
  return (
    /^[ \t]*(?:\/\/|#)[ \t]*\{[ \t]*Driver Code Starts/m.test(source) ||
    Boolean(harness && containsHarnessTail(source, harness, language))
  );
}

/**
 * Whether the program expects the number of test cases on the first line.
 * The site's driver (added by the runner, or already in the file) reads one
 * exactly when the API says so; only a hand-written main is judged by its code.
 */
function needsTestCount(original, language, details, fromHarness) {
  const siteDriver = Boolean(fromHarness) || hasSiteDriver(original, language, details);
  if (siteDriver && typeof details?.multipleTestcase === "boolean") {
    return details.multipleTestcase;
  }
  if (fromHarness) {
    return true;
  }
  return readsTestCount(original, language);
}

/** The top-level class whose body holds `static void main` (comments and nested classes don't count). */
function javaMainClass(source) {
  const text = blankCommentsAndStrings(source);
  const mainIdx = text.search(/\bstatic\s+void\s+main\s*\(/);
  const classes = topLevelClasses(source);
  const owner = mainIdx >= 0 ? classes.find((c) => mainIdx >= c.start && mainIdx < c.end) : undefined;
  return owner?.name ?? classes[0]?.name ?? "Main";
}

function javaPublicClass(source) {
  const text = blankCommentsAndStrings(source);
  const cls = topLevelClasses(source).find((c) => /^\s*public\b/.test(text.slice(c.start, c.end).split("{")[0]));
  return cls?.name;
}

function normalizeOutput(text) {
  return String(text ?? "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
}

/** GfG drivers print a lone "~" after every test case; it is not part of the answer. */
function cleanProgramOutput(text) {
  return normalizeOutput(
    String(text ?? "")
      .replace(/\r\n/g, "\n")
      .split("\n")
      .filter((line) => line.trim() !== "~")
      .join("\n")
  );
}

function canonicalTokens(text) {
  return normalizeOutput(text)
    .replace(/[\[\](),"'{}]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => {
      const lower = tok.toLowerCase();
      if (lower === "true") return "1";
      if (lower === "false") return "0";
      return tok;
    });
}

/** Rows of a nested list written for humans, e.g. "[[1, 2], [3]]" -> ["1, 2", "3"]; null when it is not one. */
function nestedRows(text) {
  const t = normalizeOutput(text);
  if (!/^\[\s*\[[\s\S]*\]\s*\]$/.test(t)) {
    return null;
  }
  const rows = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "[") {
      depth += 1;
      if (depth === 2) start = i + 1;
    } else if (t[i] === "]") {
      if (depth === 2 && start >= 0) rows.push(t.slice(start, i));
      depth -= 1;
    }
  }
  return rows;
}

function tokensEqual(at, et) {
  if (at.length !== et.length) return false;
  for (let i = 0; i < at.length; i++) {
    if (at[i] === et[i]) continue;
    const isDecimal = /^[+-]?(\d+\.\d*|\.\d+|\d+)(e[+-]?\d+)?$/i;
    if (isDecimal.test(at[i]) && isDecimal.test(et[i]) && (at[i].includes(".") || et[i].includes("."))) {
      const x = Number(at[i]);
      const y = Number(et[i]);
      if (Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(y))) continue;
    }
    return false;
  }
  return true;
}

/**
 * Statement examples are written for humans ("[1, 2]", "true", "\"abc\"")
 * while drivers print for the judge ("1 2", "1" or "true", abc). Compare the
 * exact text first, then fall back to comparing the bare values.
 */
function outputsMatch(actual, expected) {
  const a = cleanProgramOutput(actual);
  const e = normalizeOutput(expected);
  if (a === e) return true;
  // A list of rows printed one row per line must have the same rows, not just the same numbers.
  const expectedRows = nestedRows(e);
  const actualLines = a.split("\n").filter((line) => line.trim() !== "");
  if (expectedRows && expectedRows.length > 1 && actualLines.length > 1 && !/[\[\]]/.test(a)) {
    return (
      expectedRows.length === actualLines.length &&
      expectedRows.every((row, i) => tokensEqual(canonicalTokens(actualLines[i]), canonicalTokens(row)))
    );
  }
  return tokensEqual(canonicalTokens(a), canonicalTokens(e));
}

module.exports = {
  DRIVER_REGION_RE,
  DRIVER_MARKER_LINE_RE,
  blankCommentsAndStrings,
  hasCode,
  hasEntryPoint,
  usableHarness,
  containsHarnessTail,
  topLevelClasses,
  hoistJavaImports,
  splitHarness,
  composeWithHarness,
  hasDriver,
  hasSiteDriver,
  readsTestCount,
  needsTestCount,
  javaMainClass,
  javaPublicClass,
  cleanProgramOutput,
  outputsMatch
};
