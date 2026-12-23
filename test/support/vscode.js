"use strict";
/**
 * Minimal fake of the VS Code API for running extension code under plain node.
 *
 * `__state` records what the extension did (messages, opened URLs, panels, ...)
 * and holds the canned answers for pickers and inputs. `__events` are the
 * emitters behind the onDid... events.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");

class EventEmitter {
  constructor() {
    this.listeners = new Set();
    this.event = (listener) => {
      this.listeners.add(listener);
      return { dispose: () => this.listeners.delete(listener) };
    };
  }
  fire(value) {
    for (const listener of [...this.listeners]) listener(value);
  }
  dispose() {
    this.listeners.clear();
  }
}

const state = {
  config: {},
  messages: [],
  commands: new Map(),
  executed: [],
  quickPickAnswer: undefined,
  lastQuickPick: undefined,
  inputAnswers: [],
  lastInput: undefined,
  messageAnswer: undefined,
  panels: [],
  statusItems: [],
  treeViews: [],
  clipboard: "",
  opened: [],
  contexts: {},
  saveAllCalls: 0
};

const events = {
  doc: new EventEmitter(),
  sel: new EventEmitter(),
  editor: new EventEmitter(),
  win: new EventEmitter(),
  cfg: new EventEmitter()
};

/** Defaults declared in package.json: the real get() prefers them over the caller's fallback. */
function declaredDefaults() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const blocks = [].concat((manifest.contributes && manifest.contributes.configuration) || []);
  const defaults = {};
  for (const block of blocks) {
    for (const [key, schema] of Object.entries(block.properties || {})) {
      if (schema.default !== undefined) defaults[key] = schema.default;
    }
  }
  return defaults;
}
const defaults = declaredDefaults();

// ---------------------------------------------------------------------------
// Uri: the real API's semantics where the extensions depend on them.
// Components are stored decoded; toString() encodes strictly ("=" in a fragment
// becomes "%3D"); toString(true) only encodes "#" and "?".
// ---------------------------------------------------------------------------

function strictEncode(text, keepSlash) {
  const encoded = encodeURIComponent(text).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return keepSlash ? encoded.replace(/%2F/gi, "/") : encoded;
}

