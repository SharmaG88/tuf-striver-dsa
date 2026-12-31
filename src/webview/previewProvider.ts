import * as vscode from "vscode";
import { globalState } from "../state/globalState";
import { TufProblem } from "../types";

export class TufPreviewProvider {
  private panel: vscode.WebviewPanel | undefined;
  private currentProblem: TufProblem | null = null;
  private currentDetails: any = null;
  private sideMode = false;

  show(problem: TufProblem, details: any, isSideMode = false): void {
    this.currentProblem = problem;
    this.currentDetails = details;
    this.sideMode = isSideMode;

    const title = isSideMode ? `Statement: ${problem.title}` : `${problem.title} — TUF Striver`;
    const viewColumn = isSideMode ? vscode.ViewColumn.Two : vscode.ViewColumn.One;
    const preserveFocus = isSideMode;

    if (!this.panel) {
      this.panel = vscode.window.createWebviewPanel(
        "tuf.preview",
        title,
        { viewColumn, preserveFocus },
        {
          enableScripts: true,
          retainContextWhenHidden: true,
          localResourceRoots: [globalState.getExtensionUri()],
        }
      );

      this.panel.onDidDispose(() => {
        this.panel = undefined;
      });

      this.panel.webview.onDidReceiveMessage(async (msg) => {
        if (!msg || typeof msg !== "object" || !this.currentProblem) return;
        switch (msg.command) {
          case "codeNow":
            await vscode.commands.executeCommand("tuf.showProblem", this.currentProblem);
            break;
          case "toggleFavorite":
            await vscode.commands.executeCommand("tuf.toggleFavorite", this.currentProblem);
            this.refreshContent();
            break;
          case "toggleSolved":
            await vscode.commands.executeCommand("tuf.toggleSolved", this.currentProblem);
            this.refreshContent();
            break;
          case "matchPlatform":
            await vscode.commands.executeCommand("tuf.matchPlatform", this.currentProblem);
            break;
          case "refreshStatement":
            await vscode.commands.executeCommand("tuf.previewProblem", this.currentProblem, true);
            break;
          case "openUrl":
            if (typeof msg.url === "string" && msg.url.startsWith("http")) {
              vscode.env.openExternal(vscode.Uri.parse(msg.url));
            }
            break;
        }
      });
    } else {
      this.panel.title = title;
      this.panel.reveal(viewColumn, preserveFocus);
    }

    this.refreshContent();
  }

  refreshContent(): void {
    if (!this.panel || !this.currentProblem) return;
    this.panel.webview.html = this.renderHtml(this.panel.webview, this.currentProblem, this.currentDetails);
  }

