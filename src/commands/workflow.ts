import * as fs from "fs";
import * as https from "https";
import * as path from "path";
import * as vscode from "vscode";
import { primaryView, sheetCatalog } from "../data/sheetCatalog";
import { decorationProvider, explorerTreeProvider, TufTreeNode } from "../explorer/explorerTreeProvider";
import {
  buildTufSolutionPath,
  detectLanguageFromPath,
  extractSubmissionCode,
  isSupportedFile,
  isWholeProgram,
  LANGUAGE_SPECS,
  renderTufSolutionContent,
} from "../runner/languages";
import { globalState } from "../state/globalState";
import { PracticeTracker } from "../tracker/practiceTracker";
import { Difficulty, JudgeProblemMeta, LanguageKey, SortStrategy, TufProblem } from "../types";
import { judgeViewProvider } from "../webview/judgeViewProvider";
import { previewProvider } from "../webview/previewProvider";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const {
  fetchProblemDetails,
  searchLeetCodeCandidates,
  searchGfgCandidates,
  searchCodeforcesCandidates,
  parseUrlInfo,
} = require("../../lib/problemFetcher");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { signInToLeetCode, signOutFromLeetCode } = require("../../lib/leetcodeSubmit");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const browserHelper = require("../../lib/practice/browserHelper");

const SORT_OPTIONS: SortStrategy[] = [
  "Default",
  "Difficulty (Easy -> Hard)",
  "Difficulty (Hard -> Easy)",
  "Name (A -> Z)",
];

const SITE_NAMES: Record<string, string> = {
  leetcode: "LeetCode",
  gfg: "GeeksforGeeks",
  codeforces: "Codeforces",
  takeuforward: "takeUforward",
  cses: "CSES",
};

