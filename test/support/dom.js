"use strict";
/**
 * A fake DOM, just big enough to run the webview scripts and the browser
 * helper: element tree, ids/classes/attributes, a small selector engine, events
 * with bubbling, an HTML parser and a clock the test moves by hand.
 */
const vm = require("vm");

const VOID_TAGS = new Set(["meta", "br", "img", "input", "hr", "link"]);

class TextNode {
  constructor(text) {
    this.textContent = String(text);
    this.parentNode = null;
  }
}

class Element {
  constructor(tagName, document) {
    this.tagName = tagName.toLowerCase();
    this.ownerDocument = document;
    this.parentNode = null;
    this.childNodes = [];
    this.attributes = new Map();
    this.listeners = {};
    this.style = {};
    this.rendered = true; // false: getClientRects() is empty, like display:none
    this.typedValue = undefined;
  }
  get children() {
    return this.childNodes.filter((node) => node instanceof Element);
  }
  get id() {
    return this.getAttribute("id") || "";
  }
  get className() {
    return this.getAttribute("class") || "";
  }
  set className(value) {
    this.setAttribute("class", value);
  }
  get hidden() {
    return this.attributes.has("hidden");
  }
  set hidden(on) {
    if (on) this.attributes.set("hidden", "");
    else this.attributes.delete("hidden");
  }
  get disabled() {
    return this.attributes.has("disabled");
  }
  set disabled(value) {
    if (value) this.attributes.set("disabled", "");
    else this.attributes.delete("disabled");
  }
  get textContent() {
    return this.childNodes.map((node) => node.textContent).join("");
  }
  set textContent(text) {
    this.childNodes = [];
    if (text !== "") this.appendChild(new TextNode(text));
  }
  get value() {
    if (this.typedValue !== undefined) return this.typedValue;
    if (this.tagName === "select") {
      const options = this.querySelectorAll("option");
      const chosen = options.find((option) => option.attributes.has("selected")) || options[0];
      return chosen ? chosen.value : "";
    }
    return this.getAttribute("value") ?? this.textContent;
  }
  set value(text) {
    this.typedValue = String(text);
  }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }
  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }
  appendChild(node) {
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }
  addEventListener(type, listener) {
    (this.listeners[type] = this.listeners[type] || []).push(listener);
  }
  dispatchEvent(event) {
    event.target = this;
    for (let node = this; node; node = event.bubbles ? node.parentNode : null) {
      if (typeof node[`on${event.type}`] === "function") node[`on${event.type}`](event);
      for (const listener of node.listeners[event.type] || []) listener.call(node, event);
    }
    if (event.bubbles) for (const listener of [...(this.ownerDocument.listeners[event.type] || [])]) listener(event);
    return true;
  }
  click() {
    if (!this.disabled) this.dispatchEvent(new Event("click", { bubbles: true }));
  }
  focus() {}
  closest(selector) {
    for (let node = this; node; node = node.parentNode) if (matches(node, selector)) return node;
    return null;
  }
  getClientRects() {
    return this.rendered ? [{}] : [];
  }
  descendants() {
    return this.children.flatMap((child) => [child, ...child.descendants()]);
  }
  querySelectorAll(selector) {
    return this.descendants().filter((element) => matches(element, selector));
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

class Event {
  constructor(type, init = {}) {
    this.type = type;
    this.bubbles = Boolean(init.bubbles);
    Object.assign(this, init);
  }
}

/** Supports tag, #id, .class, [attr] and [attr='value'], descendants ("a b") and lists ("a, b"). */
function matches(element, selector) {
  return selector.split(",").some((option) => {
    const chain = option.trim().split(/\s+/);
    if (!matchesCompound(element, chain.pop())) return false;
    let ancestor = element.parentNode;
    while (chain.length && ancestor) {
      if (matchesCompound(ancestor, chain[chain.length - 1])) chain.pop();
      ancestor = ancestor.parentNode;
    }
    return chain.length === 0;
  });
}

function matchesCompound(element, compound) {
  const parts = compound.matchAll(/^([\w-]+)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:=['"]?([^'"\]]*)['"]?)?\]/g);
  if (compound === "*") return true;
  for (const [, tag, id, cls, attr, value] of parts) {
    if (tag && element.tagName !== tag.toLowerCase()) return false;
    if (id && element.id !== id) return false;
    if (cls && !element.className.split(/\s+/).includes(cls)) return false;
    if (attr && (value === undefined ? !element.attributes.has(attr) : element.getAttribute(attr) !== value)) return false;
  }
  return true;
}

