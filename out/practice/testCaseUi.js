"use strict";
/**
 * The "Test cases" block of a problem webview: tabs (Case 1, Case 2, +), one
 * input box per function argument (or one raw-input box), an expected-output
 * box, and a result under each case after a run.
 *
 * The block only talks to the extension through messages:
 *   webview -> extension
 *     { type: "cases:save",  cases }
 *     { type: "cases:run",   cases, indices }      run these cases
 *     { type: "cases:reset" }                        back to the statement's examples
 *     { type: "cases:toRaw", index, args }           convert argument values to raw input
 * The page can call window.dsaTestCases.runAll() (same as the block's "Run all cases" button) or
 * window.dsaTestCases.flush() (save pending edits now).
 *   extension -> webview
 *     { type: "cases:running", indices }
 *     { type: "cases:result",  indices, report }     report = { compileError?, results[] }
 *     { type: "cases:set",     cases, labels }
 *     { type: "cases:rawValue", index, raw }
 *
 * A case is { mode: "args" | "raw", args: string[], raw: string, expected: string,
 *             display?: string, custom?: boolean }.
 */

const TEST_CASE_CSS = `
  .tc-box { border: 1px solid var(--tc-border, var(--vscode-panel-border, #333)); border-radius: 6px; padding: 12px 14px; margin: 16px 0; }
  .tc-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
  .tc-head h3 { margin: 0; }
  .tc-summary { font-size: .88em; opacity: .85; }
  .tc-summary.pass { color: var(--vscode-testing-iconPassed, #73c991); opacity: 1; }
  .tc-summary.fail { color: var(--vscode-testing-iconFailed, #f48771); opacity: 1; }
  .tc-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
  .tc-tab { background: transparent; color: var(--vscode-foreground); border: 1px solid var(--tc-border, var(--vscode-panel-border, #444)); border-radius: 4px; padding: 4px 10px; cursor: pointer; font-weight: 500; font-size: .88em; }
  .tc-tab:hover { background: var(--vscode-list-hoverBackground, rgba(127,127,127,.15)); }
  .tc-tab.active { background: var(--vscode-button-secondaryBackground, rgba(127,127,127,.25)); border-color: var(--vscode-focusBorder, #007fd4); }
  .tc-tab .dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 6px; background: transparent; border: 1px solid currentColor; opacity: .5; }
  .tc-tab.pass .dot { background: var(--vscode-testing-iconPassed, #73c991); border-color: transparent; opacity: 1; }
  .tc-tab.fail .dot { background: var(--vscode-testing-iconFailed, #f48771); border-color: transparent; opacity: 1; }
  .tc-tab.running .dot { background: var(--vscode-charts-yellow, #cca700); border-color: transparent; opacity: 1; }
  .tc-field { margin-bottom: 8px; }
  .tc-label { font-size: .8em; opacity: .8; margin-bottom: 3px; font-family: var(--vscode-editor-font-family, monospace); }
  .tc-box textarea { width: 100%; box-sizing: border-box; background: var(--vscode-input-background, #11151b); color: var(--vscode-input-foreground, var(--vscode-foreground)); border: 1px solid var(--vscode-input-border, var(--tc-border, #444)); border-radius: 3px; padding: 6px 8px; font-family: var(--vscode-editor-font-family, monospace); font-size: .9em; resize: vertical; }
  .tc-box textarea:focus { outline: 1px solid var(--vscode-focusBorder, #007fd4); }
  .tc-hint { font-size: .8em; opacity: .7; margin: 2px 0 8px; white-space: pre-wrap; }
  .tc-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 10px; }
  .tc-link { background: none; border: none; padding: 0; color: var(--vscode-textLink-foreground, #3794ff); cursor: pointer; font-size: .82em; font-weight: 400; }
  .tc-link:hover { text-decoration: underline; background: none; }
  .tc-result { margin-top: 12px; border-left: 3px solid var(--tc-border, #444); padding: 6px 10px; }
  .tc-result.pass { border-left-color: var(--vscode-testing-iconPassed, #73c991); }
  .tc-result.fail { border-left-color: var(--vscode-testing-iconFailed, #f48771); }
  .tc-verdict { font-weight: 600; margin-bottom: 4px; }
  .tc-result.pass .tc-verdict { color: var(--vscode-testing-iconPassed, #73c991); }
  .tc-result.fail .tc-verdict { color: var(--vscode-testing-iconFailed, #f48771); }
  .tc-result pre, .tc-compile pre { white-space: pre-wrap; word-break: break-word; margin: 4px 0 8px; padding: 7px 9px; border-radius: 3px; background: var(--vscode-textCodeBlock-background, rgba(127,127,127,.12)); font-family: var(--vscode-editor-font-family, monospace); font-size: .88em; max-height: 260px; overflow: auto; }
  .tc-compile { margin-top: 12px; border-left: 3px solid var(--vscode-testing-iconFailed, #f48771); padding: 6px 10px; }
`;

