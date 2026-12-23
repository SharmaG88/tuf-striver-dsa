"use strict";
/**
 * SIMULATES Windows inside this (non-Windows) node process. Nothing here runs
 * on Windows: it only makes the extension take its Windows branches and records
 * what it would have done.
 *
 * install() must run after register.js and BEFORE the module under test is
 * loaded, in a process of its own:
 *  - process.platform is "win32", require("path") returns path.win32;
 *  - os.homedir()/os.tmpdir() and the environment have Windows-style values;
 *  - every fs call on a "C:\..." path goes to an in-memory, case-insensitive disk;
 *  - child_process.spawn is recorded and answered by `sim.onSpawn(call)`;
 *    `taskkill /pid N` ends the simulated process N.
 */
const childProcess = require("child_process");
const { EventEmitter } = require("events");
const fs = require("fs");
const Module = require("module");
const os = require("os");
const { win32 } = require("path");

const HOME = "C:\\Users\\Me";
const isWindowsPath = (p) => typeof p === "string" && /^[A-Za-z]:[\\/]/.test(p);
const key = (p) => win32.normalize(p).replace(/\\$/, "").toLowerCase();

function notFound(call, p) {
  return Object.assign(new Error(`ENOENT: no such file or directory, ${call} '${p}'`), { code: "ENOENT" });
}

function createDisk() {
  const nodes = new Map(); // key -> { path, content } (content === null: folder)
  let temp = 0;
  const parentsOf = (p) => {
    const parents = [];
    for (let dir = win32.dirname(p); key(dir) !== key(win32.dirname(dir)); dir = win32.dirname(dir)) parents.push(dir);
    return parents;
  };
  const put = (p, content) => {
    for (const dir of [...parentsOf(p), p]) {
      if (!nodes.has(key(dir))) nodes.set(key(dir), { path: win32.normalize(dir), content: null });
    }
    nodes.get(key(p)).content = content;
  };
  const get = (p, call = "open") => {
    const node = nodes.get(key(p));
    if (!node) throw notFound(call, p);
    return node;
  };
  const childrenOf = (p) => [...nodes.values()].filter((n) => key(win32.dirname(n.path)) === key(p) && key(n.path) !== key(p));
  const stat = (node) => ({ isFile: () => node.content !== null, isDirectory: () => node.content === null });
  return {
    write: put,
    read: (p) => get(p).content,
    api: {
      existsSync: (p) => nodes.has(key(p)),
      readFileSync: (p) => get(p).content,
      writeFileSync: put,
      mkdirSync: (p) => put(p, null),
      mkdtempSync: (prefix) => {
        temp += 1;
        put(`${prefix}${temp}`, null);
        return `${prefix}${temp}`;
      },
      readdirSync: (p, options) => {
        get(p, "scandir");
        return childrenOf(p).map((n) => (options && options.withFileTypes ? { name: win32.basename(n.path), ...stat(n) } : win32.basename(n.path)));
      },
      statSync: (p) => stat(get(p, "stat")),
      copyFileSync: (from, to) => put(to, get(from, "copyfile").content),
      accessSync: (p) => void get(p, "access"),
      rmSync: (p) => {
        for (const k of [...nodes.keys()]) if (k === key(p) || k.startsWith(`${key(p)}\\`)) nodes.delete(k);
      },
      renameSync: (p) => {
        throw notFound("rename (not simulated)", p);
      }
    }
  };
}

/** Sends Windows paths to the simulated disk and everything else to the real one. */
function redirectFs(disk) {
  const route = (target, name, fake) => {
    const real = target[name];
    target[name] = function (p, ...rest) {
      return isWindowsPath(p) ? fake(p, ...rest) : real.call(this, p, ...rest);
    };
  };
  for (const [name, fake] of Object.entries(disk.api)) {
    route(fs, name, fake);
    const promised = name.replace(/Sync$/, "");
    if (promised !== "exists") route(fs.promises, promised, async (...args) => fake(...args));
  }
}

function recordSpawn(sim) {
  const running = new Map(); // pid -> child
  childProcess.spawn = (command, args, options) => {
    const call = { command, args, options, stdin: "", kills: [] };
    sim.spawned.push(call);
    const child = new EventEmitter();
    child.pid = 1000 + sim.spawned.length;
    running.set(String(child.pid), child);
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    // like a real stream after setEncoding(): "data" then carries strings
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding = () => {
        const emit = stream.emit.bind(stream);
        stream.emit = (name, chunk, ...rest) => emit(name, name === "data" && Buffer.isBuffer(chunk) ? chunk.toString("utf8") : chunk, ...rest);
        return stream;
      };
    }
    child.stdin = Object.assign(new EventEmitter(), {
      write: (text) => {
        call.stdin += text;
      },
      end() {}
    });
    child.kill = (signal) => {
      call.kills.push(signal);
      // Node on Windows terminates the process for any signal and reports it like this.
      setImmediate(() => child.emit("close", null, signal));
      return true;
    };
    if (command === "taskkill") {
      const target = running.get(args[args.indexOf("/pid") + 1]);
      setImmediate(() => {
        child.emit("close", target ? 0 : 128, null);
        if (target) target.emit("close", 1, null);
      });
      return child;
    }
    setImmediate(() => {
      const answer = sim.onSpawn(call) || {};
      if (answer.hang) return;
      if (answer.error) return void child.emit("error", answer.error);
      if (answer.stdout) child.stdout.emit("data", Buffer.from(answer.stdout));
      if (answer.stderr) child.stderr.emit("data", Buffer.from(answer.stderr));
      child.emit("close", answer.code || 0, null);
    });
    return child;
  };
  childProcess.execFile = () => {
    throw new Error("execFile is not simulated");
  };
}

function install() {
  const sim = { home: HOME, spawned: [], onSpawn: () => ({}), disk: createDisk() };
  Object.defineProperty(process, "platform", { value: "win32" });
  os.homedir = () => HOME;
  os.tmpdir = () => `${HOME}\\AppData\\Local\\Temp`;
  Object.assign(process.env, {
    USERPROFILE: HOME,
    LOCALAPPDATA: `${HOME}\\AppData\\Local`,
    LocalAppData: `${HOME}\\AppData\\Local`,
    ProgramFiles: "C:\\Program Files",
    "ProgramFiles(x86)": "C:\\Program Files (x86)",
    PATH: "C:\\Windows\\System32;C:\\Program Files\\nodejs"
  });
  delete process.env.HOME;
  const load = Module._load;
  Module._load = function (request, ...rest) {
    return request === "path" || request === "node:path" ? win32 : load.call(this, request, ...rest);
  };
  redirectFs(sim.disk);
  recordSpawn(sim);
  return sim;
}

module.exports = { install };
