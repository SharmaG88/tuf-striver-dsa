"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vscode = require("vscode");
const { normalizeDifficulty } = require("./solutionFiles");

const DIFFICULTY_BUCKETS = ["Easy", "Medium", "Hard"];

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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
    const questions = Array.isArray(group.questions) ? group.questions : [];
    return {
      sheetType,
      stepNumber,
      groupName,
      questions: questions.map((q, qIdx) => {
        const id =
          (q.id && String(q.id).trim()) ||
          String(q.title || `problem-${stepNumber}-${qIdx + 1}`)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
        return {
          id,
          title: String(q.title || id).trim(),
          difficulty: normalizeDifficulty(q.difficulty),
          url: String(q.url || "").trim(),
          topic: q.topic ? String(q.topic).trim() : groupName,
          sheetType,
          stepNumber,
          groupName,
          orderIndex: qIdx + 1
        };
      })
    };
  });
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

    this.a2zGroups = loadSheet(path.join(extensionPath, "data", "a2zSheet.json"), "a2z");
    this.sdeGroups = loadSheet(path.join(extensionPath, "data", "sdeSheet.json"), "sde");
    this.statuses = {};
  }

  async reloadStatuses() {
    if (this.progressStore) {
      this.statuses = await this.progressStore.getAllStatuses();
    }
  }

  refresh() {
    this._onDidChangeTreeData.fire(undefined);
  }

  getAllProblems() {
    const list = [];
    for (const group of [...this.a2zGroups, ...this.sdeGroups]) {
      list.push(...group.questions);
    }
    return list;
  }

  findProblemById(id) {
    if (!id) return null;
    for (const group of [...this.a2zGroups, ...this.sdeGroups]) {
      const found = group.questions.find((q) => q.id === id);
      if (found) return found;
    }
    return null;
  }

  findProblemByFilePath(filePath) {
    if (!filePath) return null;
    const normalized = path.resolve(filePath).toLowerCase();
    const baseName = path.basename(filePath, path.extname(filePath)).toLowerCase();
    const all = this.getAllProblems();

    // Prefer exact sheet + folder match if present in path
    const isSde = normalized.includes(`${path.sep}sde sheet${path.sep}`);
    const isA2z = normalized.includes(`${path.sep}a2z${path.sep}`);
    if (isSde || isA2z) {
      const targetSheet = isSde ? "sde" : "a2z";
      const match = all.find(
        (p) => p.sheetType === targetSheet && p.id.toLowerCase() === baseName
      );
      if (match) return match;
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
    if (this.searchQuery) {
      const q = this.searchQuery.toLowerCase();
      const hay = `${problem.title} ${problem.id} ${problem.groupName} ${problem.topic}`.toLowerCase();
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

  clearFilters() {
    this.searchQuery = "";
    this.difficultyFilter = "All";
    this.statusFilter = "all";
    this.refresh();
  }

  getTreeItem(element) {
    return element;
  }

  async getChildren(element) {
    await this.reloadStatuses();

    if (!element) {
      return [
        this.makeSheetNode("a2z", `1. Striver's A2Z DSA Sheet (${this.a2zGroups.length} Steps)`, this.a2zGroups),
        this.makeSheetNode("sde", `2. Striver's SDE Sheet (${this.sdeGroups.length} Topics)`, this.sdeGroups)
      ];
    }

    if (element.nodeType === "sheet") {
      return element.groups
        .map((g) => this.makeGroupNode(g))
        .filter((node) => node.filteredCount > 0);
    }

    if (element.nodeType === "group") {
      return DIFFICULTY_BUCKETS.map((diff) => this.makeDifficultyNode(element.group, diff))
        .filter((node) => node.problems.length > 0);
    }

    if (element.nodeType === "difficulty") {
      return element.problems.map((p, idx) => this.makeProblemNode(p, idx + 1));
    }

    return [];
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
    const item = new vscode.TreeItem(
      label,
      vscode.TreeItemCollapsibleState.Collapsed
    );
    item.nodeType = "sheet";
    item.sheetType = sheetType;
    item.groups = groups;
    item.contextValue = "sheet";
    item.description = `${solved}/${total}`;
    item.iconPath = new vscode.ThemeIcon(sheetType === "a2z" ? "mortar-board" : "briefcase");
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

  makeDifficultyNode(group, difficulty) {
    const problems = group.questions.filter(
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

  makeProblemNode(problem, displayIndex) {
    const status = this.statuses[problem.id] || "unsolved";
    const label = `${displayIndex}. ${problem.title}`;
    const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
    item.nodeType = "problem";
    item.problem = problem;
    item.contextValue = "problem";
    item.description = problem.difficulty;
    item.tooltip = `${problem.title}\nStep/Topic: ${problem.stepNumber}. ${problem.groupName}\nDifficulty: ${problem.difficulty}\nStatus: ${status}\n${problem.url}`;

    if (status === "solved") {
      item.iconPath = new vscode.ThemeIcon("pass-filled", new vscode.ThemeColor("charts.green"));
    } else if (status === "attempted") {
      item.iconPath = new vscode.ThemeIcon("circle-outline", new vscode.ThemeColor("charts.yellow"));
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
  escapeRegExp
};
