"use strict";
/**
 * Values in LeetCode's notation (JSON: 9, 2.5, true, "abc", [[1,2],[3]]) and
 * the C++ types they are passed as.
 *
 * A parsed value is { kind: "number", text } | { kind: "string", value } |
 * { kind: "bool", value } | { kind: "null" } | { kind: "array", items }.
 * Numbers keep their text: a long long does not fit a JavaScript number.
 */

/** Parses one value; throws an Error with a readable message when the text is not one. */
function parseValue(input) {
  const text = String(input ?? "");
  let pos = 0;

  const skipSpace = () => {
    while (/\s/.test(text[pos] || "")) pos += 1;
  };
  const fail = () => {
    const rest = text.slice(pos).trim();
    throw new Error(rest ? `could not read "${shorten(rest)}"` : "the value ends too early");
  };
  const match = (re) => {
    re.lastIndex = pos;
    const m = re.exec(text);
    if (m) pos += m[0].length;
    return m && m[0];
  };

  const readArray = () => {
    const items = [];
    pos += 1;
    skipSpace();
    if (text[pos] === "]") {
      pos += 1;
      return { kind: "array", items };
    }
    for (;;) {
      items.push(read());
      skipSpace();
      const separator = text[pos];
      if (separator !== "," && separator !== "]") fail();
      pos += 1;
      if (separator === "]") return { kind: "array", items };
    }
  };
  const read = () => {
    skipSpace();
    if (text[pos] === "[") return readArray();
    if (text[pos] === '"') {
      const start = pos;
      const literal = match(/"(?:[^"\\]|\\.)*"/y);
      try {
        return { kind: "string", value: JSON.parse(literal) };
      } catch {
        pos = start;
        fail();
      }
    }
    const number = match(/-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?(?![\w.])/y);
    if (number) return { kind: "number", text: number };
    const word = match(/(?:true|false|null)\b/y);
    if (word) return word === "null" ? { kind: "null" } : { kind: "bool", value: word === "true" };
    return fail();
  };

  if (!text.trim()) throw new Error("it is empty");
  const value = read();
  skipSpace();
  if (pos < text.length) fail();
  return value;
}

function shorten(text) {
  return text.length > 40 ? `${text.slice(0, 40)}...` : text;
}

// ---------------------------------------------------------------------------
// C++ types
// ---------------------------------------------------------------------------

const SCALARS = {
  int: "int",
  int32_t: "int",
  long: "long long",
  "long int": "long long",
  "long long": "long long",
  "long long int": "long long",
  int64_t: "long long",
  double: "double",
  bool: "bool",
  char: "char",
  string: "string"
};

/**
 * A C++ type as { kind, cpp, item? }: kind is a scalar's name, "vector",
 * "ListNode" or "TreeNode". Null when the harness cannot build or print it.
 */
function parseType(source) {
  const text = String(source || "")
    .replace(/\b(?:const|struct)\b|&|\bstd\s*::/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (Object.prototype.hasOwnProperty.call(SCALARS, text)) {
    return { kind: SCALARS[text], cpp: SCALARS[text] };
  }
  const node = /^(ListNode|TreeNode) ?\*$/.exec(text);
  if (node) return { kind: node[1], cpp: `${node[1]}*` };
  const vector = /^vector ?<(.*)>$/.exec(text);
  const item = vector && parseType(vector[1]);
  return item ? { kind: "vector", cpp: `vector<${item.cpp}>`, item } : null;
}

/** Whether a type is a list or tree, or a vector of them. */
function holdsNodes(type) {
  return type.kind === "vector" ? holdsNodes(type.item) : type.kind === "ListNode" || type.kind === "TreeNode";
}

const INTEGER_RANGE = {
  int: [-(2n ** 31n), 2n ** 31n - 1n],
  "long long": [-(2n ** 63n), 2n ** 63n - 1n]
};

const WANTED = {
  int: "a whole number such as 9",
  "long long": "a whole number such as 9",
  double: "a number such as 2.5",
  bool: "true or false",
  char: 'one character in double quotes such as "a"',
  string: 'text in double quotes such as "abc"',
  vector: "a list such as [1,2,3]",
  ListNode: "a list of whole numbers such as [1,2,3]",
  TreeNode: "a level-order list such as [1,null,2]"
};

function describe(value) {
  switch (value.kind) {
    case "number":
      return value.text;
    case "string":
      return shorten(JSON.stringify(value.value));
    case "bool":
      return String(value.value);
    case "null":
      return "null";
    default:
      return "a list";
  }
}

/** The bytes of a string as a C++ literal; octal escapes cannot swallow the character after them. */
function quoteCpp(text) {
  let literal = "";
  for (const byte of Buffer.from(text, "utf8")) {
    const ch = String.fromCharCode(byte);
    // "?" is escaped because of trigraphs
    literal += /[\w !#$%&'()*+,\-./:;<=>@[\]^{|}~]/.test(ch) ? ch : `\\${byte.toString(8).padStart(3, "0")}`;
  }
  return `"${literal}"`;
}

function integerLiteral(text, kind) {
  const value = BigInt(text);
  const [min, max] = INTEGER_RANGE[kind];
  if (value < min || value > max) throw new Error(`${text} does not fit into ${kind}`);
  const suffix = kind === "int" ? "" : "LL";
  // The smallest value has no literal of its own: "-2147483648" is minus a number that is too large.
  return value === min ? `(${value + 1n}${suffix} - 1)` : `${value}${suffix}`;
}

/** The C++ expression that builds a parsed value as `type`; throws when the value does not fit it. */
function cppExpression(value, type) {
  const wrong = () => new Error(`expected ${WANTED[type.kind]}, got ${describe(value)}`);
  switch (type.kind) {
    case "int":
    case "long long":
      if (value.kind !== "number" || !/^-?\d+$/.test(value.text)) throw wrong();
      return integerLiteral(value.text, type.kind);
    case "double":
      if (value.kind !== "number") throw wrong();
      if (!Number.isFinite(Number(value.text))) throw new Error(`${value.text} does not fit into double`);
      return /[.eE]/.test(value.text) ? value.text : `${value.text}.0`;
    case "bool":
      if (value.kind !== "bool") throw wrong();
      return String(value.value);
    case "char":
      if (value.kind !== "string" || Buffer.byteLength(value.value) !== 1) throw wrong();
      return `char(${value.value.charCodeAt(0)})`;
    case "string":
      if (value.kind !== "string") throw wrong();
      return `string(${quoteCpp(value.value)}, ${Buffer.byteLength(value.value)})`;
    case "vector":
      if (value.kind !== "array") throw wrong();
      return `${type.cpp}{${value.items.map((item) => cppExpression(item, type.item)).join(", ")}}`;
    case "ListNode":
      if (value.kind !== "array") throw wrong();
      return `lc_harness::lcList<ListNode>({${value.items.map((v) => cppExpression(v, { kind: "int" })).join(", ")}})`;
    case "TreeNode":
      if (value.kind !== "array") throw wrong();
      return `lc_harness::lcTree<TreeNode>({${treeItems(value.items).join(", ")}})`;
    default:
      throw wrong();
  }
}

/** Level order: every node takes the next free place below the nodes before it. */
function treeItems(items) {
  let places = 1;
  return items.map((item) => {
    if (item.kind === "null") {
      places -= 1;
      return "std::nullopt";
    }
    if (places <= 0) throw new Error(`${describe(item)} has no parent node in this level-order list`);
    places += 1;
    return `std::optional<int>(${cppExpression(item, { kind: "int" })})`;
  });
}

module.exports = { parseValue, parseType, holdsNodes, cppExpression };
