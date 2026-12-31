import * as path from "path";
import * as vscode from "vscode";
import { platformSlug, sheetCatalog } from "../data/sheetCatalog";
import { globalState } from "../state/globalState";
import { Difficulty, SheetType, SortStrategy, TufGroup, TufProblem, TufSubtopic, TufSuggestedAnchor } from "../types";

const DIFFICULTY_RANK: Record<Difficulty, number> = { Easy: 1, Medium: 2, Hard: 3 };
const SEQUENTIAL_SHEETS = new Set<SheetType>(["a2z", "planly-mark", "pattern-mastery"]);
const FLAT_SHEETS = new Set<SheetType>(["planly-mark", "pattern-mastery"]);

export type TufNodeKind =
  | "favorites"
  | "sheet"
  | "suggested-sheet"
  | "group"
  | "suggested-group"
  | "subtopic"
  | "suggested-subtopic"
  | "suggested-anchor"
  | "difficulty-bucket"
  | "by-difficulty-root"
  | "by-difficulty-leaf"
  | "problem"
  | "message";

export class TufTreeNode extends vscode.TreeItem {
  readonly kind: TufNodeKind;
  readonly sheetType?: SheetType;
  readonly group?: TufGroup;
  readonly subtopic?: TufSubtopic;
  readonly anchor?: TufSuggestedAnchor;
  readonly problems?: TufProblem[];
  readonly problem?: TufProblem;
  readonly difficultyBucket?: Difficulty;
  readonly filteredCount?: number;

  constructor(options: {
    kind: TufNodeKind;
    label: string;
    collapsibleState: vscode.TreeItemCollapsibleState;
    sheetType?: SheetType;
    group?: TufGroup;
    subtopic?: TufSubtopic;
    anchor?: TufSuggestedAnchor;
    problems?: TufProblem[];
    problem?: TufProblem;
    difficultyBucket?: Difficulty;
    filteredCount?: number;
    description?: string;
    tooltip?: string | vscode.MarkdownString;
    iconPath?: string | vscode.ThemeIcon;
    command?: vscode.Command;
    contextValue?: string;
    resourceUri?: vscode.Uri;
  }) {
    super(options.label, options.collapsibleState);
    this.kind = options.kind;
    this.sheetType = options.sheetType;
    this.group = options.group;
    this.subtopic = options.subtopic;
    this.anchor = options.anchor;
    this.problems = options.problems;
    this.problem = options.problem;
    this.difficultyBucket = options.difficultyBucket;
    this.filteredCount = options.filteredCount;
    if (options.description !== undefined) this.description = options.description;
    if (options.tooltip !== undefined) this.tooltip = options.tooltip;
    if (options.iconPath !== undefined) this.iconPath = options.iconPath;
    if (options.command !== undefined) this.command = options.command;
    if (options.contextValue !== undefined) this.contextValue = options.contextValue;
    if (options.resourceUri !== undefined) this.resourceUri = options.resourceUri;
  }
}

export function sortTufProblems(list: TufProblem[], strategy: SortStrategy): TufProblem[] {
  const copy = list.slice();
  switch (strategy) {
    case "Difficulty (Easy -> Hard)":
      return copy.sort((a, b) => {
        const d = DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty];
        return d !== 0 ? d : a.title.localeCompare(b.title);
      });
    case "Difficulty (Hard -> Easy)":
      return copy.sort((a, b) => {
        const d = DIFFICULTY_RANK[b.difficulty] - DIFFICULTY_RANK[a.difficulty];
        return d !== 0 ? d : a.title.localeCompare(b.title);
      });
    case "Name (A -> Z)":
      return copy.sort((a, b) => a.title.localeCompare(b.title));
    case "Default":
    default:
      return copy;
  }
}

