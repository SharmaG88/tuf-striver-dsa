export type Difficulty = "Easy" | "Medium" | "Hard";

export type ProblemStatus = "unsolved" | "attempted" | "solved";

export type SheetType =
  | "a2z"
  | "sde"
  | "planly-mark"
  | "pattern-mastery"
  | "a2z-suggested";

export type LanguageKey =
  | "cpp"
  | "c"
  | "python"
  | "java"
  | "javascript"
  | "rust"
  | "go"
  | "ruby"
  | "csharp";

export type VerdictCode = "AC" | "WA" | "TLE" | "RE" | "CE";

export type SortStrategy =
  | "Default"
  | "Difficulty (Easy -> Hard)"
  | "Difficulty (Hard -> Easy)"
  | "Name (A -> Z)";

export interface TufProblem {
  id: string;
  tufId?: string | null;
  title: string;
  difficulty: Difficulty;
  itemType: string;
  duration: string;
  url: string;
  tufUrl: string;
  leetcodeUrl: string;
  leetcodeSlug: string;
  leetcodeId: string;
  leetcodeQuestionId: string;
  gfgUrl: string;
  gfgSlug: string;
  csesUrl: string;
  codeforcesUrl: string;
  contestId?: number | null;
  problemIndex?: string;
  rating?: number | null;
  blogUrl: string;
  youtubeUrl: string;
  isPremium?: boolean;
  isTrial?: boolean;
  topic: string;
  topicTags: string[];
  patternTags: string[];
  sheetType: SheetType;
  stepNumber: number;
  groupName: string;
  subtopicNumber?: number | null;
  subtopicName?: string | null;
  orderIndex: number;
  parentId?: string;
  parentTitle?: string;
  crossLinked?: { leetcode?: boolean; gfg?: boolean };
}

export interface TufSubtopic {
  sheetType: SheetType;
  stepNumber: number;
  groupName: string;
  subtopicNumber: number;
  subtopicName: string;
  questions: TufProblem[];
  anchors?: TufSuggestedAnchor[];
}

export interface TufGroup {
  sheetType: SheetType;
  stepNumber: number;
  groupName: string;
  subtopics: TufSubtopic[];
  questions: TufProblem[];
  anchors?: TufSuggestedAnchor[];
}

export interface TufSuggestedAnchor extends TufProblem {
  suggestions: TufProblem[];
}

export interface JudgeCaseItem {
  id: number;
  mode: "raw" | "args";
  args: string[];
  raw: string;
  expected: string;
  display?: string;
  custom?: boolean;
}

export interface TestCaseRunResult {
  id: number;
  verdict: VerdictCode;
  pass: boolean;
  skipped?: boolean;
  stdout: string;
  expected: string;
  stderr: string;
  time: number;
  timeOut: boolean;
}

export interface JudgeProblemMeta {
  problemId: string;
  title: string;
  sheetType?: string;
  platform: string;
  url: string;
  srcPath: string;
  timeLimit: number;
  argLabels: string[] | null;
  argHint?: string;
  rawHint?: string;
  cases: JudgeCaseItem[];
  local?: boolean;
}
