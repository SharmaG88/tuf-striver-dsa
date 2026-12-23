"use strict";
/** out/leetcode/: calling a LeetCode Solution method on the examples, with real g++ runs (SKIP without g++). */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { out, net, LEETCODE } = require("./support");
const { test, skipIfMissing, tempDir } = require("../support/harness");
const { buildHarness, findSolutionMethod, hasOwnMain, removeMain, splitOutput, unsupportedReason } = out("leetcode/lcHarness.js");
const { parseValue, parseType, cppExpression } = out("leetcode/lcValues.js");
const { lcFormat, lcCasesView, lcDefaultCases, lcSanitizeCases, lcCaseToSample } = out("leetcode/lcCases.js");
const { answersMatch, runLeetCodeSamples } = out("leetcode/lcRunner.js");
const { fetchProblemDetails } = out("problemFetcher.js");
const { generateTemplate, extractSubmissionCode } = out("solutionFiles.js");

/** The detail the fetcher builds from a recorded answer of LeetCode. */
async function detailOf(slug) {
  net.reply = () => LEETCODE[slug];
  return JSON.parse(JSON.stringify(await fetchProblemDetails({ id: slug, title: slug, leetcodeUrl: `https://leetcode.com/problems/${slug}/` }, null)));
}

const wrap = (members) => `class Solution {\npublic:\n${members}\n};`;
const methodOf = (source, name) => findSolutionMethod(source, name).method;
const signature = (source, name) => {
  const m = methodOf(source, name);
  return `${m.returns} ${m.name}(${m.params.map((p) => `${p.type} ${p.name}`).join(", ")})`;
};
const build = (text, type) => cppExpression(parseValue(text), parseType(type));

// ---------------------------------------------------------------------------
// Signatures
// ---------------------------------------------------------------------------

test("signature: references, const, odd spacing, several lines, default values", () => {
  assert.strictEqual(signature(wrap("vector<int> twoSum(vector<int>& nums, int target) {}")), "vector<int> twoSum(vector<int>& nums, int target)");
  assert.strictEqual(signature(wrap("  bool  f( const string &s ,const vector< vector<int> > & g )const{ return 1; }")), "bool f(const string & s, const vector< vector<int> > & g)");
  assert.strictEqual(signature(wrap("long long\n  sum(\n    vector<long long>& a, // the values\n    int k /* , int z */\n  )\n  {\n  }")), "long long sum(vector<long long>& a, int k)");
  assert.strictEqual(signature(wrap("int f(int n, int k = 3) {}")), "int f(int n, int k)");
  assert.strictEqual(signature(wrap("auto f(int n) -> vector<int> {}")), "vector<int> f(int n)");
  assert.strictEqual(signature(wrap("ListNode *f(ListNode *a) {}")), "ListNode * f(ListNode * a)");
  assert.strictEqual(signature(wrap("int f(int n);").concat("\nint Solution::f(int n) { return n; }")), "int f(int n)");
});

test("signature: private helpers, fields and constructors are passed over; the name picks among public methods", () => {
  const source = `/**
 * struct ListNode { int val; ListNode *next; };
 * class Solution { public: int wrong(int a) {} };
 */
class Solution {
    int hidden(int a) { if (a) { return 1; } return 2; }
    vector<int> memo{1, 2}; int big = max(1'000, 2);
public:
    Solution() : memo{3}, big(4) { }
    function<int(int)> twice = [](int x) { return 2 * x; };
    int helper(int a) { string s = "}{("; char c = '{'; return a; }
    ListNode* reverseList(ListNode* head) { return head; }
private:
    int late(int a) { return a; }
};`;
  assert.strictEqual(signature(source), "int helper(int a)");
  assert.strictEqual(signature(source, "reverseList"), "ListNode* reverseList(ListNode* head)");
  assert.match(findSolutionMethod(source, "late").unsupported, /no public method named late/);
});

test("signature: no class Solution, a design class, a constructor with arguments", () => {
  assert.strictEqual(findSolutionMethod("int main() {}").unsupported, "there is no class Solution");
  assert.match(findSolutionMethod("class LRUCache { public: LRUCache(int c) {} int get(int k) {} };").unsupported, /found LRUCache.*design problem/);
  assert.match(findSolutionMethod(wrap("Solution(vector<int>& w) {} int pickIndex() {}")).unsupported, /constructor of Solution takes arguments/);
});