  private renderHtml(webview: vscode.Webview, problem: TufProblem, details: any): string {
    const katexCss = webview.asWebviewUri(
      vscode.Uri.joinPath(globalState.getExtensionUri(), "public", "styles", "katex.min.css")
    );
    const katexJs = webview.asWebviewUri(
      vscode.Uri.joinPath(globalState.getExtensionUri(), "public", "scripts", "katex.min.js")
    );
    const autoRenderJs = webview.asWebviewUri(
      vscode.Uri.joinPath(globalState.getExtensionUri(), "public", "scripts", "auto-render.min.js")
    );

    const status = globalState.getStatus(problem.id);
    const isFav = globalState.isFavorite(problem.id);
    const diffColor =
      problem.difficulty === "Easy"
        ? "#22c55e"
        : problem.difficulty === "Medium"
        ? "#f59e0b"
        : "#ef4444";

    const links: Array<{ label: string; url: string }> = [];
    if (problem.leetcodeUrl) links.push({ label: problem.leetcodeId ? `LeetCode #${problem.leetcodeId}` : "LeetCode", url: problem.leetcodeUrl });
    if (problem.gfgUrl) links.push({ label: "GeeksforGeeks", url: problem.gfgUrl });
    if (problem.codeforcesUrl) links.push({ label: "Codeforces", url: problem.codeforcesUrl });
    if (problem.tufUrl) links.push({ label: "takeUforward", url: problem.tufUrl });
    if (problem.blogUrl) links.push({ label: "Editorial", url: problem.blogUrl });
    if (problem.youtubeUrl) links.push({ label: "YouTube", url: problem.youtubeUrl });

    const tags = Array.from(new Set([...(problem.topicTags || []), ...(problem.patternTags || [])]));
    const bodyHtml =
      details?.statementHtml ||
      `<p>${this.escapeHtml(details?.statementText || "Statement could not be fetched offline. Click Code Now to create your solution file or open on platform.")}</p>`;

    const samples = Array.isArray(details?.samples) ? details.samples : [];
    const samplesHtml =
      samples.length > 0
        ? `
        <section class="samples">
          <h2>Examples</h2>
          ${samples
            .map(
              (s: any, idx: number) => `
              <div class="sample-card">
                <div class="sample-grid">
                  <div>
                    <div class="sample-hdr"><span>Input ${idx + 1}</span><button class="copy-btn" onclick="copyPre('in-${idx}')">Copy</button></div>
                    <pre id="in-${idx}">${this.escapeHtml(s.display || s.input || "")}</pre>
                  </div>
                  <div>
                    <div class="sample-hdr"><span>Output ${idx + 1}</span><button class="copy-btn" onclick="copyPre('out-${idx}')">Copy</button></div>
                    <pre id="out-${idx}">${this.escapeHtml(s.output || "")}</pre>
                  </div>
                </div>
              </div>`
            )
            .join("")}
        </section>`
        : "";

    const primaryUrl = problem.leetcodeUrl || problem.gfgUrl || problem.tufUrl || problem.url || "";

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} https: data:; style-src ${webview.cspSource} 'unsafe-inline'; font-src ${webview.cspSource} data:; script-src ${webview.cspSource} 'unsafe-inline';" />
  <link rel="stylesheet" href="${katexCss}" />
  <script src="${katexJs}"></script>
  <script src="${autoRenderJs}"></script>
  <style>
    :root {
      --bg: var(--vscode-editor-background, #14171c);
      --fg: var(--vscode-editor-foreground, #e5e7eb);
      --muted: var(--vscode-descriptionForeground, #9ca3af);
      --card: rgba(255, 255, 255, 0.04);
      --border: rgba(255, 255, 255, 0.1);
      --accent: #f97316;
    }
    body.vscode-light {
      --bg: var(--vscode-editor-background, #ffffff);
      --fg: var(--vscode-editor-foreground, #1e293b);
      --muted: var(--vscode-descriptionForeground, #475569);
      --card: rgba(15, 23, 42, 0.03);
      --border: rgba(15, 23, 42, 0.12);
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--fg);
      max-width: 920px;
      margin: 0 auto;
      padding: 22px 22px 96px 22px;
      line-height: 1.62;
    }
    .header-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px 18px;
      margin-bottom: 18px;
    }
    .title-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
    }
    h1.title { margin: 0; font-size: 1.48rem; }
    h1.title a { color: var(--fg); text-decoration: none; }
    h1.title a:hover { color: var(--accent); }
    .actions { display: flex; gap: 7px; flex-wrap: wrap; }
    .btn {
      padding: 5px 11px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--fg);
      cursor: pointer;
      font-size: 0.8rem;
      font-weight: 600;
    }
    .btn:hover { border-color: var(--accent); color: var(--accent); }
    .badges, .links-row, .tags-row {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      margin-top: 10px;
    }
    .badge {
      font-size: 0.76rem;
      font-weight: 700;
      padding: 2px 9px;
      border-radius: 999px;
      border: 1px solid var(--border);
    }
    .tag {
      font-size: 0.74rem;
      padding: 2px 8px;
      border-radius: 6px;
      background: rgba(249, 115, 22, 0.14);
      color: var(--accent);
    }
    .statement pre, .sample-card pre {
      background: rgba(0, 0, 0, 0.25);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 12px;
      overflow-x: auto;
      font-family: Consolas, monospace;
      font-size: 0.86rem;
    }
    body.vscode-light .statement pre, body.vscode-light .sample-card pre {
      background: #f1f5f9;
    }
    .statement code {
      font-family: Consolas, monospace;
      background: rgba(128, 128, 128, 0.16);
      padding: 1px 4px;
      border-radius: 4px;
    }
    .statement pre code { background: transparent; padding: 0; }
    .sample-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 12px;
      margin-bottom: 10px;
    }
    .sample-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    @media (max-width: 640px) { .sample-grid { grid-template-columns: 1fr; } }
    .sample-hdr { display: flex; justify-content: space-between; font-size: 0.78rem; color: var(--muted); font-weight: 700; margin-bottom: 4px; }
    .copy-btn {
      font-size: 0.72rem;
      padding: 2px 7px;
      border-radius: 5px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--fg);
      cursor: pointer;
    }
    #code-now {
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: #f97316;
      color: #fff;
      border: none;
      border-radius: 12px;
      padding: 13px 24px;
      font-size: 0.95rem;
      font-weight: 800;
      cursor: pointer;
      box-shadow: 0 10px 28px rgba(249, 115, 22, 0.35);
    }
    #code-now:hover { transform: translateY(-2px); }
  </style>
