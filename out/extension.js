"use strict";

const fs = require("node:fs/promises");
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
  detectLanguageFromPath
} = require("./solutionFiles");
const { runSamples } = require("./codeRunner");
const { ProblemTreeProvider } = require("./problemTreeProvider");
const { ProblemPanel } = require("./problemPanel");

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

function activate(context) {
  const storageDir = context.globalStorageUri.fsPath;
  const cacheStore = new CacheStore(storageDir);
  const progressStore = new ProgressStore(storageDir);
  const treeProvider = new ProblemTreeProvider(context.extensionPath, progressStore);

  let activeProblem = null;
  const problemByFile = new Map();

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
    onSubmitGfg: async (problem) => {
      await handleSubmitToGfg(problem);
    },
    onSubmitCodeforces: async (problem) => {
      await handleSubmitToCodeforces(problem);
    },
    onMatchLeetCode: async (problem) => {
      await handleMatchPlatform(problem);
    },
    onRunCustom: async (problem, customInput, customExpected) => {
      await handleRunSample(problem, [{ input: customInput, output: customExpected }]);
    }
  });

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
      const key = path.resolve(editor.document.uri.fsPath).toLowerCase();
      if (problemByFile.has(key)) {
        return problemByFile.get(key);
      }
      const matched = treeProvider.findProblemByFilePath(editor.document.uri.fsPath);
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
    const key = path.resolve(editor.document.uri.fsPath).toLowerCase();
    const matched =
      problemByFile.get(key) ||
      treeProvider.findProblemByFilePath(editor.document.uri.fsPath);
    if (matched) {
      await setActiveContext(matched);
    } else {
      await vscode.commands.executeCommand(
        "setContext",
        "tufStriver.hasActiveProblem",
        Boolean(activeProblem)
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

    const cfg = getConfig();
    const details = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: `Loading ${problem.title}...`,
        cancellable: false
      },
      async () => fetchProblemDetails(problem, cacheStore, forceRefresh)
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

    problemByFile.set(path.resolve(filePath).toLowerCase(), problem);

    const doc = await vscode.workspace.openTextDocument(filePath);
    await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);

    const status = await progressStore.getStatus(problem.id);
    panel.show(problem, details, status);
  }

  async function handleRunSample(arg, customSamples = null) {
    const problem = resolveProblemFromContext(arg);
    const editor = vscode.window.activeTextEditor;
    if (!problem && !editor) {
      vscode.window.showWarningMessage("Open a solution file or TUF Striver problem first.");
      return;
    }

    const targetEditor =
      editor && editor.document.uri.scheme === "file" ? editor : null;
    if (!targetEditor) {
      vscode.window.showWarningMessage("Focus your solution file editor to run samples.");
      return;
    }

    await targetEditor.document.save();
    const filePath = targetEditor.document.uri.fsPath;
    const language = detectLanguageFromPath(filePath);
    const cfg = getConfig();

    let details = null;
    if (problem) {
      details = await fetchProblemDetails(problem, cacheStore, false);
    }
    const samples = Array.isArray(customSamples)
      ? customSamples
      : ((details && details.samples) || []);

    const report = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: `Running ${problem ? problem.title : path.basename(filePath)}...`,
        cancellable: false
      },
      async () => runSamples(filePath, language, samples, cfg.compilerPaths)
    );

    const hasExpected = samples.some((s) => String(s && s.output ? s.output : "").trim() !== "");
    const total = report.results.length;
    const passed = report.results.filter((r) => r.passed).length;

    if (problem) {
      const currentStatus = await progressStore.getStatus(problem.id);
      if (report.compiled && cfg.autoMarkSolved && hasExpected && total > 0 && passed === total) {
        if (currentStatus !== "solved") {
          await progressStore.setStatus(problem.id, "solved");
          await treeProvider.reloadStatuses();
          treeProvider.refresh();
          await updateStatusBar();
          if (activeProblem && activeProblem.id === problem.id) {
            await vscode.commands.executeCommand("setContext", "tufStriver.activeSolved", true);
          }
        }
      } else if (currentStatus === "unsolved") {
        await progressStore.setStatus(problem.id, "attempted");
        await treeProvider.reloadStatuses();
        treeProvider.refresh();
        await updateStatusBar();
      }
      const updatedStatus = await progressStore.getStatus(problem.id);
      panel.show(problem, details, updatedStatus, report);
    }

    if (!report.compiled) {
      vscode.window.showErrorMessage("Compilation failed. Check the TUF Striver panel for details.");
      return;
    }

    if (passed === total) {
      vscode.window.showInformationMessage(`TUF Striver: ${passed}/${total} sample case(s) passed.`);
    } else {
      vscode.window.showWarningMessage(`TUF Striver: ${passed}/${total} sample case(s) passed.`);
    }
  }

  async function handleOpenInBrowser(arg) {
    const problem = resolveProblemFromContext(arg);
    if (!problem) {
      vscode.window.showWarningMessage("No active TUF Striver problem selected.");
      return;
    }

    const editor = vscode.window.activeTextEditor;
    if (editor && editor.document.uri.scheme === "file") {
      const lang = detectLanguageFromPath(editor.document.uri.fsPath);
      const submissionCode = extractSubmissionCode(editor.document.getText(), lang);
      await vscode.env.clipboard.writeText(submissionCode);
      vscode.window.showInformationMessage(
        `Copied submission code for "${problem.title}" to clipboard. Opening browser...`
      );
    }

    const targetUrl =
      problem.leetcodeUrl ||
      problem.gfgUrl ||
      problem.codeforcesUrl ||
      problem.tufUrl ||
      problem.url;
    if (targetUrl) {
      await vscode.env.openExternal(vscode.Uri.parse(targetUrl));
    }
  }

  async function setProblemStatus(arg, status) {
    const problem = resolveProblemFromContext(arg);
    if (!problem) {
      vscode.window.showWarningMessage("Select a TUF Striver problem first.");
      return;
    }
    await progressStore.setStatus(problem.id, status);
    await treeProvider.reloadStatuses();
    treeProvider.refresh();
    await updateStatusBar();
    if (activeProblem && activeProblem.id === problem.id) {
      await vscode.commands.executeCommand(
        "setContext",
        "tufStriver.activeSolved",
        status === "solved"
      );
    }
    if (panel.currentProblem && panel.currentProblem.id === problem.id) {
      panel.updateStatus(status);
    }
    vscode.window.showInformationMessage(`Marked "${problem.title}" as ${status}.`);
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

    const details = await fetchProblemDetails(problem, cacheStore, true);
    const status = await progressStore.getStatus(problem.id);
    panel.show(problem, details, status);
    vscode.window.showInformationMessage(`Linked "${problem.title}" on ${platform}.`);
    return combined;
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
    const editor = vscode.window.activeTextEditor;
    if (editor && editor.document.uri.scheme === "file") {
      await editor.document.save();
      const lang = detectLanguageFromPath(editor.document.uri.fsPath);
      const code = extractSubmissionCode(editor.document.getText(), lang);
      await vscode.env.clipboard.writeText(code);
      vscode.window.showInformationMessage(`Copied clean submission code for "${problem.title}" — paste & submit on GeeksforGeeks.`);
    }
    await vscode.env.openExternal(vscode.Uri.parse(problem.gfgUrl));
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
    const editor = vscode.window.activeTextEditor;
    if (editor && editor.document.uri.scheme === "file") {
      await editor.document.save();
      await vscode.env.clipboard.writeText(editor.document.getText());
      vscode.window.showInformationMessage(`Copied solution code for "${problem.title}" — paste & submit on Codeforces.`);
    }
    const submitUrl = problem.contestId
      ? `https://codeforces.com/contest/${problem.contestId}/submit`
      : problem.codeforcesUrl;
    await vscode.env.openExternal(vscode.Uri.parse(submitUrl));
  }

  async function handleSubmitToLeetCode(arg) {
    let problem = resolveProblemFromContext(arg);
    const editor = vscode.window.activeTextEditor;
    if (!problem && !editor) {
      vscode.window.showWarningMessage("Open a solution file or TUF Striver problem first.");
      return;
    }

    let targetEditor = editor && editor.document.uri.scheme === "file" ? editor : null;
    if (!targetEditor && problem) {
      const wsRoot = getWorkspaceRoot();
      if (wsRoot) {
        const cfg = getConfig();
        const details = await fetchProblemDetails(problem, cacheStore, false);
        const { filePath } = await ensureSolutionFile(
          wsRoot,
          cfg.workspaceStorageFolder,
          problem,
          details,
          cfg.defaultLanguage
        );
        problemByFile.set(path.resolve(filePath).toLowerCase(), problem);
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

    const lcUrl = problem ? (problem.leetcodeUrl || problem.url) : "";
    const parsedUrl = parseUrlInfo(lcUrl);
    if (parsedUrl.platform !== "leetcode" || !parsedUrl.slug) {
      vscode.window.showWarningMessage("No LeetCode problem linked yet. Run 'TUF: Find / Link LeetCode Match' first.");
      return;
    }

    await targetEditor.document.save();
    const filePath = targetEditor.document.uri.fsPath;
    const lang = detectLanguageFromPath(filePath);
    const submissionCode = extractSubmissionCode(targetEditor.document.getText(), lang);

    const details = problem ? await fetchProblemDetails(problem, cacheStore, false) : null;
    const questionId = (problem && problem.leetcodeQuestionId) || (details && details.questionId);
    if (!questionId) {
      const refreshed = await fetchProblemDetails(problem, cacheStore, true);
      if (!refreshed.questionId) {
        vscode.window.showErrorMessage("Could not resolve LeetCode numeric questionId for submission.");
        return;
      }
      problem.leetcodeQuestionId = refreshed.questionId;
    }

    const runSubmit = async () => submitSolutionToLeetCode({
      slug: parsedUrl.slug,
      questionId: (problem && problem.leetcodeQuestionId) || (details && details.questionId),
      language: lang,
      code: submissionCode,
      secrets: context.secrets
    });

    let result;
    try {
      result = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: `Submitting ${parsedUrl.slug} to LeetCode...`,
          cancellable: false
        },
        runSubmit
      );
    } catch (err) {
      if (err && err.code === "AUTH_REQUIRED") {
        const creds = await signInToLeetCode(context.secrets);
        if (!creds) return;
        try {
          result = await vscode.window.withProgress(
            {
              location: vscode.ProgressLocation.Notification,
              title: `Submitting ${parsedUrl.slug} to LeetCode...`,
              cancellable: false
            },
            runSubmit
          );
        } catch (retryErr) {
          vscode.window.showErrorMessage(`LeetCode submit error: ${retryErr.message}`);
          return;
        }
      } else {
        vscode.window.showErrorMessage(`LeetCode submit error: ${err.message}`);
        return;
      }
    }

    if (problem) {
      if (result.accepted) {
        await progressStore.setStatus(problem.id, "solved");
        await treeProvider.reloadStatuses();
        treeProvider.refresh();
        await updateStatusBar();
        if (activeProblem && activeProblem.id === problem.id) {
          await vscode.commands.executeCommand("setContext", "tufStriver.activeSolved", true);
        }
      } else if ((await progressStore.getStatus(problem.id)) === "unsolved") {
        await progressStore.setStatus(problem.id, "attempted");
        await treeProvider.reloadStatuses();
        treeProvider.refresh();
        await updateStatusBar();
      }
      const latestStatus = await progressStore.getStatus(problem.id);
      panel.show(problem, details, latestStatus, null, result);
    }

    if (result.accepted) {
      vscode.window.showInformationMessage(`LeetCode Accepted! Runtime: ${result.runtimeDisplay || "N/A"}`);
    } else {
      vscode.window.showWarningMessage(`LeetCode: ${result.statusMsg}`);
    }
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
      const { buildSolutionPath } = require("./solutionFiles");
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
    vscode.commands.registerCommand("tufStriver.submitToGfg", (arg) => handleSubmitToGfg(arg)),
    vscode.commands.registerCommand("tufStriver.submitToCodeforces", (arg) => handleSubmitToCodeforces(arg)),
    vscode.commands.registerCommand("tufStriver.matchLeetCode", (arg) => handleMatchPlatform(arg)),
    vscode.commands.registerCommand("tufStriver.leetcodeSignIn", () => signInToLeetCode(context.secrets)),
    vscode.commands.registerCommand("tufStriver.leetcodeSignOut", () => signOutFromLeetCode(context.secrets)),
    vscode.commands.registerCommand("tufStriver.openInBrowser", (arg) => handleOpenInBrowser(arg)),
    vscode.commands.registerCommand("tufStriver.markSolved", (arg) => setProblemStatus(arg, "solved")),
    vscode.commands.registerCommand("tufStriver.markUnsolved", (arg) => setProblemStatus(arg, "unsolved")),
    vscode.commands.registerCommand("tufStriver.pickLanguage", () => handlePickLanguage()),
    vscode.commands.registerCommand("tufStriver.organizeFolder", () => handleOrganizeFolder())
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
