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

function normalizeTagKey(raw) {
  let s = String(raw || "")
    .replace(/^(?:pattern|topic)\s*:\s*/i, "")
    .replace(/^\d+(?:\.\d+)*\.?\s*/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!s) return "";
  if (s.endsWith("ies") && s.length > 4) return `${s.slice(0, -3)}y`;
  if (/(?:ches|shes|xes|zes|ses)$/.test(s) && s.length > 4) return s.slice(0, -2);
  if (s.endsWith("s") && !/(?:ss|us|is)$/.test(s) && s.length > 3) return s.slice(0, -1);
  return s;
}

function stripTagPrefix(raw) {
  return String(raw || "")
    .replace(/^(?:pattern|topic)\s*:\s*/i, "")
    .replace(/^\d+(?:\.\d+)*\.?\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function deduplicateTags(rawTags, breadcrumbSegments = []) {
  const breadcrumbKeys = new Set();
  for (const seg of breadcrumbSegments) {
    const k = normalizeTagKey(seg);
    if (k) breadcrumbKeys.add(k);
  }
  const byKey = new Map();
  for (const entry of rawTags) {
    const cleaned = stripTagPrefix(entry);
    const key = normalizeTagKey(cleaned);
    if (!key || breadcrumbKeys.has(key)) continue;
    const prev = byKey.get(key);
    // Prefer plural / cleaner display label when collapsing singular/plural variants.
    if (!prev || (cleaned.length > prev.length && cleaned.toLowerCase().startsWith(prev.toLowerCase()))) {
      byKey.set(key, cleaned);
    }
  }
  return Array.from(byKey.values());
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
        } else if (msg.type === "copyLink" && msg.url) {
          if (this.handlers.onCopyLink) {
            await this.handlers.onCopyLink(this.currentProblem, msg.url);
          } else {
            await vscode.env.clipboard.writeText(String(msg.url));
            vscode.window.showInformationMessage("Copied lesson link to clipboard.");
          }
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

  isTheoryMode(p, d, state) {
    const explicit = String(p.itemType || p.type || p.category || "").trim().toLowerCase();
    if (["theory", "lesson", "article", "video", "concept"].includes(explicit)) return true;
    if (explicit === "contest") return false;
    const hasJudgeTarget = Boolean(p.leetcodeUrl || p.gfgUrl || p.codeforcesUrl);
    const hasCases = Boolean(
      (Array.isArray(d.samples) && d.samples.length > 0) ||
      (Array.isArray(state.cases) && state.cases.length > 0)
    );
    return !hasJudgeTarget && !hasCases;
  }

  buildHeaderData(p, d, theoryMode) {
    const sheetLabels = {
      a2z: "Striver A2Z",
      sde: "Striver SDE",
      "planly-mark": "Planly",
      "pattern-mastery": "Pattern Mastery"
    };
    const sheetLabel = sheetLabels[p.sheetType] || "Striver A2Z";
    const groupPart = p.groupName ? `${p.stepNumber ? `${p.stepNumber}. ` : ""}${p.groupName}` : "";
    const subtopicPart = p.subtopicName ? `${p.subtopicNumber ? `${p.subtopicNumber}. ` : ""}${p.subtopicName}` : "";
    const topicPart = p.sheetType === "pattern-mastery" && p.topic ? p.topic : "";

    const breadcrumbParts = [];
    for (const seg of [sheetLabel, groupPart, subtopicPart, topicPart]) {
      const clean = String(seg || "").trim();
      if (clean && !breadcrumbParts.some((x) => x.toLowerCase() === clean.toLowerCase())) {
        breadcrumbParts.push(clean);
      }
    }

    const tags = deduplicateTags(
      [
        ...(Array.isArray(d.topicTags) ? d.topicTags : []),
        ...(Array.isArray(p.topicTags) ? p.topicTags : []),
        ...(Array.isArray(p.patternTags) ? p.patternTags : [])
      ],
      breadcrumbParts
    ).slice(0, 10);

    const lcId = p.leetcodeId || d.frontendQuestionId || "";
    const metaParts = [];
    if (theoryMode) {
      if (p.duration) {
        const dur = String(p.duration).trim().replace(/^~/, "");
        metaParts.push(/read$/i.test(dur) ? `~${dur}` : `~${dur} read`);
      }
    } else {
      if (lcId || p.leetcodeUrl) metaParts.push(lcId ? `LC #${lcId}` : "LC");
      if (p.gfgUrl) metaParts.push("GfG");
      if (p.codeforcesUrl) {
        metaParts.push(`CF ${p.contestId || ""}${p.problemIndex || ""}${p.rating ? ` (${p.rating})` : ""}`.trim());
      }
      if (p.duration) {
        const dur = String(p.duration).trim();
        metaParts.push(dur.startsWith("~") ? dur : `~${dur}`);
      }
    }

    const allSubmits = [
      { key: "lc", send: "submitLeetCode", linked: Boolean(p.leetcodeUrl), label: p.leetcodeUrl ? "Submit to LeetCode" : "Match & Submit on LeetCode" },
      ...(p.tufUrl ? [{ key: "tuf", send: "submitTuf", linked: true, label: "Submit to takeUforward" }] : []),
      { key: "gfg", send: "submitGfg", linked: Boolean(p.gfgUrl), label: p.gfgUrl ? "Submit to GeeksforGeeks" : "Match & Submit on GfG" },
      { key: "cf", send: "submitCodeforces", linked: Boolean(p.codeforcesUrl), label: p.codeforcesUrl ? "Submit to Codeforces" : "Match & Submit on CF" }
    ];
    const primarySubmit = allSubmits.find((item) => item.linked) || allSubmits[allSubmits.length - 1];
    const secondarySubmits = allSubmits.filter((item) => item.key !== primarySubmit.key);

    return { breadcrumbParts, tags, metaParts, primarySubmit, secondarySubmits };
  }

  renderHtml() {
    const p = this.currentProblem || {};
    const d = this.currentDetails || {};
    const state = this.viewState;
    const theoryMode = this.isTheoryMode(p, d, state);
    const rawDiff = String(p.difficulty || "Medium").trim();
    const diffLower = rawDiff.toLowerCase();
    const diffClass = theoryMode ? "theory" : ["easy", "medium", "hard"].includes(diffLower) ? diffLower : "medium";
    const diffLabel = theoryMode ? "Theory" : rawDiff;
    const nonce = crypto.randomBytes(16).toString("hex");
    const testCases = renderTestCases({ cases: state.cases || [], labels: state.labels || null, hints: state.hints || {} });
    const init = {
      status: state.status,
      favorite: Boolean(state.favorite),
      seconds: Number(state.seconds) || 0,
      running: Boolean(state.running),
      timerEnabled: state.timerEnabled !== false,
      isTheory: theoryMode
    };

    const { breadcrumbParts, tags, metaParts, primarySubmit, secondarySubmits } = this.buildHeaderData(p, d, theoryMode);
    const breadcrumbHtml = escapeHtml(breadcrumbParts.join(" \u203A "));
    const tagRowHtml = tags.length
      ? `<div class="tag-row">${tags.map((t) => `<span class="tag-chip">${escapeHtml(t)}</span>`).join("")}</div>`
      : "";

    const hasAnyPlatform = Boolean(p.leetcodeUrl || p.gfgUrl || p.tufUrl || p.codeforcesUrl || p.csesUrl);
    const copyUrl = p.tufUrl || p.blogUrl || p.youtubeUrl || p.url || "";
    const overflowItems = theoryMode
      ? [
          copyUrl ? `<button class="menu-item" type="button" role="menuitem" data-copy="${escapeHtml(copyUrl)}">Copy Link</button>` : "",
          p.tufUrl ? `<button class="menu-item" type="button" role="menuitem" data-site="takeuforward">Open on TUF \u2197</button>` : "",
          `<button class="menu-item" type="button" role="menuitem" data-send="matchLeetCode">Link LC / GfG / CF</button>`
        ].filter(Boolean).join("")
      : [
          `<button class="menu-item" type="button" role="menuitem" data-send="matchLeetCode">Link LC / GfG / CF</button>`,
          `<button class="menu-item" type="button" role="menuitem" data-send="openInBrowser">Copy &amp; Open in Browser</button>`,
          !p.leetcodeUrl ? `<button class="menu-item" type="button" role="menuitem" data-find="leetcode">Find on LeetCode</button>` : "",
          !p.gfgUrl ? `<button class="menu-item" type="button" role="menuitem" data-find="gfg">Find on GfG</button>` : ""
        ].filter(Boolean).join("");

    const submitMenuItems = [
      ...secondarySubmits.map(
        (item) => `<button class="menu-item" type="button" role="menuitem" data-send="${item.send}">${escapeHtml(item.label)}</button>`
      ),
      !hasAnyPlatform
        ? `<button class="menu-item" type="button" role="menuitem" data-send="matchLeetCode">Link LC / GfG / CF</button>`
        : ""
    ].filter(Boolean).join("");

    const learnButtons = [
      p.blogUrl ? `<button class="btn-ghost" type="button" data-url="${escapeHtml(p.blogUrl)}">Editorial / Blog</button>` : "",
      p.youtubeUrl ? `<button class="btn-ghost" type="button" data-url="${escapeHtml(p.youtubeUrl)}">Striver Video</button>` : ""
    ].filter(Boolean).join("");

    const pasteHint = "Copies your code and opens the page; the browser helper pastes it when it is set up";
    const openButtons = theoryMode
      ? [
          p.tufUrl
            ? `<button class="btn-ghost" type="button" data-site="takeuforward" title="Open lesson on takeUforward">TUF \u2197</button>`
            : p.url
              ? `<button class="btn-ghost" type="button" data-url="${escapeHtml(p.url)}">TUF \u2197</button>`
              : "",
          copyUrl
            ? `<button class="btn-ghost" type="button" data-copy="${escapeHtml(copyUrl)}">Copy Link</button>`
            : ""
        ].filter(Boolean).join("")
      : [
          p.leetcodeUrl ? `<button class="btn-ghost" type="button" data-site="leetcode" title="${pasteHint}">LeetCode \u2197</button>` : "",
          p.gfgUrl ? `<button class="btn-ghost" type="button" data-site="gfg" title="${pasteHint}">GfG \u2197</button>` : "",
          p.tufUrl ? `<button class="btn-ghost" type="button" data-site="takeuforward" title="${pasteHint}">TUF \u2197</button>` : "",
          p.csesUrl ? `<button class="btn-ghost" type="button" data-url="${escapeHtml(p.csesUrl)}">CSES \u2197</button>` : "",
          p.codeforcesUrl ? `<button class="btn-ghost" type="button" data-url="${escapeHtml(p.codeforcesUrl)}">Codeforces \u2197</button>` : "",
          hasAnyPlatform
            ? `<button class="btn-ghost" type="button" data-send="openInBrowser" title="Copy code and open active problem in browser">Copy &amp; Open</button>`
            : `<button class="btn-ghost" type="button" data-send="matchLeetCode">Link LC / GfG / CF</button>`
        ].filter(Boolean).join("");

    const secondaryRowsHtml = theoryMode
      ? openButtons
        ? `<div class="link-row"><span class="row-label">OPEN</span><div class="row-links">${openButtons}</div></div>`
        : ""
      : [
          learnButtons ? `<div class="link-row"><span class="row-label">LEARN</span><div class="row-links">${learnButtons}</div></div>` : "",
          openButtons ? `<div class="link-row"><span class="row-label">OPEN</span><div class="row-links">${openButtons}</div></div>` : ""
        ].filter(Boolean).join("");

    const theoryPrimaryBtn = p.youtubeUrl
      ? `<button id="theoryVideoBtn" class="btn-primary-solid" type="button" data-url="${escapeHtml(p.youtubeUrl)}">\u25B6 Watch Video</button>`
      : p.blogUrl
        ? `<button id="theoryEditorialBtn" class="btn-primary-solid" type="button" data-url="${escapeHtml(p.blogUrl)}">\u25A4 Read Editorial</button>`
        : p.tufUrl || p.url
          ? `<button id="theoryEditorialBtn" class="btn-primary-solid" type="button" data-url="${escapeHtml(p.tufUrl || p.url)}">\u25A4 Open Lesson</button>`
          : "";
    const theorySecondaryBtn = p.youtubeUrl && p.blogUrl
      ? `<button id="theoryBlogBtn" class="btn-secondary" type="button" data-url="${escapeHtml(p.blogUrl)}">\u25A4 Read Editorial / Blog</button>`
      : "";
    const theoryActionBtns = [theoryPrimaryBtn, theorySecondaryBtn].filter(Boolean);
    const primaryActionHtml = theoryMode
      ? theoryActionBtns.length
        ? `<div class="theory-actions${theoryActionBtns.length === 1 ? " single" : ""}">${theoryActionBtns.join("")}</div>`
        : ""
      : `<div class="primary-actions">
      <button id="runAllBtn" class="btn-secondary" type="button" data-send="runSamples">\u25B6 Run All Test Cases</button>
      <div class="split-submit">
        <button id="submitPrimaryBtn" class="btn-primary-main" type="button" data-send="${primarySubmit.send}">${escapeHtml(primarySubmit.label)}</button>
        <button id="submitCaretBtn" class="btn-primary-caret" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="More submit options">\u25BE</button>
        <div id="submitMenu" class="dropdown-menu" role="menu" hidden>${submitMenuItems}</div>
      </div>
    </div>`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: http: data:; media-src https:; frame-src https:; font-src https: data:; style-src 'unsafe-inline' https:; script-src 'nonce-${nonce}';" />
  <style>
    :root {
      --bg: var(--vscode-editor-background, #181a1f);
      --fg: var(--vscode-editor-foreground, #e6edf3);
      --muted: var(--vscode-descriptionForeground, rgba(230, 237, 243, 0.65));
      --border: var(--vscode-panel-border, rgba(255, 255, 255, 0.09));
      --surface: var(--vscode-textCodeBlock-background, rgba(255, 255, 255, 0.04));
      --surface-hover: var(--vscode-toolbar-hoverBackground, rgba(255, 255, 255, 0.09));
      --menu-bg: var(--vscode-menu-background, var(--vscode-editorWidget-background, #22252c));
      --menu-fg: var(--vscode-menu-foreground, var(--fg));
      --menu-border: var(--vscode-menu-border, rgba(255, 255, 255, 0.14));
      --accent: var(--vscode-button-background, #0e639c);
      --accent-hover: var(--vscode-button-hoverBackground, #1177bb);
      --accent-fg: var(--vscode-button-foreground, #ffffff);
      --sec-bg: var(--vscode-button-secondaryBackground, rgba(255, 255, 255, 0.07));
      --sec-fg: var(--vscode-button-secondaryForeground, var(--fg));
      --easy-bg: rgba(63, 185, 80, 0.14);
      --easy-fg: #6ee787;
      --med-bg: rgba(210, 153, 34, 0.16);
      --med-fg: #f0b849;
      --hard-bg: rgba(248, 81, 73, 0.15);
      --hard-fg: #ff8e88;
      --radius: 7px;
    }
    * { box-sizing: border-box; }
    body {
      font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, sans-serif);
      color: var(--fg);
      background: var(--bg);
      padding: 14px 18px 24px;
      margin: 0;
      line-height: 1.55;
      overflow-x: hidden;
    }
    [hidden] { display: none !important; }
    button {
      font-family: inherit;
      font-size: 0.82rem;
      font-weight: 500;
      border: 1px solid transparent;
      border-radius: var(--radius);
      cursor: pointer;
      color: var(--fg);
      background: transparent;
      transition: background 0.12s ease, border-color 0.12s ease, opacity 0.12s ease;
    }
    button:disabled { opacity: 0.45; cursor: not-allowed; }

    /* Panel Header */
    .panel-header {
      border-bottom: 1px solid var(--border);
      padding-bottom: 14px;
      margin-bottom: 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    /* Tier 1: Top utility bar */
    .utility-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-width: 0;
    }
    .breadcrumb {
      font-size: 0.78rem;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .utility-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
    .icon-btn {
      width: 26px;
      height: 26px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--muted);
      border: 1px solid transparent;
      border-radius: 6px;
      font-size: 0.92rem;
    }
    .icon-btn:hover { background: var(--surface-hover); color: var(--fg); border-color: var(--border); }

    /* Tier 2: Title & status row */
    .title-row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
    }
    .title {
      font-size: 1.32rem;
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 1.25;
      margin: 0;
      min-width: 0;
      word-break: break-word;
    }
    .title-controls {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .status-pill {
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.76rem;
      font-weight: 600;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--muted);
      white-space: nowrap;
    }
    .status-pill:hover { background: var(--surface-hover); color: var(--fg); }
    .status-pill.solved { background: var(--easy-bg); color: var(--easy-fg); border-color: rgba(63, 185, 80, 0.35); }
    .status-pill.attempted { background: var(--med-bg); color: var(--med-fg); border-color: rgba(210, 153, 34, 0.35); }
    button.star {
      width: 28px;
      height: 28px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--muted);
      font-size: 1.25rem;
      line-height: 1;
      border-radius: 6px;
    }
    button.star:hover { background: var(--surface-hover); color: var(--fg); }
    button.star.on { color: #e3b341; }

    /* Tier 3: Metadata & timer row */
    .meta-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
    .meta-left {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      min-width: 0;
    }
    .diff-badge {
      display: inline-block;
      padding: 2px 9px;
      border-radius: 999px;
      font-size: 0.76rem;
      font-weight: 600;
      border: 1px solid transparent;
    }
    .diff-badge.easy { background: var(--easy-bg); color: var(--easy-fg); border-color: rgba(63, 185, 80, 0.25); }
    .diff-badge.medium { background: var(--med-bg); color: var(--med-fg); border-color: rgba(210, 153, 34, 0.28); }
    .diff-badge.hard { background: var(--hard-bg); color: var(--hard-fg); border-color: rgba(248, 81, 73, 0.28); }
    .diff-badge.theory { background: rgba(99, 102, 241, 0.14); color: #a5b4fc; border-color: rgba(99, 102, 241, 0.28); }
    .meta-inline {
      font-size: 0.8rem;
      color: var(--muted);
    }
    .timer-session-group {
      display: inline-flex;
      align-items: center;
      border: 1px solid var(--border);
      border-radius: var(--radius);
      background: var(--surface);
      overflow: hidden;
      flex-shrink: 0;
    }
    .timer-btn {
      padding: 4px 9px;
      border-radius: 0;
      font-family: var(--vscode-editor-font-family, monospace);
      font-variant-numeric: tabular-nums;
      font-size: 0.78rem;
      color: var(--fg);
      border-right: 1px solid var(--border);
    }
    .timer-btn.paused { color: var(--muted); opacity: 0.78; }
    .timer-btn:hover, .session-btn:hover { background: var(--surface-hover); }
    .session-btn {
      padding: 4px 9px;
      border-radius: 0;
      font-size: 0.78rem;
      color: var(--muted);
    }
    .session-btn:hover { color: var(--fg); }

    /* Tier 4: Deduplicated tag row */
    .tag-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .tag-chip {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 6px;
      font-size: 0.74rem;
      color: var(--muted);
      border: 1px solid var(--border);
      background: transparent;
    }

    /* Tier 5: Primary action bar */
    .primary-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      padding-top: 2px;
    }
    .btn-secondary {
      padding: 7px 12px;
      background: var(--sec-bg);
      color: var(--sec-fg);
      border: 1px solid var(--border);
      font-weight: 600;
    }
    .btn-secondary:hover:not(:disabled) { background: var(--surface-hover); }
    .theory-actions {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
      padding-top: 2px;
    }
    .theory-actions.single { grid-template-columns: minmax(0, 1fr); }
    .btn-primary-solid {
      padding: 7px 12px;
      background: var(--accent);
      color: var(--accent-fg);
      font-weight: 600;
      text-align: center;
    }
    .btn-primary-solid:hover:not(:disabled) { background: var(--accent-hover); }
    @media (max-width: 340px) {
      .theory-actions { grid-template-columns: minmax(0, 1fr); }
    }
    .split-submit {
      position: relative;
      display: inline-flex;
      align-items: stretch;
    }
    .btn-primary-main {
      padding: 7px 12px;
      background: var(--accent);
      color: var(--accent-fg);
      font-weight: 600;
      border-top-right-radius: 0;
      border-bottom-right-radius: 0;
    }
    .btn-primary-main:hover:not(:disabled),
    .btn-primary-caret:hover:not(:disabled) { background: var(--accent-hover); }
    .btn-primary-caret {
      padding: 7px 9px;
      background: var(--accent);
      color: var(--accent-fg);
      border-left: 1px solid rgba(255, 255, 255, 0.22);
      border-top-left-radius: 0;
      border-bottom-left-radius: 0;
      font-size: 0.75rem;
    }

    /* Dropdown menus */
    .overflow-wrap { position: relative; }
    .dropdown-menu {
      position: absolute;
      right: 0;
      top: calc(100% + 4px);
      min-width: 210px;
      padding: 4px;
      background: var(--menu-bg);
      color: var(--menu-fg);
      border: 1px solid var(--menu-border);
      border-radius: 8px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
      z-index: 40;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .menu-item {
      width: 100%;
      text-align: left;
      padding: 6px 10px;
      border-radius: 5px;
      font-size: 0.8rem;
      color: var(--menu-fg);
    }
    .menu-item:hover { background: var(--accent); color: var(--accent-fg); }

    /* Tier 6: Grouped secondary link rows */
    .links-section {
      display: flex;
      flex-direction: column;
      gap: 7px;
      padding-top: 2px;
    }
    .link-row {
      display: flex;
      align-items: flex-start;
      gap: 8px;
    }
    .row-label {
      width: 48px;
      flex-shrink: 0;
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      color: var(--muted);
      padding-top: 5px;
    }
    .row-links {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      min-width: 0;
    }
    .btn-ghost {
      padding: 4px 10px;
      font-size: 0.78rem;
      color: var(--muted);
      border: 1px solid var(--border);
      border-radius: 6px;
    }
    .btn-ghost:hover { background: var(--surface-hover); color: var(--fg); border-color: rgba(255, 255, 255, 0.18); }

    /* Results, Statement & Samples */
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-weight: 600;
      font-size: 0.76rem;
    }
    .badge.pass { background: var(--easy-bg); color: var(--easy-fg); }
    .badge.fail { background: var(--hard-bg); color: var(--hard-fg); }
    .statement {
      margin: 16px 0;
      overflow-x: auto;
      line-height: 1.65;
      font-size: 0.93rem;
    }
    .statement p { margin: 0 0 10px; }
    .statement ul, .statement ol { padding-left: 20px; margin: 8px 0 12px; }
    .statement li { margin: 4px 0; }
    .statement pre, .sample-box pre, .result-card pre {
      background: var(--surface);
      border: 1px solid var(--border);
      padding: 10px 12px;
      border-radius: 6px;
      overflow-x: auto;
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 0.84rem;
      line-height: 1.5;
    }
    .statement code {
      font-family: var(--vscode-editor-font-family, monospace);
      background: var(--surface);
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 0.88em;
    }
    .statement.theory-reading {
      max-width: 65ch;
      line-height: 1.65;
    }
    .statement.theory-reading h2 {
      font-size: 1.06rem;
      margin: 20px 0 8px;
      letter-spacing: -0.01em;
    }
    .statement.theory-reading h3 {
      font-size: 0.96rem;
      margin: 16px 0 6px;
    }
    .tuf-takeaway-card {
      border: 1px solid var(--border);
      border-left: 3px solid rgba(99, 102, 241, 0.72);
      background: rgba(99, 102, 241, 0.08);
      border-radius: var(--radius);
      padding: 12px 14px;
      margin: 0 0 18px;
    }
    .tuf-takeaway-card h2 { margin-top: 2px; font-size: 1rem; }
    .tuf-takeaway-card p:last-child { margin-bottom: 0; }
    .theory-footer {
      max-width: 65ch;
      margin-top: 20px;
      padding-top: 14px;
      border-top: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
    }
    .statement pre code { background: transparent; padding: 0; }
    .tuf-tutorial-card, .tuf-theory-box {
      border: 1px solid var(--border);
      background: var(--surface);
      border-radius: var(--radius);
      padding: 10px 12px;
      margin: 0 0 12px;
    }
    .tuf-tutorial-card {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 10px;
    }
    .tuf-video-wrap {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      border-radius: 6px;
      overflow: hidden;
      border: 1px solid var(--border);
      background: #000;
    }
    .tuf-video-wrap iframe {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      border: 0;
    }
    .tuf-tutorial-meta { min-width: 0; }
    .tuf-theory-kicker {
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      color: var(--muted);
      margin-bottom: 3px;
    }
    .tuf-tutorial-title {
      font-weight: 600;
      font-size: 0.92rem;
      margin-bottom: 2px;
    }
    .tuf-theory-links {
      margin-top: 6px;
      font-size: 0.82rem;
    }
    .tuf-theory-links a {
      color: var(--vscode-textLink-foreground, #3794ff);
      text-decoration: none;
    }
    .tuf-theory-links a:hover { text-decoration: underline; }
    .sample-box, .result-card {
      border: 1px solid var(--border);
      background: var(--surface);
      border-radius: var(--radius);
      padding: 10px 12px;
      margin-bottom: 10px;
    }
    .result-card.is-pass { border-left: 4px solid #3fb950; }
    .result-card.is-fail { border-left: 4px solid #f85149; }
    .sample-title, .result-header {
      font-weight: 600;
      margin-bottom: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .sample-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 10px;
    }
    .label {
      font-size: 0.76rem;
      color: var(--muted);
      margin-bottom: 4px;
    }
    .muted {
      color: var(--muted);
      font-size: 0.88rem;
    }
    button.secondary {
      padding: 5px 10px;
      background: var(--sec-bg);
      color: var(--sec-fg);
      border: 1px solid var(--border);
    }
    button.secondary:hover:not(:disabled) { background: var(--surface-hover); }
    ${testCases.css}
  </style>
</head>
<body>
  <header class="panel-header">
    <div class="utility-bar">
      <div class="breadcrumb" title="${breadcrumbHtml}">${breadcrumbHtml}</div>
      <div class="utility-actions">
        <button id="refreshBtn" class="icon-btn" type="button" data-send="refreshStatement" title="Refresh Statement" aria-label="Refresh Statement">\u21BB</button>
        <div class="overflow-wrap">
          <button id="moreMenuBtn" class="icon-btn" type="button" aria-haspopup="menu" aria-expanded="false" title="More actions" aria-label="More actions">\u22EF</button>
          <div id="moreMenu" class="dropdown-menu" role="menu" hidden>${overflowItems}</div>
        </div>
      </div>
    </div>

    <div class="title-row">
      <h1 class="title">${escapeHtml(p.title)}</h1>
      <div class="title-controls">
        <button id="statusToggleBtn" class="status-pill" type="button" data-send="markSolved"></button>
        <button id="starBtn" class="star" type="button" data-send="toggleFavorite" aria-label="Toggle favourite"></button>
      </div>
    </div>

    <div class="meta-row">
      <div class="meta-left">
        <span class="diff-badge ${escapeHtml(diffClass)}">${escapeHtml(diffLabel)}</span>
        ${metaParts.length ? `<span class="meta-inline">${escapeHtml(metaParts.join(" \u00B7 "))}</span>` : ""}
      </div>
      <div class="timer-session-group">
        <button id="timerBadge" class="timer-btn" type="button" data-send="toggleTimer" title="Time spent on this problem. Click to pause or resume." hidden></button>
        <button id="sessionBtn" class="session-btn" type="button" data-send="sessionMenu" title="Timed practice session: N problems in M minutes">Session</button>
      </div>
    </div>

    ${tagRowHtml}

    ${primaryActionHtml}

    ${secondaryRowsHtml ? `<div class="links-section">${secondaryRowsHtml}</div>` : ""}
  </header>

  <div id="submission">${this.renderSubmissionHtml(this.lastSubmission)}</div>

  ${(theoryMode && (!Array.isArray(state.cases) || state.cases.length === 0)) ? "" : testCases.html}

  <section class="statement${theoryMode ? " theory-reading" : ""}">
    ${theoryMode ? "" : "<h3>Problem Statement</h3>"}
    ${d.statementHtml || `<p class="muted">Open the problem URL to view full statement.</p>`}
  </section>

  ${theoryMode ? `<footer class="theory-footer"><button id="theoryFooterCompleteBtn" class="btn-secondary" type="button" data-send="markSolved"></button></footer>` : `<section>
    <h3>Sample Testcases</h3>
    ${this.renderSamplesHtml(d.samples)}
  </section>`}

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
    function closeMenus() {
      const more = byId('moreMenu');
      const moreBtn = byId('moreMenuBtn');
      const sub = byId('submitMenu');
      const subBtn = byId('submitCaretBtn');
      if (more) more.hidden = true;
      if (moreBtn) moreBtn.setAttribute('aria-expanded', 'false');
      if (sub) sub.hidden = true;
      if (subBtn) subBtn.setAttribute('aria-expanded', 'false');
    }
    function toggleMenu(menuId, btnId) {
      const menu = byId(menuId);
      const btn = byId(btnId);
      if (!menu || !btn) return;
      const open = menu.hidden;
      closeMenus();
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    function paint() {
      const st = ['solved', 'attempted'].includes(view.status) ? view.status : 'unsolved';
      const solved = st === 'solved';
      const statusBtn = byId('statusToggleBtn');
      if (view.isTheory) {
        statusBtn.textContent = solved ? '\u2713 Completed' : st === 'attempted' ? '\u25D0 In Progress' : '\u25CB Unread';
        statusBtn.title = solved ? 'Click to mark as Unread' : 'Click to mark as Completed';
      } else {
        statusBtn.textContent = solved ? '\u2713 Solved' : st === 'attempted' ? '\u25D0 Attempted' : '\u25CB Unsolved';
        statusBtn.title = solved ? 'Click to mark as Unsolved' : 'Click to mark as Solved';
      }
      statusBtn.className = 'status-pill ' + st;
      statusBtn.dataset.send = solved ? 'markUnsolved' : 'markSolved';
      const footerBtn = byId('theoryFooterCompleteBtn');
      if (footerBtn) {
        footerBtn.textContent = solved ? 'Completed \u2713' : 'Mark as Completed';
        footerBtn.className = solved ? 'status-pill solved' : 'btn-secondary';
        footerBtn.dataset.send = solved ? 'markUnsolved' : 'markSolved';
      }
      byId('starBtn').textContent = view.favorite ? '★' : '☆';
      byId('starBtn').className = 'star' + (view.favorite ? ' on' : '');
      byId('starBtn').title = view.favorite ? 'Remove from favourites' : 'Add to favourites';
      byId('timerBadge').hidden = !view.timerEnabled;
      byId('timerBadge').textContent = (view.running ? '⏱ ' : '⏸ ') + clock(view.seconds);
      byId('timerBadge').className = 'timer-btn' + (view.running ? '' : ' paused');
    }
    document.addEventListener('click', (event) => {
      if (event.target.closest('#moreMenuBtn')) {
        toggleMenu('moreMenu', 'moreMenuBtn');
        return;
      }
      if (event.target.closest('#submitCaretBtn')) {
        toggleMenu('submitMenu', 'submitCaretBtn');
        return;
      }
      if (!event.target.closest('.overflow-wrap') && !event.target.closest('.split-submit')) {
        closeMenus();
      }
      const el = event.target.closest('[data-send], [data-site], [data-find], [data-url], [data-copy]');
      // The statement is the site's own HTML: nothing in it may act as one of our buttons.
      if (!el || el.closest('.statement')) return;
      closeMenus();
      const d = el.dataset;
      // Run what is on screen now: the test-case block sends its current (possibly just edited) cases.
      if (d.send === 'runSamples' && window.dsaTestCases) window.dsaTestCases.runAll();
      else if (d.send) vscode.postMessage({ type: d.send });
      else if (d.site) vscode.postMessage({ type: 'openOnSite', site: d.site });
      else if (d.find) vscode.postMessage({ type: 'findOnPlatform', platform: d.find });
      else if (d.url) vscode.postMessage({ type: 'openExternalUrl', url: d.url });
      else if (d.copy) vscode.postMessage({ type: 'copyLink', url: d.copy });
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeMenus();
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
