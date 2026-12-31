import * as fs from "fs";
import * as path from "path";
import { Difficulty, SheetType, TufGroup, TufProblem, TufSubtopic, TufSuggestedAnchor } from "../types";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { parseUrlInfo } = require("../../lib/problemFetcher");

export function normalizeDifficulty(raw?: string): Difficulty {
  const val = String(raw || "").trim().toLowerCase();
  if (val === "school" || val === "basic" || val === "easy") return "Easy";
  if (val === "hard") return "Hard";
  return "Medium";
}

export function platformSlug(source: any, platform: "leetcode" | "gfg"): string {
  const url = String(source?.[`${platform}Url`] || "").trim();
  if (url) return parseUrlInfo(url).slug || "";
  return String(source?.[`${platform}Slug`] || "").trim();
}

function mapQuestion(
  q: any,
  qIdx: number,
  sheetType: SheetType,
  stepNumber: number,
  groupName: string,
  subtopicNumber: number | null = null,
  subtopicName: string | null = null
): TufProblem {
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
    itemType: String(q.itemType || "practice"),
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
    contestId: q.contestId ?? null,
    problemIndex: String(q.problemIndex || "").trim(),
    rating: q.rating ?? null,
    blogUrl: String(q.blogUrl || "").trim(),
    youtubeUrl: String(q.youtubeUrl || "").trim(),
    isPremium: Boolean(q.isPremium),
    isTrial: Boolean(q.isTrial),
    topic: q.topic ? String(q.topic).trim() : subtopicName || groupName,
    topicTags: Array.isArray(q.topicTags) ? q.topicTags : [],
    patternTags: Array.isArray(q.patternTags) ? q.patternTags : [],
    sheetType,
    stepNumber,
    groupName,
    subtopicNumber,
    subtopicName,
    orderIndex: qIdx + 1,
  };
}

function loadSheet(filePath: string, sheetType: SheetType): TufGroup[] {
  if (!fs.existsSync(filePath)) return [];
  const groups = JSON.parse(fs.readFileSync(filePath, "utf8"));
  if (!Array.isArray(groups)) return [];

  return groups.map((group: any, idx: number) => {
    const stepNumber = typeof group.step === "number" ? group.step : idx + 1;
    const groupName = String(group.name || `Topic ${stepNumber}`).trim();
    const subtopics: TufSubtopic[] = [];
    const questions: TufProblem[] = [];

    if (Array.isArray(group.subtopics) && group.subtopics.length > 0) {
      for (let sIdx = 0; sIdx < group.subtopics.length; sIdx++) {
        const sub = group.subtopics[sIdx];
        const subNumber = typeof sub.step === "number" ? sub.step : sIdx + 1;
        const subName = String(sub.name || `Subtopic ${subNumber}`).trim();
        const subQs = (Array.isArray(sub.questions) ? sub.questions : []).map((q: any, qIdx: number) =>
          mapQuestion(q, qIdx, sheetType, stepNumber, groupName, subNumber, subName)
        );
        questions.push(...subQs);
        subtopics.push({
          sheetType,
          stepNumber,
          groupName,
          subtopicNumber: subNumber,
          subtopicName: subName,
          questions: subQs,
        });
      }
    } else {
      const qs = (Array.isArray(group.questions) ? group.questions : []).map((q: any, qIdx: number) =>
        mapQuestion(q, qIdx, sheetType, stepNumber, groupName)
      );
      questions.push(...qs);
    }

    return {
      sheetType,
      stepNumber,
      groupName,
      subtopics,
      questions,
    };
  });
}