</head>
<body>
  <div class="header-card">
    <div class="title-row">
      <h1 class="title">
        ${primaryUrl
          ? `<a href="#" onclick="vscode.postMessage({command:'openUrl',url:'${this.escapeHtml(primaryUrl)}'})">${this.escapeHtml(problem.title)}</a>`
          : this.escapeHtml(problem.title)}
      </h1>
      <div class="actions">
        <button class="btn" onclick="vscode.postMessage({command:'toggleFavorite'})">${isFav ? "★ Favourited" : "☆ Favourite"}</button>
        <button class="btn" onclick="vscode.postMessage({command:'toggleSolved'})">${status === "solved" ? "✅ Solved" : "Mark Solved"}</button>
        <button class="btn" onclick="vscode.postMessage({command:'matchPlatform'})">Link LC/GfG/CF</button>
        <button class="btn" onclick="vscode.postMessage({command:'refreshStatement'})">↻ Refresh</button>
      </div>
    </div>
    <div class="badges">
      <span class="badge" style="color:${diffColor}; border-color:${diffColor}55;">${this.escapeHtml(problem.difficulty)}</span>
      <span class="badge">${this.escapeHtml(problem.groupName)}</span>
      ${problem.subtopicName ? `<span class="badge">${this.escapeHtml(problem.subtopicName)}</span>` : ""}
      ${problem.duration ? `<span class="badge">${this.escapeHtml(problem.duration)}</span>` : ""}
    </div>
    ${links.length
      ? `<div class="links-row">${links
          .map((l) => `<button class="btn" onclick="vscode.postMessage({command:'openUrl',url:'${this.escapeHtml(l.url)}'})">${this.escapeHtml(l.label)} ↗</button>`)
          .join("")}</div>`
      : ""}
    ${tags.length
      ? `<div class="tags-row">${tags.map((t) => `<span class="tag">${this.escapeHtml(t)}</span>`).join("")}</div>`
      : ""}
  </div>

  <div class="statement">${bodyHtml}</div>
  ${samplesHtml}

  ${!this.sideMode ? `<button id="code-now" onclick="vscode.postMessage({command:'codeNow'})">Code Now</button>` : ""}

  <script>
    const vscode = acquireVsCodeApi();
    function copyPre(id) {
      const el = document.getElementById(id);
      if (el) navigator.clipboard?.writeText(el.textContent || '');
    }
    document.addEventListener('DOMContentLoaded', () => {
      if (window.renderMathInElement) {
        renderMathInElement(document.body, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false }
          ],
          throwOnError: false
        });
      }
    });
  </script>
</body>
</html>`;
  }

  private escapeHtml(str: string): string {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
}

export const previewProvider = new TufPreviewProvider();
