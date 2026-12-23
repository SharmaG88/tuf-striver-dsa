"use strict";
/** Helpers shared by this extension's test files: offline https, details from fixtures, an activated extension. */
const { EventEmitter } = require("events");
const fs = require("fs");
const https = require("https");
const path = require("path");
const { vscode } = require("../support/register");
const { ROOT, tempDir, waitFor } = require("../support/harness");
const fixtures = require("./fixtures");
const LEETCODE = require("./fixtures/leetcode.json");

const out = (file) => require(path.join(ROOT, "out", file));
const gfgUrl = (fixture) => `https://www.geeksforgeeks.org/problems/${fixture.results.slug}/1`;

/**
 * The fetcher talks through https.request. Every request is recorded in
 * `net.requests` and answered by `net.reply(url, body)`: an object (200), a
 * number (that HTTP status), or undefined (the connection fails).
 */
const net = { requests: [], reply: () => undefined };
https.request = (url, _options, onResponse) => {
  const request = new EventEmitter();
  let body = "";
  request.write = (text) => (body += text);
  request.destroy = (error) => request.emit("error", error);
  request.end = () =>
    setImmediate(() => {
      net.requests.push(String(url));
      const answer = net.reply(String(url), body);
      if (answer === undefined) return void request.emit("error", new Error("offline"));
      const response = new EventEmitter();
      response.statusCode = typeof answer === "number" ? answer : 200;
      onResponse(response);
      response.emit("data", Buffer.from(typeof answer === "number" ? "" : JSON.stringify(answer)));
      response.emit("end");
    });
  return request;
};

/** Serves the fixtures as the practice API, the recorded LeetCode problems, and a made-up one for every other slug. */
function serve(problems = fixtures.PROBLEMS) {
  net.requests.length = 0;
  net.reply = (url, body) => {
    const gfg = /^https:\/\/practiceapi\.geeksforgeeks\.org\/api\/vr\/problems\/([^/?]+)\/$/.exec(url);
    if (gfg) return Object.values(problems).find((p) => p.results.slug === decodeURIComponent(gfg[1])) || 404;
    if (url === "https://leetcode.com/graphql") {
      const slug = JSON.parse(body).variables.titleSlug;
      if (LEETCODE[slug]) return LEETCODE[slug];
      return {
        data: {
          question: {
            questionId: "71", questionFrontendId: "70", title: slug, titleSlug: slug, difficulty: "Easy",
            content: `<p>LeetCode statement of ${slug}</p><p><strong>Output:</strong> [1,2]</p>`,
            exampleTestcaseList: ["1 2"], topicTags: [],
            codeSnippets: [{ langSlug: "cpp", code: "class Solution {\npublic:\n    int add(int a, int b) {\n        \n    }\n};" }]
          }
        }
      };
    }
    return 404;
  };
}

/** The row the sheets have for a fixture. */
function rowOf(fixture, over = {}) {
  const { slug, problem_name: title, difficulty } = fixture.results;
  return { id: slug.replace(/-\d+$/, ""), title, difficulty, gfgUrl: gfgUrl(fixture), url: gfgUrl(fixture), ...over };
}

/** The detail the fetcher builds from a fixture. */
async function detailOf(fixture) {
  const previous = net.reply;
  net.reply = () => fixture;
  try {
    return JSON.parse(JSON.stringify(await out("problemFetcher.js").fetchProblemDetails(rowOf(fixture), null)));
  } finally {
    net.reply = previous;
    net.requests.length = 0;
  }
}

/** A new solution file with the starter's placeholder replaced by `body`. */
function solvedTemplate(details, language, body) {
  const problem = { title: details.title, url: details.url, difficulty: "Easy" };
  return out("solutionFiles.js").generateTemplate(problem, details, language).replace(/(\/\/|#) code here/, () => body);
}

/** An extension folder whose A2Z sheet holds `rows`; the other sheets are empty. */
function sheetFolder(rows, crossLinks) {
  const dir = tempDir("extension");
  fs.mkdirSync(path.join(dir, "data"));
  const write = (name, value) => fs.writeFileSync(path.join(dir, "data", `${name}.json`), JSON.stringify(value));
  write("a2zSheet", [{ step: 1, name: "Basics", questions: rows }]);
  for (const name of ["sdeSheet", "planlyMarkSheet", "patternMasterySheet"]) write(name, []);
  if (crossLinks) write("crossLinks", crossLinks);
  return dir;
}

/** Activates the extension on a made-up sheet with a temporary workspace and storage. */
async function startExtension({ rows, crossLinks, cache, cases, config = {} }) {
  const workspace = tempDir("workspace");
  vscode.workspace.workspaceFolders = [{ uri: vscode.Uri.file(workspace), name: "ws", index: 0 }];
  Object.assign(vscode.__state.config, config);
  const context = vscode.makeContext(tempDir("context"), sheetFolder(rows, crossLinks));
  const storage = context.globalStorageUri.fsPath;
  fs.mkdirSync(storage, { recursive: true });
  if (cache) fs.writeFileSync(path.join(storage, "tuf-striver-cache.json"), JSON.stringify(cache));
  if (cases) await context.globalState.update("tufStriver.cases", cases);

  const extension = out("extension.js");
  extension.activate(context);
  const state = vscode.__state;
  const tree = state.treeViews.filter((t) => t.id === "tufStriverProblems").pop().options.treeDataProvider;
  const app = {
    context, workspace, storage, state, tree,
    run: (name, ...args) => vscode.commands.executeCommand(`tufStriver.${name}`, ...args),
    problem: (fixtureOrId) =>
      tree.findProblemById(typeof fixtureOrId === "string" ? fixtureOrId : rowOf(fixtureOrId).id),
    open: (fixtureOrId) => app.run("openProblem", app.problem(fixtureOrId)),
    panel: () => state.panels[state.panels.length - 1],
    activeFile: () => vscode.window.activeTextEditor.document.uri.fsPath,
    savedCases: () => context.globalState.get("tufStriver.cases") || {},
    status: (fixtureOrId) => (app.readStorage("progress").statuses || {})[app.problem(fixtureOrId).id],
    readStorage: (name) => JSON.parse(fs.readFileSync(path.join(storage, `tuf-striver-${name}.json`), "utf8")),
    /** Sends a message as the webview and waits for the extension's answer of the given type. */
    async ask(message, answerType) {
      const { posted } = app.panel();
      const from = posted.length;
      app.panel().__receive(message);
      return waitFor(() => posted.slice(from).find((m) => m.type === answerType), `"${answerType}" after "${message.type}"`);
    }
  };
  return app;
}

module.exports = { LEETCODE, vscode, out, net, serve, gfgUrl, rowOf, detailOf, solvedTemplate, sheetFolder, startExtension, ...fixtures };