test("types the harness cannot build are named in the reason", () => {
  const reason = (members, meta) => unsupportedReason(methodOf(wrap(members)), meta);
  assert.strictEqual(reason("vector<ListNode*> f(vector<vector<char>> a, TreeNode* t, double d, long long x) {}"), null);
  assert.match(reason("Node* cloneGraph(Node* node) {}"), /parameter node has the type Node\*/);
  assert.match(reason("int f(MountainArray &m) {}"), /MountainArray/);
  assert.match(reason("Node* f(int n) {}"), /f returns Node\*/);
  assert.match(reason("bool hasCycle(ListNode* head) {}", { params: [{ name: "head", type: "ListNode" }, { name: "pos", type: "integer" }] }), /head, pos/);
});

// ---------------------------------------------------------------------------
// main()
// ---------------------------------------------------------------------------

test("main is cut wherever it is, line numbers and everything else stay", () => {
  const source = "int helper() { return 1; }\nint main()\n{\n  if (1) { puts(\"}\"); }\n}\n// int main() {\nstruct After {};\n";
  const cut = removeMain(source);
  assert.strictEqual(cut, "int helper() { return 1; }\n\n\n\n\n// int main() {\nstruct After {};\n");
  assert.strictEqual(removeMain("signed main(int argc, char** argv) { return 0; } int x;"), " int x;");
});

test("the template's untouched main does not count as the user's own", () => {
  const template = generateTemplate({ title: "T" }, { platform: "leetcode", snippets: { cpp: wrap("int f(int n) {}") } }, "cpp");
  assert.strictEqual(hasOwnMain(template), false);
  assert.strictEqual(hasOwnMain(template.replace(/\n/g, "\r\n")), false);
  assert.strictEqual(hasOwnMain(template.replace("// code here", "int n; cin >> n;")), true);
  assert.strictEqual(hasOwnMain(wrap("int f(int n) {}")), false);
});

// ---------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------

test("values become C++ expressions of the parameter's type", () => {
  assert.strictEqual(build(" -7 ", "int"), "-7");
  assert.strictEqual(build("-2147483648", "int"), "(-2147483647 - 1)");
  assert.strictEqual(build("9007199254740993", "long long"), "9007199254740993LL", "no rounding");
  assert.deepStrictEqual([build("2", "double"), build("2.50000", "double"), build("1e3", "double")], ["2.0", "2.50000", "1e3"]);
  assert.strictEqual(build("[[1,2],[]]", "vector<vector<int>>&"), "vector<vector<int>>{vector<int>{1, 2}, vector<int>{}}");
  assert.strictEqual(build('["a","\\""]', "const vector<char>&"), "vector<char>{char(97), char(34)}");
  assert.strictEqual(build('"a\\"\\\\é?1"', "std::string"), 'string("a\\042\\134\\303\\251\\0771", 7)');
  assert.strictEqual(build("[1,null,2]", "TreeNode*"), "lc_harness::lcTree<TreeNode>({std::optional<int>(1), std::nullopt, std::optional<int>(2)})");
});

test("values that do not fit are refused with a readable message", () => {
  const refused = [
    ["2.5", "int", /expected a whole number.*got 2\.5/], ["2147483648", "int", /does not fit into int/], ["abc", "string", /could not read "abc"/],
    ["5", "string", /text in double quotes/], ["[1,2", "vector<int>", /ends too early/], ["[1,,2]", "vector<int>", /could not read ",2\]"/],
    ['[1,"a"]', "vector<int>", /got "a"/], ["", "int", /it is empty/], ["1", "bool", /true or false/], ['"ab"', "char", /one character/],
    ["5", "ListNode*", /list of whole numbers/], ["[1,null]", "ListNode*", /got null/], ["[null,1]", "TreeNode*", /no parent/], ["1 2", "int", /could not read "2"/]
  ];
  for (const [text, type, message] of refused) assert.throws(() => build(text, type), message, `${text} as ${type}`);
});

