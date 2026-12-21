"use strict";

const vscode = require("vscode");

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
    this.currentStatus = "unsolved";
    this.lastRunReport = null;
    this.lastSubmission = null;
    this.customInput = "";
    this.customExpected = "";
  }

  show(problem, details, status, runReport = null, submission = undefined) {
    if (!this.currentProblem || this.currentProblem.id !== problem.id) {
      this.lastRunReport = null;
      this.lastSubmission = null;
    }
    this.currentProblem = problem;
    this.currentDetails = details;
    this.currentStatus = status || "unsolved";
    if (runReport !== null) {
      this.lastRunReport = runReport;
    }
    if (submission !== undefined) {
      this.lastSubmission = submission;
    }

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
        } else if (msg.type === "submitGfg" && this.handlers.onSubmitGfg) {
          await this.handlers.onSubmitGfg(this.currentProblem);
        } else if (msg.type === "submitCodeforces" && this.handlers.onSubmitCodeforces) {
          await this.handlers.onSubmitCodeforces(this.currentProblem);
        } else if (msg.type === "matchLeetCode" && this.handlers.onMatchLeetCode) {
          await this.handlers.onMatchLeetCode(this.currentProblem);
        } else if (msg.type === "runCustom" && this.handlers.onRunCustom) {
          this.customInput = String(msg.input || "");
          this.customExpected = String(msg.expected || "");
          await this.handlers.onRunCustom(this.currentProblem, this.customInput, this.customExpected);
        }
      });
    } else {
      this.panel.title = problem.title;
      this.panel.reveal(vscode.ViewColumn.Beside, true);
    }

    this.panel.webview.html = this.renderHtml();
  }

  updateRunReport(runReport, status) {
    this.lastRunReport = runReport;
    if (status) {
      this.currentStatus = status;
    }
    if (this.panel && this.currentProblem) {
      this.panel.webview.html = this.renderHtml();
    }
  }

  updateStatus(status) {
    this.currentStatus = status || "unsolved";
    if (this.panel && this.currentProblem) {
      this.panel.webview.html = this.renderHtml();
    }
  }

  updateSubmission(submission, status) {
    this.lastSubmission = submission;
    if (status) {
      this.currentStatus = status;
    }
    if (this.panel && this.currentProblem) {
      this.panel.webview.html = this.renderHtml();
    }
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
            ${sub.url ? `<button class="secondary" onclick="openUrl('${escapeHtml(sub.url)}')">View on LeetCode</button>` : ""}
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
            <pre>${escapeHtml(s.input || "(empty)")}</pre>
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

  renderRunReportHtml(report) {
    if (!report) {
      return "";
    }
    if (!report.compiled) {
      return `
      <section class="results error-box">
        <h3>Compilation Error</h3>
        <pre>${escapeHtml(report.compileError)}</pre>
      </section>`;
    }
    const rows = (report.results || [])
      .map((r) => {
        const badge = r.passed
          ? `<span class="badge pass">PASS (${r.durationMs} ms)</span>`
          : `<span class="badge fail">${r.timedOut ? "TIMEOUT" : "FAIL"} (${r.durationMs} ms)</span>`;
        return `
        <div class="result-card ${r.passed ? "is-pass" : "is-fail"}">
          <div class="result-header">Case #${r.index} ${badge}</div>
          <div class="sample-grid">
            <div><div class="label">Input</div><pre>${escapeHtml(r.input || "(empty)")}</pre></div>
            <div><div class="label">Expected</div><pre>${escapeHtml(r.expected || "(any)")}</pre></div>
            <div><div class="label">Actual stdout</div><pre>${escapeHtml(r.actual || "(empty)")}</pre></div>
          </div>
          ${r.stderr ? `<div class="label">stderr</div><pre>${escapeHtml(r.stderr)}</pre>` : ""}
        </div>`;
      })
      .join("");
    return `<section class="results"><h3>Run Results</h3>${rows}</section>`;
  }

  renderHtml() {
    const p = this.currentProblem || {};
    const d = this.currentDetails || {};
    const diffClass = String(p.difficulty || "Medium").toLowerCase();
    const isSolved = this.currentStatus === "solved";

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

    const resourceButtons = [
      p.tufUrl ? `<button class="secondary" onclick="openUrl('${escapeHtml(p.tufUrl)}')">Open TUF Prep Hub</button>` : "",
      p.leetcodeUrl ? `<button class="secondary" onclick="openUrl('${escapeHtml(p.leetcodeUrl)}')">Open LeetCode</button>` : "",
      p.gfgUrl ? `<button class="secondary" onclick="openUrl('${escapeHtml(p.gfgUrl)}')">Open GeeksforGeeks</button>` : "",
      p.csesUrl ? `<button class="secondary" onclick="openUrl('${escapeHtml(p.csesUrl)}')">Open CSES</button>` : "",
      p.codeforcesUrl ? `<button class="secondary" onclick="openUrl('${escapeHtml(p.codeforcesUrl)}')">Open Codeforces</button>` : "",
      p.blogUrl ? `<button class="secondary" onclick="openUrl('${escapeHtml(p.blogUrl)}')">Editorial / Blog</button>` : "",
      p.youtubeUrl ? `<button class="secondary" onclick="openUrl('${escapeHtml(p.youtubeUrl)}')">Striver Video</button>` : ""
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
    .statement pre, .sample-box pre, .result-card pre, .error-box pre {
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
    .custom-runner {
      border: 1px solid var(--vscode-panel-border, #333);
      border-radius: 6px;
      padding: 12px;
      margin: 14px 0;
    }
    .custom-runner textarea {
      width: 100%;
      box-sizing: border-box;
      min-height: 76px;
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid var(--vscode-input-border, #444);
      border-radius: 4px;
      padding: 8px;
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 0.85rem;
      resize: vertical;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1 class="title">${escapeHtml(p.title)}</h1>
    <div class="meta">
      <span class="badge ${diffClass}">${escapeHtml(p.difficulty)}</span>
      <span class="badge">${escapeHtml(sheetLabel)}</span>
      ${p.sheetType === "pattern-mastery" && p.topic ? `<span class="badge">${escapeHtml(`Topic: ${p.topic}`)}</span>` : ""}
      ${lcId ? `<span class="badge">${escapeHtml(`LC #${lcId}`)}</span>` : ""}
      ${p.gfgUrl ? `<span class="badge">GfG</span>` : ""}
      ${p.codeforcesUrl ? `<span class="badge">${escapeHtml(`CF ${p.contestId || ""}${p.problemIndex || ""}${p.rating ? ` (${p.rating})` : ""}`)}</span>` : ""}
      <span class="badge">${escapeHtml(`${p.stepNumber || ""}. ${p.groupName || ""}`)}</span>
      ${p.subtopicName ? `<span class="badge">${escapeHtml(`${p.subtopicNumber ? `${p.subtopicNumber}. ` : ""}${p.subtopicName}`)}</span>` : ""}
      ${p.duration ? `<span class="badge">${escapeHtml(p.duration)}</span>` : ""}
      <span class="badge ${escapeHtml(this.currentStatus)}">${escapeHtml(this.currentStatus.toUpperCase())}</span>
      ${tagBadges}
    </div>
  </div>

  <div class="actions">
    <button onclick="send('runSamples')">Run Samples</button>
    <button onclick="send('submitLeetCode')">${p.leetcodeUrl ? "Submit to LeetCode" : "Match &amp; Submit on LeetCode"}</button>
    <button onclick="send('submitGfg')">${p.gfgUrl ? "Submit to GeeksforGeeks" : "Match &amp; Submit on GfG"}</button>
    <button onclick="send('submitCodeforces')">${p.codeforcesUrl ? "Submit to Codeforces" : "Match &amp; Submit on CF"}</button>
    <button class="secondary" onclick="send('matchLeetCode')">Link LC / GfG / CF</button>
    <button class="secondary" onclick="send('openInBrowser')">Copy &amp; Open in Browser</button>
    <button class="solve-btn" onclick="send('markSolved')" ${isSolved ? "disabled" : ""}>${isSolved ? "Solved &#10003;" : "Mark as Solved"}</button>
    <button class="unsolve-btn" onclick="send('markUnsolved')" ${this.currentStatus === "unsolved" ? "disabled" : ""}>Mark as Unsolved</button>
    <button class="secondary" onclick="send('refreshStatement')">Refresh Statement</button>
  </div>

  ${resourceButtons ? `<div class="actions">${resourceButtons}</div>` : ""}

  ${this.renderSubmissionHtml(this.lastSubmission)}

  ${this.renderRunReportHtml(this.lastRunReport)}

  <section class="custom-runner">
    <h3 style="margin-top:0;">Custom Test Case</h3>
    <div class="sample-grid">
      <div>
        <div class="label">Custom Stdin</div>
        <textarea id="customStdin" placeholder="Paste stdin input...">${escapeHtml(this.customInput)}</textarea>
      </div>
      <div>
        <div class="label">Expected Stdout (optional)</div>
        <textarea id="customExpected" placeholder="Optional expected output...">${escapeHtml(this.customExpected)}</textarea>
      </div>
    </div>
    <div class="actions" style="margin-bottom:0;">
      <button onclick="runCustom()">Run Custom Input</button>
    </div>
  </section>

  <section class="statement">
    <h3>Problem Statement</h3>
    ${d.statementHtml || `<p class="muted">Open the problem URL to view full statement.</p>`}
  </section>

  <section>
    <h3>Sample Testcases</h3>
    ${this.renderSamplesHtml(d.samples)}
  </section>

  <script>
    const vscode = acquireVsCodeApi();
    function send(type) {
      vscode.postMessage({ type });
    }
    function openUrl(url) {
      vscode.postMessage({ type: 'openExternalUrl', url });
    }
    function runCustom() {
      const input = document.getElementById('customStdin').value;
      const expected = document.getElementById('customExpected').value;
      vscode.postMessage({ type: 'runCustom', input, expected });
    }
  </script>
</body>
</html>`;
  }
}

module.exports = {
  ProblemPanel
};
