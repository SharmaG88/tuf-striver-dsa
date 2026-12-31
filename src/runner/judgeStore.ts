import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";
import { JudgeProblemMeta } from "../types";

function getSaveDir(srcPath: string): string {
  const custom = vscode.workspace
    .getConfiguration("tuf")
    .get<string>("general.saveLocation", "")
    .trim();
  if (custom) {
    fs.mkdirSync(custom, { recursive: true });
    return custom;
  }
  return path.join(path.dirname(srcPath), ".tuf-judge");
}

function getProbName(srcPath: string): string {
  const resolved = path.resolve(srcPath);
  const hash = crypto.createHash("md5").update(resolved).digest("hex").slice(0, 12);
  return `.${path.basename(srcPath)}_${hash}.prob`;
}

export function getProbFilePath(srcPath: string): string {
  return path.join(getSaveDir(srcPath), getProbName(srcPath));
}

export function loadJudgeMeta(srcPath: string): JudgeProblemMeta | null {
  const primary = getProbFilePath(srcPath);
  if (fs.existsSync(primary)) {
    try {
      return JSON.parse(fs.readFileSync(primary, "utf8")) as JudgeProblemMeta;
    } catch {
      return null;
    }
  }
  const cphPath = path.join(path.dirname(srcPath), ".cph", getProbName(srcPath));
  if (fs.existsSync(cphPath)) {
    try {
      return JSON.parse(fs.readFileSync(cphPath, "utf8")) as JudgeProblemMeta;
    } catch {
      return null;
    }
  }
  return null;
}

export function saveJudgeMeta(srcPath: string, meta: JudgeProblemMeta): void {
  const probPath = getProbFilePath(srcPath);
  fs.mkdirSync(path.dirname(probPath), { recursive: true });
  fs.writeFileSync(probPath, JSON.stringify(meta, null, 2), "utf8");
}

export function deleteJudgeMeta(srcPath: string): void {
  const probPath = getProbFilePath(srcPath);
  if (fs.existsSync(probPath)) {
    try {
      fs.unlinkSync(probPath);
    } catch {
      // ignore
    }
  }
}
