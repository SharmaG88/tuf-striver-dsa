"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vscode = require("vscode");
const { normalizeDifficulty } = require("./solutionFiles");
const { parseUrlInfo } = require("./problemFetcher");

const DIFFICULTY_BUCKETS = ["Easy", "Medium", "Hard"];
const SEQUENTIAL_SHEETS = new Set(["a2z", "planly-mark", "pattern-mastery"]);
const FLAT_SHEETS = new Set(["planly-mark", "pattern-mastery"]);

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function mapQuestion(q, qIdx, sheetType, stepNumber, groupName, subtopicNumber = null, subtopicName = null) {
  const id =
    (q.id && String(q.id).trim()) ||
    String(q.title || `problem-${stepNumber}-${qIdx + 1}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  return {
    id,
    tufId: q.tufId || null,
    title: String(q.title || id).trim(),
    difficulty: normalizeDifficulty(q.difficulty),
    itemType: q.itemType || "practice",
    duration: String(q.duration || "").trim(),
    url: String(q.url || q.leetcodeUrl || q.gfgUrl || q.csesUrl || q.codeforcesUrl || q.tufUrl || "").trim(),
    tufUrl: String(q.tufUrl || "").trim(),
    leetcodeUrl: String(q.leetcodeUrl || "").trim(),
    leetcodeSlug: String(q.leetcodeSlug || "").trim(),
    leetcodeId: String(q.leetcodeId || "").trim(),
    leetcodeQuestionId: String(q.leetcodeQuestionId || "").trim(),
    gfgUrl: String(q.gfgUrl || "").trim(),
    gfgSlug: String(q.gfgSlug || "").trim(),
    csesUrl: String(q.csesUrl || "").trim(),
    codeforcesUrl: String(q.codeforcesUrl || "").trim(),
    contestId: q.contestId || null,
    problemIndex: String(q.problemIndex || "").trim(),
    rating: q.rating || null,
    blogUrl: String(q.blogUrl || "").trim(),
    youtubeUrl: String(q.youtubeUrl || "").trim(),
    isPremium: Boolean(q.isPremium),
    isTrial: Boolean(q.isTrial),
    topic: q.topic ? String(q.topic).trim() : (subtopicName || groupName),
    topicTags: Array.isArray(q.topicTags) ? q.topicTags : [],
    patternTags: Array.isArray(q.patternTags) ? q.patternTags : [],
    sheetType,
    stepNumber,
    groupName,
    subtopicNumber,
    subtopicName,
    orderIndex: qIdx + 1
  };
}

function loadSheet(filePath, sheetType) {
  const raw = fs.readFileSync(filePath, "utf8");
  const groups = JSON.parse(raw);
  if (!Array.isArray(groups)) {
    return [];
  }
  return groups.map((group, idx) => {
    const stepNumber = typeof group.step === "number" ? group.step : idx + 1;
    const groupName = String(group.name || `Topic ${stepNumber}`).trim();

    let subtopics = [];
    let questions = [];

    if (Array.isArray(group.subtopics) && group.subtopics.length > 0) {
      subtopics = group.subtopics.map((sub, sIdx) => {
        const subNumber = typeof sub.step === "number" ? sub.step : sIdx + 1;
        const subName = String(sub.name || `Subtopic ${subNumber}`).trim();
        const subQs = (Array.isArray(sub.questions) ? sub.questions : []).map((q, qIdx) =>
          mapQuestion(q, qIdx, sheetType, stepNumber, groupName, subNumber, subName)
        );
        questions.push(...subQs);
        return {
          sheetType,
          stepNumber,
          groupName,
          subtopicNumber: subNumber,
          subtopicName: subName,
          questions: subQs
        };
      });
    } else {
      questions = (Array.isArray(group.questions) ? group.questions : []).map((q, qIdx) =>
        mapQuestion(q, qIdx, sheetType, stepNumber, groupName)
      );
    }

    return {
      sheetType,
      stepNumber,
      groupName,
      subtopics,
      questions
    };
  });
}

/** A platform's slug, taken from the URL; the slug field is only used when there is no URL. */
function platformSlug(source, platform) {
  const url = String(source[`${platform}Url`] || "").trim();
  if (url) return parseUrlInfo(url).slug;
  return String(source[`${platform}Slug`] || "").trim();
}

/** Extra LeetCode / GfG links keyed by question id. Optional: a missing or broken file means no extra links. */
function loadCrossLinks(filePath) {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** Suggested unsolved LC + GfG practice problems keyed by parent A2Z problem id. */
function loadSuggestions(filePath) {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function buildSuggestedGroups(a2zGroups, suggestionsMap) {
  if (!suggestionsMap || Object.keys(suggestionsMap).length === 0) return [];
  const diffOrd = { Easy: 0, Medium: 1, Hard: 2 };
  const groups = [];
  for (const g of a2zGroups) {
    const mapAnchor = (q, idx) => {
      const list = suggestionsMap[q.id];
      if (!Array.isArray(list) || list.length === 0) return null;
      const suggestions = list.map((s, sIdx) =>
        mapQuestion(
          {
            ...s,
            topic: q.subtopicName || g.groupName,
            patternTags: [...(q.patternTags || []), `From A2Z: ${q.title}`]
          },
          sIdx,
          "a2z-suggested",
          g.stepNumber,
          g.groupName,
          q.subtopicNumber,
          q.subtopicName
        )
      );
      suggestions.forEach((sp) => {
        sp.parentId = q.id;
        sp.parentTitle = q.title;
      });
      return {
        ...q,
        orderIndex: idx + 1,
        suggestions
      };
    };

    const orderAnchorsForBeginners = (list) => {
      const sorted = [...list].sort(
        (a, b) => (diffOrd[a.difficulty] ?? 1) - (diffOrd[b.difficulty] ?? 1)
      );
      sorted.forEach((a, i) => {
        a.orderIndex = i + 1;
      });
      return sorted;
    };

    let subtopics = [];
    let anchors = [];
    if (Array.isArray(g.subtopics) && g.subtopics.length > 0) {
      subtopics = g.subtopics
        .map((sub) => {
          const subAnchors = orderAnchorsForBeginners(
            sub.questions.map((q, idx) => mapAnchor(q, idx)).filter(Boolean)
          );
          anchors.push(...subAnchors);
          return {
            sheetType: "a2z-suggested",
            stepNumber: g.stepNumber,
            groupName: g.groupName,
            subtopicNumber: sub.subtopicNumber,
            subtopicName: sub.subtopicName,
            anchors: subAnchors
          };
        })
        .filter((sub) => sub.anchors.length > 0);
    } else {
      anchors = orderAnchorsForBeginners(
        g.questions.map((q, idx) => mapAnchor(q, idx)).filter(Boolean)
      );
    }

    if (anchors.length > 0) {
      groups.push({
        sheetType: "a2z-suggested",
        stepNumber: g.stepNumber,
        groupName: g.groupName,
        subtopics,
        anchors
      });
    }
  }
  return groups;
}

/** Adds the platforms the sheet has no link for; never touches a link the sheet already has. */
function mergeCrossLink(q, link) {
  if (!link || typeof link !== "object") return;
  const added = {};
  if (link.leetcodeUrl && !q.leetcodeUrl) {
    q.leetcodeUrl = String(link.leetcodeUrl).trim();
    q.leetcodeSlug = platformSlug(link, "leetcode");
    q.leetcodeId = String(link.leetcodeId || "").trim();
    q.leetcodeQuestionId = String(link.leetcodeQuestionId || "").trim();
    added.leetcode = true;
  }
  if (link.gfgUrl && !q.gfgUrl) {
    q.gfgUrl = String(link.gfgUrl).trim();
    q.gfgSlug = platformSlug(link, "gfg");
    added.gfg = true;
  }
  if (!added.leetcode && !added.gfg) return;
  q.crossLinked = added;
  if (!q.url) q.url = q.leetcodeUrl || q.gfgUrl;
}

/**
 * The problem as the statement loader and "open in browser" should see it.
 * Those pick LeetCode before GfG, so a cross link must not take over a problem
 * that already has a link of its own: cross-linked platforms are left out then.
 */
function primaryView(problem) {
  const added = problem && problem.crossLinked;
  if (!added || (!added.leetcode && !added.gfg)) return problem;
  const hasOwnLink =
    (problem.leetcodeUrl && !added.leetcode) ||
    (problem.gfgUrl && !added.gfg) ||
    problem.csesUrl ||
    problem.codeforcesUrl;
  if (!hasOwnLink) return problem;
  const view = { ...problem };
  if (added.leetcode) {
    view.leetcodeUrl = "";
    view.leetcodeSlug = "";
    view.leetcodeId = "";
    view.leetcodeQuestionId = "";
  }
  if (added.gfg) {
    view.gfgUrl = "";
    view.gfgSlug = "";
  }
  return view;
}

class ProblemTreeProvider {
  constructor(extensionPath, progressStore) {
    this.extensionPath = extensionPath;
    this.progressStore = progressStore;
    this._onDidChangeTreeData = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._onDidChangeTreeData.event;

    this.searchQuery = "";
    this.difficultyFilter = "All"; // All | Easy | Medium | Hard
    this.statusFilter = "all"; // all | unsolved | solved | attempted
    this.tagFilter = "All";

    this.a2zGroups = loadSheet(path.join(extensionPath, "data", "a2zSheet.json"), "a2z");
    this.sdeGroups = loadSheet(path.join(extensionPath, "data", "sdeSheet.json"), "sde");
    this.planlyMarkGroups = loadSheet(path.join(extensionPath, "data", "planlyMarkSheet.json"), "planly-mark");
    this.patternMasteryGroups = loadSheet(path.join(extensionPath, "data", "patternMasterySheet.json"), "pattern-mastery");
    this.allGroups = [
      ...this.a2zGroups,
      ...this.sdeGroups,
      ...this.planlyMarkGroups,
      ...this.patternMasteryGroups
    ];
    const crossLinks = loadCrossLinks(path.join(extensionPath, "data", "crossLinks.json"));
    for (const q of this.getAllProblems()) {
      if (Object.prototype.hasOwnProperty.call(crossLinks, q.id)) {
        mergeCrossLink(q, crossLinks[q.id]);
      }
    }
    const suggestionsMap = loadSuggestions(path.join(extensionPath, "data", "a2zSuggestions.json"));
    this.a2zSuggestedGroups = buildSuggestedGroups(this.a2zGroups, suggestionsMap);
    this.allSuggestedProblems = [];
    for (const sg of this.a2zSuggestedGroups) {
      for (const anchor of sg.anchors) {
        this.allSuggestedProblems.push(...anchor.suggestions);
      }
    }
    this.statuses = {};
    this.favorites = {};
  }

  applyCustomMatch(problemId, match) {
    if (!problemId || !match) return;
    for (const q of [...this.getAllProblems(), ...this.allSuggestedProblems]) {
      if (q.id !== problemId) continue;
      // The user's own match replaces a cross link completely, including its ids.
      if (match.leetcodeUrl && q.crossLinked && q.crossLinked.leetcode) {
        q.crossLinked = { ...q.crossLinked, leetcode: false };
        q.leetcodeSlug = "";
        q.leetcodeId = "";
        q.leetcodeQuestionId = "";
      }
      if (match.gfgUrl && q.crossLinked && q.crossLinked.gfg) {
        q.crossLinked = { ...q.crossLinked, gfg: false };
        q.gfgSlug = "";
      }
      if (match.leetcodeUrl) q.leetcodeUrl = match.leetcodeUrl;
      if (match.leetcodeSlug) q.leetcodeSlug = match.leetcodeSlug;
      if (match.leetcodeId) q.leetcodeId = String(match.leetcodeId);
      if (match.leetcodeQuestionId) q.leetcodeQuestionId = String(match.leetcodeQuestionId);
      if (match.gfgUrl) q.gfgUrl = match.gfgUrl;
      if (match.gfgSlug) q.gfgSlug = match.gfgSlug;
      if (match.codeforcesUrl) q.codeforcesUrl = match.codeforcesUrl;
      if (match.contestId) q.contestId = match.contestId;
      if (match.problemIndex) q.problemIndex = String(match.problemIndex);
      if (match.rating) q.rating = match.rating;
      if (Array.isArray(match.topicTags) && match.topicTags.length > 0) {
        const merged = new Set([...(q.topicTags || []), ...match.topicTags]);
        q.topicTags = [...merged];
      }
    }
    this.refresh();
  }

  getAvailableTags() {
    const counts = new Map();
    const seenIds = new Set();
    for (const q of [...this.getAllProblems(), ...this.allSuggestedProblems]) {
      if (seenIds.has(q.id)) continue;
      seenIds.add(q.id);
      const tags = new Set([...(q.topicTags || []), ...(q.patternTags || [])]);
      for (const t of tags) {
        const clean = String(t || "").trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) || 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag, count]) => ({ tag, count }));
  }

  async reloadStatuses() {
    if (this.progressStore) {
      this.statuses = await this.progressStore.getAllStatuses();
      this.favorites = await this.progressStore.getAllFavorites();
    }
  }

  refresh() {
    this._onDidChangeTreeData.fire(undefined);
  }

  getAllProblems() {
    const list = [];
    for (const group of this.allGroups) {
      list.push(...group.questions);
    }
    return list;
  }

  findProblemById(id) {
    if (!id) return null;
    for (const group of this.allGroups) {
      const found = group.questions.find((q) => q.id === id);
      if (found) return found;
    }
    return this.allSuggestedProblems.find((q) => q.id === id) || null;
  }

  /** Favourite problems in the order they were starred, each from the sheet it was starred in when possible. */
  getFavoriteProblems() {
    const all = [...this.getAllProblems(), ...this.allSuggestedProblems];
    return Object.entries(this.favorites)
      .sort((a, b) => ((a[1] && a[1].addedAt) || 0) - ((b[1] && b[1].addedAt) || 0))
      .map(([id, fav]) => {
        const sameId = all.filter((q) => q.id === id);
        const sameSheet = sameId.filter((q) => fav && q.sheetType === fav.sheetType);
        return (
          sameSheet.find(
            (q) => q.stepNumber === fav.stepNumber && (q.subtopicNumber || null) === (fav.subtopicNumber || null)
          ) ||
          sameSheet[0] ||
          sameId[0]
        );
      })
      .filter(Boolean);
  }

  findProblemByFilePath(filePath) {
    if (!filePath) return null;
    const normalized = path.resolve(filePath).toLowerCase();
    const baseName = path.basename(filePath, path.extname(filePath)).toLowerCase();
    const all = [...this.getAllProblems(), ...this.allSuggestedProblems];

    const folderMap = [
      ["suggested practice", "a2z-suggested"],
      ["sde sheet", "sde"],
      ["pattern mastery", "pattern-mastery"],
      ["planly mark", "planly-mark"],
      ["planly", "planly-mark"],
      ["mark", "planly-mark"],
      ["a2z", "a2z"]
    ];
    for (const [seg, sheetType] of folderMap) {
      if (normalized.includes(`${path.sep}${seg}${path.sep}`)) {
        const match = all.find(
          (p) => p.sheetType === sheetType && p.id.toLowerCase() === baseName
        );
        if (match) return match;
      }
    }
    return all.find((p) => p.id.toLowerCase() === baseName) || null;
  }

  matchesFilter(problem) {
    if (this.difficultyFilter !== "All" && problem.difficulty !== this.difficultyFilter) {
      return false;
    }
    const status = this.statuses[problem.id] || "unsolved";
    if (this.statusFilter !== "all" && status !== this.statusFilter) {
      return false;
    }
    if (this.tagFilter && this.tagFilter !== "All") {
      const targetTag = this.tagFilter.toLowerCase();
      const allTags = [...(problem.topicTags || []), ...(problem.patternTags || [])].map((t) => String(t).toLowerCase());
      if (!allTags.includes(targetTag)) {
        return false;
      }
    }
    if (this.searchQuery) {
      const q = this.searchQuery.toLowerCase();
      const tags = [...(problem.topicTags || []), ...(problem.patternTags || [])].join(" ");
      const hay = `${problem.title} ${problem.id} ${problem.parentTitle || ""} ${problem.leetcodeId || ""} ${platformSlug(problem, "leetcode")} ${problem.groupName} ${problem.subtopicName || ""} ${problem.topic} ${tags}`.toLowerCase();
      if (!hay.includes(q)) {
        return false;
      }
    }
    return true;
  }

  setSearchQuery(query) {
    this.searchQuery = String(query || "").trim();
    this.refresh();
  }

  setDifficultyFilter(difficulty) {
    this.difficultyFilter = difficulty || "All";
    this.refresh();
  }

  setStatusFilter(status) {
    this.statusFilter = status || "all";
    this.refresh();
  }

  setTagFilter(tag) {
    this.tagFilter = tag || "All";
    this.refresh();
  }

  clearFilters() {
    this.searchQuery = "";
    this.difficultyFilter = "All";
    this.statusFilter = "all";
    this.tagFilter = "All";
    this.refresh();
  }

  getTreeItem(element) {
    return element;
  }

  async getChildren(element) {
    await this.reloadStatuses();

    if (!element) {
      const markTotal = this.planlyMarkGroups.reduce((acc, g) => acc + g.questions.length, 0);
      const pmTotal = this.patternMasteryGroups.reduce((acc, g) => acc + g.questions.length, 0);
      const roots = [
        this.makeFavoritesNode(),
        this.makeSheetNode("a2z", `1. Striver's A2Z DSA Sheet (${this.a2zGroups.length} Steps)`, this.a2zGroups),
        this.makeSheetNode("sde", `2. Striver's SDE Sheet (${this.sdeGroups.length} Topics)`, this.sdeGroups),
        this.makeSheetNode("planly-mark", `3. Planly (${markTotal} Items)`, this.planlyMarkGroups),
        this.makeSheetNode("pattern-mastery", `4. Pattern Mastery (${pmTotal} Items)`, this.patternMasteryGroups)
      ];
      if (this.a2zSuggestedGroups.length > 0) {
        roots.push(
          this.makeSuggestedSheetNode(
            `5. Suggested Practice A2Z (${this.a2zSuggestedGroups.length} Steps)`,
            this.a2zSuggestedGroups
          )
        );
      }
      return roots;
    }

    if (element.nodeType === "suggested-sheet") {
      return element.groups
        .map((g) => this.makeSuggestedStepNode(g))
        .filter((node) => node.filteredCount > 0);
    }

    if (element.nodeType === "suggested-group") {
      if (Array.isArray(element.group.subtopics) && element.group.subtopics.length > 0) {
        return element.group.subtopics
          .map((sub) => this.makeSuggestedSubtopicNode(sub))
          .filter((node) => node.filteredCount > 0);
      }
      return element.group.anchors
        .map((a) => this.makeSuggestedAnchorNode(a))
        .filter((node) => node.filteredCount > 0);
    }

    if (element.nodeType === "suggested-subtopic") {
      return element.subtopic.anchors
        .map((a) => this.makeSuggestedAnchorNode(a))
        .filter((node) => node.filteredCount > 0);
    }

    if (element.nodeType === "suggested-anchor") {
      return element.anchor.suggestions
        .filter((s) => this.matchesSuggestionFilter(s))
        .map((p, idx) => this.makeProblemNode(p, idx + 1));
    }

    if (element.nodeType === "favorites") {
      const favorites = this.getFavoriteProblems();
      if (!favorites.length) {
        const hint = new vscode.TreeItem(
          "No favourites yet - click the star next to a problem.",
          vscode.TreeItemCollapsibleState.None
        );
        hint.nodeType = "message";
        hint.contextValue = "message";
        hint.iconPath = new vscode.ThemeIcon("star-empty");
        return [hint];
      }
      return favorites.map((q, idx) => this.makeProblemNode(q, idx + 1, true));
    }

    if (element.nodeType === "sheet") {
      if (FLAT_SHEETS.has(element.sheetType)) {
        const flat = [];
        for (const g of element.groups) {
          for (const q of g.questions) {
            if (this.matchesFilter(q)) {
              flat.push(this.makeProblemNode(q, q.orderIndex));
            }
          }
        }
        return flat;
      }
      return element.groups
        .map((g) => this.makeGroupNode(g))
        .filter((node) => node.filteredCount > 0);
    }

    if (element.nodeType === "group") {
      if (Array.isArray(element.group.subtopics) && element.group.subtopics.length > 0) {
        return element.group.subtopics
          .map((sub) => this.makeSubtopicNode(sub))
          .filter((node) => node.filteredCount > 0);
      }
      if (SEQUENTIAL_SHEETS.has(element.group.sheetType)) {
        return element.group.questions
          .filter((q) => this.matchesFilter(q))
          .map((p) => this.makeProblemNode(p, p.orderIndex));
      }
      return DIFFICULTY_BUCKETS.map((diff) => this.makeDifficultyNode(element.group, diff))
        .filter((node) => node.problems.length > 0);
    }

    if (element.nodeType === "subtopic") {
      if (SEQUENTIAL_SHEETS.has(element.subtopic.sheetType)) {
        return element.subtopic.questions
          .filter((q) => this.matchesFilter(q))
          .map((p) => this.makeProblemNode(p, p.orderIndex));
      }
      return DIFFICULTY_BUCKETS.map((diff) => this.makeDifficultyNode(element.subtopic, diff))
        .filter((node) => node.problems.length > 0);
    }

    if (element.nodeType === "difficulty") {
      return element.problems.map((p, idx) => this.makeProblemNode(p, idx + 1));
    }

    return [];
  }

  matchesSuggestionFilter(problem) {
    const status = this.statuses[problem.id] || "unsolved";
    // Suggested Practice section must only show problems unsolved on their respective platforms
    // (unless the user explicitly filters to "solved" or "attempted").
    if (this.statusFilter === "all" && status === "solved") {
      return false;
    }
    return this.matchesFilter(problem);
  }

  makeSuggestedSheetNode(label, groups) {
    let total = 0;
    let solved = 0;
    for (const g of groups) {
      for (const anchor of g.anchors) {
        for (const s of anchor.suggestions) {
          if (!this.matchesSuggestionFilter(s)) continue;
          total += 1;
          if (this.statuses[s.id] === "solved") solved += 1;
        }
      }
    }
    const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.Collapsed);
    item.nodeType = "suggested-sheet";
    item.sheetType = "a2z-suggested";
    item.groups = groups;
    item.contextValue = "sheet";
    item.description = `${total} unsolved LC+GfG`;
    item.iconPath = new vscode.ThemeIcon("sparkle");
    return item;
  }

  makeSuggestedStepNode(group) {
    let total = 0;
    for (const anchor of group.anchors) {
      for (const s of anchor.suggestions) {
        if (!this.matchesSuggestionFilter(s)) continue;
        total += 1;
      }
    }
    const item = new vscode.TreeItem(
      `${group.stepNumber}. ${group.groupName}`,
      vscode.TreeItemCollapsibleState.Collapsed
    );
    item.nodeType = "suggested-group";
    item.group = group;
    item.filteredCount = total;
    item.contextValue = "group";
    item.description = `${total} unsolved`;
    item.iconPath = new vscode.ThemeIcon("folder");
    return item;
  }

  makeSuggestedSubtopicNode(subtopic) {
    let total = 0;
    for (const anchor of subtopic.anchors) {
      for (const s of anchor.suggestions) {
        if (!this.matchesSuggestionFilter(s)) continue;
        total += 1;
      }
    }
    const item = new vscode.TreeItem(
      `${subtopic.subtopicNumber}. ${subtopic.subtopicName}`,
      vscode.TreeItemCollapsibleState.Collapsed
    );
    item.nodeType = "suggested-subtopic";
    item.subtopic = subtopic;
    item.filteredCount = total;
    item.contextValue = "subtopic";
    item.description = `${total} unsolved`;
    item.iconPath = new vscode.ThemeIcon("list-tree");
    return item;
  }

  makeSuggestedAnchorNode(anchor) {
    const filtered = anchor.suggestions.filter((s) => this.matchesSuggestionFilter(s));
    const lcCount = filtered.filter((s) => Boolean(s.leetcodeUrl)).length;
    const gfgCount = filtered.filter((s) => Boolean(s.gfgUrl)).length;
    const item = new vscode.TreeItem(
      `${anchor.orderIndex}. ${anchor.title}`,
      vscode.TreeItemCollapsibleState.Collapsed
    );
    item.nodeType = "suggested-anchor";
    item.anchor = anchor;
    item.filteredSuggestions = filtered;
    item.filteredCount = filtered.length;
    item.contextValue = "suggestedAnchor";
    item.description = `${filtered.length} (${lcCount} LC | ${gfgCount} GfG)`;
    item.tooltip = `${anchor.title} (${anchor.difficulty})\n${filtered.length} unique unsolved practice problems (${lcCount} LeetCode, ${gfgCount} GeeksforGeeks)`;
    item.iconPath = new vscode.ThemeIcon("lightbulb");
    return item;
  }

  makeFavoritesNode() {
    const count = this.getFavoriteProblems().length;
    const item = new vscode.TreeItem(
      "Favourites",
      count > 0 ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed
    );
    item.id = "tufStriver:favorites";
    item.nodeType = "favorites";
    item.contextValue = "favorites";
    item.description = count > 0 ? String(count) : "star a problem to add it";
    item.iconPath = new vscode.ThemeIcon("star-full", new vscode.ThemeColor("charts.yellow"));
    return item;
  }

  makeSheetNode(sheetType, label, groups) {
    let total = 0;
    let solved = 0;
    for (const g of groups) {
      for (const q of g.questions) {
        if (!this.matchesFilter(q)) continue;
        total += 1;
        if (this.statuses[q.id] === "solved") solved += 1;
      }
    }
    const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.Collapsed);
    item.nodeType = "sheet";
    item.sheetType = sheetType;
    item.groups = groups;
    item.contextValue = "sheet";
    const iconBySheet = {
      a2z: "mortar-board",
      sde: "briefcase",
      "planly-mark": "calendar",
      "pattern-mastery": "layers",
      gfg: "symbol-method",
      cses: "layers",
      cp31: "flame",
      a2oj: "list-ordered"
    };
    item.description = `${solved}/${total}`;
    item.iconPath = new vscode.ThemeIcon(iconBySheet[sheetType] || "folder");
    return item;
  }

  makeGroupNode(group) {
    const filtered = group.questions.filter((q) => this.matchesFilter(q));
    const solved = filtered.filter((q) => this.statuses[q.id] === "solved").length;
    const item = new vscode.TreeItem(
      `${group.stepNumber}. ${group.groupName}`,
      vscode.TreeItemCollapsibleState.Collapsed
    );
    item.nodeType = "group";
    item.group = group;
    item.filteredCount = filtered.length;
    item.contextValue = "group";
    item.description = `${solved}/${filtered.length}`;
    item.iconPath = new vscode.ThemeIcon("folder");
    return item;
  }

  makeSubtopicNode(subtopic) {
    const filtered = subtopic.questions.filter((q) => this.matchesFilter(q));
    const solved = filtered.filter((q) => this.statuses[q.id] === "solved").length;
    const item = new vscode.TreeItem(
      `${subtopic.subtopicNumber}. ${subtopic.subtopicName}`,
      vscode.TreeItemCollapsibleState.Collapsed
    );
    item.nodeType = "subtopic";
    item.subtopic = subtopic;
    item.filteredCount = filtered.length;
    item.contextValue = "subtopic";
    item.description = `${solved}/${filtered.length}`;
    item.iconPath = new vscode.ThemeIcon("list-tree");
    return item;
  }

  makeDifficultyNode(container, difficulty) {
    const problems = container.questions.filter(
      (q) => q.difficulty === difficulty && this.matchesFilter(q)
    );
    const solved = problems.filter((q) => this.statuses[q.id] === "solved").length;
    const item = new vscode.TreeItem(
      difficulty,
      vscode.TreeItemCollapsibleState.Collapsed
    );
    item.nodeType = "difficulty";
    item.problems = problems;
    item.contextValue = "difficulty";
    item.description = `${solved}/${problems.length}`;
    const colorId =
      difficulty === "Easy"
        ? "charts.green"
        : difficulty === "Medium"
          ? "charts.orange"
          : "charts.red";
    item.iconPath = new vscode.ThemeIcon("circle-filled", new vscode.ThemeColor(colorId));
    return item;
  }

  makeProblemNode(problem, displayIndex, inFavorites = false) {
    const favorite = Boolean(this.favorites[problem.id]);
    const status = this.statuses[problem.id] || "unsolved";
    const label = `${displayIndex}. ${problem.title}`;
    const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
    item.nodeType = "problem";
    item.problem = problem;
    // "problem-solved" / "problem-unsolved" as the menus expect, with "-favorite" added for a starred row.
    item.contextValue = `${status === "solved" ? "problem-solved" : "problem-unsolved"}${favorite ? "-favorite" : ""}`;

    const descParts = [];
    if (status === "solved") descParts.push("Solved");
    if (problem.sheetType === "pattern-mastery") {
      if (problem.topic) descParts.push(problem.topic);
      if (Array.isArray(problem.patternTags) && problem.patternTags.length) {
        descParts.push(problem.patternTags.slice(0, 2).join(", "));
      }
      descParts.push(problem.difficulty);
    } else {
      descParts.push(problem.difficulty);
    }
    if (problem.sheetType === "a2z-suggested" && problem.duration) {
      descParts.push(problem.duration);
    }
    if (problem.itemType === "theory") descParts.push("Theory");
    if (problem.itemType === "contest") descParts.push("Contest");
    if (problem.leetcodeId) descParts.push(`LC #${problem.leetcodeId}`);
    else if (problem.leetcodeUrl) descParts.push("LC");
    if (problem.gfgUrl) descParts.push("GfG");
    if (problem.codeforcesUrl) descParts.push(`CF ${problem.contestId || ""}${problem.problemIndex || ""}`.trim());
    if (problem.sheetType !== "pattern-mastery") {
      if (Array.isArray(problem.topicTags) && problem.topicTags.length) {
        descParts.push(problem.topicTags.slice(0, 2).join(", "));
      } else if (problem.duration) {
        descParts.push(problem.duration);
      }
    }
    item.description = `${favorite && !inFavorites ? "★ " : ""}${descParts.join(" · ")}`;

    const tipLines = [
      problem.title,
      problem.leetcodeId
        ? `LeetCode: #${problem.leetcodeId} (${platformSlug(problem, "leetcode")})`
        : problem.leetcodeUrl
          ? `LeetCode: ${platformSlug(problem, "leetcode")}`
          : "",
      problem.gfgUrl ? `GeeksforGeeks: ${platformSlug(problem, "gfg")}` : "",
      problem.sheetType === "pattern-mastery" && problem.topic ? `Topic: ${problem.topic}` : `Step: ${problem.stepNumber}. ${problem.groupName}`,
      problem.subtopicName ? `Subtopic: ${problem.subtopicNumber}. ${problem.subtopicName}` : "",
      `Difficulty: ${problem.difficulty} | Type: ${problem.itemType}`,
      problem.topicTags && problem.topicTags.length ? `Topics: ${problem.topicTags.join(", ")}` : "",
      problem.patternTags && problem.patternTags.length ? `Patterns: ${problem.patternTags.join(", ")}` : "",
      `Status: ${status}${favorite ? " | Favourite" : ""}`,
      problem.tufUrl || problem.url
    ].filter(Boolean);
    item.tooltip = tipLines.join("\n");

    if (status === "solved") {
      item.iconPath = new vscode.ThemeIcon("pass-filled", new vscode.ThemeColor("charts.green"));
    } else if (status === "attempted") {
      item.iconPath = new vscode.ThemeIcon("circle-outline", new vscode.ThemeColor("charts.yellow"));
    } else if (problem.itemType === "theory") {
      item.iconPath = new vscode.ThemeIcon("book");
    } else if (problem.itemType === "contest") {
      item.iconPath = new vscode.ThemeIcon("trophy");
    } else {
      item.iconPath = new vscode.ThemeIcon("code");
    }

    item.command = {
      command: "tufStriver.openProblem",
      title: "Open Problem",
      arguments: [problem]
    };
    return item;
  }
}

module.exports = {
  ProblemTreeProvider,
  loadSheet,
  primaryView,
  escapeRegExp
};
