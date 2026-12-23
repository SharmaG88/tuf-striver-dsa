"use strict";
/**
 * Runs a LeetCode solution locally: takes the user's C++ file (a `class
 * Solution` without the code that reads input) and test cases in LeetCode's
 * format, and generates a complete program that calls the method on each case.
 * No VS Code and no processes here; lcRunner.js compiles and runs the result.
 */
const crypto = require("node:crypto");
const { blankCommentsAndStrings, hasEntryPoint } = require("../gfg/gfgDriver");
const { parseValue, parseType, holdsNodes, cppExpression } = require("./lcValues");

/** The main() of this extension's own template, whitespace and comments removed: it does nothing yet. */
const TEMPLATE_MAIN =
  "{ios_base::sync_with_stdio(false);cin.tie(nullptr);cout.tie(nullptr);intt;cin>>t;while(t--){}return0;}";

const MAIN_RE = /\b(?:(?:int|signed|int32_t|auto|void)\s+)main\s*\([^)]*\)\s*(?:->\s*int\s*)?(?=\{)/g;

// ---------------------------------------------------------------------------
// Reading the source
// ---------------------------------------------------------------------------

/** The source with comments and string contents blanked; offsets are unchanged. */
function codeOnly(source) {
  // A digit separator (1'000) is not the start of a character literal.
  const plain = source.replace(/\b\d[\da-fA-FxXbB]*(?:'[\da-fA-F]+)+/g, (number) => number.replace(/'/g, "0"));
  return blankCommentsAndStrings(plain, "cpp");
}

/** The offset just after the bracket that closes the one at `open`. */
function endOfBlock(code, open) {
  const [opener, closer] = code[open] === "(" ? ["(", ")"] : ["{", "}"];
  let depth = 0;
  for (let i = open; i < code.length; i += 1) {
    if (code[i] === opener) depth += 1;
    else if (code[i] === closer) {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  return code.length;
}

/** Every main() as { start, body, end }: `body` is the offset of its opening brace. */
function findMains(code) {
  return [...code.matchAll(MAIN_RE)].map((m) => {
    const body = m.index + m[0].length;
    return { start: m.index, body, end: endOfBlock(code, body) };
  });
}

/** The source without main(). Its lines stay, empty, so compiler messages keep the user's line numbers. */
function removeMain(source) {
  let result = source;
  for (const { start, end } of findMains(codeOnly(source)).reverse()) {
    result = result.slice(0, start) + result.slice(start, end).replace(/[^\n]/g, "") + result.slice(end);
  }
  return result;
}

/** Whether the file has a main() somebody wrote, not just the untouched one of the template. */
function hasOwnMain(source) {
  const code = codeOnly(String(source || ""));
  const mains = findMains(code);
  if (!mains.length) return hasEntryPoint(source, "cpp");
  return mains.some(({ body, end }) => code.slice(body, end).replace(/\s+/g, "") !== TEMPLATE_MAIN);
}

/** Splits at commas that are not inside <>, () , [] or {}. */
function splitTopLevel(text) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (const ch of text) {
    if ("<([{".includes(ch)) depth += 1;
    else if (">)]}".includes(ch)) depth -= 1;
    if (ch === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  return [...parts, current].map((part) => part.trim()).filter(Boolean);
}

function parseParameters(text) {
  if (/^\s*(?:void)?\s*$/.test(text)) return [];
  return splitTopLevel(text).map((parameter, i) => {
    const declaration = parameter.split("=")[0].trim();
    const m = /^([\s\S]*[\s&*>])([A-Za-z_]\w*)$/.exec(declaration);
    // "int" or "long long" alone is an unnamed parameter
    const named = m && !/^(?:int|long|double|bool|char|string)$/.test(m[2]);
    const type = (named ? m[1] : declaration).replace(/\s+/g, " ").trim();
    return { name: named ? m[2] : `arg${i + 1}`, type };
  });
}

/** One member of a class, up to its body or ";", as { name, returns, params }; null when it is not a function. */
function parseMember(text) {
  const header = text.replace(/^[ \t]*#.*$/gm, "").replace(/\[\[[^\]]*\]\]/g, " ").trim();
  let angle = 0;
  let open = -1;
  for (let i = 0; i < header.length && open < 0; i += 1) {
    if (header[i] === "<") angle += 1;
    else if (header[i] === ">") angle -= 1;
    else if (header[i] === "=" && angle === 0) return null; // a variable with an initial value
    else if (header[i] === "(" && angle === 0) open = i;
  }
  if (open < 0) return null;
  const m = /^([\s\S]*?)(~?[A-Za-z_]\w*)\s*$/.exec(header.slice(0, open));
  if (!m) return null;
  const end = endOfBlock(header, open);
  const trailing = /->\s*([\s\S]+)$/.exec(header.slice(end));
  const returns = (trailing ? trailing[1] : m[1])
    .replace(/\b(?:static|inline|virtual|constexpr|explicit)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { name: m[2], returns, params: parseParameters(header.slice(open + 1, end - 1)) };
}

/** The public member functions (constructors included) of a class whose body starts at `open`. */
function publicMembers(code, open, isStruct) {
  const members = [];
  const end = endOfBlock(code, open) - 1;
  let isPublic = isStruct;
  let start = open + 1;
  let i = start;
  const finish = () => {
    const member = isPublic && parseMember(code.slice(start, i));
    if (member) members.push(member);
  };
  while (i < end) {
    const access = /(public|private|protected)\s*:(?!:)/y;
    access.lastIndex = i;
    const m = code.slice(start, i).trim() === "" ? access.exec(code) : null;
    if (m) {
      isPublic = m[1] === "public";
      i += m[0].length;
      start = i;
    } else if (code[i] === "(") {
      i = endOfBlock(code, i);
    } else if (code[i] === "{") {
      finish();
      i = endOfBlock(code, i);
      start = i;
    } else if (code[i] === ";") {
      finish();
      i += 1;
      start = i;
    } else {
      i += 1;
    }
  }
  return members;
}

const unsupported = (reason) => ({ unsupported: reason });
const DESIGN = "it asks for a class with several methods (a design problem), not for one method";

/**
 * The method LeetCode calls: { method: { name, returns, params } }, or
 * { unsupported: reason }. `name` picks it; without one the first public
 * method is taken.
 */
function findSolutionMethod(source, name) {
  const code = codeOnly(String(source || ""));
  const classRe = /\b(class|struct)\s+(\w+)\s*(?:final\s*)?(?::[^{;]*)?\{/g;
  const classes = [...code.matchAll(classRe)];
  const solution = classes.find((m) => m[2] === "Solution");
  if (!solution) {
    const other = classes.find((m) => !/^(?:ListNode|TreeNode|Node)$/.test(m[2]));
    return unsupported(other ? `there is no class Solution (found ${other[2]}): ${DESIGN}` : "there is no class Solution");
  }
  const members = publicMembers(code, solution.index + solution[0].length - 1, solution[1] === "struct");
  if (members.some((m) => m.name === "Solution" && m.params.length)) {
    return unsupported(`the constructor of Solution takes arguments: ${DESIGN}`);
  }
  const methods = members.filter((m) => /^\w/.test(m.returns) && !/^~|^operator/.test(m.name));
  const method = name ? methods.find((m) => m.name === name) : methods[0];
  if (!method) return unsupported(`class Solution has no public method${name ? ` named ${name}` : ""}`);
  return { method };
}

/** Why a method cannot be called with values typed as text, or null. `meta` is LeetCode's metaData. */
function unsupportedReason(method, meta) {
  if (!method.params.length && method.returns === "void") return `${method.name} takes and returns nothing`;
  for (const { name, type } of method.params) {
    if (!parseType(type)) return `parameter ${name} has the type ${type}`;
  }
  if (method.returns !== "void" && !parseType(method.returns)) return `${method.name} returns ${method.returns}`;
  const metaParams = (meta && meta.params) || [];
  if (!metaParams.length) return null;
  if (metaParams.length !== method.params.length) {
    const names = metaParams.map((p) => p.name).join(", ");
    return `LeetCode prepares the arguments itself (its input is ${names}; the method takes ${method.params.length})`;
  }
  const prepared = method.params.find((p, i) => holdsNodes(parseType(p.type)) && !/ListNode|TreeNode/.test(metaParams[i].type));
  return prepared ? `LeetCode prepares ${prepared.name} itself: the input only has the value of that node` : null;
}

// ---------------------------------------------------------------------------
// The generated program
// ---------------------------------------------------------------------------

/**
 * Goes above the user's code, so that their macros cannot change it. The node
 * types are template parameters because they are only defined further down.
 */
const RUNTIME = `// Like LeetCode, stop at an index outside a vector or string instead of reading on.
#ifndef _GLIBCXX_ASSERTIONS
#define _GLIBCXX_ASSERTIONS
#endif
#include <bits/stdc++.h>

namespace lc_harness {

const size_t kMaxNodes = 1000000;

template <class Node> Node* lcNode(int value) {
    if constexpr (std::is_constructible_v<Node, int>) {
        return new Node(value);
    } else {
        Node* node = new Node();
        node->val = value;
        return node;
    }
}

template <class Node> Node* lcList(const std::vector<int>& values) {
    Node* head = nullptr;
    for (size_t i = values.size(); i-- > 0;) {
        Node* node = lcNode<Node>(values[i]);
        node->next = head;
        head = node;
    }
    return head;
}

template <class Node> Node* lcTree(const std::vector<std::optional<int>>& values) {
    if (values.empty() || !values[0]) return nullptr;
    Node* root = lcNode<Node>(*values[0]);
    std::queue<Node*> parents;
    parents.push(root);
    for (size_t i = 1; i < values.size(); i += 2) {
        Node* parent = parents.front();
        parents.pop();
        parent->left = values[i] ? lcNode<Node>(*values[i]) : nullptr;
        parent->right = i + 1 < values.size() && values[i + 1] ? lcNode<Node>(*values[i + 1]) : nullptr;
        if (parent->left) parents.push(parent->left);
        if (parent->right) parents.push(parent->right);
        if (parents.empty()) break;
    }
    return root;
}

inline std::string lcQuote(const std::string& text) {
    std::string out = "\\"";
    for (unsigned char ch : text) {
        if (ch == '"' || ch == '\\\\') {
            out += '\\\\';
            out += char(ch);
        } else if (ch < 32) {
            char escaped[8];
            std::snprintf(escaped, sizeof escaped, "\\\\u%04x", unsigned(ch));
            out += escaped;
        } else {
            out += char(ch);
        }
    }
    return out + "\\"";
}

template <class Node, class = void> struct lcIsTree : std::false_type {};
template <class Node> struct lcIsTree<Node, std::void_t<decltype(std::declval<Node&>().left)>> : std::true_type {};

inline std::string lcJoin(const std::vector<std::string>& parts) {
    std::string out = "[";
    for (size_t i = 0; i < parts.size(); i++) {
        if (i) out += ",";
        out += parts[i];
    }
    return out + "]";
}

inline void lcCheckSize(size_t nodes) {
    if (nodes > kMaxNodes) throw std::runtime_error("the returned nodes form a cycle");
}

/** A value in LeetCode's output format. */
template <class T> std::string lcText(const T& value) {
    if constexpr (std::is_same_v<T, bool>) {
        return value ? "true" : "false";
    } else if constexpr (std::is_same_v<T, char>) {
        return lcQuote(std::string(1, value));
    } else if constexpr (std::is_same_v<T, std::string>) {
        return lcQuote(value);
    } else if constexpr (std::is_floating_point_v<T>) {
        std::ostringstream out;
        out << std::fixed << std::setprecision(5) << value;
        return out.str();
    } else if constexpr (std::is_integral_v<T>) {
        return std::to_string(value);
    } else if constexpr (std::is_pointer_v<T>) {
        std::vector<std::string> parts;
        if constexpr (lcIsTree<std::remove_pointer_t<T>>::value) {
            std::queue<T> nodes;
            nodes.push(value);
            size_t used = 0;
            while (!nodes.empty()) {
                T node = nodes.front();
                nodes.pop();
                parts.push_back(node ? std::to_string(node->val) : "null");
                if (!node) continue;
                used = parts.size();
                lcCheckSize(used);
                nodes.push(node->left);
                nodes.push(node->right);
            }
            parts.resize(used);
        } else {
            for (T node = value; node; node = node->next) {
                parts.push_back(std::to_string(node->val));
                lcCheckSize(parts.size());
            }
        }
        return lcJoin(parts);
    } else {
        std::vector<std::string> parts;
        for (size_t i = 0; i < value.size(); i++) parts.push_back(lcText<typename T::value_type>(value[i]));
        return lcJoin(parts);
    }
}

/** The example notation of "return k and change the array": 2, nums = [1,2,_]. */
template <class T> std::string lcPrefix(long long size, const char* name, const std::vector<T>& values) {
    std::vector<std::string> parts;
    for (size_t i = 0; i < values.size(); i++) parts.push_back((long long)i < size ? lcText<T>(values[i]) : "_");
    return std::to_string(size) + ", " + name + " = " + lcJoin(parts);
}

/** A line of its own on the output, visible at once even if the program crashes right after it. */
inline void lcLine(const std::string& text) {
    std::fflush(stdout);
    std::cout.clear();
    std::cout.write("\\n", 1);
    std::cout.write(text.data(), (std::streamsize)text.size());
    std::cout.write("\\n", 1);
    std::cout.flush();
    std::fflush(stdout);
}

}  // namespace lc_harness
`;

const NODE_TYPES = {
  ListNode: `struct ListNode {
    int val;
    ListNode *next;
    ListNode() : val(0), next(nullptr) {}
    ListNode(int x) : val(x), next(nullptr) {}
    ListNode(int x, ListNode *next) : val(x), next(next) {}
};
`,
  TreeNode: `struct TreeNode {
    int val;
    TreeNode *left;
    TreeNode *right;
    TreeNode() : val(0), left(nullptr), right(nullptr) {}
    TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
    TreeNode(int x, TreeNode *left, TreeNode *right) : val(x), left(left), right(right) {}
};
`
};

/** The definitions of ListNode / TreeNode the code uses but does not have (LeetCode's are in a comment). */
function missingNodeTypes(code) {
  return Object.keys(NODE_TYPES)
    .filter((name) => new RegExp(`\\b${name}\\b`).test(code))
    .filter((name) => !new RegExp(`\\b(?:struct|class)\\s+${name}\\b[^;{()]*\\{`).test(code))
    .map((name) => NODE_TYPES[name])
    .join("");
}

/** The C++ expressions of a case's arguments; throws with the parameter's name when a value does not fit. */
function buildArguments(method, args) {
  const values = Array.isArray(args) ? args : [];
  if (values.length !== method.params.length) {
    throw new Error(`${method.name} takes ${method.params.length} argument(s), but this case has ${values.length}`);
  }
  return method.params.map((param, i) => {
    try {
      return cppExpression(parseValue(values[i]), parseType(param.type));
    } catch (err) {
      throw new Error(`${param.name} (${param.type}): ${err.message}`);
    }
  });
}

/** The expression that prints the answer: the return value, or the argument the method changed in place. */
function answerLines(method, meta) {
  const call = `solution.${method.name}(${method.params.map((_, i) => `lcArg${i}`).join(", ")})`;
  const output = (meta && meta.output) || {};
  const changed = method.params[output.paramindex] ? output.paramindex : 0;
  if (method.returns === "void") {
    return [`${call};`, `std::string answer = lc_harness::lcText(lcArg${changed});`];
  }
  const returns = parseType(method.returns);
  const changedType = method.params[changed] && parseType(method.params[changed].type);
  if (output.size === "ret" && returns.kind === "int" && changedType && changedType.kind === "vector") {
    const name = JSON.stringify(method.params[changed].name);
    return [`long long size = ${call};`, `std::string answer = lc_harness::lcPrefix(size, ${name}, lcArg${changed});`];
  }
  return [`${returns.cpp} result = ${call};`, "std::string answer = lc_harness::lcText(result);"];
}

function caseFunction(method, meta, args, number, delimiter) {
  const lines = [
    ...method.params.map((p, i) => `${parseType(p.type).cpp} lcArg${i} = ${args[i]};`),
    "Solution solution;",
    ...answerLines(method, meta),
    `lc_harness::lcLine("${delimiter} result ${number}\\n" + answer);`
  ];
  return `static void lcCase${number}() {\n${lines.map((line) => `    ${line}`).join("\n")}\n}\n`;
}

function mainFunction(count, delimiter) {
  const names = Array.from({ length: count }, (_, i) => `lcCase${i}`).join(", ");
  // "signed": some solutions start with "#define int long long".
  return `
signed main(signed argc, char** argv) {
    void (*cases[])() = {${names}};
    for (signed i = argc > 1 ? std::atoi(argv[1]) : 0; i < ${count}; i++) {
        std::string number = std::to_string(i);
        lc_harness::lcLine("${delimiter} case " + number);
        std::cerr << "\\n${delimiter} case " << number << std::endl;
        auto start = std::chrono::steady_clock::now();
        cases[i]();
        auto spent = std::chrono::steady_clock::now() - start;
        long long ms = std::chrono::duration_cast<std::chrono::milliseconds>(spent).count();
        lc_harness::lcLine("${delimiter} end " + number + " " + std::to_string(ms));
    }
    return 0;
}
`;
}

/**
 * Builds the program for `cases` (each a list of argument strings).
 *
 * Returns { unsupported: reason } when this problem cannot be run this way,
 * otherwise { program, delimiter, method, cases }. `cases` has one entry per
 * given case: { error } when a value does not fit its parameter, or { number },
 * its number in the program. The program takes the number to start from as its
 * first argument; `program` is null when no case is usable.
 *
 * options: metaData (LeetCode's, parsed), methodName (used when metaData has no
 * name), fileName (for compiler messages), delimiter.
 */
function buildHarness(source, cases, options = {}) {
  const meta = options.metaData || null;
  if (isDesignProblem(meta)) return unsupported(DESIGN);
  const text = String(source || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const found = findSolutionMethod(text, (meta && meta.name) || options.methodName);
  if (found.unsupported) return found;
  const { method } = found;
  const reason = unsupportedReason(method, meta);
  if (reason) return unsupported(reason);

  const delimiter = options.delimiter || `##lc-${crypto.randomBytes(12).toString("hex")}`;
  const functions = [];
  const plan = cases.map((args) => {
    try {
      const expressions = buildArguments(method, args);
      functions.push(caseFunction(method, meta, expressions, functions.length, delimiter));
      return { number: functions.length - 1 };
    } catch (err) {
      return { error: err.message };
    }
  });
  if (!functions.length) return { program: null, delimiter, method, cases: plan };

  const userCode = removeMain(text);
  const code = codeOnly(userCode);
  const fileName = String(options.fileName || "solution.cpp").replace(/[\\"]/g, "\\$&");
  const program = [
    RUNTIME,
    /\busing\s+namespace\s+std\s*;/.test(code) ? "" : "using namespace std;\n",
    missingNodeTypes(code),
    `#line 1 "${fileName}"\n`,
    `${userCode}\n`,
    `#line 1 "generated-main.cpp"\n`,
    ...functions,
    mainFunction(functions.length, delimiter)
  ].join("");
  return { program, delimiter, method, cases: plan };
}

function isDesignProblem(meta) {
  return Boolean(meta && (meta.systemdesign || meta.classname));
}

/**
 * Splits the program's output by case: number -> { printed, stderr, answer, finished, durationMs }.
 * `printed` is what the user's own code wrote; a case that never returned has no `answer`.
 */
function splitOutput(stdout, stderr, delimiter) {
  const records = new Map();
  const walk = (text, onPart) => {
    const parts = String(text || "")
      .replace(/\r\n/g, "\n")
      .split(new RegExp(`\\n?${delimiter} (case|result|end) (\\d+)(?: (\\d+))?\\n`));
    for (let i = 1; i < parts.length; i += 4) onPart(parts[i], Number(parts[i + 1]), parts[i + 2], parts[i + 3]);
  };
  walk(stdout, (event, number, ms, text) => {
    // Only the first round counts: a method without a return can fall through into main again.
    if (event === "case" && !records.has(number)) records.set(number, { printed: text, stderr: "", finished: false });
    const record = records.get(number);
    if (!record || record.finished) return;
    if (event === "result") record.answer = text.split("\n")[0];
    if (event === "end") Object.assign(record, { finished: true, durationMs: Number(ms) || 0 });
  });
  walk(stderr, (_event, number, _ms, text) => {
    const record = records.get(number);
    if (record && !record.stderr) record.stderr = text.trim();
  });
  return records;
}

module.exports = {
  buildHarness,
  findSolutionMethod,
  hasOwnMain,
  isDesignProblem,
  removeMain,
  splitOutput,
  unsupportedReason,
  DESIGN
};
