"use strict";

const crypto = require("node:crypto");
const vscode = require("vscode");
const { renderTestCases, scriptJson } = require("./practice/testCaseUi");

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

class ProblemPanel {
  constructor(handlers) {
    this.handlers = handlers;
    this.panel = null;
    this.currentProblem = null;
    this.currentDetails = null;
    this.viewState = {};
    this.lastSubmission = null;
  }

  /**
   * Renders a problem. `viewState` holds what the panel can't know by itself:
   * { status, favorite, seconds, running, timerEnabled, cases, labels, hints }. Later
   * changes go through the update/post methods, which keep the scroll position
   * and unsaved edits.
   */
  show(problem, details, viewState = {}) {
    if (!this.currentProblem || this.currentProblem.id !== problem.id) {
      this.lastSubmission = null;
    }
    this.currentProblem = problem;
    this.currentDetails = details;
    this.viewState = { ...viewState, status: viewState.status || "unsolved" };

    if (!this.panel) {
      this.panel = vscode.window.createWebviewPanel(
        "tufStriverProblemPanel",
        problem.title,
        vscode.ViewColumn.Beside,
        {
          enableScripts: true,
          retainContextWhenHidden: true
        }
      );

      this.panel.onDidDispose(() => {
        this.panel = null;
      });

      this.panel.webview.onDidReceiveMessage(async (msg) => {
        if (!msg || !msg.type) return;
        if (msg.type === "runSamples" && this.handlers.onRunSamples) {
          await this.handlers.onRunSamples(this.currentProblem);
        } else if (msg.type === "openInBrowser" && this.handlers.onOpenInBrowser) {
          await this.handlers.onOpenInBrowser(this.currentProblem);
        } else if (msg.type === "markSolved" && this.handlers.onMarkStatus) {
          await this.handlers.onMarkStatus(this.currentProblem, "solved");
        } else if (msg.type === "markUnsolved" && this.handlers.onMarkStatus) {
          await this.handlers.onMarkStatus(this.currentProblem, "unsolved");
        } else if (msg.type === "refreshStatement" && this.handlers.onRefreshStatement) {
          await this.handlers.onRefreshStatement(this.currentProblem);
        } else if (msg.type === "openExternalUrl" && msg.url && this.handlers.onOpenExternalUrl) {
          await this.handlers.onOpenExternalUrl(msg.url);
        } else if (msg.type === "submitLeetCode" && this.handlers.onSubmitLeetCode) {
          await this.handlers.onSubmitLeetCode(this.currentProblem);
        } else if (msg.type === "submitTuf" && this.handlers.onSubmitTuf) {
          await this.handlers.onSubmitTuf(this.currentProblem);
        } else if (msg.type === "submitGfg" && this.handlers.onSubmitGfg) {
          await this.handlers.onSubmitGfg(this.currentProblem);
        } else if (msg.type === "submitCodeforces" && this.handlers.onSubmitCodeforces) {
          await this.handlers.onSubmitCodeforces(this.currentProblem);
        } else if (msg.type === "matchLeetCode" && this.handlers.onMatchLeetCode) {
          await this.handlers.onMatchLeetCode(this.currentProblem);
        } else if (msg.type === "findOnPlatform" && ["leetcode", "gfg"].includes(msg.platform)) {
          await this.handlers.onFindOnPlatform(this.currentProblem, msg.platform);
        } else if (msg.type === "openOnSite") {
          await this.handlers.onOpenOnSite(this.currentProblem, msg.site);
        } else if (msg.type === "toggleFavorite") {
          await this.handlers.onToggleFavorite(this.currentProblem);
        } else if (msg.type === "toggleTimer") {
          await this.handlers.onToggleTimer(this.currentProblem);
        } else if (msg.type === "sessionMenu") {
          await this.handlers.onSessionMenu();
        } else if (msg.type === "cases:save") {
          await this.handlers.onSaveCases(this.currentProblem, this.currentDetails, msg.cases);
        } else if (msg.type === "cases:run") {
          await this.handlers.onRunCases(this.currentProblem, this.currentDetails, msg.cases, msg.indices);
        } else if (msg.type === "cases:reset") {
          await this.handlers.onResetCases(this.currentProblem, this.currentDetails);
        } else if (msg.type === "cases:toRaw") {
          await this.handlers.onCasesToRaw(this.currentProblem, this.currentDetails, msg.index, msg.args);
        }
      });
    } else {
      this.panel.title = problem.title;
      this.panel.reveal(vscode.ViewColumn.Beside, true);
    }

    this.panel.webview.html = this.renderHtml();
  }

