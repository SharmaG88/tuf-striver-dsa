"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

async function writeJsonAtomic(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const payload = JSON.stringify(data, null, 2);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    await fs.writeFile(tmpPath, payload, "utf8");
    await fs.rename(tmpPath, filePath);
  } catch {
    await fs.writeFile(filePath, payload, "utf8");
    await fs.unlink(tmpPath).catch(() => {});
  }
}

class CacheStore {
  constructor(storageDir) {
    this.filePath = path.join(storageDir, "tuf-striver-cache.json");
    this.data = null;
  }

  async load() {
    if (!this.data) {
      this.data = await readJsonSafe(this.filePath, { problems: {}, customMatches: {} });
      if (!this.data.problems || typeof this.data.problems !== "object") {
        this.data.problems = {};
      }
      if (!this.data.customMatches || typeof this.data.customMatches !== "object") {
        this.data.customMatches = {};
      }
    }
    return this.data;
  }

  async getAllLeetCodeMatches() {
    const store = await this.load();
    return { ...store.customMatches };
  }

  async getLeetCodeMatch(id) {
    const store = await this.load();
    return store.customMatches[id] || null;
  }

  async setLeetCodeMatch(id, match) {
    const store = await this.load();
    if (!match) {
      delete store.customMatches[id];
    } else {
      store.customMatches[id] = {
        ...match,
        updatedAt: Date.now()
      };
    }
    await writeJsonAtomic(this.filePath, store);
    return store.customMatches[id] || null;
  }

  async getProblem(id) {
    const store = await this.load();
    return store.problems[id] || null;
  }

  async setProblem(id, details) {
    const store = await this.load();
    store.problems[id] = {
      ...details,
      cachedAt: Date.now()
    };
    await writeJsonAtomic(this.filePath, store);
    return store.problems[id];
  }
}

class ProgressStore {
  constructor(storageDir) {
    this.filePath = path.join(storageDir, "tuf-striver-progress.json");
    this.data = null;
    this.writeQueue = Promise.resolve();
  }

  async load() {
    if (!this.data) {
      this.data = await readJsonSafe(this.filePath, { statuses: {} });
      if (!this.data.statuses || typeof this.data.statuses !== "object") {
        this.data.statuses = {};
      }
    }
    return this.data;
  }

  async getStatus(id) {
    const store = await this.load();
    return store.statuses[id] || "unsolved";
  }

  async getAllStatuses() {
    const store = await this.load();
    return { ...store.statuses };
  }

  setStatus(id, status) {
    const run = async () => {
      const store = await this.load();
      if (!status || status === "unsolved") {
        delete store.statuses[id];
      } else {
        store.statuses[id] = status;
      }
      await writeJsonAtomic(this.filePath, store);
    };
    const next = this.writeQueue.then(run, run);
    this.writeQueue = next.catch(() => {});
    return next;
  }

  // Favourites live next to the statuses; files written before they existed simply have none.
  async getAllFavorites() {
    const store = await this.load();
    return { ...(store.favorites || {}) };
  }

  async isFavorite(id) {
    const store = await this.load();
    return Boolean(store.favorites && store.favorites[id]);
  }

  /** Remembers where the problem was starred, because the same id can appear in several sheets. */
  async setFavorite(problem, on) {
    const store = await this.load();
    const favorites = store.favorites && typeof store.favorites === "object" ? store.favorites : {};
    if (on) {
      favorites[problem.id] = {
        title: problem.title,
        sheetType: problem.sheetType || "",
        stepNumber: problem.stepNumber || null,
        subtopicNumber: problem.subtopicNumber || null,
        addedAt: Date.now()
      };
    } else {
      delete favorites[problem.id];
    }
    store.favorites = favorites;
    await writeJsonAtomic(this.filePath, store);
  }
}

module.exports = {
  CacheStore,
  ProgressStore
};