/** Runs inside the webview. `vscode` (acquireVsCodeApi()) must already exist. */
function testCaseClient(init) {
  var cases = (init.cases || []).map(function (c) { return normalizeCase(c); });
  var labels = Array.isArray(init.labels) && init.labels.length ? init.labels : null;
  var hints = init.hints || {};
  var active = 0;
  var results = {};
  var running = {};
  var compileError = "";
  var discardRun = false; // the list changed during a run: its results no longer line up
  var root = document.getElementById("tc-root");
  var saveTimer = null;
  if (!root) return;

  function normalizeCase(c) {
    c = c || {};
    return {
      mode: c.mode === "args" ? "args" : "raw",
      args: Array.isArray(c.args) ? c.args.map(function (v) { return String(v == null ? "" : v); }) : [],
      raw: String(c.raw == null ? "" : c.raw),
      expected: String(c.expected == null ? "" : c.expected),
      display: c.display ? String(c.display) : "",
      custom: Boolean(c.custom)
    };
  }
  function blankCase() {
    return { mode: labels ? "args" : "raw", args: labels ? labels.map(function () { return ""; }) : [], raw: "", expected: "", display: "", custom: true };
  }
  function el(tag, props, children) {
    var node = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (key) {
      if (key === "class") node.className = props[key];
      else if (key === "text") node.textContent = props[key];
      else if (key.slice(0, 2) === "on") node.addEventListener(key.slice(2), props[key]);
      else if (props[key] !== undefined && props[key] !== false) node.setAttribute(key, props[key] === true ? "" : props[key]);
    });
    (children || []).forEach(function (child) { if (child) node.appendChild(child); });
    return node;
  }
  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveTimer = null; vscode.postMessage({ type: "cases:save", cases: cases }); }, 400);
  }
  function flushSave() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    vscode.postMessage({ type: "cases:save", cases: cases });
  }
  function run(indices) {
    if (!cases.length) return;
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    compileError = "";
    indices.forEach(function (i) { running[i] = true; delete results[i]; });
    render();
    vscode.postMessage({ type: "cases:run", cases: cases, indices: indices });
  }
  function allIndices() { return cases.map(function (_, i) { return i; }); }
  // For the page's own "Run all" button: runs what is on screen now, not what was last saved.
  window.dsaTestCases = { runAll: function () { run(allIndices()); }, flush: flushSave };
  function textArea(value, rows, placeholder, onInput) {
    var area = el("textarea", { rows: String(rows), spellcheck: "false", placeholder: placeholder || "" });
    area.value = value;
    area.addEventListener("input", function () { onInput(area.value); scheduleSave(); });
    return area;
  }
  function field(labelText, control) {
    return el("div", { class: "tc-field" }, [el("div", { class: "tc-label", text: labelText }), control]);
  }
  function verdictOf(r) {
    if (r.skipped) return "Not run";
    if (r.timedOut) return "Time limit exceeded";
    if (r.runtimeError || /^Runtime error/.test(r.errorOutput || "")) return "Runtime error";
    if (r.passed && r.hasExpected === false) return "Ran (no expected output to compare)";
    return r.passed ? "Passed" : "Wrong answer";
  }
  function renderResult(r) {
    var ok = r.passed && !r.skipped;
    var box = el("div", { class: "tc-result " + (ok ? "pass" : "fail") });
    var time = typeof r.durationMs === "number" ? "  (" + r.durationMs + " ms)" : "";
    box.appendChild(el("div", { class: "tc-verdict", text: (ok ? "✓ " : "✗ ") + verdictOf(r) + time }));
    if (!r.skipped) {
      box.appendChild(el("div", { class: "tc-label", text: "Your output" }));
      box.appendChild(el("pre", { text: r.actualOutput ? r.actualOutput : "(no output)" }));
      if (String(r.expectedOutput || "").trim() !== "") {
        box.appendChild(el("div", { class: "tc-label", text: "Expected" }));
        box.appendChild(el("pre", { text: r.expectedOutput }));
      }
    }
    if (r.errorOutput) {
      box.appendChild(el("div", { class: "tc-label", text: r.skipped ? "Why" : "stderr" }));
      box.appendChild(el("pre", { text: r.errorOutput }));
    }
    return box;
  }
  function render() {
    if (active >= cases.length) active = Math.max(0, cases.length - 1);
    root.textContent = "";
    var done = Object.keys(results).length;
    var passed = Object.keys(results).filter(function (k) { return results[k].passed && !results[k].skipped; }).length;
    var anyRunning = Object.keys(running).length > 0;
    var summaryText = anyRunning ? "Running…" : compileError ? "Compilation failed" : done ? passed + " / " + done + " passed" : "";
    var summaryClass = "tc-summary" + (anyRunning || !done ? "" : passed === done && !compileError ? " pass" : " fail");
    root.appendChild(el("div", { class: "tc-head" }, [el("h3", { text: "Test cases" }), el("span", { class: summaryClass, text: summaryText })]));

    var tabs = el("div", { class: "tc-tabs" });
    cases.forEach(function (c, i) {
      var cls = "tc-tab" + (i === active ? " active" : "");
      if (running[i]) cls += " running";
      else if (results[i]) cls += results[i].passed && !results[i].skipped ? " pass" : " fail";
      tabs.appendChild(el("button", { class: cls, type: "button", onclick: function () { active = i; render(); } }, [el("span", { class: "dot" }), document.createTextNode("Case " + (i + 1))]));
    });
    tabs.appendChild(el("button", { class: "tc-tab", type: "button", title: "Add a test case", onclick: function () { cases.push(blankCase()); active = cases.length - 1; flushSave(); render(); } }, [document.createTextNode("+")]));
    root.appendChild(tabs);

    var c = cases[active];
    if (c) {
      if (c.display && !c.custom && (c.mode === "raw" || !labels)) {
        root.appendChild(el("div", { class: "tc-hint", text: "Example as shown in the statement: " + c.display }));
      }
      if (c.mode === "args" && labels) {
        labels.forEach(function (label, i) {
          root.appendChild(field(label + " =", textArea(c.args[i] || "", 1, "", function (v) { c.args[i] = v; })));
        });
        if (hints.args) root.appendChild(el("div", { class: "tc-hint", text: hints.args }));
        root.appendChild(el("button", { class: "tc-link", type: "button", text: "Edit as raw input instead", onclick: function () {
          vscode.postMessage({ type: "cases:toRaw", index: active, args: c.args });
        } }));
      } else {
        root.appendChild(field(hints.rawLabel || "Input", textArea(c.raw, 4, hints.rawPlaceholder || "", function (v) { c.raw = v; })));
        if (hints.raw) root.appendChild(el("div", { class: "tc-hint", text: hints.raw }));
        if (labels) {
          root.appendChild(el("button", { class: "tc-link", type: "button", text: "Edit by argument instead", onclick: function () {
            c.mode = "args";
            if (c.args.length !== labels.length) c.args = labels.map(function (_, i) { return c.args[i] || ""; });
            flushSave(); render();
          } }));
        }
      }
      root.appendChild(field("Expected output (optional)", textArea(c.expected, 2, "Leave empty to just see what your code prints", function (v) { c.expected = v; })));
      var row = el("div", { class: "tc-row" });
      row.appendChild(el("button", { type: "button", text: "▶ Run this case", disabled: anyRunning, onclick: function () { run([active]); } }));
      row.appendChild(el("button", { type: "button", class: "secondary", text: "▶▶ Run all cases", disabled: anyRunning, onclick: function () { run(allIndices()); } }));
      if (cases.length > 1) {
        row.appendChild(el("button", { type: "button", class: "secondary", text: "Delete case", onclick: function () {
          // Results of a run still in progress are numbered for the old list: drop them when they arrive.
          if (Object.keys(running).length) discardRun = true;
          cases.splice(active, 1); results = {}; running = {}; compileError = ""; flushSave(); render();
        } }));
      }
      row.appendChild(el("button", { type: "button", class: "secondary", text: "Reset to examples", title: "Discard edits and custom cases", onclick: function () {
        vscode.postMessage({ type: "cases:reset" });
      } }));
      root.appendChild(row);
      if (results[active] && !compileError) root.appendChild(renderResult(results[active]));
    } else {
      root.appendChild(el("div", { class: "tc-hint", text: "No test cases yet. Press + to add one." }));
    }
    if (compileError) {
      root.appendChild(el("div", { class: "tc-compile" }, [el("div", { class: "tc-verdict", text: "✗ Could not run" }), el("pre", { text: compileError })]));
    }
  }

  window.addEventListener("message", function (event) {
    var msg = event.data;
    if (!msg || typeof msg.type !== "string") return;
    if (msg.type === "cases:running") {
      discardRun = false;
      (msg.indices || []).forEach(function (i) { running[i] = true; delete results[i]; });
      compileError = "";
      render();
    } else if (msg.type === "cases:result") {
      var report = msg.report || {};
      var indices = Array.isArray(msg.indices) ? msg.indices : (report.results || []).map(function (_, i) { return i; });
      running = {};
      if (discardRun) { discardRun = false; render(); return; }
      compileError = report.compileError ? String(report.compileError) : "";
      (report.results || []).forEach(function (r, k) { if (indices[k] !== undefined) results[indices[k]] = r; });
      if (!compileError) {
        var firstFail = indices.filter(function (i) { return results[i] && !(results[i].passed && !results[i].skipped); })[0];
        if (firstFail !== undefined && !(results[active] && indices.indexOf(active) >= 0 && !(results[active].passed && !results[active].skipped))) active = firstFail;
      }
      render();
    } else if (msg.type === "cases:set") {
      cases = (msg.cases || []).map(function (c) { return normalizeCase(c); });
      if (msg.labels !== undefined) labels = Array.isArray(msg.labels) && msg.labels.length ? msg.labels : null;
      if (msg.hints) hints = msg.hints;
      if (Object.keys(running).length) discardRun = true;
      results = {}; running = {}; compileError = ""; active = 0;
      render();
    } else if (msg.type === "cases:rawValue") {
      var target = cases[msg.index];
      if (target) { target.mode = "raw"; target.raw = String(msg.raw == null ? "" : msg.raw); flushSave(); render(); }
    }
  });
  render();
}

/** JSON that is safe to embed inside a <script> element. */
function scriptJson(value) {
  return JSON.stringify(value === undefined ? null : value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * @param {{cases: object[], labels?: string[]|null, hints?: {args?: string, raw?: string, rawLabel?: string, rawPlaceholder?: string}}} init
 * @returns {{css: string, html: string, script: string}} `script` must run after `const vscode = acquireVsCodeApi()`.
 */
function renderTestCases(init) {
  return {
    css: TEST_CASE_CSS,
    html: `<section class="tc-box" id="tc-root"></section>`,
    script: `(${testCaseClient.toString()})(${scriptJson(init)});`
  };
}

module.exports = { renderTestCases, scriptJson, TEST_CASE_CSS };