test("a bad case gets its own message; the others are still generated", () => {
  const built = buildHarness(wrap("int f(vector<int>& nums, int k) {}"), [["[1]", "x"], ["[1]", "2"], ["[1]"]], { delimiter: "##d" });
  assert.deepStrictEqual(built.cases, [{ error: 'k (int): could not read "x"' }, { number: 0 }, { error: "f takes 2 argument(s), but this case has 1" }]);
  assert.match(built.program, /lcCase0/);
  assert.doesNotMatch(built.program, /lcCase1/);
  assert.strictEqual(buildHarness(wrap("int f(int k) {}"), [["x"]]).program, null);
});

test("ListNode and TreeNode are defined only when the source does not", () => {
  const program = (source) => buildHarness(source, [["[1]"]]).program;
  const count = (text) => (text.match(/^struct ListNode \{/gm) || []).length;
  const code = wrap("ListNode* f(ListNode* h) { return h; }");
  assert.strictEqual(count(program(`/*\n * struct ListNode {\n */\n${code}`)), 1);
  assert.strictEqual(count(program(`struct ListNode { int val; ListNode* next; ListNode(int x) : val(x), next(0) {} };\n${code}`)), 1);
  assert.doesNotMatch(program(code), /struct TreeNode/);
});

test("output is split per case: prints, answer, time, an unfinished case, CRLF", () => {
  const stdout = "\n##d case 0\nhello\n\n##d result 0\n[1,2]\n\n##d end 0 12\n\n##d case 1\npartial";
  for (const text of [stdout, stdout.replace(/\n/g, "\r\n")]) {
    const records = splitOutput(text, "\n##d case 0\n\n##d case 1\nboom\n", "##d");
    assert.deepStrictEqual({ ...records.get(0), printed: records.get(0).printed.trim() }, { printed: "hello", stderr: "", finished: true, answer: "[1,2]", durationMs: 12 });
    assert.deepStrictEqual(records.get(1), { printed: "partial", stderr: "boom", finished: false });
  }
});

test("answers are compared by value: brackets and quotes count, spacing and decimals are tolerant", () => {
  const same = [["[0,1]", "[0, 1]"], ["0.33333", "0.3333333"], ["2.00000", "2"], ['["a"]', '[ "a" ]'], ["true", "1"], ['"abc"', "abc"], ["2, nums = [1,2,_]", "2, nums = [1,2,_]"]];
  const different = [["[0,1]", "[1,0]"], ['"("', '")"'], ["[[1],[2]]", "[[1,2]]"], ["[]", "[[]]"], ["9007199254740993", "9007199254740992"], ["true", "false"], ["1.00000", "1.001"]];
  for (const [a, e] of same) assert.ok(answersMatch(a, e), `${a} = ${e}`);
  for (const [a, e] of different) assert.ok(!answersMatch(a, e), `${a} != ${e}`);
});

// ---------------------------------------------------------------------------
// Cases of the panel
// ---------------------------------------------------------------------------

test("cases: LeetCode's parameter names, its examples in the boxes, the outputs of the statement", async () => {
  const details = await detailOf("two-sum");
  assert.deepStrictEqual(lcFormat(details), { labels: ["nums", "target"] });
  assert.deepStrictEqual(lcDefaultCases(details)[0], { mode: "args", args: ["[2,7,11,15]", "9"], raw: "[2,7,11,15]\n9", expected: "[0,1]", custom: false });
  assert.deepStrictEqual(lcDefaultCases(details).map((c) => c.expected), ["[0,1]", "[1,2]", "[0,1]"]);
  const { metaData, ...cached } = details;
  assert.deepStrictEqual(lcFormat(cached), { labels: ["nums", "target"] }, "from the C++ signature");
  assert.deepStrictEqual(lcFormat({ ...cached, snippets: {} }), { labels: ["arg1", "arg2"] });
  assert.deepStrictEqual(lcFormat({ ...cached, snippets: {}, samples: [] }), { labels: null });
  assert.strictEqual(lcFormat({ platform: "gfg" }), null);
});

test("cases saved as raw text stay raw, with the boxes ready; arguments survive as text without labels", async () => {
  const details = await detailOf("two-sum");
  assert.deepStrictEqual(lcSanitizeCases(details, [{ mode: "raw", raw: "[1,2]\r\n3", expected: "x" }])[0].args, ["[1,2]", "3"]);
  assert.deepStrictEqual(lcSanitizeCases(details, [{ mode: "raw", args: [], raw: "2 1 2 3", expected: "" }])[0], { mode: "raw", args: [], raw: "2 1 2 3", expected: "", custom: false });
  const design = await detailOf("lru-cache");
  assert.deepStrictEqual(lcSanitizeCases(design, [{ mode: "args", args: ["1", "2"], custom: true }])[0], { mode: "raw", args: [], raw: "1\n2", expected: "", custom: true });
});

test("problems that cannot be called say why and keep raw input", async () => {
  for (const [slug, reason] of [["lru-cache", /design problem/], ["linked-list-cycle", /input is head, pos/], ["lowest-common-ancestor-of-a-binary-tree", /prepares p itself/]]) {
    const details = await detailOf(slug);
    const view = lcCasesView(details);
    assert.strictEqual(view.labels, null);
    assert.match(view.hints.raw, reason);
    assert.match(view.hints.raw, /write a main\(\)/);
    assert.ok(lcDefaultCases(details).every((c) => c.mode === "raw" && c.raw));
  }
  const lru = await detailOf("lru-cache");
  assert.match(buildHarness(lru.snippets.cpp, [["1"]], { metaData: lru.metaData }).unsupported, /design problem/);
  assert.match(buildHarness(lru.snippets.cpp, [["1"]]).unsupported, /design problem/, "also without metaData");
});

// ---------------------------------------------------------------------------
// Real runs
// ---------------------------------------------------------------------------

/** The template of the problem with `body` as the method's body. */
const solve = (details, body) =>
  generateTemplate({ title: details.title }, details, "cpp").replace(/\{\n\s*\n {4}\}\n\};/, () => `{\n        ${body}\n    }\n};`);

