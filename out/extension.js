"use strict";

const fs = require("node:fs/promises");
const https = require("node:https");
const path = require("node:path");
const vscode = require("vscode");
const { CacheStore, ProgressStore } = require("./stores");
const {
  fetchProblemDetails,
  searchLeetCodeCandidates,
  searchGfgCandidates,
  searchCodeforcesCandidates,
  parseUrlInfo
} = require("./problemFetcher");
const {
  signInToLeetCode,
  signOutFromLeetCode,
  submitSolutionToLeetCode
} = require("./leetcodeSubmit");
const {
  ensureSolutionFile,
  extractSubmissionCode,
  detectLanguageFromPath,
  buildSolutionPath,
  isWholeProgram,
  LANGUAGE_EXT
} = require("./solutionFiles");
const { runSamples, normalizeOutput } = require("./codeRunner");
const { ProblemTreeProvider, primaryView } = require("./problemTreeProvider");
const { ProblemPanel } = require("./problemPanel");
const { argsToStdin } = require("./gfg/gfgApi");
const { GFG_CASE_HINTS, gfgDefaultCases, gfgSanitizeCases, gfgCaseToSample } = require("./gfg/gfgCases");
const { hasCode } = require("./gfg/gfgDriver");
const { lcFormat, lcCasesView, lcSanitizeCases, lcDefaultCases, lcArgsToRaw, lcCaseToSample } = require("./leetcode/lcCases");
const { runLeetCodeSamples } = require("./leetcode/lcRunner");
const { createPracticeTracker } = require("./practice/practiceTracker");
const browserHelper = require("./practice/browserHelper");

const LABEL = "TUF";
const CASES_KEY = "tufStriver.cases";
const MAX_CASES = 30;
const CODE_FILE = /\.(cpp|cc|cxx|java|py|js|c)$/i;
const CASE_HINTS = {
  rawLabel: "Input (stdin)",
  rawPlaceholder: "What your program reads from standard input",
  raw: "Sent to your program exactly as typed, so main() has to read it in this format."
};
const SITE_NAMES = {
  leetcode: "LeetCode",
  gfg: "GeeksforGeeks",
  codeforces: "Codeforces",
  takeuforward: "takeUforward",
  cses: "CSES"
};

function getWorkspaceRoot() {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    return null;
  }
  return folders[0].uri.fsPath;
}

