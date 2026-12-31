import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";
import { JudgeCaseItem, ProblemStatus, TufProblem } from "../types";

export interface FavoriteMeta {
  title: string;
  sheetType: string;
  stepNumber: number | null;
  subtopicNumber: number | null;
  addedAt: number;
}

function readJsonSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return parsed && typeof parsed === "object" ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const payload = JSON.stringify(data, null, 2);
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmp, payload, "utf8");
    fs.renameSync(tmp, filePath);
  } catch {
    fs.writeFileSync(filePath, payload, "utf8");
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // ignore
    }
  }
}

export class GlobalStateManager {
  private context!: vscode.ExtensionContext;
  private progressFile = "";
  private cacheFile = "";
  private progressData: { statuses: Record<string, ProblemStatus>; favorites: Record<string, FavoriteMeta> } | null = null;
  private cacheData: { problems: Record<string, any>; customMatches: Record<string, any> } | null = null;

  initialize(context: vscode.ExtensionContext): void {
    this.context = context;
    const storageDir = context.globalStorageUri.fsPath;
    fs.mkdirSync(storageDir, { recursive: true });
    this.progressFile = path.join(storageDir, "tuf-striver-progress.json");
    this.cacheFile = path.join(storageDir, "tuf-striver-cache.json");
  }

  getExtensionUri(): vscode.Uri {
    return this.context.extensionUri;
  }

  getExtensionPath(): string {
    return this.context.extensionPath;
  }

  getSecrets(): vscode.SecretStorage {
    return this.context.secrets;
  }

  private ensureProgress() {
    if (!this.progressData) {
      const raw = readJsonSafe<any>(this.progressFile, { statuses: {}, favorites: {} });
      this.progressData = {
        statuses: raw.statuses && typeof raw.statuses === "object" ? raw.statuses : {},
        favorites: raw.favorites && typeof raw.favorites === "object" ? raw.favorites : {},
      };
    }
    return this.progressData;
  }

  private ensureCache() {
    if (!this.cacheData) {
      const raw = readJsonSafe<any>(this.cacheFile, { problems: {}, customMatches: {} });
      this.cacheData = {
        problems: raw.problems && typeof raw.problems === "object" ? raw.problems : {},
        customMatches: raw.customMatches && typeof raw.customMatches === "object" ? raw.customMatches : {},
      };
    }
    return this.cacheData;
  }

  getStatus(id: string): ProblemStatus {
    return this.ensureProgress().statuses[id] || "unsolved";
  }

  getAllStatuses(): Record<string, ProblemStatus> {
    return { ...this.ensureProgress().statuses };
  }

  async setStatus(id: string, status: ProblemStatus): Promise<void> {
    const prog = this.ensureProgress();
    if (!status || status === "unsolved") {
      delete prog.statuses[id];
    } else {
      prog.statuses[id] = status;
    }
    writeJsonAtomic(this.progressFile, prog);
  }

  getAllFavorites(): Record<string, FavoriteMeta> {
    return { ...this.ensureProgress().favorites };
  }

  isFavorite(id: string): boolean {
    return Boolean(this.ensureProgress().favorites[id]);
  }

  async setFavorite(problem: TufProblem, on: boolean): Promise<void> {
    const prog = this.ensureProgress();
    if (on) {
      prog.favorites[problem.id] = {
        title: problem.title,
        sheetType: problem.sheetType || "",
        stepNumber: problem.stepNumber || null,
        subtopicNumber: problem.subtopicNumber ?? null,
        addedAt: Date.now(),
      };
    } else {
      delete prog.favorites[problem.id];
    }
    writeJsonAtomic(this.progressFile, prog);
  }

  getAllCustomMatches(): Record<string, any> {
    return { ...this.ensureCache().customMatches };
  }

  getCustomMatch(id: string): any | null {
    return this.ensureCache().customMatches[id] || null;
  }

  async setCustomMatch(id: string, match: any): Promise<void> {
    const cache = this.ensureCache();
    if (!match) {
      delete cache.customMatches[id];
    } else {
      cache.customMatches[id] = { ...match, updatedAt: Date.now() };
    }
    writeJsonAtomic(this.cacheFile, cache);
  }

  getProblem(id: string): any | null {
    return this.ensureCache().problems[id] || null;
  }

  async setProblem(id: string, details: any): Promise<any> {
    const cache = this.ensureCache();
    cache.problems[id] = { ...details, cachedAt: Date.now() };
    writeJsonAtomic(this.cacheFile, cache);
    return cache.problems[id];
  }

  async clearProblemCache(): Promise<void> {
    const cache = this.ensureCache();
    cache.problems = {};
    writeJsonAtomic(this.cacheFile, cache);
  }

  /** Compatible with legacy CacheStore interface used by lib/problemFetcher.js */
  asFetcherCacheStore() {
    return {
      getProblem: async (id: string) => this.getProblem(id),
      setProblem: async (id: string, details: any) => this.setProblem(id, details),
    };
  }

  getSavedCases(problemId: string): any {
    const all = this.context.globalState.get<Record<string, any>>("tuf.cases") ?? {};
    return all[problemId] ?? null;
  }

  async saveCases(problemId: string, entry: any): Promise<void> {
    const all = { ...(this.context.globalState.get<Record<string, any>>("tuf.cases") ?? {}) };
    if (entry === null || entry === undefined) {
      delete all[problemId];
    } else {
      all[problemId] = entry;
    }
    await this.context.globalState.update("tuf.cases", all);
  }

  getFileProblemId(filePath: string): string | null {
    const norm = path.resolve(filePath).toLowerCase();
    const map = this.context.globalState.get<Record<string, string>>("tuf.fileProblemMap") ?? {};
    return map[norm] ?? null;
  }

  async setFileProblemMapping(filePath: string, problemId: string): Promise<void> {
    const norm = path.resolve(filePath).toLowerCase();
    const map = { ...(this.context.globalState.get<Record<string, string>>("tuf.fileProblemMap") ?? {}) };
    map[norm] = problemId;
    await this.context.globalState.update("tuf.fileProblemMap", map);
  }
}

export const globalState = new GlobalStateManager();