async function run(details, source, cases, language = "cpp") {
  const file = path.join(tempDir("lc dir"), language === "cpp" ? "two-sum.cpp" : "two-sum.py");
  fs.writeFileSync(file, source);
  const report = await runLeetCodeSamples(file, language, cases.map(lcCaseToSample), {}, details);
  return { file, ...report };
}
const args = (values, expected = "") => ({ mode: "args", args: values, raw: "", expected });

const SOLUTIONS = {
  "two-sum": ["unordered_map<int, int> at; for (int i = 0; i < (int)nums.size(); i++) { if (at.count(target - nums[i])) return {at[target - nums[i]], i}; at[nums[i]] = i; } return {};", args(["[1,2]", "3"], "[1,0]"), "[0,1]"],
  "valid-parentheses": ["string st; for (char c : s) { if (c == '(') st += ')'; else if (c == '[') st += ']'; else if (c == '{') st += '}'; else if (st.empty() || st.back() != c) return false; else st.pop_back(); } return st.empty();", args(['"(("'], "true"), "false"],
  "merge-intervals": ["sort(intervals.begin(), intervals.end()); vector<vector<int>> r; for (auto& v : intervals) { if (r.empty() || r.back()[1] < v[0]) r.push_back(v); else r.back()[1] = max(r.back()[1], v[1]); } return r;", args(["[[1,2],[3,4]]"], "[[1,2,3,4]]"), "[[1,2],[3,4]]"],
  "reverse-string": ["reverse(s.begin(), s.end());", args(['["a","b"]'], '["a","b"]'), '["b","a"]'],
  "powx-n": ["double r = 1; long long e = llabs((long long)n); for (double b = x; e; e >>= 1, b *= b) if (e & 1) r *= b; return n < 0 ? 1 / r : r;", args(["0.5", "2"], "0.26"), "0.25000"],
  "reverse-linked-list": ["ListNode* p = nullptr; while (head) { ListNode* n = head->next; head->next = p; p = head; head = n; } return p;", args(["[1,2,3]"], "[1,2,3]"), "[3,2,1]"],
  "invert-binary-tree": ["if (!root) return root; swap(root->left, root->right); invertTree(root->left); invertTree(root->right); return root;", args(["[1,2,null,3]"], "[1,2,null,3]"), "[1,null,2,null,3]"],
  "group-anagrams": [
    // sorted into the order of the statement: LeetCode accepts any, the local comparison does not
    "map<string, vector<string>> m; for (auto& s : strs) { string k = s; sort(k.begin(), k.end()); m[k].push_back(s); } vector<vector<string>> r; for (auto& [k, v] : m) { sort(v.begin(), v.end()); r.push_back(v); } stable_sort(r.begin(), r.end(), [](auto& a, auto& b) { return a.size() < b.size(); }); return r;",
    args(['["ab","c"]'], '[["ab","c"]]'), '[["ab"],["c"]]'
  ],
  "remove-duplicates-from-sorted-array": ["return unique(nums.begin(), nums.end()) - nums.begin();", args(["[1,1]"], "2, nums = [1,1]"), "1, nums = [1,_]"]
};