function getConfig() {
  const cfg = vscode.workspace.getConfiguration("tufStriver");
  return {
    defaultLanguage: cfg.get("defaultLanguage", "cpp"),
    workspaceStorageFolder: cfg.get("workspaceStorageFolder", "Striver"),
    compilerPaths: cfg.get("compilerPaths", {}),
    autoMarkSolved: cfg.get("autoMarkSolved", true)
  };
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/** GfG details know the function's arguments and the judge's input; the version says in which format. */
function gfgVersion(details) {
  return (details && details.platform === "gfg" && details.detailVersion) || undefined;
}

/** Labels and hints of the test-case block. */
function casesView(details) {
  if (lcFormat(details)) return lcCasesView(details);
  if (!gfgVersion(details)) return { labels: null, hints: CASE_HINTS };
  return { labels: details.inputFormat ? details.inputFormat.labels : null, hints: GFG_CASE_HINTS };
}

/** The statement's samples as editable cases, or one blank case when there are none. */
function defaultCases(details) {
  if (gfgVersion(details)) return gfgDefaultCases(details);
  if (lcFormat(details)) return lcDefaultCases(details);
  const samples = Array.isArray(details && details.samples) ? details.samples : [];
  if (!samples.length) {
    return [{ mode: "raw", args: [], raw: "", expected: "", custom: true }];
  }
  return samples.map((s) => ({
    mode: "raw",
    args: [],
    raw: String((s && s.input) || ""),
    expected: String((s && s.output) || ""),
    custom: false
  }));
}

function sanitizeCases(details, rawCases) {
  if (!Array.isArray(rawCases)) return [];
  if (gfgVersion(details)) return gfgSanitizeCases(details, rawCases.slice(0, MAX_CASES));
  if (lcFormat(details)) return lcSanitizeCases(details, rawCases.slice(0, MAX_CASES));
  return rawCases.slice(0, MAX_CASES).map((c) => ({
    mode: "raw",
    args: [],
    raw: String((c && c.raw) || ""),
    expected: String((c && c.expected) || ""),
    custom: Boolean(c && c.custom)
  }));
}

/** A case as the runner's sample. */
function caseToSample(details, testCase) {
  if (gfgVersion(details)) return gfgCaseToSample(details, testCase);
  if (lcFormat(details)) return lcCaseToSample(testCase);
  return { input: testCase.raw, output: testCase.expected };
}

/** codeRunner's report in the shape the test-case block shows. */
function toPanelReport(report) {
  return {
    compileError: report.compiled ? "" : report.compileError || "Compilation failed",
    results: (report.results || []).map((r) => ({
      passed: r.passed,
      ...(r.skipped ? { skipped: true } : {}),
      timedOut: r.timedOut,
      hasExpected: normalizeOutput(r.expected) !== "",
      actualOutput: r.actual,
      expectedOutput: r.expected,
      errorOutput:
        r.exitCode !== 0 && !r.timedOut
          ? `Runtime error (exit code ${r.exitCode})${r.stderr ? `\n${r.stderr}` : ""}`
          : r.stderr,
      durationMs: r.durationMs
    }))
  };
}

function activate(context) {
  const storageDir = context.globalStorageUri.fsPath;
  const cacheStore = new CacheStore(storageDir);
  const progressStore = new ProgressStore(storageDir);
  const treeProvider = new ProblemTreeProvider(context.extensionPath, progressStore);

  let activeProblem = null;
  const problemByFile = new Map();
  const fileByProblem = new Map();

  // 47 and 46: right after this extension's own status bar item (50).
  const tracker = createPracticeTracker(context, {
    configSection: "tufStriver",
    commandPrefix: "tufStriver",
    label: LABEL,
    priority: 46
  });

  const panel = new ProblemPanel({
    onRunSamples: async (problem) => {
      await handleRunSample(problem);
    },
    onOpenInBrowser: async (problem) => {
      await handleOpenInBrowser(problem);
    },
    onMarkStatus: async (problem, status) => {
      await setProblemStatus(problem, status);
    },
    onRefreshStatement: async (problem) => {
      await handleOpenProblem(problem, true);
    },
    onOpenExternalUrl: async (rawUrl) => {
      if (rawUrl) {
        await vscode.env.openExternal(vscode.Uri.parse(rawUrl));
      }
    },
    onSubmitLeetCode: async (problem) => {
      await handleSubmitToLeetCode(problem);
    },
    onSubmitTuf: async (problem) => {
      await handleSubmitToTuf(problem);
    },
    onSubmitGfg: async (problem) => {
      await handleSubmitToGfg(problem);
    },
    onSubmitCodeforces: async (problem) => {
      await handleSubmitToCodeforces(problem);
    },
    onMatchLeetCode: async (problem) => {
      await handleMatchPlatform(problem);
    },
    onFindOnPlatform: async (problem, platform) => {
      await handleMatchPlatform(problem, platform);
    },
    onOpenOnSite: async (problem, site) => {
      const url = { leetcode: problem.leetcodeUrl, gfg: problem.gfgUrl, takeuforward: problem.tufUrl }[site];
      if (url) await openWithCode(problem, url);
    },
    onToggleFavorite: async (problem) => {
      await handleToggleFavorite(problem);
    },
    onToggleTimer: (problem) => {
      // The panel can show another problem than the one being timed: the first click switches to it.
      if (tracker.active && tracker.active.id === problem.id) {
        tracker.togglePause();
      } else {
        tracker.setActiveProblem({ id: problem.id, title: problem.title });
      }
    },
    onSessionMenu: async () => {
      await vscode.commands.executeCommand("tufStriver.sessionMenu");
    },
    onSaveCases: async (problem, details, cases) => {
      await saveCases(problem, details, cases);
    },
    onRunCases: async (problem, details, cases, indices) => {
      await saveCases(problem, details, cases);
      await handleRunSample(problem, indices);
    },
    onResetCases: async (problem, details) => {
      await saveCases(problem, details, null);
      panel.post(problem.id, {
        type: "cases:set",
        cases: defaultCases(details),
        ...casesView(details)
      });
    },
    onCasesToRaw: (problem, details, index, args) => {
      const values = Array.isArray(args) ? args.map((v) => String(v ?? "")) : [];
      const raw = lcFormat(details) ? lcArgsToRaw(values) : argsToStdin(values, details && details.inputFormat);
      panel.post(problem.id, { type: "cases:rawValue", index, raw });
    }
  });

  // ---- test cases, stored per problem --------------------------------------

  /**
   * Saved cases are a plain array, or { v, cases, other? } once a GfG statement was
   * shown: `cases` belong to the GfG statement (v is the detail version they were
   * edited against), `other` to any other statement of the same problem (a linked
   * LeetCode problem, the offline placeholder). Each statement only reads and
   * writes its own list, so switching between them loses nothing.
   */
  function readSavedCases(problem) {
    const saved = (context.globalState.get(CASES_KEY) || {})[problem.id];
    if (Array.isArray(saved)) return { plain: saved, isObject: false };
    if (saved && typeof saved === "object") {
      return {
        v: saved.v,
        gfg: Array.isArray(saved.cases) ? saved.cases : undefined,
        plain: Array.isArray(saved.other) ? saved.other : undefined,
        isObject: true
      };
    }
    return { isObject: false };
  }

  function getCases(problem, details) {
    const saved = readSavedCases(problem);
    const version = gfgVersion(details);
    if (!version) {
      const cases = sanitizeCases(details, saved.plain);
      return cases.length ? cases : defaultCases(details);
    }
    // A plain array here was stored before GfG statements had arguments.
    const cases = sanitizeCases(details, saved.gfg || saved.plain);
    if (!cases.length) return defaultCases(details);
    if (saved.gfg && saved.v === version) return cases;
    // Another version: the examples are the fresh ones again, the cases the user added are kept.
    return [...defaultCases(details), ...cases.filter((c) => c.custom)].slice(0, MAX_CASES);
  }

  async function saveCases(problem, details, cases) {
    const all = { ...(context.globalState.get(CASES_KEY) || {}) };
    const saved = readSavedCases(problem);
    const clean = sanitizeCases(details, cases);
    const v = gfgVersion(details);
    // Untouched examples are not stored, so a refreshed statement can still update them.
    const edited = clean.length && JSON.stringify(clean) !== JSON.stringify(defaultCases(details)) ? clean : null;
    let entry;
    if (v) {
      const other = saved.isObject ? saved.plain : undefined;
      if (edited || other) entry = { v, cases: edited || [], ...(other ? { other } : {}) };
    } else if (saved.gfg && saved.gfg.length) {
      entry = { v: saved.v, cases: saved.gfg, ...(edited ? { other: edited } : {}) };
    } else if (edited) {
      entry = edited;
    }
    if (entry) all[problem.id] = entry;
    else delete all[problem.id];
    await context.globalState.update(CASES_KEY, all);
  }

  // ---- problem panel -------------------------------------------------------

  async function showPanel(problem, details) {
    const status = await progressStore.getStatus(problem.id);
    const favorite = await progressStore.isFavorite(problem.id);
    panel.show(problem, details, {
      status,
      favorite,
      seconds: tracker.getSeconds(problem.id),
      running: tracker.isRunning() && tracker.active.id === problem.id,
      timerEnabled: tracker.timerEnabled,
      cases: getCases(problem, details),
      ...casesView(details)
    });
  }

  function postTimerToPanel(snapshot) {
    const shown = panel.currentProblem;
    if (!shown) return;
    const isActive = snapshot.activeId === shown.id;
    panel.updateTimer({
      seconds: isActive ? snapshot.seconds : tracker.getSeconds(shown.id),
      running: isActive && snapshot.running,
      timerEnabled: snapshot.timerEnabled
    });
  }

  // A cross link must not change which site a problem's statement comes from.
  function fetchDetails(problem, forceRefresh = false) {
    return fetchProblemDetails(primaryView(problem), cacheStore, forceRefresh);
  }

  /** Stores a status and tells the tree, status bar, panel and running session about it. */
  async function applyStatus(problem, status) {
    await progressStore.setStatus(problem.id, status);
    if (status === "solved") {
      tracker.markSolved(problem.id, problem.title);
    } else if (status === "unsolved") {
      tracker.markUnsolved(problem.id);
    }
    await treeProvider.reloadStatuses();
    treeProvider.refresh();
    await updateStatusBar();
    if (activeProblem && activeProblem.id === problem.id) {
      await vscode.commands.executeCommand("setContext", "tufStriver.activeSolved", status === "solved");
    }
    panel.updateStatus(problem.id, status);
  }

  // ---- which file holds a problem's solution -------------------------------

  function activeFileEditor() {
    const editor = vscode.window.activeTextEditor;
    return editor && editor.document.uri.scheme === "file" ? editor : null;
  }

  function fileKey(filePath) {
    return path.resolve(filePath).toLowerCase();
  }

  function problemForFile(filePath) {
    return problemByFile.get(fileKey(filePath)) || treeProvider.findProblemByFilePath(filePath);
  }

  function rememberFile(problem, filePath) {
    problemByFile.set(fileKey(filePath), problem);
    fileByProblem.set(problem.id, filePath);
  }

  function openDocumentFor(filePath) {
    const editor = activeFileEditor();
    if (editor && fileKey(editor.document.uri.fsPath) === fileKey(filePath)) {
      return editor.document;
    }
    return (vscode.workspace.textDocuments || []).find(
      (doc) => doc.uri.scheme === "file" && fileKey(doc.uri.fsPath) === fileKey(filePath)
    );
  }

  /**
   * The file to run or send for a problem. The active editor wins when it holds
   * this problem (or is an unrelated code file while this problem is active);
   * otherwise - e.g. when a panel button has the focus - the file opened last,
   * then one that already exists on disk. Another problem's code is never used.
   */
  async function resolveSolutionFile(problem) {
    const editor = activeFileEditor();
    const activePath = editor ? editor.document.uri.fsPath : null;
    if (!problem) return activePath;
    if (activePath && CODE_FILE.test(activePath)) {
      const owner = problemForFile(activePath);
      if (owner ? owner.id === problem.id : activeProblem && activeProblem.id === problem.id) {
        return activePath;
      }
    }
    const remembered = fileByProblem.get(problem.id);
    if (remembered && (await fileExists(remembered))) return remembered;
    const root = getWorkspaceRoot();
    if (!root) return null;
    const cfg = getConfig();
    const languages = [cfg.defaultLanguage, ...Object.keys(LANGUAGE_EXT).filter((l) => l !== cfg.defaultLanguage)];
    for (const language of languages) {
      const candidate = buildSolutionPath(root, cfg.workspaceStorageFolder, problem, language);
      if (await fileExists(candidate)) return candidate;
    }
    return null;
  }

  // ---- opening a site with the code ----------------------------------------

  /** Whether the site expects the whole file for this problem: GfG's starter code has its own main. */
  async function siteWantsWholeFile(problem, url, language) {
    const { platform, slug } = parseUrlInfo(url);
    if (platform !== "gfg") return false;
    const details = panel.isShowing(problem.id) ? panel.currentDetails : await cacheStore.getProblem(problem.id);
    return Boolean(details && details.slug === slug) && isWholeProgram(details, language);
  }

  /** Copies the solution and opens `url`; the browser helper pastes it when it is set up. */
  async function openWithCode(problem, url, { save = false, wholeFile = false, filePath: preferredFilePath = null } = {}) {
    const filePath = preferredFilePath || (problem ? await resolveSolutionFile(problem) : null);
    let code = null;
    let language;
    if (filePath) {
      const doc = openDocumentFor(filePath);
      if (doc && save) await doc.save();
      const source = doc ? doc.getText() : await fs.readFile(filePath, "utf8");
      language = detectLanguageFromPath(filePath);
      const whole = wholeFile || (await siteWantsWholeFile(problem, url, language));
      code = whole ? source : extractSubmissionCode(source, language);
      // A program that is only a main (GfG has such problems) has nothing left once main is taken out.
      if (!whole && !hasCode(code, language)) code = source;
    }
    await browserHelper.openOnSite(vscode, context, {
      url,
      code,
      language,
      siteName: SITE_NAMES[parseUrlInfo(url).platform] || "the problem page",
      configSection: "tufStriver",
      commandPrefix: "tufStriver",
      label: LABEL
    });
  }

  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  statusBarItem.command = "tufStriver.search";
  statusBarItem.tooltip = "Search Striver A2Z, SDE Sheet, Planly & Pattern Mastery problems";

  async function updateStatusBar() {
    await treeProvider.reloadStatuses();
    const statuses = treeProvider.statuses || {};
    const countSheet = (groups) => {
      let solved = 0;
      let total = 0;
      for (const g of groups) {
        for (const q of g.questions) {
          total += 1;
          if (statuses[q.id] === "solved") solved += 1;
        }
      }
      return { solved, total };
    };
    const a2z = countSheet(treeProvider.a2zGroups);
    const sde = countSheet(treeProvider.sdeGroups);
    const mark = countSheet(treeProvider.planlyMarkGroups);
    const pm = countSheet(treeProvider.patternMasteryGroups);
    statusBarItem.text = `$(mortar-board) A2Z: ${a2z.solved}/${a2z.total} · SDE: ${sde.solved}/${sde.total} · Planly: ${mark.solved}/${mark.total} · Patterns: ${pm.solved}/${pm.total}`;
    statusBarItem.show();
  }

  const treeView = vscode.window.createTreeView("tufStriverProblems", {
    treeDataProvider: treeProvider,
    showCollapseAll: true
  });

  async function setActiveContext(problem) {
    activeProblem = problem || null;
    await vscode.commands.executeCommand(
      "setContext",
      "tufStriver.hasActiveProblem",
      Boolean(activeProblem)
    );
    const isSolved = activeProblem
      ? (await progressStore.getStatus(activeProblem.id)) === "solved"
      : false;
    await vscode.commands.executeCommand(
      "setContext",
      "tufStriver.activeSolved",
      isSolved
    );
  }

  function resolveProblemFromContext(arg) {
    if (arg && arg.problem) {
      return arg.problem;
    }
    if (arg && arg.id) {
      return arg;
    }
    const editor = vscode.window.activeTextEditor;
    if (editor) {
      const matched = problemForFile(editor.document.uri.fsPath);
      if (matched) {
        return matched;
      }
    }
    return activeProblem || panel.currentProblem;
  }

  async function syncActiveEditor(editor) {
    if (!editor || editor.document.uri.scheme !== "file") {
      return;
    }
    const filePath = editor.document.uri.fsPath;
    const matched = problemForFile(filePath);
    if (matched) {
      // Only a solution file moves the timer; notes, the panel or the terminal don't stop it.
      if (CODE_FILE.test(filePath)) {
        fileByProblem.set(matched.id, filePath);
        tracker.setActiveProblem({ id: matched.id, title: matched.title });
      }
      await setActiveContext(matched);
    } else {
      await vscode.commands.executeCommand(
        "setContext",
        "tufStriver.hasActiveProblem",
        false
      );
      await vscode.commands.executeCommand(
        "setContext",
        "tufStriver.activeSolved",
        false
      );
    }
  }

  async function handleOpenProblem(arg, forceRefresh = false) {
    const problem = resolveProblemFromContext(arg);
    if (!problem) {
      vscode.window.showWarningMessage("Select a problem from TUF Striver DSA explorer first.");
      return;
    }

    const workspaceRoot = getWorkspaceRoot();
    if (!workspaceRoot) {
      vscode.window.showErrorMessage("Open a workspace folder before opening a TUF Striver problem.");
      return;
    }

    await setActiveContext(problem);
    tracker.setActiveProblem({ id: problem.id, title: problem.title });

    const cfg = getConfig();
    const details = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: `Loading ${problem.title}...`,
        cancellable: false
      },
      async () => fetchDetails(problem, forceRefresh)
    );

    if (details && (details.platform === "leetcode" || details.platform === "codeforces")) {
      const updated = {};
      if (details.frontendQuestionId && !problem.leetcodeId) updated.leetcodeId = details.frontendQuestionId;
      if (details.questionId && !problem.leetcodeQuestionId) updated.leetcodeQuestionId = details.questionId;
      if (details.slug && !problem.leetcodeSlug) updated.leetcodeSlug = details.slug;
      if (Array.isArray(details.topicTags) && details.topicTags.length) updated.topicTags = details.topicTags;
      if (Object.keys(updated).length) treeProvider.applyCustomMatch(problem.id, updated);
    }

    const { filePath } = await ensureSolutionFile(
      workspaceRoot,
      cfg.workspaceStorageFolder,
      problem,
      details,
      cfg.defaultLanguage
    );

    rememberFile(problem, filePath);

    const doc = await vscode.workspace.openTextDocument(filePath);
    await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);

    await showPanel(problem, details);
  }

  /** Runs the saved test cases - all of them, or only `onlyIndices` - and reports to the panel. */
  async function handleRunSample(arg, onlyIndices = null) {
    const problem = resolveProblemFromContext(arg);
    if (!problem && !vscode.window.activeTextEditor) {
      vscode.window.showWarningMessage("Open a solution file or TUF Striver problem first.");
      return;
    }

    const filePath = await resolveSolutionFile(problem);
    if (!filePath) {
      const message = "Open this problem's solution file first, then run the test cases.";
      vscode.window.showWarningMessage(`TUF Striver: ${message}`);
      // The panel already shows "Running": give it an answer.
      if (problem) panel.postRunResult(problem.id, { compileError: message, results: [] }, []);
      return;
    }

    let indices = [];
    let ranEverything = false;
    let report;
    try {
      const doc = openDocumentFor(filePath);
      if (doc) await doc.save();
      const cfg = getConfig();
      let samples = [];
      let details = null;
      if (problem) {
        tracker.setActiveProblem({ id: problem.id, title: problem.title });
        if (!panel.isShowing(problem.id)) {
          await showPanel(problem, await fetchDetails(problem));
        }
        details = panel.currentDetails;
        const cases = getCases(problem, details);
        const all = cases.map((_, i) => i);
        indices = Array.isArray(onlyIndices) ? all.filter((i) => onlyIndices.includes(i)) : all;
        ranEverything = indices.length === cases.length;
        samples = indices.map((i) => caseToSample(details, cases[i]));
        panel.postRunning(problem.id, indices);
      }
      const run = lcFormat(details) ? runLeetCodeSamples : runSamples;
      report = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: `Running ${problem ? problem.title : path.basename(filePath)}...`,
          cancellable: false
        },
        async () => run(filePath, detectLanguageFromPath(filePath), samples, cfg.compilerPaths, details)
      );
    } catch (err) {
      const message = `Could not run the test cases: ${err.message}`;
      if (problem) panel.postRunResult(problem.id, { compileError: message, results: [] }, indices);
      vscode.window.showErrorMessage(`TUF Striver: ${message}`);
      return;
    }

    const shown = toPanelReport(report);
    const total = shown.results.length;
    const passed = shown.results.filter((r) => r.passed).length;
    const checked = shown.results.filter((r) => r.hasExpected).length;

    if (problem) {
      panel.postRunResult(problem.id, shown, indices);
      const currentStatus = await progressStore.getStatus(problem.id);
      // Printing nothing matches an expected empty list; that is not proof enough to mark it solved.
      const silent = shown.results.some((r) => r.hasExpected && !String(r.actualOutput || "").trim());
      const solved = report.compiled && ranEverything && checked > 0 && passed === total && !silent;
      if (solved && getConfig().autoMarkSolved) {
        if (currentStatus !== "solved") await applyStatus(problem, "solved");
      } else if (currentStatus === "unsolved") {
        await applyStatus(problem, "attempted");
      }
    }

    if (!report.compiled) {
      vscode.window.showErrorMessage("Compilation failed. Check the TUF Striver panel for details.");
    } else if (passed < total) {
      vscode.window.showWarningMessage(`TUF Striver: ${passed}/${total} test case(s) passed.`);
    } else if (checked > 0) {
      vscode.window.showInformationMessage(`TUF Striver: ${passed}/${total} test case(s) passed.`);
    } else {
      vscode.window.showInformationMessage(
        `TUF Striver: ran ${total} test case(s). Add an expected output to have them checked.`
      );
    }
  }

  async function handleOpenInBrowser(arg) {
    const problem = resolveProblemFromContext(arg);
    if (!problem) {
      vscode.window.showWarningMessage("No active TUF Striver problem selected.");
      return;
    }

    const target = primaryView(problem);
    const targetUrl =
      target.leetcodeUrl ||
      target.gfgUrl ||
      target.codeforcesUrl ||
      target.tufUrl ||
      target.url;
    if (targetUrl) {
      await openWithCode(problem, targetUrl);
    }
  }

  async function setProblemStatus(arg, status) {
    const problem = resolveProblemFromContext(arg);
    if (!problem) {
      vscode.window.showWarningMessage("Select a TUF Striver problem first.");
      return;
    }
    await applyStatus(problem, status);
    vscode.window.showInformationMessage(`Marked "${problem.title}" as ${status}.`);
  }

  /** `force` true/false adds or removes the star; without it the star is flipped. */
  async function handleToggleFavorite(arg, force) {
    const problem = resolveProblemFromContext(arg);
    if (!problem) {
      vscode.window.showWarningMessage("Select or open a TUF Striver problem to change its favourite star.");
      return;
    }
    const on = typeof force === "boolean" ? force : !(await progressStore.isFavorite(problem.id));
    await progressStore.setFavorite(problem, on);
    treeProvider.refresh();
    panel.updateFavorite(problem.id, on);
  }

  async function handleSearch() {
    const query = await vscode.window.showInputBox({
      prompt: "Search Striver A2Z, SDE Sheet, Planly & Pattern Mastery problems (leave empty to clear)",
      value: treeProvider.searchQuery,
      placeHolder: "e.g. Two Sum, Kadane, Dynamic Programming"
    });
    if (query === undefined) return;
    treeProvider.setSearchQuery(query);
  }

  async function handleMatchPlatform(arg, forcedPlatform = "") {
    const problem = resolveProblemFromContext(arg);
    if (!problem) {
      vscode.window.showWarningMessage("Select or open a TUF Striver problem first.");
      return null;
    }

    let platform = forcedPlatform;
    if (!platform) {
      const pickPlat = await vscode.window.showQuickPick(
        [
          { label: "$(code) LeetCode", description: problem.leetcodeUrl || "Search LeetCode problems", value: "leetcode" },
          { label: "$(symbol-method) GeeksforGeeks", description: problem.gfgUrl || "Search GeeksforGeeks problems", value: "gfg" },
          { label: "$(flame) Codeforces", description: problem.codeforcesUrl || "Search Codeforces problemset", value: "codeforces" }
        ],
        { placeHolder: `Choose platform to match "${problem.title}"` }
      );
      if (!pickPlat) return null;
      platform = pickPlat.value;
    }

    const query = await vscode.window.showInputBox({
      prompt: `Search ${platform.toUpperCase()} for "${problem.title}"`,
      value: problem.title,
      placeHolder: platform === "codeforces" ? "e.g. Two Buttons or 520B" : problem.title
    });
    if (query === undefined) return null;

    let match = null;
    try {
      if (platform === "leetcode") {
        const candidates = await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: `Searching LeetCode for "${query}"...`, cancellable: false },
          async () => searchLeetCodeCandidates(query, 15)
        );
        if (!candidates.length) {
          vscode.window.showWarningMessage(`No LeetCode matches found for "${query}".`);
          return null;
        }
        const picked = await vscode.window.showQuickPick(
          candidates.map((c) => ({
            label: `#${c.frontendQuestionId}. ${c.title}${c.isPaidOnly ? " $(lock)" : ""}`,
            description: `${c.difficulty} · ${c.titleSlug}`,
            detail: c.topicTags.length ? `Tags: ${c.topicTags.join(", ")}` : undefined,
            candidate: c
          })),
          { placeHolder: `Pick LeetCode match for "${problem.title}"` }
        );
        if (!picked) return null;
        const c = picked.candidate;
        match = {
          leetcodeUrl: `https://leetcode.com/problems/${c.titleSlug}/`,
          leetcodeSlug: c.titleSlug,
          leetcodeId: c.frontendQuestionId,
          leetcodeQuestionId: c.questionId,
          topicTags: c.topicTags
        };
      } else if (platform === "gfg") {
        const candidates = await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: `Searching GeeksforGeeks for "${query}"...`, cancellable: false },
          async () => searchGfgCandidates(query, 15)
        );
        if (!candidates.length) {
          vscode.window.showWarningMessage(`No GeeksforGeeks matches found for "${query}".`);
          return null;
        }
        const picked = await vscode.window.showQuickPick(
          candidates.map((c) => ({
            label: c.title,
            description: `${c.difficulty}${c.accuracy ? ` · Acc: ${c.accuracy}` : ""} · ${c.slug}`,
            detail: c.topicTags.length ? `Tags: ${c.topicTags.join(", ")}` : undefined,
            candidate: c
          })),
          { placeHolder: `Pick GeeksforGeeks match for "${problem.title}"` }
        );
        if (!picked) return null;
        const c = picked.candidate;
        match = {
          gfgUrl: c.url,
          gfgSlug: c.slug,
          topicTags: c.topicTags
        };
      } else if (platform === "codeforces") {
        const candidates = await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: `Searching Codeforces for "${query}"...`, cancellable: false },
          async () => searchCodeforcesCandidates(query, 15)
        );
        if (!candidates.length) {
          vscode.window.showWarningMessage(`No Codeforces matches found for "${query}".`);
          return null;
        }
        const picked = await vscode.window.showQuickPick(
          candidates.map((c) => ({
            label: `${c.contestId}${c.index}. ${c.title}`,
            description: c.rating ? `Rating ${c.rating}` : "Unrated",
            detail: c.tags.length ? `Tags: ${c.tags.join(", ")}` : undefined,
            candidate: c
          })),
          { placeHolder: `Pick Codeforces match for "${problem.title}"` }
        );
        if (!picked) return null;
        const c = picked.candidate;
        match = {
          codeforcesUrl: c.url,
          contestId: c.contestId,
          problemIndex: c.index,
          rating: c.rating,
          topicTags: c.tags
        };
      }
    } catch (err) {
      vscode.window.showErrorMessage(`TUF Striver: ${platform} search failed (${err.message}).`);
      return null;
    }

    if (!match) return null;
    const existing = (await cacheStore.getLeetCodeMatch(problem.id)) || {};
    const mergedTags = [...new Set([...(existing.topicTags || []), ...(match.topicTags || [])])];
    const combined = { ...existing, ...match, ...(mergedTags.length ? { topicTags: mergedTags } : {}) };

    await cacheStore.setLeetCodeMatch(problem.id, combined);
    treeProvider.applyCustomMatch(problem.id, combined);
    Object.assign(problem, combined);

    const details = await fetchDetails(problem, true);
    await showPanel(problem, details);
    vscode.window.showInformationMessage(`Linked "${problem.title}" on ${platform}.`);
    return combined;
  }

  async function handleSubmitToTuf(arg) {
    const problem = resolveProblemFromContext(arg);
    const editor = vscode.window.activeTextEditor;
    if (!problem && !editor) {
      vscode.window.showWarningMessage("Open a solution file or TUF Striver problem first.");
      return;
    }

    let targetEditor = editor && editor.document.uri.scheme === "file" ? editor : null;
    if (targetEditor && problem) {
      const ownFile = await resolveSolutionFile(problem);
      if (ownFile && ownFile !== targetEditor.document.uri.fsPath) {
        const doc = await vscode.workspace.openTextDocument(ownFile);
        targetEditor = await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
      }
    }
    if (!targetEditor && problem) {
      const wsRoot = getWorkspaceRoot();
      if (wsRoot) {
        const cfg = getConfig();
        const details = await fetchDetails(problem);
        const { filePath } = await ensureSolutionFile(
          wsRoot,
          cfg.workspaceStorageFolder,
          problem,
          details,
          cfg.defaultLanguage
        );
        rememberFile(problem, filePath);
        const doc = await vscode.workspace.openTextDocument(filePath);
        targetEditor = await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
      }
    }

    const editorText = targetEditor ? targetEditor.document.getText() : "";
    const headerTufMatch = /https?:\/\/takeuforward\.org\/[^\s*)\]"'<>]+/i.exec(editorText);
    const directUrl = problem && /takeuforward\.org/i.test(problem.url || "") ? problem.url : "";
    const tufUrl = (problem && (problem.tufUrl || directUrl || problem.blogUrl)) || (headerTufMatch ? headerTufMatch[0] : "");
    if (!tufUrl || !/takeuforward\.org/i.test(tufUrl)) {
      vscode.window.showWarningMessage(`No takeUforward problem link is available for "${problem ? problem.title : "this file"}".`);
      return;
    }

    await openWithCode(problem, tufUrl, {
      save: true,
      filePath: targetEditor ? targetEditor.document.uri.fsPath : null
    });
  }

  async function handleSubmitToGfg(arg) {
    const problem = resolveProblemFromContext(arg);
    if (!problem) {
      vscode.window.showWarningMessage("Open a solution file or TUF Striver problem first.");
      return;
    }
    if (!problem.gfgUrl) {
      const linked = await handleMatchPlatform(problem, "gfg");
      if (!linked || !linked.gfgUrl) return;
    }
    await openWithCode(problem, problem.gfgUrl, { save: true });
  }

  async function handleSubmitToCodeforces(arg) {
    const problem = resolveProblemFromContext(arg);
    if (!problem) {
      vscode.window.showWarningMessage("Open a solution file or TUF Striver problem first.");
      return;
    }
    if (!problem.codeforcesUrl) {
      const linked = await handleMatchPlatform(problem, "codeforces");
      if (!linked || !linked.codeforcesUrl) return;
    }
    const submitUrl = problem.contestId
      ? `https://codeforces.com/contest/${problem.contestId}/submit`
      : problem.codeforcesUrl;
    // Codeforces takes a whole program, so main() and the includes go along.
    await openWithCode(problem, submitUrl, { save: true, wholeFile: true });
  }

  async function handleQuickOpenPlatform(arg) {
    const problem = resolveProblemFromContext(arg);
    if (!problem) {
      vscode.window.showWarningMessage("Open a solution file or TUF Striver problem first.");
      return;
    }
    const editor = vscode.window.activeTextEditor;
    const editorText = editor && editor.document.uri.scheme === "file" ? editor.document.getText() : "";
    const directTuf = /takeuforward\.org/i.test(problem.url || "") ? problem.url : "";
    const headerTuf = /https?:\/\/takeuforward\.org\/[^\s*)\]"'<>]+/i.exec(editorText)?.[0] || "";
    const tufUrl = problem.tufUrl || directTuf || headerTuf || problem.blogUrl || "";
    const headerLc = /https?:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/?/i.exec(editorText)?.[0] || "";
    const lcUrl = problem.leetcodeUrl || headerLc;
    const gfgUrl = problem.gfgUrl || "";
    const cfUrl = problem.codeforcesUrl || "";
    const csesUrl = problem.csesUrl || "";

    const options = [];
    if (tufUrl) {
      options.push({
        label: "TUF (takeUforward)",
        description: "Open on takeUforward with code",
        run: () => handleSubmitToTuf(problem)
      });
    }
    if (lcUrl) {
      options.push({
        label: "LeetCode",
        description: "Open on LeetCode with code",
        run: () => openWithCode(problem, lcUrl, { save: true })
      });
    }
    if (gfgUrl) {
      options.push({
        label: "GeeksforGeeks (GfG)",
        description: "Open on GeeksforGeeks with code",
        run: () => openWithCode(problem, gfgUrl, { save: true })
      });
    }
    if (cfUrl) {
      options.push({
        label: "Codeforces",
        description: "Open on Codeforces with full code",
        run: () => handleSubmitToCodeforces(problem)
      });
    }
    if (csesUrl) {
      options.push({
        label: "CSES",
        description: "Open on CSES with full code",
        run: () => openWithCode(problem, csesUrl, { save: true, wholeFile: true })
      });
    }

    if (options.length === 0) {
      vscode.window.showWarningMessage(`No platform link available for "${problem.title}".`);
      return;
    }
    if (options.length === 1) {
      await options[0].run();
      return;
    }
    const picked = await vscode.window.showQuickPick(options, {
      placeHolder: `Open "${problem.title}" on which platform?`
    });
    if (picked) {
      await picked.run();
    }
  }

  async function handleSubmitToLeetCode(arg) {
    let problem = resolveProblemFromContext(arg);
    const editor = vscode.window.activeTextEditor;
    if (!problem && !editor) {
      vscode.window.showWarningMessage("Open a solution file or TUF Striver problem first.");
      return;
    }

    let targetEditor = editor && editor.document.uri.scheme === "file" ? editor : null;
    if (targetEditor && problem) {
      // Called on a problem in the tree while another problem's file is open: submit this problem's file.
      const ownFile = await resolveSolutionFile(problem);
      if (ownFile && ownFile !== targetEditor.document.uri.fsPath) {
        const doc = await vscode.workspace.openTextDocument(ownFile);
        targetEditor = await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
      }
    }
    if (!targetEditor && problem) {
      const wsRoot = getWorkspaceRoot();
      if (wsRoot) {
        const cfg = getConfig();
        const details = await fetchDetails(problem);
        const { filePath } = await ensureSolutionFile(
          wsRoot,
          cfg.workspaceStorageFolder,
          problem,
          details,
          cfg.defaultLanguage
        );
        rememberFile(problem, filePath);
        const doc = await vscode.workspace.openTextDocument(filePath);
        targetEditor = await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
      }
    }

    if (!targetEditor) {
      vscode.window.showWarningMessage("Focus your solution file editor before submitting to LeetCode.");
      return;
    }

    if (problem && !problem.leetcodeUrl) {
      const matched = await handleMatchPlatform(problem, "leetcode");
      if (!matched) return;
    }

    const editorText = targetEditor ? targetEditor.document.getText() : "";
    const headerLcMatch = /https?:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/?/i.exec(editorText);
    const lcUrl = (problem ? (problem.leetcodeUrl || problem.url) : "") || (headerLcMatch ? headerLcMatch[0] : "");
    const parsedUrl = parseUrlInfo(lcUrl);
    if (parsedUrl.platform !== "leetcode" || !parsedUrl.slug) {
      vscode.window.showWarningMessage("No LeetCode problem linked yet. Run 'TUF: Find / Link LeetCode Match' first.");
      return;
    }

    if (/^[ \t]*(?:\/\/|#)[ \t]*\{[ \t]*Driver Code Starts/m.test(editorText)) {
      // A file made from GfG's template: LeetCode usually names the function and its arguments differently.
      const go = await vscode.window.showWarningMessage(
        "This solution file was created from the GeeksforGeeks template. LeetCode usually expects a different function name and arguments, so it may not compile there.",
        { modal: true },
        "Submit anyway"
      );
      if (go !== "Submit anyway") return;
    }

    await openWithCode(problem, lcUrl, {
      save: true,
      filePath: targetEditor ? targetEditor.document.uri.fsPath : null
    });
  }

  async function handleFilterByTag() {
    const tags = treeProvider.getAvailableTags();
    const picked = await vscode.window.showQuickPick(
      [
        { label: "All Tags", description: "Clear tag filter", value: "All" },
        ...tags.map((t) => ({ label: t.tag, description: `${t.count} problem(s)`, value: t.tag }))
      ],
      { placeHolder: `Current tag filter: ${treeProvider.tagFilter}` }
    );
    if (!picked) return;
    treeProvider.setTagFilter(picked.value);
  }

  async function handleFilterByDifficulty() {
    const picked = await vscode.window.showQuickPick(["All", "Easy", "Medium", "Hard"], {
      placeHolder: `Current difficulty filter: ${treeProvider.difficultyFilter}`
    });
    if (!picked) return;
    treeProvider.setDifficultyFilter(picked);
  }

  async function handleSetStatusFilter() {
    const picked = await vscode.window.showQuickPick(
      [
        { label: "All", value: "all" },
        { label: "Unsolved", value: "unsolved" },
        { label: "Attempted", value: "attempted" },
        { label: "Solved", value: "solved" }
      ],
      { placeHolder: `Current status filter: ${treeProvider.statusFilter}` }
    );
    if (!picked) return;
    treeProvider.setStatusFilter(picked.value);
  }

  async function handlePickLanguage() {
    const picked = await vscode.window.showQuickPick(
      [
        { label: "C++ (cpp)", value: "cpp" },
        { label: "Java (java)", value: "java" },
        { label: "Python (python)", value: "python" },
        { label: "JavaScript (javascript)", value: "javascript" },
        { label: "C (c)", value: "c" }
      ],
      { placeHolder: `Default language: ${getConfig().defaultLanguage}` }
    );
    if (!picked) return;
    await vscode.workspace
      .getConfiguration("tufStriver")
      .update("defaultLanguage", picked.value, vscode.ConfigurationTarget.Workspace);
    vscode.window.showInformationMessage(`TUF Striver default language set to ${picked.label}.`);
  }

  async function handleOrganizeFolder() {
    const workspaceRoot = getWorkspaceRoot();
    if (!workspaceRoot) {
      vscode.window.showErrorMessage("Open a workspace folder first.");
      return;
    }
    const cfg = getConfig();
    const baseDir = path.join(workspaceRoot, cfg.workspaceStorageFolder);
    let moved = 0;

    let entries = [];
    try {
      entries = await fs.readdir(baseDir, { withFileTypes: true });
    } catch {
      vscode.window.showInformationMessage(`Folder "${cfg.workspaceStorageFolder}" does not exist yet.`);
      return;
    }

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const fullPath = path.join(baseDir, entry.name);
      const baseName = path.basename(entry.name, path.extname(entry.name)).toLowerCase();
      const matched = treeProvider.findProblemById(baseName);
      if (!matched) continue;

      const lang = detectLanguageFromPath(fullPath);
      const targetPath = buildSolutionPath(workspaceRoot, cfg.workspaceStorageFolder, matched, lang);
      if (path.resolve(targetPath) === path.resolve(fullPath)) continue;

      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      try {
        await fs.access(targetPath);
      } catch {
        await fs.rename(fullPath, targetPath);
        moved += 1;
      }
    }

    vscode.window.showInformationMessage(
      `Organized ${moved} matching file(s) inside "${cfg.workspaceStorageFolder}" without altering custom folders.`
    );
  }

  async function markSlugsSolved(lcSlugs, gfgSlugs) {
    let newlyMarked = 0;
    const allProblems = [...treeProvider.getAllProblems(), ...(treeProvider.allSuggestedProblems || [])];
    for (const p of allProblems) {
      const lcSlug = String(p.leetcodeSlug || "").toLowerCase();
      const gfgSlug = String(p.gfgSlug || "").toLowerCase();
      const hit = (lcSlug && lcSlugs.has(lcSlug)) || (gfgSlug && gfgSlugs.has(gfgSlug));
      if (!hit) continue;
      if (treeProvider.statuses[p.id] !== "solved") {
        await progressStore.setStatus(p.id, "solved");
        newlyMarked += 1;
      }
    }
    treeProvider.refresh();
    await updateStatusBar();
    return newlyMarked;
  }

  function postHttpsJson(url, headers, payloadObj) {
    return new Promise((resolve, reject) => {
      const payload = JSON.stringify(payloadObj);
      const req = https.request(
        url,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0",
            ...headers
          },
          timeout: 15000
        },
        (res) => {
          const chunks = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => {
            try {
              resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
            } catch (err) {
              reject(err);
            }
          });
        }
      );
      req.on("timeout", () => req.destroy(new Error(`Request timed out: ${url}`)));
      req.on("error", reject);
      req.write(payload);
      req.end();
    });
  }

  async function handleSyncLeetCodeProfile() {
    const cfg = vscode.workspace.getConfiguration("tufStriver");
    const defaultUser = cfg.get("leetcodeUsername", "sky_13");
    const username = await vscode.window.showInputBox({
      prompt: "Enter your public LeetCode username to sync solved problems",
      value: defaultUser || "sky_13"
    });
    if (!username || !username.trim()) return;
    const cleanUser = username.trim();
    if (cleanUser !== defaultUser) {
      await cfg.update("leetcodeUsername", cleanUser, vscode.ConfigurationTarget.Global);
    }

    const session = context.secrets ? await context.secrets.get("tufStriver.leetcodeSession") : "";
    const csrf = context.secrets ? await context.secrets.get("tufStriver.leetcodeCsrf") : "";
    const slugSet = new Set();

    // If user is signed in to LeetCode in extension, fetch full solved list across pages.
    if (session && csrf) {
      try {
        for (let skip = 0; skip < 1000; skip += 100) {
          const json = await postHttpsJson(
            "https://leetcode.com/graphql",
            {
              Referer: "https://leetcode.com/",
              "x-csrftoken": csrf,
              Cookie: `LEETCODE_SESSION=${session}; csrftoken=${csrf}`
            },
            {
              query: "query($f:UserProgressQuestionListInput){ userProgressQuestionList(filters:$f){ totalNum questions{ titleSlug questionStatus } } }",
              variables: { f: { skip, limit: 100, questionStatus: "SOLVED" } }
            }
          );
          const rows = json && json.data && json.data.userProgressQuestionList && json.data.userProgressQuestionList.questions;
          if (!Array.isArray(rows) || rows.length === 0) break;
          for (const r of rows) {
            if (r.titleSlug) slugSet.add(String(r.titleSlug).toLowerCase());
          }
          if (rows.length < 100) break;
        }
      } catch {
        // Fall through to public recentAcSubmissionList
      }
    }

    try {
      const json = await postHttpsJson(
        "https://leetcode.com/graphql",
        { Referer: "https://leetcode.com/" },
        {
          query: "query($u:String!, $limit:Int!){ recentAcSubmissionList(username:$u, limit:$limit){ titleSlug } }",
          variables: { u: cleanUser, limit: 100 }
        }
      );
      const rows = json && json.data && json.data.recentAcSubmissionList;
      for (const r of Array.isArray(rows) ? rows : []) {
        if (r.titleSlug) slugSet.add(String(r.titleSlug).toLowerCase());
      }
    } catch (err) {
      if (slugSet.size === 0) throw err;
    }

    const newlyMarked = await markSlugsSolved(slugSet, new Set());
    vscode.window.showInformationMessage(
      `Synced ${slugSet.size} solved LeetCode problem(s) for "${cleanUser}". Marked ${newlyMarked} problem(s) as solved.`
    );
  }

  async function handleSyncGfgProfile() {
    const cfg = vscode.workspace.getConfiguration("tufStriver");
    const defaultUser = cfg.get("gfgUsername", "");
    const handle = await vscode.window.showInputBox({
      prompt: "Enter your GeeksforGeeks handle to sync solved problems",
      placeHolder: "your-gfg-handle",
      value: defaultUser || ""
    });
    if (!handle || !handle.trim()) return;
    const cleanHandle = handle.trim();
    if (cleanHandle !== defaultUser) {
      await cfg.update("gfgUsername", cleanHandle, vscode.ConfigurationTarget.Global);
    }

    const json = await postHttpsJson(
      "https://practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/",
      {},
      { handle: cleanHandle, requestType: "", year: "", month: "" }
    );
    if (!json || json.status !== "success") {
      throw new Error((json && json.message) || `Could not load GfG submissions for "${cleanHandle}"`);
    }

    const gfgSlugs = new Set();
    const result = json.result && typeof json.result === "object" ? json.result : {};
    for (const bucket of Object.values(result)) {
      if (!bucket || typeof bucket !== "object") continue;
      for (const item of Object.values(bucket)) {
        const slug = String((item && item.slug) || "").trim().toLowerCase();
        if (slug) gfgSlugs.add(slug);
      }
    }

    const newlyMarked = await markSlugsSolved(new Set(), gfgSlugs);
    vscode.window.showInformationMessage(
      `Synced ${gfgSlugs.size} solved GfG problem(s) for "${cleanHandle}". Marked ${newlyMarked} problem(s) as solved.`
    );
  }

  context.subscriptions.push(
    treeView,
    statusBarItem,
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      syncActiveEditor(editor);
    }),
    vscode.commands.registerCommand("tufStriver.refresh", () => treeProvider.refresh()),
    vscode.commands.registerCommand("tufStriver.openProblem", (arg) => handleOpenProblem(arg)),
    vscode.commands.registerCommand("tufStriver.search", () => handleSearch()),
    vscode.commands.registerCommand("tufStriver.filterByDifficulty", () => handleFilterByDifficulty()),
    vscode.commands.registerCommand("tufStriver.filterByTag", () => handleFilterByTag()),
    vscode.commands.registerCommand("tufStriver.setStatusFilter", () => handleSetStatusFilter()),
    vscode.commands.registerCommand("tufStriver.clearFilters", () => treeProvider.clearFilters()),
    vscode.commands.registerCommand("tufStriver.runSample", (arg) => handleRunSample(arg)),
    vscode.commands.registerCommand("tufStriver.submitToLeetCode", (arg) => handleSubmitToLeetCode(arg)),
    vscode.commands.registerCommand("tufStriver.submitToTuf", (arg) => handleSubmitToTuf(arg)),
    vscode.commands.registerCommand("tufStriver.submitToGfg", (arg) => handleSubmitToGfg(arg)),
    vscode.commands.registerCommand("tufStriver.submitToCodeforces", (arg) => handleSubmitToCodeforces(arg)),
    vscode.commands.registerCommand("tufStriver.quickOpenPlatform", (arg) => handleQuickOpenPlatform(arg)),
    vscode.commands.registerCommand("tufStriver.matchLeetCode", (arg) => handleMatchPlatform(arg)),
    vscode.commands.registerCommand("tufStriver.leetcodeSignIn", () => signInToLeetCode(context.secrets)),
    vscode.commands.registerCommand("tufStriver.leetcodeSignOut", () => signOutFromLeetCode(context.secrets)),
    vscode.commands.registerCommand("tufStriver.openInBrowser", (arg) => handleOpenInBrowser(arg)),
    vscode.commands.registerCommand("tufStriver.markSolved", (arg) => setProblemStatus(arg, "solved")),
    vscode.commands.registerCommand("tufStriver.markUnsolved", (arg) => setProblemStatus(arg, "unsolved")),
    vscode.commands.registerCommand("tufStriver.toggleFavorite", (arg) => handleToggleFavorite(arg)),
    vscode.commands.registerCommand("tufStriver.addFavorite", (arg) => handleToggleFavorite(arg, true)),
    vscode.commands.registerCommand("tufStriver.removeFavorite", (arg) => handleToggleFavorite(arg, false)),
    browserHelper.registerSetupCommand(vscode, context, "tufStriver", LABEL),
    tracker.onDidTick((snapshot) => postTimerToPanel(snapshot)),
    vscode.commands.registerCommand("tufStriver.pickLanguage", () => handlePickLanguage()),
    vscode.commands.registerCommand("tufStriver.organizeFolder", () => handleOrganizeFolder()),
    vscode.commands.registerCommand("tufStriver.syncLeetCodeProfile", () => handleSyncLeetCodeProfile()),
    vscode.commands.registerCommand("tufStriver.syncGfgProfile", () => handleSyncGfgProfile())
  );

  if (typeof cacheStore.getAllLeetCodeMatches === "function") {
    cacheStore.getAllLeetCodeMatches().then((matches) => {
      for (const [id, m] of Object.entries(matches || {})) {
        treeProvider.applyCustomMatch(id, m);
      }
    }).catch(() => {});
  }

  syncActiveEditor(vscode.window.activeTextEditor);
  void updateStatusBar();
}

function deactivate() {}

module.exports = {
  activate,
  deactivate
};
