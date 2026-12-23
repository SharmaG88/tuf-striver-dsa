"use strict";
/**
 * "Open on the site with my code": copies the submission code to the clipboard
 * (always - that is the fallback) and opens the problem in the user's default
 * browser. When the DSA Paste Helper browser extension is loaded there, the
 * code travels in the URL fragment and is put into the site's editor
 * automatically; without the helper the fragment is ignored by the site and
 * the user pastes from the clipboard as before.
 *
 * The fragment never reaches the site's server (browsers do not send
 * fragments), and nothing here inspects or controls the browser.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");

const FRAGMENT_KEY = "dsa-paste";
const HELPER_HOME = path.join(os.homedir(), ".dsa-practice", "browser-helper");
// Windows hands URLs to the shell, which truncates long ones; elsewhere a
// single command-line argument is limited to 128 KB.
const MAX_URL_LENGTH = process.platform === "win32" ? 2000 : 100 * 1024;

function encodePayload(code, lang) {
  const json = JSON.stringify({ v: 1, code: String(code), lang: String(lang || "") });
  return Buffer.from(json, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodePayload(payload) {
  const b64 = String(payload).replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
}

/** Returns the URL with the paste fragment, or null when it would be too long to open reliably. */
function buildPasteUrl(url, code, lang, maxLength = MAX_URL_LENGTH) {
  const base = String(url).replace(/#.*$/, "");
  const full = `${base}#${FRAGMENT_KEY}=${encodePayload(code, lang)}`;
  return full.length <= maxLength ? full : null;
}

/**
 * Builds the Uri so that its string form is exactly `url`. vscode.Uri.parse()
 * would turn the "=" of the fragment into "%3D"; `with({ fragment })` keeps the
 * component as given, and the helper accepts both spellings anyway.
 */
function toExternalUri(vscode, url) {
  const hashAt = url.indexOf("#");
  if (hashAt < 0) return vscode.Uri.parse(url);
  return vscode.Uri.parse(url.slice(0, hashAt)).with({ fragment: url.slice(hashAt + 1) });
}

function compareVersions(a, b) {
  const pa = String(a || "0").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "0").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

function readManifestVersion(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")).version || null;
  } catch {
    return null;
  }
}

/**
 * Copies the bundled helper to one shared folder (the same for all three
 * practice extensions). An existing copy is only replaced by a newer version,
 * so the browser keeps pointing at a stable path.
 */
function installHelperFiles(bundledDir, targetDir = HELPER_HOME) {
  const bundledVersion = readManifestVersion(bundledDir);
  if (!bundledVersion) {
    throw new Error(`The browser helper is missing from this extension (${bundledDir}).`);
  }
  const installedVersion = readManifestVersion(targetDir);
  const shouldCopy = !installedVersion || compareVersions(bundledVersion, installedVersion) > 0;
  if (shouldCopy) {
    fs.mkdirSync(targetDir, { recursive: true });
    for (const name of fs.readdirSync(bundledDir)) {
      const src = path.join(bundledDir, name);
      if (fs.statSync(src).isFile()) {
        fs.copyFileSync(src, path.join(targetDir, name));
      }
    }
  }
  return { targetDir, version: shouldCopy ? bundledVersion : installedVersion, copied: shouldCopy };
}

async function setupBrowserHelper(vscode, context, label) {
  let info;
  try {
    info = installHelperFiles(path.join(context.extensionPath, "browser-helper"));
  } catch (err) {
    vscode.window.showErrorMessage(`${label}: ${err.message}`);
    return null;
  }
  await vscode.env.clipboard.writeText(info.targetDir);
  const steps =
    `Browser auto-paste setup (once per browser, works for LeetCode, GfG, TUF and Codeforces):\n\n` +
    `1. In your browser open brave://extensions (or chrome://extensions / edge://extensions).\n` +
    `2. Turn on "Developer mode" (top right).\n` +
    `3. Click "Load unpacked" and choose this folder:\n   ${info.targetDir}\n\n` +
    `The folder path is on your clipboard. The helper only puts your code into the site's editor; it never submits anything.`;
  const choice = await vscode.window.showInformationMessage(steps, { modal: true }, "Open the folder");
  if (choice === "Open the folder") {
    try {
      await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(path.join(info.targetDir, "manifest.json")));
    } catch {
      await vscode.env.openExternal(vscode.Uri.file(info.targetDir));
    }
  }
  return info;
}

/**
 * @param {{url: string, code: string|null, language?: string, siteName: string, configSection: string, commandPrefix: string, label: string, paste?: boolean, noPasteReason?: string}} options
 *        paste: false copies the code but leaves it out of the link (the caller is not sure the code belongs to this page).
 * @returns {Promise<{opened: boolean, copied: boolean, fragmentSent: boolean}>}
 */
async function openOnSite(vscode, context, options) {
  const { url, code, language, siteName, configSection, commandPrefix, label } = options;
  const hasCode = typeof code === "string" && code.trim() !== "";
  if (hasCode) {
    await vscode.env.clipboard.writeText(code);
  }
  const enabled = vscode.workspace.getConfiguration(configSection).get("autoPasteInBrowser", true) !== false;
  const allowed = options.paste !== false;
  const pasteUrl = hasCode && enabled && allowed ? buildPasteUrl(url, code, language) : null;
  const opened = await vscode.env.openExternal(toExternalUri(vscode, pasteUrl || url));
  const hintKey = `${commandPrefix}.pasteHelperHintShown`;
  if (!hasCode) {
    vscode.window.showInformationMessage(`${label}: opened ${siteName}. Open the solution file first to send your code along.`);
  } else if (pasteUrl && !context.globalState.get(hintKey)) {
    await context.globalState.update(hintKey, true);
    vscode.window
      .showInformationMessage(
        `${label}: code copied and ${siteName} opened. To have it pasted into the site's editor automatically, set up the browser helper once.`,
        "Set up auto-paste"
      )
      .then((choice) => {
        if (choice === "Set up auto-paste") void vscode.commands.executeCommand(`${commandPrefix}.setupBrowserHelper`);
      });
  } else if (pasteUrl) {
    vscode.window.showInformationMessage(`${label}: code copied and ${siteName} opened. The browser helper pastes it; otherwise paste from the clipboard.`);
  } else {
    const why = !enabled ? "" : allowed ? " (too long to send to the browser helper)" : ` (${options.noPasteReason || "not sent to the browser helper"})`;
    vscode.window.showInformationMessage(`${label}: code copied${why}. Paste it into the ${siteName} editor.`);
  }
  return { opened: Boolean(opened), copied: hasCode, fragmentSent: Boolean(pasteUrl) };
}

function registerSetupCommand(vscode, context, commandPrefix, label) {
  return vscode.commands.registerCommand(`${commandPrefix}.setupBrowserHelper`, () => setupBrowserHelper(vscode, context, label));
}

module.exports = {
  FRAGMENT_KEY,
  HELPER_HOME,
  MAX_URL_LENGTH,
  encodePayload,
  decodePayload,
  buildPasteUrl,
  toExternalUri,
  compareVersions,
  installHelperFiles,
  setupBrowserHelper,
  openOnSite,
  registerSetupCommand
};