for (const [slug, [body, failing, actual]] of Object.entries(SOLUTIONS)) {
  test(`${slug}: the statement's examples pass from the untouched template, a wrong expectation fails`, async () => {
    skipIfMissing("g++");
    const details = await detailOf(slug);
    const examples = lcDefaultCases(details);
    assert.ok(examples.length && examples.every((c) => c.mode === "args" && c.expected), "every example has its arguments and output");
    const source = solve(details, body);
    const report = await run(details, source, [...examples, failing]);
    assert.strictEqual(report.compileError, "");
    assert.deepStrictEqual(report.results.slice(0, -1).filter((r) => !r.passed), []);
    const last = report.results[examples.length];
    assert.deepStrictEqual([last.passed, last.actual, last.index], [false, actual, examples.length + 1]);
    assert.doesNotMatch(extractSubmissionCode(source, "cpp"), /lc_harness|main/);
  });
}

test("every type is built and printed; prints, macros, CRLF and a header next to the file work", async () => {
  skipIfMissing("g++");
  const dir = tempDir("types");
  fs.writeFileSync(path.join(dir, "extra.h"), "inline int extra() { return 1; }\n");
  const source = `#include "extra.h"
#define int long long
static auto fast = []() { ios::sync_with_stdio(false); cin.tie(nullptr); return 0; }();
int helper(int x) { return x + extra(); }
class Solution {
public:
    vector<string> f(int a, long long b, double c, bool d, char e, const string& s, vector<bool>& v, vector<vector<char>>& g, vector<ListNode*>& lists, TreeNode* t) {
        cout << hex << "debug " << 255; printf("more");
        return {to_string(helper(a)), to_string(b), to_string(c), d ? "yes" : "no", string(1, e), s, to_string(v.size()) + (v[0] ? "t" : "f"), string(1, g[1][0]), to_string(lists[1]->val), to_string(t->right->left->val)};
    }
};
signed main() { int n; cin >> n; }`.replace(/\n/g, "\r\n");
  const file = path.join(dir, "types.cpp");
  fs.writeFileSync(file, source);
  const values = ["-2147483648", "-9223372036854775808", "1", "true", '"x"', '"q\\"\\n?é"', "[true,false]", '[["a"],["]"]]', "[[],[4,5]]", "[1,null,2,3]"];
  const report = await runLeetCodeSamples(file, "cpp", [lcCaseToSample(args(values))], {}, {});
  assert.strictEqual(report.compileError, "");
  const [result] = report.results;
  assert.deepStrictEqual(JSON.parse(result.actual), ["-2147483647", "-9223372036854775808", "1.000000", "yes", "x", 'q"\n?é', "2t", "]", "4", "3"]);
  assert.match(result.stderr, /Printed by your code[\s\S]*debug ff[\s\S]*/);
  assert.ok(result.passed);
});