  isShowing(problemId) {
    return Boolean(this.panel && this.currentProblem && this.currentProblem.id === problemId);
  }

  /** Sends a message to the page, but only while it shows that problem. */
  post(problemId, message) {
    if (this.isShowing(problemId)) {
      void this.panel.webview.postMessage(message);
    }
  }

  updateStatus(problemId, status) {
    if (!this.isShowing(problemId)) return;
    this.viewState.status = status || "unsolved";
    this.post(problemId, { type: "state", status: this.viewState.status });
  }

  updateFavorite(problemId, favorite) {
    if (!this.isShowing(problemId)) return;
    this.viewState.favorite = favorite;
    this.post(problemId, { type: "state", favorite });
  }

  updateTimer(timer) {
    if (!this.panel || !this.currentProblem) return;
    const { seconds, running, timerEnabled } = this.viewState;
    if (timer.seconds === seconds && timer.running === running && timer.timerEnabled === timerEnabled) return;
    Object.assign(this.viewState, timer);
    this.post(this.currentProblem.id, { type: "tick", ...timer });
  }

  updateSubmission(problemId, submission) {
    if (!this.isShowing(problemId)) return;
    this.lastSubmission = submission;
    this.post(problemId, { type: "submission", html: this.renderSubmissionHtml(submission) });
  }

  postRunning(problemId, indices) {
    if (this.isShowing(problemId) && !this.panel.visible) {
      this.panel.reveal(vscode.ViewColumn.Beside, true);
    }
    this.post(problemId, { type: "cases:running", indices });
  }

  postRunResult(problemId, report, indices) {
    this.post(problemId, { type: "cases:result", report, indices });
  }

  renderSubmissionHtml(sub) {
    if (!sub) return "";
    const statusClass = sub.accepted ? "is-pass" : "is-fail";
    const badgeClass = sub.accepted ? "pass" : "fail";
    const metrics = [];
    if (sub.totalCorrect !== null && sub.totalTestcases !== null) {
      metrics.push(`Cases: ${sub.totalCorrect}/${sub.totalTestcases}`);
    }
    if (sub.runtimeDisplay) {
      metrics.push(`Runtime: ${sub.runtimeDisplay}${sub.runtimePercentile !== null ? ` (${sub.runtimePercentile}%)` : ""}`);
    }
    if (sub.memoryDisplay) {
      metrics.push(`Memory: ${sub.memoryDisplay}${sub.memoryPercentile !== null ? ` (${sub.memoryPercentile}%)` : ""}`);
    }
    return `
      <section class="results">
        <h3>LeetCode Submission</h3>
        <div class="result-card ${statusClass}">
          <div class="result-header">
            <span><span class="badge ${badgeClass}">${escapeHtml(sub.statusMsg)}</span> ${metrics.length ? `<span class="muted">${escapeHtml(metrics.join(" · "))}</span>` : ""}</span>
            ${sub.url ? `<button class="secondary" data-url="${escapeHtml(sub.url)}">View on LeetCode</button>` : ""}
          </div>
          ${sub.compileError ? `<div class="label">Compile Error</div><pre>${escapeHtml(sub.compileError)}</pre>` : ""}
          ${sub.runtimeError ? `<div class="label">Runtime Error</div><pre>${escapeHtml(sub.runtimeError)}</pre>` : ""}
          ${sub.lastTestcase ? `
            <div class="sample-grid">
              <div><div class="label">Failed Input</div><pre>${escapeHtml(sub.lastTestcase)}</pre></div>
              ${sub.expectedOutput ? `<div><div class="label">Expected</div><pre>${escapeHtml(sub.expectedOutput)}</pre></div>` : ""}
              ${sub.codeOutput ? `<div><div class="label">Output</div><pre>${escapeHtml(sub.codeOutput)}</pre></div>` : ""}
            </div>` : ""}
        </div>
      </section>`;
  }

  renderSamplesHtml(samples) {
    if (!Array.isArray(samples) || samples.length === 0) {
      return `<p class="muted">No structured sample cases parsed for this problem. Add your own stdin tests in <code>int main()</code> or open the platform page.</p>`;
    }
    return samples
      .map(
        (s, idx) => `
      <div class="sample-box">
        <div class="sample-title">Example ${idx + 1}</div>
        <div class="sample-grid">
          <div>
            <div class="label">Input</div>
            <pre>${escapeHtml(s.display || s.input || "(empty)")}</pre>
          </div>
          <div>
            <div class="label">Expected Output</div>
            <pre>${escapeHtml(s.output || "(check platform)")}</pre>
          </div>
        </div>
      </div>`
      )
      .join("");
  }