export class TufTreeDataProvider implements vscode.TreeDataProvider<TufTreeNode> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<TufTreeNode | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;
  private context: vscode.ExtensionContext | null = null;

  searchQuery = "";
  difficultyFilter: Difficulty | "All" = "All";
  tagFilter = "All";

  initialize(context: vscode.ExtensionContext): void {
    this.context = context;
  }

  refresh(): void {
    this._onDidChangeTreeData.fire(undefined);
  }

  setSearchQuery(q: string): void {
    this.searchQuery = String(q || "").trim();
    this.refresh();
  }

  setDifficultyFilter(d: Difficulty | "All"): void {
    this.difficultyFilter = d || "All";
    this.refresh();
  }

  setTagFilter(tag: string): void {
    this.tagFilter = tag || "All";
    this.refresh();
  }

  clearFilters(): void {
    this.searchQuery = "";
    this.difficultyFilter = "All";
    this.tagFilter = "All";
    this.refresh();
  }

  private matchesFilter(problem: TufProblem, statuses: Record<string, string>, hideSolved: boolean): boolean {
    const status = statuses[problem.id] || "unsolved";
    if (hideSolved && status === "solved") return false;
    if (this.difficultyFilter !== "All" && problem.difficulty !== this.difficultyFilter) return false;
    if (this.tagFilter && this.tagFilter !== "All") {
      const target = this.tagFilter.toLowerCase();
      const tags = [...(problem.topicTags || []), ...(problem.patternTags || [])].map((t) => t.toLowerCase());
      if (!tags.includes(target)) return false;
    }
    if (this.searchQuery) {
      const q = this.searchQuery.toLowerCase();
      const tags = [...(problem.topicTags || []), ...(problem.patternTags || [])].join(" ");
      const hay = `${problem.title} ${problem.id} ${problem.parentTitle || ""} ${problem.leetcodeId || ""} ${platformSlug(problem, "leetcode")} ${problem.groupName} ${problem.subtopicName || ""} ${problem.topic} ${tags}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  private matchesSuggestionFilter(problem: TufProblem, statuses: Record<string, string>): boolean {
    if ((statuses[problem.id] || "unsolved") === "solved") return false;
    return this.matchesFilter(problem, statuses, false);
  }

  getTreeItem(element: TufTreeNode): vscode.TreeItem {
    return element;
  }

  getChildren(element?: TufTreeNode): TufTreeNode[] {
    const cfg = vscode.workspace.getConfiguration("tuf");
    const hideSolved = Boolean(cfg.get<boolean>("hideSolved", false));
    const sortStrategy = cfg.get<SortStrategy>("problems.sortStrategy", "Default");
    const statuses = globalState.getAllStatuses();
    const favorites = globalState.getAllFavorites();

    if (!element) {
      const markTotal = sheetCatalog.planlyMarkGroups.reduce((a, g) => a + g.questions.length, 0);
      const pmTotal = sheetCatalog.patternMasteryGroups.reduce((a, g) => a + g.questions.length, 0);
      const roots: TufTreeNode[] = [
        this.makeFavoritesNode(favorites),
        this.makeSheetNode("a2z", `1. Striver's A2Z DSA Sheet (${sheetCatalog.a2zGroups.length} Steps)`, sheetCatalog.a2zGroups, statuses, hideSolved),
        this.makeSheetNode("sde", `2. Striver's SDE Sheet (${sheetCatalog.sdeGroups.length} Topics)`, sheetCatalog.sdeGroups, statuses, hideSolved),
        this.makeSheetNode("planly-mark", `3. Planly (${markTotal} Items)`, sheetCatalog.planlyMarkGroups, statuses, hideSolved),
        this.makeSheetNode("pattern-mastery", `4. Pattern Mastery (${pmTotal} Items)`, sheetCatalog.patternMasteryGroups, statuses, hideSolved),
      ];
      if (sheetCatalog.a2zSuggestedGroups.length > 0) {
        roots.push(
          this.makeSuggestedSheetNode(
            `5. Suggested Practice A2Z (${sheetCatalog.a2zSuggestedGroups.length} Steps)`,
            sheetCatalog.a2zSuggestedGroups,
            statuses
          )
        );
      }
      roots.push(
        new TufTreeNode({
          kind: "by-difficulty-root",
          label: "By Difficulty",
          description: "Easy / Medium / Hard",
          collapsibleState: vscode.TreeItemCollapsibleState.Collapsed,
          iconPath: new vscode.ThemeIcon("layers"),
          contextValue: "by-difficulty-root",
        })
      );
      return roots;
    }

    if (element.kind === "by-difficulty-root") {
      const seen = new Set<string>();
      const uniquePrimary = sheetCatalog.getPrimaryProblems().filter((p) => {
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        return this.matchesFilter(p, statuses, hideSolved);
      });
      return (["Easy", "Medium", "Hard"] as Difficulty[]).map((diff) => {
        const items = uniquePrimary.filter((p) => p.difficulty === diff);
        return new TufTreeNode({
          kind: "by-difficulty-leaf",
          difficultyBucket: diff,
          problems: items,
          label: diff,
          description: `${items.length}`,
          collapsibleState: vscode.TreeItemCollapsibleState.Collapsed,
          iconPath: vscode.ThemeIcon.Folder,
          contextValue: "difficulty-bucket",
          resourceUri: vscode.Uri.from({
            scheme: "tuf",
            authority: "group",
            path: `/difficulty/${diff}`,
            query: `difficulty=${diff}`,
          }),
        });
      });
    }

    if (element.kind === "by-difficulty-leaf" && element.problems) {
      return sortTufProblems(element.problems, sortStrategy).map((p, i) =>
        this.makeProblemNode(p, i + 1, statuses, favorites)
      );
    }

    if (element.kind === "favorites") {
      const all = sheetCatalog.getAllProblems();
      const favList = Object.entries(favorites)
        .sort((a, b) => (a[1].addedAt || 0) - (b[1].addedAt || 0))
        .map(([id, fav]) => {
          const sameId = all.filter((q) => q.id === id);
          const sameSheet = sameId.filter((q) => q.sheetType === fav.sheetType);
          return (
            sameSheet.find(
              (q) => q.stepNumber === fav.stepNumber && (q.subtopicNumber ?? null) === (fav.subtopicNumber ?? null)
            ) ||
            sameSheet[0] ||
            sameId[0]
          );
        })
        .filter((p): p is TufProblem => Boolean(p))
        .filter((p) => this.matchesFilter(p, statuses, hideSolved));

      if (!favList.length) {
        return [
          new TufTreeNode({
            kind: "message",
            label: "No favourites yet — click ★ next to a problem",
            collapsibleState: vscode.TreeItemCollapsibleState.None,
            iconPath: new vscode.ThemeIcon("star-empty"),
            contextValue: "message",
          }),
        ];
      }
      return sortTufProblems(favList, sortStrategy).map((p, i) =>
        this.makeProblemNode(p, i + 1, statuses, favorites, true)
      );
    }

    if (element.kind === "sheet" && element.sheetType) {
      const groups = this.getGroupsForSheet(element.sheetType);
      if (FLAT_SHEETS.has(element.sheetType)) {
        const flat: TufProblem[] = [];
        for (const g of groups) {
          for (const q of g.questions) {
            if (this.matchesFilter(q, statuses, hideSolved)) flat.push(q);
          }
        }
        return sortTufProblems(flat, sortStrategy).map((p) =>
          this.makeProblemNode(p, p.orderIndex, statuses, favorites)
        );
      }
      return groups
        .map((g) => this.makeGroupNode(g, statuses, hideSolved))
        .filter((n) => (n.filteredCount || 0) > 0);
    }

    if (element.kind === "group" && element.group) {
      const g = element.group;
      if (g.subtopics.length > 0) {
        return g.subtopics
          .map((sub) => this.makeSubtopicNode(sub, statuses, hideSolved))
          .filter((n) => (n.filteredCount || 0) > 0);
      }
      const filtered = g.questions.filter((q) => this.matchesFilter(q, statuses, hideSolved));
      if (SEQUENTIAL_SHEETS.has(g.sheetType)) {
        return sortTufProblems(filtered, sortStrategy).map((p) =>
          this.makeProblemNode(p, p.orderIndex, statuses, favorites)
        );
      }
      return (["Easy", "Medium", "Hard"] as Difficulty[])
        .map((diff) => this.makeDifficultyBucketNode(filtered, diff, statuses))
        .filter((n) => (n.problems?.length || 0) > 0);
    }

    if (element.kind === "subtopic" && element.subtopic) {
      const sub = element.subtopic;
      const filtered = sub.questions.filter((q) => this.matchesFilter(q, statuses, hideSolved));
      if (SEQUENTIAL_SHEETS.has(sub.sheetType)) {
        return sortTufProblems(filtered, sortStrategy).map((p) =>
          this.makeProblemNode(p, p.orderIndex, statuses, favorites)
        );
      }
      return (["Easy", "Medium", "Hard"] as Difficulty[])
        .map((diff) => this.makeDifficultyBucketNode(filtered, diff, statuses))
        .filter((n) => (n.problems?.length || 0) > 0);
    }

    if (element.kind === "difficulty-bucket" && element.problems) {
      return sortTufProblems(element.problems, sortStrategy).map((p, i) =>
        this.makeProblemNode(p, i + 1, statuses, favorites)
      );
    }

    if (element.kind === "suggested-sheet") {
      return sheetCatalog.a2zSuggestedGroups
        .map((g) => this.makeSuggestedStepNode(g, statuses))
        .filter((n) => (n.filteredCount || 0) > 0);
    }

    if (element.kind === "suggested-group" && element.group) {
      const g = element.group;
      if (g.subtopics.length > 0) {
        return g.subtopics
          .map((sub) => this.makeSuggestedSubtopicNode(sub, statuses))
          .filter((n) => (n.filteredCount || 0) > 0);
      }
      return (g.anchors || [])
        .map((a) => this.makeSuggestedAnchorNode(a, statuses))
        .filter((n) => (n.filteredCount || 0) > 0);
    }

    if (element.kind === "suggested-subtopic" && element.subtopic) {
      return (element.subtopic.anchors || [])
        .map((a) => this.makeSuggestedAnchorNode(a, statuses))
        .filter((n) => (n.filteredCount || 0) > 0);
    }

    if (element.kind === "suggested-anchor" && element.anchor) {
      const list = element.anchor.suggestions.filter((s) => this.matchesSuggestionFilter(s, statuses));
      return sortTufProblems(list, sortStrategy).map((p, i) =>
        this.makeProblemNode(p, i + 1, statuses, favorites)
      );
    }

    return [];
  }

  private getGroupsForSheet(sheetType: SheetType): TufGroup[] {
    switch (sheetType) {
      case "a2z":
        return sheetCatalog.a2zGroups;
      case "sde":
        return sheetCatalog.sdeGroups;
      case "planly-mark":
        return sheetCatalog.planlyMarkGroups;
      case "pattern-mastery":
        return sheetCatalog.patternMasteryGroups;
      default:
        return [];
    }
  }

  private makeFavoritesNode(favorites: Record<string, any>): TufTreeNode {
    const count = Object.keys(favorites).length;
    return new TufTreeNode({
      kind: "favorites",
      label: "Favourites ★",
      description: count > 0 ? String(count) : "star a problem to add it",
      collapsibleState: count > 0 ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed,
      iconPath: new vscode.ThemeIcon("star-full", new vscode.ThemeColor("charts.yellow")),
      contextValue: "favorites",
    });
  }

  private makeSheetNode(
    sheetType: SheetType,
    label: string,
    groups: TufGroup[],
    statuses: Record<string, string>,
    hideSolved: boolean
  ): TufTreeNode {
    let total = 0;
    let solved = 0;
    for (const g of groups) {
      for (const q of g.questions) {
        if (!this.matchesFilter(q, statuses, hideSolved)) continue;
        total++;
        if (statuses[q.id] === "solved") solved++;
      }
    }
    const icons: Record<string, string> = {
      a2z: "mortar-board",
      sde: "briefcase",
      "planly-mark": "calendar",
      "pattern-mastery": "layers",
    };
    return new TufTreeNode({
      kind: "sheet",
      sheetType,
      label,
      description: `${solved}/${total}`,
      collapsibleState: vscode.TreeItemCollapsibleState.Collapsed,
      iconPath: new vscode.ThemeIcon(icons[sheetType] || "folder"),
      contextValue: "sheet",
    });
  }

  private makeGroupNode(g: TufGroup, statuses: Record<string, string>, hideSolved: boolean): TufTreeNode {
    const filtered = g.questions.filter((q) => this.matchesFilter(q, statuses, hideSolved));
    const solved = filtered.filter((q) => statuses[q.id] === "solved").length;
    return new TufTreeNode({
      kind: "group",
      group: g,
      filteredCount: filtered.length,
      label: `${g.stepNumber}. ${g.groupName}`,
      description: `${solved}/${filtered.length}`,
      collapsibleState: vscode.TreeItemCollapsibleState.Collapsed,
      iconPath: vscode.ThemeIcon.Folder,
      contextValue: "group",
    });
  }

  private makeSubtopicNode(sub: TufSubtopic, statuses: Record<string, string>, hideSolved: boolean): TufTreeNode {
    const filtered = sub.questions.filter((q) => this.matchesFilter(q, statuses, hideSolved));
    const solved = filtered.filter((q) => statuses[q.id] === "solved").length;
    return new TufTreeNode({
      kind: "subtopic",
      subtopic: sub,
      filteredCount: filtered.length,
      label: `${sub.subtopicNumber}. ${sub.subtopicName}`,
      description: `${solved}/${filtered.length}`,
      collapsibleState: vscode.TreeItemCollapsibleState.Collapsed,
      iconPath: new vscode.ThemeIcon("list-tree"),
      contextValue: "subtopic",
    });
  }

  private makeDifficultyBucketNode(
    questions: TufProblem[],
    difficulty: Difficulty,
    statuses: Record<string, string>
  ): TufTreeNode {
    const items = questions.filter((q) => q.difficulty === difficulty);
    const solved = items.filter((q) => statuses[q.id] === "solved").length;
    return new TufTreeNode({
      kind: "difficulty-bucket",
      difficultyBucket: difficulty,
      problems: items,
      label: difficulty,
      description: `${solved}/${items.length}`,
      collapsibleState: vscode.TreeItemCollapsibleState.Collapsed,
      iconPath: vscode.ThemeIcon.Folder,
      contextValue: "difficulty-bucket",
      resourceUri: vscode.Uri.from({
        scheme: "tuf",
        authority: "group",
        path: `/bucket/${difficulty}`,
        query: `difficulty=${difficulty}`,
      }),
    });
  }

  private makeSuggestedSheetNode(label: string, groups: TufGroup[], statuses: Record<string, string>): TufTreeNode {
    let total = 0;
    for (const g of groups) {
      for (const a of g.anchors || []) {
        for (const s of a.suggestions) {
          if (this.matchesSuggestionFilter(s, statuses)) total++;
        }
      }
    }
    return new TufTreeNode({
      kind: "suggested-sheet",
      label,
      description: `${total} unsolved LC+GfG`,
      collapsibleState: vscode.TreeItemCollapsibleState.Collapsed,
      iconPath: new vscode.ThemeIcon("sparkle"),
      contextValue: "sheet",
    });
  }

  private makeSuggestedStepNode(g: TufGroup, statuses: Record<string, string>): TufTreeNode {
    let total = 0;
    for (const a of g.anchors || []) {
      for (const s of a.suggestions) {
        if (this.matchesSuggestionFilter(s, statuses)) total++;
      }
    }
    return new TufTreeNode({
      kind: "suggested-group",
      group: g,
      filteredCount: total,
      label: `${g.stepNumber}. ${g.groupName}`,
      description: `${total} unsolved`,
      collapsibleState: vscode.TreeItemCollapsibleState.Collapsed,
      iconPath: vscode.ThemeIcon.Folder,
      contextValue: "group",
    });
  }

  private makeSuggestedSubtopicNode(sub: TufSubtopic, statuses: Record<string, string>): TufTreeNode {
    let total = 0;
    for (const a of sub.anchors || []) {
      for (const s of a.suggestions) {
        if (this.matchesSuggestionFilter(s, statuses)) total++;
      }
    }
    return new TufTreeNode({
      kind: "suggested-subtopic",
      subtopic: sub,
      filteredCount: total,
      label: `${sub.subtopicNumber}. ${sub.subtopicName}`,
      description: `${total} unsolved`,
      collapsibleState: vscode.TreeItemCollapsibleState.Collapsed,
      iconPath: new vscode.ThemeIcon("list-tree"),
      contextValue: "subtopic",
    });
  }

  private makeSuggestedAnchorNode(anchor: TufSuggestedAnchor, statuses: Record<string, string>): TufTreeNode {
    const filtered = anchor.suggestions.filter((s) => this.matchesSuggestionFilter(s, statuses));
    const lcCount = filtered.filter((s) => Boolean(s.leetcodeUrl)).length;
    const gfgCount = filtered.filter((s) => Boolean(s.gfgUrl)).length;
    return new TufTreeNode({
      kind: "suggested-anchor",
      anchor,
      filteredCount: filtered.length,
      label: `${anchor.orderIndex}. ${anchor.title}`,
      description: `${filtered.length} (${lcCount} LC | ${gfgCount} GfG)`,
      collapsibleState: vscode.TreeItemCollapsibleState.Collapsed,
      iconPath: new vscode.ThemeIcon("lightbulb"),
      contextValue: "suggestedAnchor",
    });
  }

  private makeProblemNode(
    problem: TufProblem,
    displayIndex: number,
    statuses: Record<string, string>,
    favorites: Record<string, any>,
    inFavorites = false
  ): TufTreeNode {
    const status = statuses[problem.id] || "unsolved";
    const fav = Boolean(favorites[problem.id]);
    const descParts: string[] = [];

    if (problem.sheetType === "pattern-mastery") {
      if (problem.topic) descParts.push(problem.topic);
      if (problem.patternTags?.length) descParts.push(problem.patternTags.slice(0, 2).join(", "));
    }
    if (problem.leetcodeId) descParts.push(`LC #${problem.leetcodeId}`);
    else if (problem.leetcodeUrl) descParts.push("LC");
    if (problem.gfgUrl) descParts.push("GfG");
    if (problem.codeforcesUrl) descParts.push(`CF ${problem.contestId || ""}${problem.problemIndex || ""}`.trim());
    if (problem.duration && problem.sheetType === "a2z-suggested") descParts.push(problem.duration);

    const iconPath = this.getStatusIcon(status, problem.itemType);

    const tip = new vscode.MarkdownString(
      `**${problem.title}**\n\n` +
        `- **Difficulty:** ${problem.difficulty} | **Type:** ${problem.itemType}\n` +
        (problem.leetcodeId ? `- **LeetCode:** #${problem.leetcodeId} (${platformSlug(problem, "leetcode")})\n` : "") +
        (problem.gfgUrl ? `- **GfG:** ${platformSlug(problem, "gfg")}\n` : "") +
        (problem.topicTags?.length ? `- **Topics:** ${problem.topicTags.join(", ")}\n` : "") +
        (problem.patternTags?.length ? `- **Patterns:** ${problem.patternTags.join(", ")}\n` : "") +
        `- **Status:** ${status}${fav ? " ★" : ""}`
    );

    return new TufTreeNode({
      kind: "problem",
      problem,
      label: `${fav && !inFavorites ? "★ " : ""}${displayIndex}. ${problem.title}`,
      description: descParts.join(" · "),
      tooltip: tip,
      collapsibleState: vscode.TreeItemCollapsibleState.None,
      iconPath,
      contextValue: fav ? "problem-favorite" : "problem",
      command: {
        title: "Preview Problem",
        command: "tuf.previewProblem",
        arguments: [problem],
      },
      resourceUri: vscode.Uri.from({
        scheme: "tuf",
        authority: "problems",
        path: `/${problem.sheetType}/${problem.id}`,
        query: `difficulty=${problem.difficulty}&status=${status}`,
      }),
    });
  }

  private getStatusIcon(status: string, itemType: string): string | vscode.ThemeIcon | undefined {
    if (this.context) {
      if (status === "solved") return this.context.asAbsolutePath(path.join("resources", "check.png"));
      if (status === "attempted") return this.context.asAbsolutePath(path.join("resources", "x.png"));
      if (itemType === "theory") return new vscode.ThemeIcon("book");
      if (itemType === "contest") return new vscode.ThemeIcon("trophy");
      return this.context.asAbsolutePath(path.join("resources", "blank.png"));
    }
    return new vscode.ThemeIcon(status === "solved" ? "pass-filled" : "code");
  }
}