function mergeCrossLink(q: TufProblem, link: any): void {
  if (!link || typeof link !== "object") return;
  const added: { leetcode?: boolean; gfg?: boolean } = {};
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

export function primaryView(problem: TufProblem): TufProblem {
  const added = problem?.crossLinked;
  if (!added || (!added.leetcode && !added.gfg)) return problem;
  const hasOwnLink =
    Boolean(problem.leetcodeUrl && !added.leetcode) ||
    Boolean(problem.gfgUrl && !added.gfg) ||
    Boolean(problem.csesUrl) ||
    Boolean(problem.codeforcesUrl);
  if (!hasOwnLink) return problem;

  const view: TufProblem = { ...problem };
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

export class SheetCatalog {
  a2zGroups: TufGroup[] = [];
  sdeGroups: TufGroup[] = [];
  planlyMarkGroups: TufGroup[] = [];
  patternMasteryGroups: TufGroup[] = [];
  a2zSuggestedGroups: TufGroup[] = [];
  allSuggestedProblems: TufProblem[] = [];

  initialize(extensionPath: string): void {
    const dataDir = path.join(extensionPath, "data");
    this.a2zGroups = loadSheet(path.join(dataDir, "a2zSheet.json"), "a2z");
    this.sdeGroups = loadSheet(path.join(dataDir, "sdeSheet.json"), "sde");
    this.planlyMarkGroups = loadSheet(path.join(dataDir, "planlyMarkSheet.json"), "planly-mark");
    this.patternMasteryGroups = loadSheet(path.join(dataDir, "patternMasterySheet.json"), "pattern-mastery");

    let crossLinks: Record<string, any> = {};
    try {
      crossLinks = JSON.parse(fs.readFileSync(path.join(dataDir, "crossLinks.json"), "utf8"));
    } catch {
      crossLinks = {};
    }
    for (const q of this.getPrimaryProblems()) {
      if (Object.prototype.hasOwnProperty.call(crossLinks, q.id)) {
        mergeCrossLink(q, crossLinks[q.id]);
      }
    }

    let suggestionsMap: Record<string, any[]> = {};
    try {
      suggestionsMap = JSON.parse(fs.readFileSync(path.join(dataDir, "a2zSuggestions.json"), "utf8"));
    } catch {
      suggestionsMap = {};
    }
    this.buildSuggestedGroups(suggestionsMap);
  }

  private buildSuggestedGroups(suggestionsMap: Record<string, any[]>): void {
    this.a2zSuggestedGroups = [];
    this.allSuggestedProblems = [];
    if (!suggestionsMap || Object.keys(suggestionsMap).length === 0) return;

    const diffOrd: Record<Difficulty, number> = { Easy: 0, Medium: 1, Hard: 2 };

    const mapAnchor = (q: TufProblem, idx: number, groupName: string): TufSuggestedAnchor | null => {
      const list = suggestionsMap[q.id];
      if (!Array.isArray(list) || list.length === 0) return null;
      const suggestions = list.map((s, sIdx) => {
        const sp = mapQuestion(
          {
            ...s,
            topic: q.subtopicName || groupName,
            patternTags: [...(q.patternTags || []), `From A2Z: ${q.title}`],
          },
          sIdx,
          "a2z-suggested",
          q.stepNumber,
          groupName,
          q.subtopicNumber ?? null,
          q.subtopicName ?? null
        );
        sp.parentId = q.id;
        sp.parentTitle = q.title;
        return sp;
      });
      return {
        ...q,
        orderIndex: idx + 1,
        suggestions,
      };
    };

    const sortAnchors = (list: TufSuggestedAnchor[]) => {
      const sorted = [...list].sort((a, b) => diffOrd[a.difficulty] - diffOrd[b.difficulty]);
      sorted.forEach((a, i) => (a.orderIndex = i + 1));
      return sorted;
    };

    for (const g of this.a2zGroups) {
      let anchors: TufSuggestedAnchor[] = [];
      const subtopics: TufSubtopic[] = [];

      if (g.subtopics.length > 0) {
        for (const sub of g.subtopics) {
          const subAnchors = sortAnchors(
            sub.questions.map((q, idx) => mapAnchor(q, idx, g.groupName)).filter((x): x is TufSuggestedAnchor => Boolean(x))
          );
          if (subAnchors.length > 0) {
            anchors.push(...subAnchors);
            subtopics.push({
              ...sub,
              sheetType: "a2z-suggested",
              anchors: subAnchors,
            });
          }
        }
      } else {
        anchors = sortAnchors(
          g.questions.map((q, idx) => mapAnchor(q, idx, g.groupName)).filter((x): x is TufSuggestedAnchor => Boolean(x))
        );
      }

      if (anchors.length > 0) {
        for (const a of anchors) this.allSuggestedProblems.push(...a.suggestions);
        this.a2zSuggestedGroups.push({
          sheetType: "a2z-suggested",
          stepNumber: g.stepNumber,
          groupName: g.groupName,
          subtopics,
          questions: [],
          anchors,
        });
      }
    }
  }

  getAllGroups(): TufGroup[] {
    return [
      ...this.a2zGroups,
      ...this.sdeGroups,
      ...this.planlyMarkGroups,
      ...this.patternMasteryGroups,
    ];
  }

  getPrimaryProblems(): TufProblem[] {
    const out: TufProblem[] = [];
    for (const g of this.getAllGroups()) {
      out.push(...g.questions);
    }
    return out;
  }

  getAllProblems(): TufProblem[] {
    return [...this.getPrimaryProblems(), ...this.allSuggestedProblems];
  }

  findProblemById(id: string): TufProblem | null {
    if (!id) return null;
    for (const g of this.getAllGroups()) {
      const found = g.questions.find((q) => q.id === id);
      if (found) return found;
    }
    return this.allSuggestedProblems.find((q) => q.id === id) || null;
  }

  findProblemByFilePath(filePath: string): TufProblem | null {
    if (!filePath) return null;
    const normalized = path.resolve(filePath).toLowerCase();
    const baseName = path.basename(filePath, path.extname(filePath)).toLowerCase();
    const all = this.getAllProblems();

    const folderMap: Array<[string, SheetType]> = [
      ["suggested practice", "a2z-suggested"],
      ["sde sheet", "sde"],
      ["pattern mastery", "pattern-mastery"],
      ["planly mark", "planly-mark"],
      ["planly", "planly-mark"],
      ["mark", "planly-mark"],
      ["a2z", "a2z"],
    ];

    for (const [seg, sheetType] of folderMap) {
      if (normalized.includes(`${path.sep}${seg}${path.sep}`)) {
        const match = all.find((p) => p.sheetType === sheetType && p.id.toLowerCase() === baseName);
        if (match) return match;
      }
    }
    return all.find((p) => p.id.toLowerCase() === baseName) || null;
  }

  applyCustomMatch(problemId: string, match: any): void {
    if (!problemId || !match) return;
    for (const q of this.getAllProblems()) {
      if (q.id !== problemId) continue;
      if (match.leetcodeUrl && q.crossLinked?.leetcode) {
        q.crossLinked = { ...q.crossLinked, leetcode: false };
        q.leetcodeSlug = "";
        q.leetcodeId = "";
        q.leetcodeQuestionId = "";
      }
      if (match.gfgUrl && q.crossLinked?.gfg) {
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
        q.topicTags = Array.from(new Set([...(q.topicTags || []), ...match.topicTags]));
      }
    }
  }

  getAvailableTags(): Array<{ tag: string; count: number }> {
    const counts = new Map<string, number>();
    const seen = new Set<string>();
    for (const q of this.getAllProblems()) {
      if (seen.has(q.id)) continue;
      seen.add(q.id);
      const tags = new Set([...(q.topicTags || []), ...(q.patternTags || [])]);
      for (const t of tags) {
        const clean = String(t || "").trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag, count]) => ({ tag, count }));
  }
}

export const sheetCatalog = new SheetCatalog();