function decodeEntities(text) {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: "\u00a0" };
  return text.replace(/&(#39|\w+);/g, (whole, name) => named[name] ?? whole);
}

/** Enough of the HTML rules for our own markup, including "a script ends at the first </script". */
function parseHtml(html, document) {
  const root = new Element("#root", document);
  let current = root;
  let rest = html;
  while (rest) {
    const tag = /^<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/.exec(rest);
    if (/^<!/.test(rest)) {
      rest = rest.slice(rest.startsWith("<!--") ? rest.indexOf("-->") + 3 : rest.indexOf(">") + 1);
    } else if (tag) {
      rest = rest.slice(tag[0].length);
      const name = tag[2].toLowerCase();
      if (tag[1]) {
        let open = current;
        while (open && open.tagName !== name) open = open.parentNode;
        if (open) current = open.parentNode;
        continue;
      }
      const element = current.appendChild(new Element(name, document));
      for (const [, attr, a, b, c] of tag[3].matchAll(/([^\s=/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
        element.setAttribute(attr, decodeEntities(a ?? b ?? c ?? ""));
      }
      if (name === "script" || name === "style") {
        const end = rest.search(new RegExp(`</${name}`, "i"));
        const cut = end < 0 ? rest.length : end;
        element.textContent = rest.slice(0, cut);
        rest = rest.slice(cut);
        current = element;
      } else if (!VOID_TAGS.has(name)) {
        current = element;
      }
    } else {
      const next = rest.indexOf("<", 1);
      const text = next < 0 ? rest : rest.slice(0, next);
      current.appendChild(new TextNode(decodeEntities(text)));
      rest = rest.slice(text.length);
    }
  }
  return root;
}

function createDocument(html = "") {
  const document = {
    listeners: {}, // called after the elements' own; there is no capture phase
    addEventListener(type, listener) {
      (document.listeners[type] = document.listeners[type] || []).push(listener);
    },
    removeEventListener(type, listener) {
      document.listeners[type] = (document.listeners[type] || []).filter((other) => other !== listener);
    },
    createElement: (tag) => new Element(tag, document),
    createTextNode: (text) => new TextNode(text),
    getElementById: (id) => document.root.querySelector(`#${id}`),
    querySelector: (selector) => document.root.querySelector(selector),
    querySelectorAll: (selector) => document.root.querySelectorAll(selector),
    get body() {
      return document.root.querySelector("body");
    }
  };
  document.root = parseHtml(html, document);
  return document;
}

/** Timers and Date.now() that only move when the test calls advance(). */
function createClock() {
  const timers = new Map();
  let nextId = 1;
  const add = (fn, ms, repeat) => {
    const id = nextId;
    nextId += 1;
    timers.set(id, { fn, at: clock.now + (ms || 0), repeat: repeat ? ms : 0 });
    return id;
  };
  const clock = {
    now: 1000000,
    created: () => nextId - 1,
    pending: () => timers.size,
    setTimeout: (fn, ms) => add(fn, ms, false),
    setInterval: (fn, ms) => add(fn, ms, true),
    clearTimeout: (id) => void timers.delete(id),
    clearInterval: (id) => void timers.delete(id),
    advance(ms) {
      const end = clock.now + ms;
      for (;;) {
        const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        const [id, timer] = due;
        clock.now = Math.max(clock.now, timer.at);
        if (timer.repeat) timer.at += timer.repeat;
        else timers.delete(id);
        timer.fn();
      }
      clock.now = end;
    }
  };
  return clock;
}

/** A webview: the document, the messages the page posted, and helpers to act as user and extension. */
function createWebview(html) {
  const document = createDocument(html);
  const clock = createClock();
  const posted = [];
  const messageListeners = [];
  const window = {
    addEventListener: (type, listener) => {
      if (type === "message") messageListeners.push(listener);
    }
  };
  const context = vm.createContext({
    window,
    document,
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    acquireVsCodeApi: () => ({ postMessage: (message) => posted.push(JSON.parse(JSON.stringify(message))) })
  });
  return {
    document,
    clock,
    posted,
    run: (source) => new vm.Script(source).runInContext(context),
    /** Delivers a message from the extension. */
    send: (message) => messageListeners.forEach((listener) => listener({ data: JSON.parse(JSON.stringify(message)) })),
    type(element, text) {
      element.value = text;
      element.dispatchEvent(new Event("input", { bubbles: true }));
    },
    $: (selector) => document.querySelector(selector),
    $$: (selector) => document.querySelectorAll(selector),
    button: (label) => document.querySelectorAll("button").find((b) => b.textContent.includes(label))
  };
}

module.exports = { Element, Event, createDocument, createClock, createWebview };
