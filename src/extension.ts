import * as vscode from "vscode";
import { workflow } from "./commands/workflow";
import { sheetCatalog } from "./data/sheetCatalog";
import { decorationProvider, explorerTreeProvider } from "./explorer/explorerTreeProvider";
import { globalState } from "./state/globalState";
import { PracticeTracker } from "./tracker/practiceTracker";
import { judgeViewProvider, JudgeViewProvider } from "./webview/judgeViewProvider";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const browserHelper = require("../lib/practice/browserHelper");

export function activate(context: vscode.ExtensionContext): void {
  globalState.initialize(context);
  sheetCatalog.initialize(context.extensionPath);
  explorerTreeProvider.initialize(context);

  const customMatches = globalState.getAllCustomMatches();
  for (const [id, match] of Object.entries(customMatches)) {
    sheetCatalog.applyCustomMatch(id, match);
  }

  const tracker = new PracticeTracker(context, {
    configSection: "tuf",
    commandPrefix: "tuf",
    label: "TUF",
    shortPrefix: "TUF ",
    startButtonText: "$(target) TUF Session",
    priority: 46,
  });

  const progressBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  progressBar.command = "tuf.searchProblem";
  progressBar.tooltip = "Search Striver A2Z, SDE Sheet, Planly & Pattern Mastery problems";

  const updateSheetStatusBar = () => {
    const statuses = globalState.getAllStatuses();
    const count = (groups: typeof sheetCatalog.a2zGroups) => {
      let solved = 0;
      let total = 0;
      for (const g of groups) {
        for (const q of g.questions) {
          total++;
          if (statuses[q.id] === "solved") solved++;
        }
      }
      return { solved, total };
    };
    const a2z = count(sheetCatalog.a2zGroups);
    const sde = count(sheetCatalog.sdeGroups);
    const mark = count(sheetCatalog.planlyMarkGroups);
    const pm = count(sheetCatalog.patternMasteryGroups);
    progressBar.text = `$(mortar-board) A2Z: ${a2z.solved}/${a2z.total} · SDE: ${sde.solved}/${sde.total} · Planly: ${mark.solved}/${mark.total} · Patterns: ${pm.solved}/${pm.total}`;
    progressBar.show();
  };

  workflow.initialize(context, tracker, updateSheetStatusBar);

  judgeViewProvider.configureCallbacks({
    onShowDescription: async (meta) => {
      const p = sheetCatalog.findProblemById(meta.problemId);
      if (p) await workflow.previewProblem(p, false, true);
    },
    onSubmitRequested: async (meta) => {
      await workflow.submitSolution(meta);
    },
    onCreateLocalRequested: async () => {
      await judgeViewProvider.ensureLocalMetaForEditor();
    },
    onAllPassed: async (meta) => {
      if (!meta.local && meta.problemId) {
        const autoMark = vscode.workspace.getConfiguration("tuf").get<boolean>("autoMarkSolved", true);
        if (autoMark) {
          await globalState.setStatus(meta.problemId, "solved");
          tracker.markSolved(meta.problemId, meta.title);
        } else if (globalState.getStatus(meta.problemId) === "unsolved") {
          await globalState.setStatus(meta.problemId, "attempted");
        }
        explorerTreeProvider.refresh();
        decorationProvider.refresh();
        updateSheetStatusBar();
      }
    },
  });

  const treeView = vscode.window.createTreeView("tufExplorer", {
    treeDataProvider: explorerTreeProvider,
    showCollapseAll: true,
  });

  const syncEditor = async (editor?: vscode.TextEditor) => {
    await judgeViewProvider.syncFromActiveEditor(editor);
    const p = judgeViewProvider.getCurrentProblem();
    if (p) {
      tracker.setActiveProblem({ id: p.id, title: p.title });
    } else {
      tracker.setActiveProblem(null);
    }
  };

  context.subscriptions.push(
    treeView,
    progressBar,
    vscode.window.registerFileDecorationProvider(decorationProvider),
    vscode.window.registerWebviewViewProvider(JudgeViewProvider.viewType, judgeViewProvider, {
      webviewOptions: {
        retainContextWhenHidden: vscode.workspace
          .getConfiguration("tuf")
          .get<boolean>("general.retainWebviewContext", true),
      },
    }),
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      void syncEditor(editor);
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("tuf.hideSolved") || e.affectsConfiguration("tuf.problems.sortStrategy")) {
        explorerTreeProvider.refresh();
      }
      if (e.affectsConfiguration("tuf.colorizeProblems")) {
        decorationProvider.refresh();
      }
      if (e.affectsConfiguration("tuf.timer") || e.affectsConfiguration("tuf.session")) {
        tracker.render();
      }
    }),
    vscode.commands.registerCommand("tuf.refreshExplorer", () => {
      explorerTreeProvider.refresh();
      decorationProvider.refresh();
      updateSheetStatusBar();
    }),
    vscode.commands.registerCommand("tuf.searchProblem", () => workflow.searchProblem()),
    vscode.commands.registerCommand("tuf.pickOne", () => workflow.pickOne()),
    vscode.commands.registerCommand("tuf.sortProblems", () => workflow.sortProblems()),
    vscode.commands.registerCommand("tuf.toggleHideSolved", () => workflow.toggleHideSolved()),
    vscode.commands.registerCommand("tuf.filterByDifficulty", () => workflow.filterByDifficulty()),
    vscode.commands.registerCommand("tuf.filterByTag", () => workflow.filterByTag()),
    vscode.commands.registerCommand("tuf.clearFilters", () => explorerTreeProvider.clearFilters()),
    vscode.commands.registerCommand("tuf.previewProblem", (arg, force, side) => workflow.previewProblem(arg, Boolean(force), Boolean(side))),
    vscode.commands.registerCommand("tuf.showProblem", (arg) => workflow.showProblem(arg)),
    vscode.commands.registerCommand("tuf.testSolution", (arg) => workflow.testSolution(arg)),
    vscode.commands.registerCommand("tuf.submitSolution", (arg) => workflow.submitSolution(arg)),
    vscode.commands.registerCommand("tuf.submitToLeetCode", (arg) => workflow.submitToLeetCode(arg)),
    vscode.commands.registerCommand("tuf.submitToTuf", (arg) => workflow.submitToTuf(arg)),
    vscode.commands.registerCommand("tuf.submitToGfg", (arg) => workflow.submitToGfg(arg)),
    vscode.commands.registerCommand("tuf.submitToCodeforces", (arg) => workflow.submitToCodeforces(arg)),
    vscode.commands.registerCommand("tuf.quickOpenPlatform", (arg) => workflow.quickOpenPlatform(arg)),
    vscode.commands.registerCommand("tuf.matchPlatform", (arg) => workflow.matchPlatform(arg)),
    vscode.commands.registerCommand("tuf.addFavorite", (arg) => workflow.setFavorite(arg, true)),
    vscode.commands.registerCommand("tuf.removeFavorite", (arg) => workflow.setFavorite(arg, false)),
    vscode.commands.registerCommand("tuf.toggleFavorite", (arg) => workflow.toggleFavorite(arg)),
    vscode.commands.registerCommand("tuf.toggleSolved", (arg) => workflow.toggleSolved(arg)),
    vscode.commands.registerCommand("tuf.switchDefaultLanguage", () => workflow.switchDefaultLanguage()),
    vscode.commands.registerCommand("tuf.organizeFolder", () => workflow.organizeFolder()),
    vscode.commands.registerCommand("tuf.syncLeetCodeProfile", () => workflow.syncLeetCodeProfile()),
    vscode.commands.registerCommand("tuf.syncGfgProfile", () => workflow.syncGfgProfile()),
    vscode.commands.registerCommand("tuf.leetcodeSignIn", () => workflow.leetcodeSignIn()),
    vscode.commands.registerCommand("tuf.leetcodeSignOut", () => workflow.leetcodeSignOut()),
    vscode.commands.registerCommand("tuf.clearCache", () => workflow.clearCache()),
    browserHelper.registerSetupCommand(vscode, context, "tuf", "TUF")
  );

  updateSheetStatusBar();
  if (vscode.window.activeTextEditor) {
    void syncEditor(vscode.window.activeTextEditor);
  }
}

export function deactivate(): void {
  // Handled via context.subscriptions
}
