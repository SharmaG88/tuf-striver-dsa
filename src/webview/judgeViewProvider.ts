import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";
import { sheetCatalog } from "../data/sheetCatalog";
import { deleteJudgeMeta, loadJudgeMeta, saveJudgeMeta } from "../runner/judgeStore";
import { isSupportedFile } from "../runner/languages";
import {
  buildDefaultCases,
  convertArgsToRaw,
  getCasesMetaView,
  killAllRunning,
  runTufCases,
} from "../runner/testRunner";
import { globalState } from "../state/globalState";
import { JudgeCaseItem, JudgeProblemMeta, TestCaseRunResult, TufProblem, VerdictCode } from "../types";

export class JudgeViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = "tuf.judgeView";

  private view: vscode.WebviewView | undefined;
  private currentMeta: JudgeProblemMeta | null = null;
  private currentDetails: any = null;
  private currentProblem: TufProblem | null = null;
  private currentResults = new Map<number, TestCaseRunResult>();
  private runningCaseIds = new Set<number>();
  private compiling = false;
  private compileError: string | undefined;

  private onShowDescription?: (meta: JudgeProblemMeta) => Promise<void>;
  private onSubmitRequested?: (meta: JudgeProblemMeta) => Promise<void>;
  private onCreateLocalRequested?: () => Promise<void>;
  private onAllPassed?: (meta: JudgeProblemMeta) => Promise<void>;

  configureCallbacks(callbacks: {
    onShowDescription?: (meta: JudgeProblemMeta) => Promise<void>;
    onSubmitRequested?: (meta: JudgeProblemMeta) => Promise<void>;
    onCreateLocalRequested?: () => Promise<void>;
    onAllPassed?: (meta: JudgeProblemMeta) => Promise<void>;
  }): void {
    this.onShowDescription = callbacks.onShowDescription;
    this.onSubmitRequested = callbacks.onSubmitRequested;
    this.onCreateLocalRequested = callbacks.onCreateLocalRequested;
    this.onAllPassed = callbacks.onAllPassed;
  }

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [globalState.getExtensionUri()],
    };

    webviewView.webview.html = this.buildShellHtml(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(async (msg) => {
      if (!msg || typeof msg !== "object") return;
      switch (msg.command) {
        case "ready": {
          this.postState();
          break;
        }
        case "runAll": {
          await this.runAll();
          break;
        }
        case "runSingle": {
          await this.runSingle(Number(msg.id));
          break;
        }
        case "stop": {
          killAllRunning();
          this.runningCaseIds.clear();
          this.compiling = false;
          this.postState();
          break;
        }
        case "addCase": {
          if (!this.currentMeta) return;
          const nextId = Date.now() + Math.floor(Math.random() * 1000);
          const hasArgs = Boolean(this.currentMeta.argLabels && this.currentMeta.argLabels.length > 0);
          this.currentMeta.cases.push({
            id: nextId,
            mode: hasArgs ? "args" : "raw",
            args: hasArgs ? this.currentMeta.argLabels!.map(() => "") : [],
            raw: "",
            expected: "",
            custom: true,
          });
          this.persistCurrentMeta();
          this.postState();
          break;
        }
        case "deleteCase": {
          if (!this.currentMeta) return;
          const id = Number(msg.id);
          this.currentMeta.cases = this.currentMeta.cases.filter((c) => c.id !== id);
          this.currentResults.delete(id);
          this.persistCurrentMeta();
          this.postState();
          break;
        }
        case "updateCase": {
          if (!this.currentMeta) return;
          const id = Number(msg.id);
          const tc = this.currentMeta.cases.find((c) => c.id === id);
          if (tc) {
            if (Array.isArray(msg.args)) tc.args = msg.args.map(String);
            if (typeof msg.raw === "string") tc.raw = msg.raw;
            if (typeof msg.expected === "string") tc.expected = msg.expected;
            if (msg.mode === "raw" || msg.mode === "args") tc.mode = msg.mode;
            this.persistCurrentMeta();
          }
          break;
        }
        case "toRaw": {
          if (!this.currentMeta) return;
          const id = Number(msg.id);
          const tc = this.currentMeta.cases.find((c) => c.id === id);
          if (tc) {
            tc.raw = convertArgsToRaw(this.currentDetails, tc.args || []);
            tc.mode = "raw";
            this.persistCurrentMeta();
            this.postState();
          }
          break;
        }
        case "resetCases": {
          if (!this.currentMeta) return;
          this.currentMeta.cases = buildDefaultCases(this.currentDetails);
          this.currentResults.clear();
          this.compileError = undefined;
          this.persistCurrentMeta();
          this.postState();
          break;
        }
        case "clearCases": {
          if (!this.currentMeta) return;
          deleteJudgeMeta(this.currentMeta.srcPath);
          if (!this.currentMeta.local) {
            await globalState.saveCases(this.currentMeta.problemId, null);
          }
          this.currentMeta = null;
          this.currentResults.clear();
          this.compileError = undefined;
          this.postState();
          break;
        }
        case "showDescription": {
          if (this.currentMeta && this.onShowDescription) {
            await this.onShowDescription(this.currentMeta);
          }
          break;
        }
        case "submit": {
          if (this.currentMeta && this.onSubmitRequested) {
            await this.onSubmitRequested(this.currentMeta);
          }
          break;
        }
        case "createLocal": {
          if (this.onCreateLocalRequested) {
            await this.onCreateLocalRequested();
          }
          break;
        }
        case "openUrl": {
          if (typeof msg.url === "string" && msg.url.startsWith("http")) {
            vscode.env.openExternal(vscode.Uri.parse(msg.url));
          }
          break;
        }
      }
    });

    this.postState();
  }

  async focus(preserveFocus = true): Promise<void> {
    if (!this.view) {
      await vscode.commands.executeCommand("tuf.judgeView.focus");
    } else {
      this.view.show?.(preserveFocus);
    }
  }

  setProblemContext(
    problem: TufProblem | null,
    details: any,
    srcPath: string,
    focusJudge = false
  ): JudgeProblemMeta | null {
    this.currentProblem = problem;
    this.currentDetails = details;
    this.currentResults.clear();
    this.runningCaseIds.clear();
    this.compiling = false;
    this.compileError = undefined;

    if (!srcPath) {
      this.currentMeta = null;
      this.postState();
      return null;
    }

    const viewMeta = getCasesMetaView(details);
    let cases = loadJudgeMeta(srcPath)?.cases;
    if (!cases || cases.length === 0) {
      cases = buildDefaultCases(details);
    }

    const meta: JudgeProblemMeta = {
      problemId: problem?.id || path.parse(srcPath).name,
      title: problem?.title || path.basename(srcPath),
      sheetType: problem?.sheetType,
      platform: details?.platform || "local",
      url: problem?.leetcodeUrl || problem?.gfgUrl || problem?.tufUrl || problem?.url || srcPath,
      srcPath,
      timeLimit: Math.max(250, Number(vscode.workspace.getConfiguration("tuf").get("general.timeOut", 3000)) || 3000),
      argLabels: viewMeta.argLabels,
      argHint: viewMeta.argHint,
      rawHint: viewMeta.rawHint,
      cases,
      local: !problem,
    };

    this.currentMeta = meta;
    saveJudgeMeta(srcPath, meta);
    if (focusJudge) void this.focus(true);
    this.postState();
    return meta;
  }

  getCurrentMeta(): JudgeProblemMeta | null {
    return this.currentMeta;
  }

  getCurrentProblem(): TufProblem | null {
    return this.currentProblem;
  }

  getCurrentDetails(): any {
    return this.currentDetails;
  }

  async syncFromActiveEditor(editor = vscode.window.activeTextEditor): Promise<JudgeProblemMeta | null> {
    if (!editor || editor.document.uri.scheme !== "file") {
      return this.currentMeta;
    }
    const srcPath = editor.document.uri.fsPath;
    if (!isSupportedFile(srcPath)) {
      this.currentMeta = null;
      this.currentProblem = null;
      this.currentDetails = null;
      this.currentResults.clear();
      this.compileError = undefined;
      this.postState();
      return null;
    }

    const mappedId = globalState.getFileProblemId(srcPath);
    const problem =
      (mappedId ? sheetCatalog.findProblemById(mappedId) : null) ||
      sheetCatalog.findProblemByFilePath(srcPath);

    if (problem) {
      const cached = globalState.getProblem(problem.id);
      return this.setProblemContext(problem, cached, srcPath, false);
    }

    const existing = loadJudgeMeta(srcPath);
    if (existing) {
      this.currentMeta = existing;
      this.currentProblem = null;
      this.currentDetails = null;
      this.currentResults.clear();
      this.compileError = undefined;
      this.postState();
      return existing;
    }

    this.currentMeta = null;
    this.currentProblem = null;
    this.currentDetails = null;
    this.currentResults.clear();
    this.compileError = undefined;
    this.postState();
    return null;
  }

  async ensureLocalMetaForEditor(editor = vscode.window.activeTextEditor): Promise<JudgeProblemMeta | null> {
    if (!editor || editor.document.uri.scheme !== "file") {
      vscode.window.showInformationMessage("Open a solution file first.");
      return null;
    }
    const srcPath = editor.document.uri.fsPath;
    if (!isSupportedFile(srcPath)) {
      vscode.window.showErrorMessage(`Unsupported file extension: ${path.basename(srcPath)}`);
      return null;
    }

    const synced = await this.syncFromActiveEditor(editor);
    if (synced) return synced;

    const meta: JudgeProblemMeta = {
      problemId: path.parse(srcPath).name,
      title: `Local: ${path.basename(srcPath)}`,
      platform: "local",
      url: srcPath,
      srcPath,
      timeLimit: Math.max(250, Number(vscode.workspace.getConfiguration("tuf").get("general.timeOut", 3000)) || 3000),
      argLabels: null,
      rawHint: "Standard input (stdin)",
      cases: [{ id: Date.now(), mode: "raw", args: [], raw: "", expected: "", custom: true }],
      local: true,
    };
    this.currentMeta = meta;
    saveJudgeMeta(srcPath, meta);
    await this.focus(true);
    this.postState();
    return meta;
  }

  async runAll(metaOverride?: JudgeProblemMeta): Promise<void> {
    const meta = metaOverride || this.currentMeta || (await this.ensureLocalMetaForEditor());
    if (!meta) return;
    if (!fs.existsSync(meta.srcPath)) {
      vscode.window.showErrorMessage(`Source file not found: ${meta.srcPath}`);
      return;
    }
    if (meta.cases.length === 0) {
      meta.cases = buildDefaultCases(this.currentDetails);
      this.persistCurrentMeta();
    }

    const doc = await vscode.workspace.openTextDocument(meta.srcPath);
    if (doc.isDirty) await doc.save();

    this.currentMeta = meta;
    this.compileError = undefined;
    this.currentResults.clear();
    this.compiling = true;
    this.runningCaseIds = new Set(meta.cases.map((c) => c.id));
    await this.focus(true);
    this.postState();

    const runRes = await runTufCases(meta.srcPath, meta.cases, this.currentDetails, {
      timeoutMs: meta.timeLimit,
    });

    this.compiling = false;
    this.runningCaseIds.clear();

    if (!runRes.compiled) {
      this.compileError = runRes.compileError || "Compilation failed";
      this.postState();
      return;
    }

    for (const r of runRes.results) {
      this.currentResults.set(r.id, r);
    }
    this.postState();

    const checked = runRes.results.filter((r) => String(r.expected || "").trim() !== "");
    const allPassed = checked.length > 0 && runRes.results.every((r) => r.pass && !r.skipped);
    if (allPassed && this.onAllPassed) {
      await this.onAllPassed(meta);
    }
  }

  async runSingle(caseId: number): Promise<void> {
    const meta = this.currentMeta;
    if (!meta) return;
    const tc = meta.cases.find((c) => c.id === caseId);
    if (!tc) return;

    const doc = await vscode.workspace.openTextDocument(meta.srcPath);
    if (doc.isDirty) await doc.save();

    this.compileError = undefined;
    this.compiling = true;
    this.runningCaseIds.add(tc.id);
    this.postState();

    const runRes = await runTufCases(meta.srcPath, [tc], this.currentDetails, {
      timeoutMs: meta.timeLimit,
    });

    this.compiling = false;
    this.runningCaseIds.delete(tc.id);

    if (!runRes.compiled) {
      this.compileError = runRes.compileError || "Compilation failed";
    } else if (runRes.results[0]) {
      this.currentResults.set(tc.id, runRes.results[0]);
    }
    this.postState();
  }

  private persistCurrentMeta(): void {
    if (!this.currentMeta) return;
    saveJudgeMeta(this.currentMeta.srcPath, this.currentMeta);
    if (!this.currentMeta.local) {
      void globalState.saveCases(this.currentMeta.problemId, this.currentMeta.cases);
    }
  }

  private computeSummary(): { verdict: VerdictCode | ""; text: string } {
    if (this.compileError) return { verdict: "CE", text: "Compilation Error (CE)" };
    if (!this.currentMeta || this.currentMeta.cases.length === 0) return { verdict: "", text: "" };

    const results = this.currentMeta.cases
      .map((c) => this.currentResults.get(c.id))
      .filter((r): r is TestCaseRunResult => Boolean(r));
    if (results.length === 0) return { verdict: "", text: "" };

    const passed = results.filter((r) => r.pass).length;
    const total = this.currentMeta.cases.length;
    const maxTime = Math.max(...results.map((r) => r.time || 0));

    if (results.some((r) => r.verdict === "TLE")) return { verdict: "TLE", text: `TLE • ${passed}/${total} Passed • max ${maxTime}ms` };
    if (results.some((r) => r.verdict === "RE")) return { verdict: "RE", text: `RE • ${passed}/${total} Passed • max ${maxTime}ms` };
    if (results.some((r) => r.verdict === "WA")) return { verdict: "WA", text: `WA • ${passed}/${total} Passed • max ${maxTime}ms` };
    if (passed === total && results.length === total) return { verdict: "AC", text: `AC • ${passed}/${total} Passed • max ${maxTime}ms` };
    return { verdict: "", text: `${passed}/${total} Passed` };
  }

  private postState(): void {
    if (!this.view) return;
    this.view.webview.postMessage({
      command: "state",
      state: {
        meta: this.currentMeta,
        results: Object.fromEntries(this.currentResults.entries()),
        runningIds: Array.from(this.runningCaseIds),
        compiling: this.compiling,
        compileError: this.compileError,
        summary: this.computeSummary(),
      },
    });
  }

  private buildShellHtml(webview: vscode.Webview): string {
    const cssUri = webview.asWebviewUri(
      vscode.Uri.joinPath(globalState.getExtensionUri(), "public", "styles", "judge.css")
    );
    const codiconUri = webview.asWebviewUri(
      vscode.Uri.joinPath(globalState.getExtensionUri(), "public", "styles", "codicon.css")
    );

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; font-src ${webview.cspSource}; script-src 'unsafe-inline';" />
  <link rel="stylesheet" href="${cssUri}" />
  <link rel="stylesheet" href="${codiconUri}" />
</head>
<body>
  <div id="root"></div>
  <script>
    const vscode = acquireVsCodeApi();
    let appState = null;
    const expandedOverrides = new Map();

    function escapeHtml(s) {
      return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function showToast(msg) {
      const existing = document.getElementById('tuf-toast');
      if (existing) existing.remove();
      const el = document.createElement('div');
      el.id = 'tuf-toast';
      el.className = 'toast';
      el.textContent = msg;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 1400);
    }

    function isMinimized(id, res, isRun) {
      if (expandedOverrides.has(id)) return expandedOverrides.get(id);
      if (isRun) return true;
      if (res && res.pass) return true;
      return false;
    }

    function render() {
      const root = document.getElementById('root');
      if (!appState || !appState.meta) {
        root.innerHTML = \`
          <div class="fallback">
            <h3>TUF Striver Judge</h3>
            <p>Select a problem from TUF Striver Explorer or open a solution file (.cpp, .c, .py, .java, .js, .rs, .go, .rb, .cs).</p>
            <div class="row" style="justify-content:center;">
              <button class="btn btn-accent" onclick="vscode.postMessage({command:'createLocal'})">
                <i class="codicon codicon-add"></i> Attach Judge to Active File
              </button>
            </div>
          </div>
        \`;
        return;
      }

      const { meta, results, runningIds, compiling, compileError, summary } = appState;
      const runningSet = new Set(runningIds || []);
      const argLabels = meta.argLabels || [];

      const cardsHtml = (meta.cases || []).map((tc, idx) => {
        const res = results[tc.id];
        const isRun = runningSet.has(tc.id);
        const min = isMinimized(tc.id, res, isRun);
        const verdictClass = isRun ? 'running' : (res ? 'verdict-' + res.verdict : '');
        const pillHtml = isRun
          ? '<span class="verdict-pill RUNNING">Running</span>'
          : res
          ? \`<span class="verdict-pill \${res.verdict}">\${res.verdict}</span><span class="exec-time">\${res.timeOut ? 'TLE' : (res.time ?? 0) + 'ms'}</span>\`
          : '';

        const inputHtml = tc.mode === 'args' && argLabels.length > 0
          ? \`
            <div class="io-block">
              <div class="io-label-row">
                <span>Arguments</span>
                <div class="io-mini-actions">
                  <span class="mini-chip" onclick="toRaw(\${tc.id})">To Raw</span>
                </div>
              </div>
              \${argLabels.map((lbl, aIdx) => \`
                <div class="arg-row">
                  <span class="arg-name">\${escapeHtml(lbl)}</span>
                  <input id="arg-\${tc.id}-\${aIdx}" class="arg-input" value="\${escapeHtml((tc.args || [])[aIdx] || '')}" oninput="updateArgs(\${tc.id}, \${argLabels.length})" />
                </div>
              \`).join('')}
            </div>
          \`
          : \`
            <div class="io-block">
              <div class="io-label-row">
                <span>Input (stdin)</span>
                <div class="io-mini-actions">
                  <span class="mini-chip" onclick="copyText('raw-\${tc.id}')">Copy</span>
                </div>
              </div>
              <textarea id="raw-\${tc.id}" class="io-textarea" oninput="updateRaw(\${tc.id})">\${escapeHtml(tc.raw)}</textarea>
            </div>
          \`;

        return \`
          <div class="case \${verdictClass} \${min ? 'minimized' : ''}" data-id="\${tc.id}">
            <div class="case-header">
              <div class="case-toggle" onclick="toggleCase(\${tc.id})">
                <i class="codicon codicon-\${min ? 'chevron-down' : 'chevron-up'}"></i>
                <span class="case-num">TC \${idx + 1}</span>
                \${pillHtml}
              </div>
              <div class="case-actions">
                <button class="btn btn-green btn-sm" title="Run Single" onclick="runSingle(\${tc.id})" \${isRun ? 'disabled' : ''}>
                  <i class="codicon codicon-play"></i>
                </button>
                <button class="btn btn-red btn-sm" title="Delete" onclick="deleteCase(\${tc.id})">
                  <i class="codicon codicon-trash"></i>
                </button>
              </div>
            </div>
            <div class="case-body">
              \${inputHtml}
              <div class="io-block">
                <div class="io-label-row">
                  <span>Expected Output</span>
                  <div class="io-mini-actions">
                    <span class="mini-chip" onclick="copyText('exp-\${tc.id}')">Copy</span>
                  </div>
                </div>
                <textarea id="exp-\${tc.id}" class="io-textarea" oninput="updateExpected(\${tc.id})">\${escapeHtml(tc.expected)}</textarea>
              </div>
              \${res ? \`
                <div class="io-block">
                  <div class="io-label-row">
                    <span>Actual Output</span>
                    <div class="io-mini-actions">
                      <span class="mini-chip" onclick="setAsExpected(\${tc.id})">Set Expected</span>
                      <span class="mini-chip" onclick="copyText('act-\${tc.id}')">Copy</span>
                    </div>
                  </div>
                  <textarea id="act-\${tc.id}" class="io-textarea" readonly>\${escapeHtml(res.stdout)}</textarea>
                </div>
                \${res.stderr ? \`
                  <div class="io-block">
                    <div class="io-label-row"><span>Notes / Stderr</span></div>
                    <textarea class="io-textarea" readonly>\${escapeHtml(res.stderr)}</textarea>
                  </div>
                \` : ''}
              \` : ''}
            </div>
          </div>
        \`;
      }).join('');

      root.innerHTML = \`
        <div class="meta">
          <div class="meta-top">
            <h2 class="problem-title" title="\${escapeHtml(meta.title)}">
              \${meta.url && meta.url.startsWith('http')
                ? \`<a href="#" onclick="vscode.postMessage({command:'openUrl',url:'\${escapeHtml(meta.url)}'})">\${escapeHtml(meta.title)}</a>\`
                : escapeHtml(meta.title)}
            </h2>
            \${compiling ? '<span class="loader" title="Compiling..."></span>' : ''}
          </div>
          <div class="meta-sub">
            <span>\${escapeHtml(meta.platform || 'local')}</span>
            <span>&bull;</span>
            <span>\${meta.cases.length} case(s)</span>
            \${!meta.local ? \`<button class="btn btn-sm" onclick="vscode.postMessage({command:'resetCases'})" title="Reset to statement examples">Reset Samples</button>\` : ''}
          </div>
          \${summary && summary.text ? \`
            <div class="summary-banner \${summary.verdict}">
              <span>\${escapeHtml(summary.text)}</span>
            </div>
          \` : ''}
        </div>

        \${compileError ? \`
          <div class="compile-error-box">
            <div class="compile-error-title">Compilation Error (CE)</div>
            <pre class="compile-error-pre">\${escapeHtml(compileError)}</pre>
          </div>
        \` : ''}

        <div class="results">\${cardsHtml}</div>

        <div class="actions">
          <div class="row">
            <button class="btn btn-blue" onclick="vscode.postMessage({command:'runAll'})" title="Run All (Ctrl+Alt+B)">
              <i class="codicon codicon-run-all"></i> Run All
            </button>
            <button class="btn btn-green" onclick="vscode.postMessage({command:'addCase'})" title="Add Custom Testcase">
              <i class="codicon codicon-add"></i> New
            </button>
            \${!meta.local ? \`
              <button class="btn btn-accent right" onclick="vscode.postMessage({command:'submit'})" title="Smart Submit (Ctrl+Alt+S)">
                <i class="codicon codicon-cloud-upload"></i> Submit
              </button>
            \` : ''}
          </div>
          <div class="row">
            <button class="btn btn-orange" onclick="vscode.postMessage({command:'stop'})">
              <i class="codicon codicon-debug-stop"></i> Stop
            </button>
            \${!meta.local ? \`
              <button class="btn" onclick="vscode.postMessage({command:'showDescription'})">
                <i class="codicon codicon-book"></i> Statement
              </button>
            \` : ''}
            <button class="btn btn-red right" onclick="vscode.postMessage({command:'clearCases'})">
              <i class="codicon codicon-trash"></i> Clear
            </button>
          </div>
        </div>
      \`;
    }

    function toggleCase(id) {
      const res = appState?.results?.[id];
      const isRun = (appState?.runningIds || []).includes(id);
      expandedOverrides.set(id, !isMinimized(id, res, isRun));
      render();
    }
    function runSingle(id) {
      expandedOverrides.delete(id);
      vscode.postMessage({ command: 'runSingle', id });
    }
    function deleteCase(id) {
      vscode.postMessage({ command: 'deleteCase', id });
    }
    function toRaw(id) {
      vscode.postMessage({ command: 'toRaw', id });
    }
    function updateArgs(id, count) {
      const args = [];
      for (let i = 0; i < count; i++) {
        args.push(document.getElementById('arg-' + id + '-' + i)?.value ?? '');
      }
      const tc = appState?.meta?.cases?.find(c => c.id === id);
      if (tc) tc.args = args;
      vscode.postMessage({ command: 'updateCase', id, args, mode: 'args' });
    }
    function updateRaw(id) {
      const raw = document.getElementById('raw-' + id)?.value ?? '';
      const tc = appState?.meta?.cases?.find(c => c.id === id);
      if (tc) tc.raw = raw;
      vscode.postMessage({ command: 'updateCase', id, raw, mode: 'raw' });
    }
    function updateExpected(id) {
      const expected = document.getElementById('exp-' + id)?.value ?? '';
      const tc = appState?.meta?.cases?.find(c => c.id === id);
      if (tc) tc.expected = expected;
      vscode.postMessage({ command: 'updateCase', id, expected });
    }
    function setAsExpected(id) {
      const act = document.getElementById('act-' + id)?.value ?? '';
      const expEl = document.getElementById('exp-' + id);
      if (expEl) {
        expEl.value = act;
        updateExpected(id);
        showToast('Updated Expected Output');
      }
    }
    function copyText(elId) {
      const el = document.getElementById(elId);
      if (!el) return;
      navigator.clipboard?.writeText(el.value || '');
      showToast('Copied to clipboard');
    }

    window.addEventListener('message', (event) => {
      if (event.data?.command === 'state') {
        appState = event.data.state;
        render();
      }
    });

    vscode.postMessage({ command: 'ready' });
  </script>
</body>
</html>`;
  }
}

export const judgeViewProvider = new JudgeViewProvider();