export class TufDecorationProvider implements vscode.FileDecorationProvider {
  private readonly _onDidChange = new vscode.EventEmitter<vscode.Uri | vscode.Uri[] | undefined>();
  readonly onDidChangeFileDecorations = this._onDidChange.event;

  private readonly badgeMap: Record<string, string> = {
    Easy: "EZ",
    Medium: "MD",
    Hard: "HD",
  };

  private readonly colorMap: Record<string, vscode.ThemeColor> = {
    Easy: new vscode.ThemeColor("tuf.easy"),
    Medium: new vscode.ThemeColor("tuf.medium"),
    Hard: new vscode.ThemeColor("tuf.hard"),
  };

  refresh(): void {
    this._onDidChange.fire(undefined);
  }

  provideFileDecoration(uri: vscode.Uri): vscode.FileDecoration | undefined {
    if (uri.scheme !== "tuf") return undefined;
    const params = new URLSearchParams(uri.query);
    const diff = params.get("difficulty") || "";
    const badge = this.badgeMap[diff];
    if (!badge) return undefined;
    const colorize = vscode.workspace.getConfiguration("tuf").get<boolean>("colorizeProblems", true);
    if (!colorize) return { badge };
    return {
      badge,
      color: this.colorMap[diff],
      tooltip: `Difficulty: ${diff}`,
    };
  }
}

export const explorerTreeProvider = new TufTreeDataProvider();
export const decorationProvider = new TufDecorationProvider();