function minimalEncode(text) {
  return text.replace(/[#?]/g, (c) => encodeURIComponent(c));
}

function decode(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

class Uri {
  constructor(scheme, authority, uriPath, query, fragment) {
    this.scheme = scheme || "file";
    this.authority = authority || "";
    this.path = uriPath || "";
    this.query = query || "";
    this.fragment = fragment || "";
  }
  /** On Windows the real fsPath uses backslashes and LOWER-CASES the drive letter. */
  get fsPath() {
    if (process.platform !== "win32") return this.path;
    const local = /^\/[A-Za-z]:/.test(this.path) ? this.path[1].toLowerCase() + this.path.slice(2) : this.path;
    return local.replace(/\//g, "\\");
  }
  static file(filePath) {
    let p = String(filePath);
    if (process.platform === "win32") p = p.replace(/\\/g, "/");
    if (!p.startsWith("/")) p = `/${p}`;
    return new Uri("file", "", p, "", "");
  }
  static parse(text) {
    const m = /^(([^:/?#]+?):)?(\/\/([^/?#]*))?([^?#]*)(\?([^#]*))?(#(.*))?/.exec(String(text));
    return new Uri(m[2] || "file", decode(m[4] || ""), decode(m[5] || ""), decode(m[7] || ""), decode(m[9] || ""));
  }
  static joinPath(base, ...parts) {
    return base.with({ path: path.posix.join(base.path, ...parts) });
  }
  with(change) {
    const c = change || {};
    return new Uri(
      c.scheme ?? this.scheme,
      c.authority ?? this.authority,
      c.path ?? this.path,
      c.query ?? this.query,
      c.fragment ?? this.fragment
    );
  }
  toString(skipEncoding = false) {
    const encode = skipEncoding ? minimalEncode : strictEncode;
    let out = `${this.scheme}:`;
    if (this.authority || this.scheme === "file") {
      out += `//${skipEncoding ? this.authority : this.authority.toLowerCase()}`;
    }
    out += encode(this.path, true);
    if (this.query) out += `?${encode(this.query, false)}`;
    if (this.fragment) out += `#${encode(this.fragment, false)}`;
    return out;
  }
}

// ---------------------------------------------------------------------------
// window / workspace / commands / env
// ---------------------------------------------------------------------------

const answerWith = (answer, ...args) => Promise.resolve(typeof answer === "function" ? answer(...args) : answer);

function messageFunction(kind) {
  return (text, ...rest) => {
    state.messages.push({ kind, text: String(text), args: rest });
    return answerWith(state.messageAnswer, String(text), rest);
  };
}

function createStatusBarItem(alignment, priority) {
  const item = {
    alignment,
    priority,
    text: "",
    tooltip: "",
    command: undefined,
    color: undefined,
    backgroundColor: undefined,
    visible: false,
    show() {
      item.visible = true;
    },
    hide() {
      item.visible = false;
    },
    dispose() {
      item.visible = false;
    }
  };
  state.statusItems.push(item);
  return item;
}

/** `panel.posted` is what the extension sent; `panel.__receive(msg)` acts as the webview. */
function createWebviewPanel(viewType, title, column, options) {
  const received = new EventEmitter();
  const disposed = new EventEmitter();
  const panel = {
    viewType,
    title,
    column,
    options,
    visible: true,
    posted: [],
    revealed: 0,
    webview: {
      html: "",
      cspSource: "vscode-webview:",
      postMessage(message) {
        panel.posted.push(JSON.parse(JSON.stringify(message)));
        return Promise.resolve(true);
      },
      onDidReceiveMessage: received.event,
      asWebviewUri: (uri) => uri
    },
    onDidDispose: disposed.event,
    reveal() {
      panel.revealed += 1;
    },
    dispose() {
      disposed.fire();
    },
    __receive: (message) => received.fire(message)
  };
  state.panels.push(panel);
  return panel;
}

function getConfiguration(section) {
  const full = (key) => (section ? `${section}.${key}` : key);
  const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  return {
    get(key, fallback) {
      if (has(state.config, full(key))) return state.config[full(key)];
      return has(defaults, full(key)) ? defaults[full(key)] : fallback;
    },
    update(key, value) {
      state.config[full(key)] = value;
      return Promise.resolve();
    }
  };
}

function openTextDocument(target) {
  const uri = typeof target === "string" ? Uri.file(target) : target;
  const fsPath = uri.fsPath;
  return Promise.resolve({
    uri,
    fileName: fsPath,
    getText: () => fs.readFileSync(fsPath, "utf8"),
    save: () => Promise.resolve(true)
  });
}

const disposable = () => ({ dispose() {} });

const vscode = {
  __state: state,
  __events: events,
  EventEmitter,
  Uri,
  ThemeColor: class ThemeColor {
    constructor(id) {
      this.id = id;
    }
  },
  ThemeIcon: class ThemeIcon {
    constructor(id, color) {
      this.id = id;
      this.color = color;
    }
  },
  MarkdownString: class MarkdownString {
    constructor(value = "") {
      this.value = value;
    }
    appendMarkdown(text) {
      this.value += text;
      return this;
    }
  },
  TreeItem: class TreeItem {
    constructor(label, collapsibleState) {
      this.label = label;
      this.collapsibleState = collapsibleState;
    }
  },
  TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
  StatusBarAlignment: { Left: 1, Right: 2 },
  ViewColumn: { One: 1, Two: 2, Beside: -2, Active: -1 },
  ProgressLocation: { Notification: 15, Window: 10, SourceControl: 1 },
  ConfigurationTarget: { Global: 1, Workspace: 2, WorkspaceFolder: 3 },
  window: {
    activeTextEditor: undefined,
    createStatusBarItem,
    createWebviewPanel,
    showInformationMessage: messageFunction("info"),
    showWarningMessage: messageFunction("warn"),
    showErrorMessage: messageFunction("error"),
    setStatusBarMessage: disposable,
    showQuickPick(items, options) {
      state.lastQuickPick = { items, options };
      return answerWith(state.quickPickAnswer, items, options);
    },
    showInputBox(options) {
      state.lastInput = options;
      return Promise.resolve(state.inputAnswers.length ? state.inputAnswers.shift() : undefined);
    },
    createTreeView(id, options) {
      const view = { id, options, dispose() {}, reveal: () => Promise.resolve() };
      state.treeViews.push(view);
      return view;
    },
    registerTreeDataProvider(id, treeDataProvider) {
      state.treeViews.push({ id, options: { treeDataProvider } });
      return disposable();
    },
    withProgress(_options, task) {
      return Promise.resolve(task({ report() {} }, { isCancellationRequested: false }));
    },
    showTextDocument(document) {
      const editor = { document };
      vscode.window.activeTextEditor = editor;
      events.editor.fire(editor);
      return Promise.resolve(editor);
    },
    onDidChangeActiveTextEditor: events.editor.event,
    onDidChangeTextEditorSelection: events.sel.event,
    onDidChangeWindowState: events.win.event,
    registerFileDecorationProvider: disposable
  },
  workspace: {
    workspaceFolders: undefined,
    textDocuments: [],
    getConfiguration,
    openTextDocument,
    onDidChangeTextDocument: events.doc.event,
    onDidChangeConfiguration: events.cfg.event,
    saveAll() {
      state.saveAllCalls += 1;
      return Promise.resolve(true);
    },
    fs: { readFile: async (uri) => fs.readFileSync(uri.fsPath) }
  },
  commands: {
    registerCommand(id, handler) {
      if (state.commands.has(id)) throw new Error(`command '${id}' already exists`);
      state.commands.set(id, handler);
      return { dispose: () => state.commands.delete(id) };
    },
    async executeCommand(id, ...args) {
      state.executed.push({ id, args });
      if (id === "setContext") {
        state.contexts[args[0]] = args[1];
        return undefined;
      }
      const handler = state.commands.get(id);
      return handler ? handler(...args) : undefined;
    }
  },
  env: {
    clipboard: {
      writeText(text) {
        state.clipboard = text;
        return Promise.resolve();
      },
      readText: () => Promise.resolve(state.clipboard)
    },
    /** Records what the real workbench hands to the OS: encodeURI(uri.toString(true)). */
    openExternal(uri) {
      state.opened.push(typeof uri === "string" ? uri : encodeURI(uri.toString(true)));
      return Promise.resolve(true);
    }
  }
};

/** An ExtensionContext whose globalState round-trips values through JSON, like the real one. */
vscode.makeContext = function makeContext(dir, extensionPath = dir) {
  fs.mkdirSync(dir, { recursive: true });
  const memory = new Map();
  return {
    subscriptions: [],
    extensionPath,
    extensionUri: Uri.file(extensionPath),
    globalStorageUri: Uri.file(path.join(dir, "globalStorage")),
    globalState: {
      get: (key, fallback) => (memory.has(key) ? memory.get(key) : fallback),
      update(key, value) {
        if (value === undefined) memory.delete(key);
        else memory.set(key, JSON.parse(JSON.stringify(value)));
        return Promise.resolve();
      },
      keys: () => [...memory.keys()]
    },
    workspaceState: { get: () => undefined, update: () => Promise.resolve() },
    secrets: { get: async () => undefined, store: async () => {}, delete: async () => {} }
  };
};

module.exports = vscode;