  /** One button per platform: open it when there is a link, otherwise offer to find one. */
  renderPlatformButtons(p) {
    const how = "Copies your code and opens the page; the browser helper pastes it when it is set up";
    const open = (site, name, primary = false) =>
      `<button${primary ? "" : ' class="secondary"'} data-site="${site}" title="${how}">Open on ${name}</button>`;
    const find = (platform, name) =>
      `<button class="secondary" data-find="${platform}" title="No ${name} link yet: search for the matching problem">Find on ${name}</button>`;
    const tufOnly = Boolean(p.tufUrl) && !p.leetcodeUrl && !p.gfgUrl;
    const tuf = p.tufUrl ? open("takeuforward", "TUF", tufOnly) : "";
    return {
      first: tufOnly ? tuf : "",
      rest: [
        p.leetcodeUrl ? open("leetcode", "LeetCode") : find("leetcode", "LeetCode"),
        p.gfgUrl ? open("gfg", "GfG") : find("gfg", "GfG"),
        tufOnly ? "" : tuf
      ].join("")
    };
  }

  renderHtml() {
    const p = this.currentProblem || {};
    const d = this.currentDetails || {};
    const diffClass = String(p.difficulty || "Medium").toLowerCase();
    const nonce = crypto.randomBytes(16).toString("hex");
    const state = this.viewState;
    const testCases = renderTestCases({ cases: state.cases || [], labels: state.labels || null, hints: state.hints || {} });
    const init = {
      status: state.status,
      favorite: Boolean(state.favorite),
      seconds: Number(state.seconds) || 0,
      running: Boolean(state.running),
      timerEnabled: state.timerEnabled !== false
    };

    const mergedTopicTags = [];
    const seenTags = new Set();
    for (const tag of [...(d.topicTags || []), ...(p.topicTags || [])]) {
      const clean = String(tag || "").trim();
      if (clean && !seenTags.has(clean.toLowerCase())) {
        seenTags.add(clean.toLowerCase());
        mergedTopicTags.push(clean);
      }
    }

    const topicBadges = mergedTopicTags
      .slice(0, 8)
      .map((tag) => `<span class="badge">${escapeHtml(tag)}</span>`)
      .join("");
    const patternBadges = (Array.isArray(p.patternTags) ? p.patternTags : [])
      .slice(0, 5)
      .map((tag) => `<span class="badge">${escapeHtml(`Pattern: ${tag}`)}</span>`)
      .join("");
    const tagBadges = topicBadges + patternBadges;
    const lcId = p.leetcodeId || d.frontendQuestionId || "";

    const platformButtons = this.renderPlatformButtons(p);
    const resourceButtons = [
      p.csesUrl ? `<button class="secondary" data-url="${escapeHtml(p.csesUrl)}">Open CSES</button>` : "",
      p.codeforcesUrl ? `<button class="secondary" data-url="${escapeHtml(p.codeforcesUrl)}">Open Codeforces</button>` : "",
      p.blogUrl ? `<button class="secondary" data-url="${escapeHtml(p.blogUrl)}">Editorial / Blog</button>` : "",
      p.youtubeUrl ? `<button class="secondary" data-url="${escapeHtml(p.youtubeUrl)}">Striver Video</button>` : ""
    ]
      .filter(Boolean)
      .join("");
    const sheetLabels = {
      a2z: "Striver A2Z Sheet",
      sde: "Striver SDE Sheet",
      "planly-mark": "Planly",
      "pattern-mastery": "Pattern Mastery"
    };
    const sheetLabel = sheetLabels[p.sheetType] || "Striver A2Z Sheet";

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: http: data:; media-src https:; frame-src https:; font-src https: data:; style-src 'unsafe-inline' https:; script-src 'nonce-${nonce}';" />
  <style>
    body {
      font-family: var(--vscode-font-family, sans-serif);
      color: var(--vscode-editor-foreground);
      background: var(--vscode-editor-background);
      padding: 16px 20px;
      line-height: 1.55;
    }
    .header {
      border-bottom: 1px solid var(--vscode-panel-border, #333);
      padding-bottom: 12px;
      margin-bottom: 14px;
    }
    .title-row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }
    button.star {
      background: transparent;
      color: var(--vscode-descriptionForeground, #9da7b3);
      font-size: 1.5rem;
      line-height: 1;
      padding: 2px 6px;
    }
    button.star:hover {
      background: var(--vscode-toolbar-hoverBackground, rgba(127,127,127,0.2));
    }
    button.star.on { color: #e3b341; }
    .badge.timer { cursor: pointer; font-family: var(--vscode-editor-font-family, monospace); }
    .badge.timer.paused { opacity: 0.6; }
    .badge[hidden] { display: none; }
    .title {
      font-size: 1.35rem;
      font-weight: 700;
      margin: 0 0 8px 0;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      font-size: 0.85rem;
    }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-weight: 600;
      font-size: 0.78rem;
      background: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
    }
    .badge.easy { background: #1e4620; color: #8ff596; }
    .badge.medium { background: #4f3509; color: #ffcf6e; }
    .badge.hard { background: #5a1d1d; color: #ff9c9c; }
    .badge.pass { background: #1e4620; color: #8ff596; }
    .badge.fail { background: #5a1d1d; color: #ff9c9c; }
    .badge.solved { background: #1e4620; color: #8ff596; }
    .badge.attempted { background: #4f3509; color: #ffcf6e; }
    .badge.unsolved { background: rgba(127,127,127,0.22); color: var(--vscode-editor-foreground); }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 10px 0;
    }
    button {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      padding: 7px 12px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 0.85rem;
      font-weight: 600;
    }
    button:hover:not(:disabled) {
      background: var(--vscode-button-hoverBackground);
    }
    button:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    button.secondary {
      background: var(--vscode-button-secondaryBackground);
      color: var(--vscode-button-secondaryForeground);
    }
    button.solve-btn {
      background: #1f6f3c;
      color: #ffffff;
    }
    button.solve-btn:hover:not(:disabled) {
      background: #258648;
    }
    button.unsolve-btn {
      background: #6e3b1e;
      color: #ffffff;
    }
    button.unsolve-btn:hover:not(:disabled) {
      background: #874925;
    }
    .statement {
      margin: 14px 0;
      overflow-x: auto;
    }
    .statement pre, .sample-box pre, .result-card pre {
      background: var(--vscode-textCodeBlock-background, rgba(127,127,127,0.12));
      padding: 10px;
      border-radius: 6px;
      overflow-x: auto;
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 0.85rem;
    }
    .sample-box, .result-card {
      border: 1px solid var(--vscode-panel-border, #333);
      border-radius: 6px;
      padding: 10px 12px;
      margin-bottom: 10px;
    }
    .result-card.is-pass { border-left: 4px solid #3fb950; }
    .result-card.is-fail { border-left: 4px solid #f85149; }
    .sample-title, .result-header {
      font-weight: 600;
      margin-bottom: 6px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .sample-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 10px;
    }
    .label {
      font-size: 0.78rem;
      opacity: 0.8;
      margin-bottom: 4px;
    }
    .muted {
      opacity: 0.75;
      font-size: 0.9rem;
    }
    ${testCases.css}
  </style>
</head>
<body>
  <div class="header">
    <div class="title-row">
      <h1 class="title">${escapeHtml(p.title)}</h1>
      <button id="starBtn" class="star" type="button" data-send="toggleFavorite" aria-label="Toggle favourite"></button>
    </div>
    <div class="meta">
      <span class="badge ${escapeHtml(diffClass)}">${escapeHtml(p.difficulty)}</span>
      <span class="badge">${escapeHtml(sheetLabel)}</span>
      ${p.sheetType === "pattern-mastery" && p.topic ? `<span class="badge">${escapeHtml(`Topic: ${p.topic}`)}</span>` : ""}
      ${lcId || p.leetcodeUrl ? `<span class="badge">${escapeHtml(lcId ? `LC #${lcId}` : "LC")}</span>` : ""}
      ${p.gfgUrl ? `<span class="badge">GfG</span>` : ""}
      ${p.codeforcesUrl ? `<span class="badge">${escapeHtml(`CF ${p.contestId || ""}${p.problemIndex || ""}${p.rating ? ` (${p.rating})` : ""}`)}</span>` : ""}
      <span class="badge">${escapeHtml(`${p.stepNumber || ""}. ${p.groupName || ""}`)}</span>
      ${p.subtopicName ? `<span class="badge">${escapeHtml(`${p.subtopicNumber ? `${p.subtopicNumber}. ` : ""}${p.subtopicName}`)}</span>` : ""}
      ${p.duration ? `<span class="badge">${escapeHtml(p.duration)}</span>` : ""}
      <span class="badge" id="statusBadge"></span>
      <span class="badge timer" id="timerBadge" role="button" data-send="toggleTimer" title="Time spent on this problem. Click to pause or resume." hidden></span>
      ${tagBadges}
    </div>
  </div>

  <div class="actions">
    ${platformButtons.first}
    <button data-send="runSamples">Run All Test Cases</button>
    <button data-send="submitLeetCode">${p.leetcodeUrl ? "Submit to LeetCode" : "Match &amp; Submit on LeetCode"}</button>
    ${p.tufUrl ? '<button data-send="submitTuf">Submit to takeUforward</button>' : ""}
    <button data-send="submitGfg">${p.gfgUrl ? "Submit to GeeksforGeeks" : "Match &amp; Submit on GfG"}</button>
    <button data-send="submitCodeforces">${p.codeforcesUrl ? "Submit to Codeforces" : "Match &amp; Submit on CF"}</button>
    <button class="secondary" data-send="matchLeetCode">Link LC / GfG / CF</button>
    <button class="secondary" data-send="openInBrowser">Copy &amp; Open in Browser</button>
    <button class="solve-btn" id="solveBtn" data-send="markSolved"></button>
    <button class="unsolve-btn" id="unsolveBtn" data-send="markUnsolved">Mark as Unsolved</button>
    <button class="secondary" data-send="refreshStatement">Refresh Statement</button>
    <button class="secondary" data-send="sessionMenu" title="Timed practice session: N problems in M minutes">Session</button>
  </div>

  <div class="actions">${platformButtons.rest}${resourceButtons}</div>

  <div id="submission">${this.renderSubmissionHtml(this.lastSubmission)}</div>

  ${testCases.html}

  <section class="statement">
    <h3>Problem Statement</h3>
    ${d.statementHtml || `<p class="muted">Open the problem URL to view full statement.</p>`}
  </section>

  <section>
    <h3>Sample Testcases</h3>
    ${this.renderSamplesHtml(d.samples)}
  </section>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const view = ${scriptJson(init)};
    const byId = (id) => document.getElementById(id);
    function clock(total) {
      const s = Math.max(0, Math.floor(total || 0));
      const h = Math.floor(s / 3600);
      const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      return (h > 0 ? h + ':' : '') + mm + ':' + ss;
    }
    function paint() {
      const solved = view.status === 'solved';
      byId('statusBadge').textContent = String(view.status).toUpperCase();
      byId('statusBadge').className = 'badge ' + (['solved', 'attempted'].includes(view.status) ? view.status : 'unsolved');
      byId('solveBtn').textContent = solved ? 'Solved ✓' : 'Mark as Solved';
      byId('solveBtn').disabled = solved;
      byId('unsolveBtn').disabled = view.status === 'unsolved';
      byId('starBtn').textContent = view.favorite ? '★' : '☆';
      byId('starBtn').className = 'star' + (view.favorite ? ' on' : '');
      byId('starBtn').title = view.favorite ? 'Remove from favourites' : 'Add to favourites';
      byId('timerBadge').hidden = !view.timerEnabled;
      byId('timerBadge').textContent = (view.running ? '⏱ ' : '⏸ ') + clock(view.seconds);
      byId('timerBadge').className = 'badge timer' + (view.running ? '' : ' paused');
    }
    document.addEventListener('click', (event) => {
      const el = event.target.closest('[data-send], [data-site], [data-find], [data-url]');
      // The statement is the site's own HTML: nothing in it may act as one of our buttons.
      if (!el || el.closest('.statement')) return;
      const d = el.dataset;
      // Run what is on screen now: the test-case block sends its current (possibly just edited) cases.
      if (d.send === 'runSamples' && window.dsaTestCases) window.dsaTestCases.runAll();
      else if (d.send) vscode.postMessage({ type: d.send });
      else if (d.site) vscode.postMessage({ type: 'openOnSite', site: d.site });
      else if (d.find) vscode.postMessage({ type: 'findOnPlatform', platform: d.find });
      else if (d.url) vscode.postMessage({ type: 'openExternalUrl', url: d.url });
    });
    window.addEventListener('message', (event) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === 'state') {
        if (msg.status !== undefined) view.status = msg.status;
        if (msg.favorite !== undefined) view.favorite = msg.favorite;
        paint();
      } else if (msg.type === 'tick') {
        view.seconds = msg.seconds;
        view.running = msg.running;
        view.timerEnabled = msg.timerEnabled;
        paint();
      } else if (msg.type === 'submission') {
        byId('submission').innerHTML = msg.html;
      }
    });
    paint();
    ${testCases.script}
  </script>
</body>
</html>`;
  }
}

module.exports = {
  ProblemPanel
};