test("an exception, an index out of bounds and an endless loop are each one case's result", async () => {
  skipIfMissing("g++");
  const details = await detailOf("two-sum");
  const source = solve(details, 'if (target == 1) nums.at(9); if (target == 2) return {nums[nums.size()]}; if (target == 3) { cout << "looping" << endl; for (volatile int i = 0;; i = i + 1) {} } return {target};');
  const { results } = await run(details, source, ["0", "1", "2", "3", "4", "oops"].map((t) => args(["[5]", t], `[${t}]`)));
  assert.deepStrictEqual(results.map((r) => r.passed), [true, false, false, false, true, false]);
  assert.match(results[1].stderr, /out_of_range|range_check/);
  assert.notStrictEqual(results[1].exitCode, 0);
  assert.notStrictEqual(results[2].exitCode, 0, "nums[nums.size()] is caught");
  assert.deepStrictEqual(results.map((r) => r.timedOut), [false, false, false, true, false, false]);
  assert.match(results[3].stderr, /looping/);
  assert.strictEqual(results[4].actual, "[4]");
  assert.ok(results[5].skipped && /target \(int\)/.test(results[5].stderr));
});

test("the template as created, without a return, ends and does not pass", async () => {
  skipIfMissing("g++");
  const details = await detailOf("valid-parentheses");
  const { compiled, results } = await run(details, generateTemplate({ title: "T" }, details, "cpp"), [args(['"()"'], '"never"')]);
  assert.deepStrictEqual([compiled, results.length, results[0].passed], [true, 1, false]);
  // Whether it crashes or returns garbage is up to the compiler; a silent crash must say what to look for.
  if (results[0].exitCode !== 0) assert.match(results[0].stderr, /missing return statement/);
});

test("a compile error names the user's file and line", async () => {
  skipIfMissing("g++");
  const details = await detailOf("two-sum");
  const source = solve(details, "return undefined_name;");
  const line = source.split("\n").findIndex((l) => l.includes("undefined_name")) + 1;
  const { compiled, compileError, file } = await run(details, source, [args(["[1]", "1"])]);
  assert.strictEqual(compiled, false);
  assert.ok(compileError.includes(`${file}:${line}:`), compileError);
});

test("an answer that only differs in order says so when the statement allows any order", async () => {
  skipIfMissing("g++");
  const details = await detailOf("group-anagrams");
  const source = solve(details, 'return {{"b"}, {"a"}};');
  const { results } = await run(details, source, [args(['["a","b"]'], '[["a"],["b"]]'), args(['["a","b"]'], '[["a","b"]]')]);
  assert.deepStrictEqual(results.map((r) => r.passed), [false, false]);
  assert.match(results[0].stderr, /another order/);
  assert.doesNotMatch(results[1].stderr, /another order/);
});

test("raw cases go to the user's main next to called ones, results stay in order", async () => {
  skipIfMissing("g++");
  const details = await detailOf("two-sum");
  const source = solve(details, "return {target, 0};").replace(/int main\(\)[\s\S]*$/, 'int main() { int a, b; cin >> a >> b; cout << a + b << endl; }\n');
  const raw = { mode: "raw", args: [], raw: "2 3", expected: "5" };
  const { results } = await run(details, source, [raw, args(["[1]", "7"], "[7,0]"), { ...raw, expected: "6" }]);
  assert.deepStrictEqual(results.map((r) => [r.index, r.passed, r.actual.trim()]), [[1, true, "5"], [2, true, "[7,0]"], [3, false, "5"]]);
});

test("without a Solution class: an own main reads the lines as before, otherwise the reason is shown", async () => {
  skipIfMissing("g++");
  const details = await detailOf("two-sum");
  const own = await run(details, "#include <iostream>\nint main() { std::string a, b; std::cin >> a >> b; std::cout << b << a; }\n", [args(["[1]", "2"], "2[1]")]);
  assert.strictEqual(own.results[0].passed, true);
  assert.match(own.results[0].stderr, /Your own main\(\) was run.*no class Solution/);
  const lru = await detailOf("lru-cache");
  const { results } = await run(lru, generateTemplate({ title: "LRU" }, lru, "cpp"), [args(["1"], "1")]);
  assert.ok(results[0].skipped);
  assert.match(results[0].stderr, /design problem[\s\S]*Edit as raw input/);
});

test("other languages get the values as lines of input", async () => {
  skipIfMissing("python3");
  const { results } = await run(await detailOf("two-sum"), "print(input() + '|' + input())\n", [args(["[1]", "2"], "[1]|2")], "python");
  assert.deepStrictEqual([results[0].passed, results[0].actual.trim()], [true, "[1]|2"]);
});