function postHttpsJson(url: string, headers: Record<string, string>, payloadObj: unknown): Promise<any> {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(payloadObj);
    const req = https.request(
      url,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Mozilla/5.0",
          ...headers,
        },
        timeout: 15000,
      },
      (res) => {
        const chunks: Buffer[] = [];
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

export class WorkflowController {
  private context!: vscode.ExtensionContext;
  private tracker!: PracticeTracker;
  private onProgressUpdated?: () => void;

  initialize(
    context: vscode.ExtensionContext,
    tracker: PracticeTracker,
    onProgressUpdated?: () => void
  ): void {
    this.context = context;
    this.tracker = tracker;
    this.onProgressUpdated = onProgressUpdated;
  }

  private getConfig(): vscode.WorkspaceConfiguration {
    return vscode.workspace.getConfiguration("tuf");
  }

  resolveProblem(arg?: any): TufProblem | null {
    if (arg instanceof TufTreeNode && arg.problem) return arg.problem;
    if (arg && typeof arg === "object" && typeof arg.id === "string" && typeof arg.title === "string") {
      return arg as TufProblem;
    }
    if (arg instanceof vscode.Uri && arg.scheme === "file") {
      const mapped = globalState.getFileProblemId(arg.fsPath);
      if (mapped) return sheetCatalog.findProblemById(mapped);
      return sheetCatalog.findProblemByFilePath(arg.fsPath);
    }
    const editor = vscode.window.activeTextEditor;
    if (editor && editor.document.uri.scheme === "file") {
      const mapped = globalState.getFileProblemId(editor.document.uri.fsPath);
      if (mapped) return sheetCatalog.findProblemById(mapped);
      const byPath = sheetCatalog.findProblemByFilePath(editor.document.uri.fsPath);
      if (byPath) return byPath;
    }
    return judgeViewProvider.getCurrentProblem();
  }

  private async loadDetails(problem: TufProblem, forceRefresh = false): Promise<any> {
    return fetchProblemDetails(primaryView(problem), globalState.asFetcherCacheStore(), forceRefresh);
  }

  async previewProblem(arg?: any, forceRefresh = false, isSideMode = false): Promise<void> {
    const problem = this.resolveProblem(arg);
    if (!problem) {
      vscode.window.showInformationMessage("Select a TUF Striver problem or open a Striver solution file first.");
      return;
    }
    const details = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `Loading ${problem.title}...`, cancellable: false },
      () => this.loadDetails(problem, forceRefresh)
    );
    previewProvider.show(problem, details, isSideMode);
  }

  private async pickLanguage(): Promise<LanguageKey | null> {
    const cfg = this.getConfig();
    const pref = cfg.get<string>("general.defaultLanguage", "cpp");
    if (pref && pref !== "none" && pref in LANGUAGE_SPECS) {
      return pref as LanguageKey;
    }
    const order = cfg
      .get<string>("general.menuChoices", "cpp python java javascript c rust go ruby csharp")
      .split(/\s+/)
      .filter((k): k is LanguageKey => k in LANGUAGE_SPECS);
    const allKeys = Array.from(new Set([...order, ...(Object.keys(LANGUAGE_SPECS) as LanguageKey[])]));
    const picked = await vscode.window.showQuickPick(
      allKeys.map((k) => ({
        label: LANGUAGE_SPECS[k].label,
        description: `.${LANGUAGE_SPECS[k].extension}`,
        key: k,
      })),
      { placeHolder: "Select language for this TUF Striver solution" }
    );
    return picked ? picked.key : null;
  }

  async showProblem(arg?: any, forceRefresh = false): Promise<void> {
    const problem = this.resolveProblem(arg);
    if (!problem) {
      vscode.window.showInformationMessage("Select a TUF Striver problem first.");
      return;
    }
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!root) {
      vscode.window.showInformationMessage("Open a workspace folder first.");
      return;
    }
    const lang = await this.pickLanguage();
    if (!lang) return;

    const details = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `Preparing ${problem.title}...`, cancellable: false },
      () => this.loadDetails(problem, forceRefresh)
    );

    const cfg = this.getConfig();
    const storageFolder = cfg.get<string>("general.workspaceFolder", "Striver");
    const srcPath = buildTufSolutionPath(root, storageFolder, problem, lang);

    const showDesc = cfg.get<string>("showDescription", "In Webview");
    const includeComment = showDesc === "In File Comment" || showDesc === "Both";
    const templatePath = cfg.get<string>("general.defaultLanguageTemplateFileLocation", "");

    if (!fs.existsSync(srcPath)) {
      fs.mkdirSync(path.dirname(srcPath), { recursive: true });
      const content = renderTufSolutionContent(lang, problem, details, { templatePath, includeComment });
      fs.writeFileSync(srcPath, content, "utf8");
    }

    await globalState.setFileProblemMapping(srcPath, problem.id);

    const doc = await vscode.workspace.openTextDocument(srcPath);
    await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);

    const autoShowJudge = cfg.get<boolean>("general.autoShowJudge", true);
    judgeViewProvider.setProblemContext(problem, details, srcPath, autoShowJudge);
    this.tracker.setActiveProblem({ id: problem.id, title: problem.title });

    if (showDesc === "In Webview" || showDesc === "Both") {
      previewProvider.show(problem, details, true);
    }
  }

  async testSolution(arg?: any): Promise<void> {
    if (arg instanceof vscode.Uri && arg.scheme === "file") {
      const doc = await vscode.workspace.openTextDocument(arg);
      await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
    }
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.uri.scheme !== "file" || !isSupportedFile(editor.document.uri.fsPath)) {
      vscode.window.showInformationMessage("Open a supported solution file first.");
      return;
    }
    const meta = await judgeViewProvider.ensureLocalMetaForEditor(editor);
    if (meta) await judgeViewProvider.runAll(meta);
  }

  async openWithCode(problem: TufProblem | null, url: string, filePathOverride?: string, wholeFile = false): Promise<void> {
    let filePath = filePathOverride;
    if (!filePath && vscode.window.activeTextEditor?.document.uri.scheme === "file") {
      filePath = vscode.window.activeTextEditor.document.uri.fsPath;
    }
    let code: string | null = null;
    let language: LanguageKey | undefined;
    if (filePath && fs.existsSync(filePath)) {
      const doc = vscode.workspace.textDocuments.find(
        (d) => d.uri.scheme === "file" && path.resolve(d.uri.fsPath) === path.resolve(filePath!)
      );
      if (doc?.isDirty) await doc.save();
      const source = doc ? doc.getText() : fs.readFileSync(filePath, "utf8");
      language = detectLanguageFromPath(filePath) || "cpp";
      const details = problem ? globalState.getProblem(problem.id) : null;
      const whole = wholeFile || isWholeProgram(details, language);
      code = whole ? source : extractSubmissionCode(source, language);
      if (!code.trim()) code = source;
    }

    await browserHelper.openOnSite(vscode, this.context, {
      url,
      code,
      language,
      siteName: SITE_NAMES[parseUrlInfo(url).platform] || "the problem page",
      configSection: "tuf",
      commandPrefix: "tuf",
      label: "TUF",
    });
  }

  async submitSolution(arg?: any): Promise<void> {
    let meta: JudgeProblemMeta | null = null;
    let srcPath: string | undefined;
    if (arg && typeof arg === "object" && typeof arg.srcPath === "string") {
      meta = arg as JudgeProblemMeta;
      srcPath = meta.srcPath;
    } else if (arg instanceof vscode.Uri && arg.scheme === "file") {
      srcPath = arg.fsPath;
    }

    const problem = this.resolveProblem(arg);
    if (!problem) {
      if (meta?.url?.startsWith("http")) {
        await this.openWithCode(null, meta.url, srcPath, true);
      } else {
        vscode.window.showInformationMessage("No TUF Striver problem associated with the active file.");
      }
      return;
    }
    await this.quickOpenPlatform(problem, srcPath);
  }

  async submitToLeetCode(arg?: any): Promise<void> {
    const problem = this.resolveProblem(arg);
    if (!problem) return;
    if (!problem.leetcodeUrl) {
      const m = await this.matchPlatform(problem, "leetcode");
      if (!m?.leetcodeUrl) return;
    }
    await this.openWithCode(problem, problem.leetcodeUrl);
  }

  async submitToTuf(arg?: any): Promise<void> {
    const problem = this.resolveProblem(arg);
    if (!problem) return;
    const url = problem.tufUrl || (problem.url.includes("takeuforward.org") ? problem.url : problem.blogUrl);
    if (!url) {
      vscode.window.showWarningMessage(`No takeUforward link available for "${problem.title}".`);
      return;
    }
    await this.openWithCode(problem, url);
  }

  async submitToGfg(arg?: any): Promise<void> {
    const problem = this.resolveProblem(arg);
    if (!problem) return;
    if (!problem.gfgUrl) {
      const m = await this.matchPlatform(problem, "gfg");
      if (!m?.gfgUrl) return;
    }
    await this.openWithCode(problem, problem.gfgUrl);
  }

  async submitToCodeforces(arg?: any): Promise<void> {
    const problem = this.resolveProblem(arg);
    if (!problem) return;
    if (!problem.codeforcesUrl) {
      const m = await this.matchPlatform(problem, "codeforces");
      if (!m?.codeforcesUrl) return;
    }
    const url = problem.contestId ? `https://codeforces.com/contest/${problem.contestId}/submit` : problem.codeforcesUrl;
    await this.openWithCode(problem, url, undefined, true);
  }

  async quickOpenPlatform(arg?: any, filePathOverride?: string): Promise<void> {
    const problem = this.resolveProblem(arg);
    if (!problem) return;
    const options: Array<{ label: string; description: string; run: () => Promise<void> }> = [];
    if (problem.leetcodeUrl) options.push({ label: "LeetCode", description: problem.leetcodeUrl, run: () => this.openWithCode(problem, problem.leetcodeUrl, filePathOverride) });
    if (problem.gfgUrl) options.push({ label: "GeeksforGeeks", description: problem.gfgUrl, run: () => this.openWithCode(problem, problem.gfgUrl, filePathOverride) });
    if (problem.tufUrl || problem.blogUrl) {
      const u = problem.tufUrl || problem.blogUrl;
      options.push({ label: "takeUforward", description: u, run: () => this.openWithCode(problem, u, filePathOverride) });
    }
    if (problem.codeforcesUrl) {
      const u = problem.contestId ? `https://codeforces.com/contest/${problem.contestId}/submit` : problem.codeforcesUrl;
      options.push({ label: "Codeforces", description: u, run: () => this.openWithCode(problem, u, filePathOverride, true) });
    }
    if (problem.csesUrl) options.push({ label: "CSES", description: problem.csesUrl, run: () => this.openWithCode(problem, problem.csesUrl, filePathOverride, true) });

    if (options.length === 0) {
      vscode.window.showWarningMessage(`No platform link available for "${problem.title}".`);
      return;
    }
    if (options.length === 1) {
      await options[0].run();
      return;
    }
    const picked = await vscode.window.showQuickPick(options, { placeHolder: `Submit / Open "${problem.title}" on:` });
    if (picked) await picked.run();
  }

  async matchPlatform(arg?: any, forcedPlatform = ""): Promise<any> {
    const problem = this.resolveProblem(arg);
    if (!problem) return null;
    let platform = forcedPlatform;
    if (!platform) {
      const pick = await vscode.window.showQuickPick(
        [
          { label: "$(code) LeetCode", value: "leetcode" },
          { label: "$(symbol-method) GeeksforGeeks", value: "gfg" },
          { label: "$(flame) Codeforces", value: "codeforces" },
        ],
        { placeHolder: `Match "${problem.title}" on:` }
      );
      if (!pick) return null;
      platform = pick.value;
    }
    const query = await vscode.window.showInputBox({
      prompt: `Search ${platform.toUpperCase()} for "${problem.title}"`,
      value: problem.title,
    });
    if (!query) return null;

    let match: any = null;
    if (platform === "leetcode") {
      const cands = await searchLeetCodeCandidates(query, 15);
      const picked = await vscode.window.showQuickPick(
        cands.map((c: any) => ({ label: `#${c.frontendQuestionId}. ${c.title}`, description: `${c.difficulty} · ${c.titleSlug}`, c })),
        { placeHolder: "Select LeetCode match" }
      );
      if (!picked) return null;
      const c: any = (picked as any).c;
      match = { leetcodeUrl: `https://leetcode.com/problems/${c.titleSlug}/`, leetcodeSlug: c.titleSlug, leetcodeId: c.frontendQuestionId, leetcodeQuestionId: c.questionId, topicTags: c.topicTags };
    } else if (platform === "gfg") {
      const cands = await searchGfgCandidates(query, 15);
      const picked = await vscode.window.showQuickPick(
        cands.map((c: any) => ({ label: c.title, description: `${c.difficulty} · ${c.slug}`, c })),
        { placeHolder: "Select GeeksforGeeks match" }
      );
      if (!picked) return null;
      const c: any = (picked as any).c;
      match = { gfgUrl: c.url, gfgSlug: c.slug, topicTags: c.topicTags };
    } else if (platform === "codeforces") {
      const cands = await searchCodeforcesCandidates(query, 15);
      const picked = await vscode.window.showQuickPick(
        cands.map((c: any) => ({ label: `${c.contestId}${c.index}. ${c.title}`, description: c.rating ? `Rating ${c.rating}` : "", c })),
        { placeHolder: "Select Codeforces match" }
      );
      if (!picked) return null;
      const c: any = (picked as any).c;
      match = { codeforcesUrl: c.url, contestId: c.contestId, problemIndex: c.index, rating: c.rating, topicTags: c.tags };
    }

    if (!match) return null;
    const existing = globalState.getCustomMatch(problem.id) || {};
    const combined = { ...existing, ...match };
    await globalState.setCustomMatch(problem.id, combined);
    sheetCatalog.applyCustomMatch(problem.id, combined);
    Object.assign(problem, combined);
    explorerTreeProvider.refresh();
    await this.previewProblem(problem, true);
    return combined;
  }

  async searchProblem(): Promise<void> {
    const statuses = globalState.getAllStatuses();
    const favs = globalState.getAllFavorites();
    const all = sheetCatalog.getAllProblems();
    const picks = all.map((p) => {
      const s = statuses[p.id] === "solved" ? "$(check) " : "";
      const f = favs[p.id] ? "★ " : "";
      return {
        label: `${s}${f}${p.title}`,
        description: `${p.sheetType.toUpperCase()} · ${p.difficulty}${p.leetcodeId ? ` · LC #${p.leetcodeId}` : ""}`,
        detail: `${p.groupName}${p.subtopicName ? ` > ${p.subtopicName}` : ""}`,
        problem: p,
      };
    });
    const chosen = await vscode.window.showQuickPick(picks, {
      matchOnDescription: true,
      matchOnDetail: true,
      placeHolder: `Search across ${all.length} TUF Striver problems...`,
    });
    if (chosen) await this.previewProblem(chosen.problem);
  }

  async pickOne(): Promise<void> {
    const statuses = globalState.getAllStatuses();
    const primary = sheetCatalog.getPrimaryProblems();
    const mode = await vscode.window.showQuickPick(
      [
        { label: "$(sparkle) Random Unsolved Problem", mode: "unsolved" },
        { label: "$(symbol-misc) Random Problem (Any)", mode: "any" },
        { label: "$(layers) Pick by Difficulty", mode: "diff" },
        { label: "$(tag) Pick by Topic / Pattern", mode: "tag" },
      ],
      { placeHolder: "Pick One — Choose selection mode" }
    );
    if (!mode) return;
    let pool = primary;
    if (mode.mode === "unsolved") {
      const u = primary.filter((p) => statuses[p.id] !== "solved");
      pool = u.length ? u : primary;
    } else if (mode.mode === "diff") {
      const d = await vscode.window.showQuickPick(["Easy", "Medium", "Hard"], { placeHolder: "Select difficulty" });
      if (!d) return;
      const u = primary.filter((p) => p.difficulty === d && statuses[p.id] !== "solved");
      pool = u.length ? u : primary.filter((p) => p.difficulty === d);
    } else if (mode.mode === "tag") {
      const tags = sheetCatalog.getAvailableTags();
      const t = await vscode.window.showQuickPick(
        tags.map((x) => ({ label: x.tag, description: `${x.count}` })),
        { placeHolder: "Select tag" }
      );
      if (!t) return;
      const u = primary.filter((p) => [...(p.topicTags || []), ...(p.patternTags || [])].includes(t.label));
      pool = u.length ? u : primary;
    }
    if (!pool.length) return;
    await this.previewProblem(pool[Math.floor(Math.random() * pool.length)]);
  }

  async filterByDifficulty(): Promise<void> {
    const picked = await vscode.window.showQuickPick(["All", "Easy", "Medium", "Hard"], {
      placeHolder: `Current difficulty filter: ${explorerTreeProvider.difficultyFilter}`,
    });
    if (picked) explorerTreeProvider.setDifficultyFilter(picked as Difficulty | "All");
  }

  async filterByTag(): Promise<void> {
    const tags = sheetCatalog.getAvailableTags();
    const picked = await vscode.window.showQuickPick(
      [{ label: "All", description: "Clear tag filter" }, ...tags.map((t) => ({ label: t.tag, description: `${t.count}` }))],
      { placeHolder: `Current tag filter: ${explorerTreeProvider.tagFilter}` }
    );
    if (picked) explorerTreeProvider.setTagFilter(picked.label);
  }

  async sortProblems(): Promise<void> {
    const current = this.getConfig().get<SortStrategy>("problems.sortStrategy", "Default");
    const picked = await vscode.window.showQuickPick(
      SORT_OPTIONS.map((s) => ({ label: `${s === current ? "$(check) " : "    "}${s}`, s })),
      { placeHolder: "Select problem sort strategy" }
    );
    if (!picked || picked.s === current) return;
    await this.getConfig().update("problems.sortStrategy", picked.s, vscode.ConfigurationTarget.Global);
    explorerTreeProvider.refresh();
  }

  async toggleHideSolved(): Promise<void> {
    const curr = this.getConfig().get<boolean>("hideSolved", false);
    await this.getConfig().update("hideSolved", !curr, vscode.ConfigurationTarget.Global);
    explorerTreeProvider.refresh();
  }

  async switchDefaultLanguage(): Promise<void> {
    const current = this.getConfig().get<string>("general.defaultLanguage", "cpp");
    const items = [
      { label: `${current === "none" ? "$(check) " : "    "}Prompt every time (none)`, value: "none" },
      ...(Object.keys(LANGUAGE_SPECS) as LanguageKey[]).map((k) => ({
        label: `${current === k ? "$(check) " : "    "}${LANGUAGE_SPECS[k].label} (.${LANGUAGE_SPECS[k].extension})`,
        value: k,
      })),
    ];
    const picked = await vscode.window.showQuickPick(items, { placeHolder: "Select default programming language" });
    if (!picked) return;
    await this.getConfig().update("general.defaultLanguage", picked.value, vscode.ConfigurationTarget.Global);
    vscode.window.showInformationMessage(`TUF Striver default language set to: ${picked.value}`);
  }

  async setFavorite(arg: any, on: boolean): Promise<void> {
    const p = this.resolveProblem(arg);
    if (!p) return;
    await globalState.setFavorite(p, on);
    explorerTreeProvider.refresh();
  }

  async toggleFavorite(arg?: any): Promise<void> {
    const p = this.resolveProblem(arg);
    if (!p) return;
    await globalState.setFavorite(p, !globalState.isFavorite(p.id));
    explorerTreeProvider.refresh();
  }

  async toggleSolved(arg?: any): Promise<void> {
    const p = this.resolveProblem(arg);
    if (!p) return;
    const next = globalState.getStatus(p.id) === "solved" ? "unsolved" : "solved";
    await globalState.setStatus(p.id, next);
    if (next === "solved") this.tracker.markSolved(p.id, p.title);
    else this.tracker.markUnsolved(p.id);
    explorerTreeProvider.refresh();
    decorationProvider.refresh();
    this.onProgressUpdated?.();
  }

  async organizeFolder(): Promise<void> {
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!root) return;
    const folder = this.getConfig().get<string>("general.workspaceFolder", "Striver");
    const baseDir = path.join(root, folder);
    if (!fs.existsSync(baseDir)) return;
    let moved = 0;
    for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const fullPath = path.join(baseDir, entry.name);
      const base = path.basename(entry.name, path.extname(entry.name)).toLowerCase();
      const matched = sheetCatalog.findProblemById(base);
      if (!matched) continue;
      const lang = detectLanguageFromPath(fullPath) || "cpp";
      const target = buildTufSolutionPath(root, folder, matched, lang);
      if (path.resolve(target) === path.resolve(fullPath) || fs.existsSync(target)) continue;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.renameSync(fullPath, target);
      moved++;
    }
    vscode.window.showInformationMessage(`Organized ${moved} matching file(s) inside "${folder}".`);
  }

  async syncLeetCodeProfile(): Promise<void> {
    const cfg = this.getConfig();
    const def = cfg.get<string>("leetcodeUsername", "sky_13");
    const user = await vscode.window.showInputBox({ prompt: "Enter public LeetCode username", value: def || "sky_13" });
    if (!user?.trim()) return;
    const clean = user.trim();
    if (clean !== def) await cfg.update("leetcodeUsername", clean, vscode.ConfigurationTarget.Global);

    const slugSet = new Set<string>();
    const json = await postHttpsJson(
      "https://leetcode.com/graphql",
      { Referer: "https://leetcode.com/" },
      {
        query: "query($u:String!,$limit:Int!){ recentAcSubmissionList(username:$u,limit:$limit){ titleSlug } }",
        variables: { u: clean, limit: 100 },
      }
    );
    for (const r of json?.data?.recentAcSubmissionList || []) {
      if (r?.titleSlug) slugSet.add(String(r.titleSlug).toLowerCase());
    }
    let marked = 0;
    for (const p of sheetCatalog.getAllProblems()) {
      const s = String(p.leetcodeSlug || "").toLowerCase();
      if (s && slugSet.has(s) && globalState.getStatus(p.id) !== "solved") {
        await globalState.setStatus(p.id, "solved");
        marked++;
      }
    }
    explorerTreeProvider.refresh();
    decorationProvider.refresh();
    this.onProgressUpdated?.();
    vscode.window.showInformationMessage(`Synced ${slugSet.size} recent LeetCode AC(s) for "${clean}". Marked ${marked} new solved.`);
  }

  async syncGfgProfile(): Promise<void> {
    const cfg = this.getConfig();
    const def = cfg.get<string>("gfgUsername", "");
    const handle = await vscode.window.showInputBox({ prompt: "Enter GeeksforGeeks handle", value: def });
    if (!handle?.trim()) return;
    const clean = handle.trim();
    if (clean !== def) await cfg.update("gfgUsername", clean, vscode.ConfigurationTarget.Global);

    const json = await postHttpsJson("https://practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/", {}, { handle: clean, requestType: "", year: "", month: "" });
    if (json?.status !== "success") {
      vscode.window.showErrorMessage(`Could not load GfG submissions for "${clean}".`);
      return;
    }
    const gfgSlugs = new Set<string>();
    for (const bucket of Object.values(json.result || {}) as any[]) {
      if (!bucket || typeof bucket !== "object") continue;
      for (const item of Object.values(bucket) as any[]) {
        if (item?.slug) gfgSlugs.add(String(item.slug).trim().toLowerCase());
      }
    }
    let marked = 0;
    for (const p of sheetCatalog.getAllProblems()) {
      const s = String(p.gfgSlug || "").toLowerCase();
      if (s && gfgSlugs.has(s) && globalState.getStatus(p.id) !== "solved") {
        await globalState.setStatus(p.id, "solved");
        marked++;
      }
    }
    explorerTreeProvider.refresh();
    decorationProvider.refresh();
    this.onProgressUpdated?.();
    vscode.window.showInformationMessage(`Synced ${gfgSlugs.size} GfG solved problem(s) for "${clean}". Marked ${marked} new solved.`);
  }

  async leetcodeSignIn(): Promise<void> {
    await signInToLeetCode(globalState.getSecrets());
  }

  async leetcodeSignOut(): Promise<void> {
    await signOutFromLeetCode(globalState.getSecrets());
  }

  async clearCache(): Promise<void> {
    await globalState.clearProblemCache();
    vscode.window.showInformationMessage("TUF Striver problem cache cleared.");
  }
}

export const workflow = new WorkflowController();
