/*
 * DSA Paste Helper - content script.
 *
 * The VS Code practice extensions open a problem as
 *     https://<site>/<problem>#dsa-paste=<base64url of {"v":1,"code":"...","lang":"cpp"}>
 * This script takes that fragment, removes it from the address bar once the
 * page has been read, waits for the site's code editor and puts the code into it.
 *
 * What it does NOT do: it never clicks Run or Submit, never reads the page
 * beyond locating the editor, never stores anything and never makes a network
 * request. Without the fragment it exits on the first line.
 *
 * Because any link can carry such a fragment, a paste is never silent or
 * final: a notice appears with an Undo button that puts back what the editor
 * held before, the code is put in at most a few times, and it stops the
 * moment you type in the editor.
 */
(function () {
  "use strict";

  var match = /^#dsa-paste(?:=|%3D)([A-Za-z0-9_-]+)$/i.exec(String(location.hash || ""));
  if (!match) return;

  function clearFragment() {
    try {
      if (/^#dsa-paste/i.test(String(location.hash || ""))) {
        history.replaceState(history.state, "", location.pathname + location.search);
      }
    } catch (e) {
      /* keep going: the paste still works */
    }
  }

  // The editor extensions never send more than about 100 KB; anything much larger is not from them.
  if (match[1].length > 400000) {
    clearFragment();
    return;
  }

  var payload;
  try {
    var b64 = match[1].replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    var binary = atob(b64);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    payload = JSON.parse(new TextDecoder("utf-8").decode(bytes));
  } catch (e) {
    clearFragment();
    return;
  }
  if (!payload || payload.v !== 1 || typeof payload.code !== "string" || !payload.code) {
    clearFragment();
    return;
  }

  var code = payload.code.replace(/\r\n/g, "\n");
  var wantedLang = String(payload.lang || "").toLowerCase();

  var LANGUAGE_NAMES = { cpp: "C++", c: "C", java: "Java", python: "Python", javascript: "JavaScript", typescript: "TypeScript", csharp: "C#" };
  var SITE_LANGUAGE_NAMES = { c_cpp: "C/C++", cpp: "C++", c: "C", java: "Java", python: "Python", python3: "Python", javascript: "JavaScript", typescript: "TypeScript", csharp: "C#", golang: "Go", rust: "Rust", kotlin: "Kotlin" };
  // What each editor calls our languages.
  var LANGUAGE_ALIASES = {
    cpp: ["cpp", "c_cpp", "c++", "text/x-c++src"],
    c: ["c", "c_cpp", "text/x-csrc"],
    java: ["java", "text/x-java"],
    python: ["python", "python3", "text/x-python"],
    javascript: ["javascript", "js", "text/javascript"],
    typescript: ["typescript", "ts", "text/typescript", "application/typescript"],
    csharp: ["csharp", "c#", "text/x-csharp"]
  };

  function visible(el) {
    return !!el && el.getClientRects().length > 0;
  }

  /** Finds the site's editable code editor. Returns { kind, get, set, language } or null. */
  function findEditor() {
    // Monaco (LeetCode, takeUforward)
    var m = window.monaco;
    if (m && m.editor && typeof m.editor.getModels === "function") {
      var editors = typeof m.editor.getEditors === "function" ? m.editor.getEditors() : [];
      editors = editors.filter(function (ed) {
        try {
          return ed.getModel() && !ed.getOption(m.editor.EditorOption.readOnly) && visible(ed.getDomNode());
        } catch (e) {
          return false;
        }
      });
      if (editors.length) {
        var editor = editors.filter(function (ed) { return ed.hasTextFocus && ed.hasTextFocus(); })[0] || editors[0];
        return {
          kind: "monaco",
          get: function () { return editor.getModel().getValue(); },
          set: function (text) {
            var model = editor.getModel();
            editor.pushUndoStop();
            editor.executeEdits("dsa-paste-helper", [{ range: model.getFullModelRange(), text: text, forceMoveMarkers: true }]);
            editor.pushUndoStop();
          },
          language: function () {
            var model = editor.getModel();
            return typeof model.getLanguageId === "function" ? model.getLanguageId() : "";
          }
        };
      }
    }
    // Ace (GeeksforGeeks)
    var aceEl = Array.prototype.filter.call(document.querySelectorAll(".ace_editor"), visible)[0];
    if (aceEl && window.ace && typeof window.ace.edit === "function") {
      var ace = window.ace.edit(aceEl);
      if (!ace.getReadOnly()) {
        return {
          kind: "ace",
          get: function () { return ace.getValue(); },
          set: function (text) { ace.setValue(text, -1); },
          language: function () {
            try {
              return String(ace.session.getMode().$id || "").split("/").pop();
            } catch (e) {
              return "";
            }
          }
        };
      }
    }
    // CodeMirror 5
    var cm5El = Array.prototype.filter.call(document.querySelectorAll(".CodeMirror"), function (el) { return visible(el) && el.CodeMirror; })[0];
    if (cm5El && !cm5El.CodeMirror.getOption("readOnly")) {
      var cm5 = cm5El.CodeMirror;
      return {
        kind: "codemirror",
        get: function () { return cm5.getValue(); },
        set: function (text) { cm5.setValue(text); },
        language: function () {
          var mode = cm5.getOption("mode");
          return typeof mode === "string" ? mode : (mode && mode.name) || "";
        }
      };
    }
    // CodeMirror 6
    var cm6El = Array.prototype.filter.call(document.querySelectorAll(".cm-content"), visible)[0];
    if (cm6El) {
      var view = (cm6El.cmView && cm6El.cmView.view) || (cm6El.cmTile && cm6El.cmTile.view);
      if (view && view.state && typeof view.dispatch === "function") {
        return {
          kind: "codemirror6",
          get: function () { return view.state.doc.toString(); },
          set: function (text) { view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }); },
          language: function () { return ""; }
        };
      }
    }
    // Codeforces submit form
    var area = document.querySelector("textarea#sourceCodeTextarea, textarea[name='source']");
    if (area) {
      return {
        kind: "textarea",
        get: function () { return area.value; },
        set: function (text) {
          area.value = text;
          area.dispatchEvent(new Event("input", { bubbles: true }));
          area.dispatchEvent(new Event("change", { bubbles: true }));
        },
        language: function () { return ""; }
      };
    }
    // A Monaco editor whose API the page does not expose: select all + paste
    // through the editor's own input element. The content can't be read back,
    // so this one is applied once (see step()).
    var monacoHost = Array.prototype.filter.call(document.querySelectorAll(".monaco-editor"), visible)[0];
    if (monacoHost) {
      var input = monacoHost.querySelector(".native-edit-context") || monacoHost.querySelector("textarea.inputarea") || monacoHost.querySelector("textarea");
      if (input) {
        return {
          kind: "monaco-dom",
          get: null,
          set: function (text) {
            var mac = /Mac/.test(navigator.platform);
            input.focus();
            input.dispatchEvent(new KeyboardEvent("keydown", { key: "a", code: "KeyA", keyCode: 65, which: 65, ctrlKey: !mac, metaKey: mac, bubbles: true, cancelable: true }));
            var data = new DataTransfer();
            data.setData("text/plain", text);
            input.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
          },
          language: function () { return ""; }
        };
      }
    }
    return null;
  }

  var toastEl = null;
  var toastText = null;
  var toastButton = null;
  /** Shows a short notice; with `onUndo` it carries an Undo button and stays longer. */
  function toast(text, isWarning, onUndo) {
    try {
      if (!document.body) return;
      if (!toastEl) {
        toastEl = document.createElement("div");
        toastEl.setAttribute("role", "status");
        toastEl.style.cssText =
          "position:fixed;right:16px;bottom:16px;z-index:2147483647;max-width:360px;padding:9px 14px;border-radius:6px;" +
          "font:13px/1.4 system-ui,-apple-system,'Segoe UI',sans-serif;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.35);" +
          "pointer-events:none;transition:opacity .3s ease;opacity:0;";
        toastText = document.createElement("span");
        toastButton = document.createElement("button");
        toastButton.type = "button";
        toastButton.textContent = "Undo";
        toastButton.style.cssText =
          "margin-left:12px;padding:2px 10px;border:1px solid rgba(255,255,255,.7);border-radius:4px;background:transparent;" +
          "color:#fff;font:inherit;cursor:pointer;pointer-events:auto;";
        toastEl.appendChild(toastText);
        toastEl.appendChild(toastButton);
        document.body.appendChild(toastEl);
      }
      toastText.textContent = text;
      toastButton.style.display = onUndo ? "" : "none";
      toastButton.onclick = onUndo
        ? function () {
            toastEl.style.opacity = "0";
            toastButton.style.display = "none";
            onUndo();
          }
        : null;
      toastEl.style.background = isWarning ? "#9a6700" : "#1a7f37";
      toastEl.style.opacity = "1";
      clearTimeout(toast.timer);
      toast.timer = setTimeout(function () {
        if (toastEl) {
          toastEl.style.opacity = "0";
          toastButton.style.display = "none";
        }
      }, onUndo ? 12000 : isWarning ? 7000 : 3500);
    } catch (e) {
      /* a toast must never break the page */
    }
  }

  function same(a, b) {
    return String(a).replace(/\r\n/g, "\n").replace(/\s+$/, "") === String(b).replace(/\s+$/, "");
  }

  function pathParts(pathname) {
    return String(pathname || "").toLowerCase().split("/").filter(Boolean);
  }

  /** The part of the address that names the problem: the segment after "problems", else the last one that is not a number. */
  function keyOf(pathname) {
    var parts = pathParts(pathname);
    var at = parts.indexOf("problems");
    if (at >= 0 && parts[at + 1]) return parts[at + 1];
    for (var i = parts.length - 1; i >= 0; i -= 1) {
      if (!/^\d+$/.test(parts[i])) return parts[i];
    }
    return "";
  }

  var MAX_PASTES = 4; // the first one plus a few repeats while the site restores its own draft
  var startedAt = Date.now();
  var deadlineMs = 40000;
  var stuckChecks = 0;
  var pasteCount = 0;
  var previous = null; // what the editor held before our latest paste, for Undo
  var problemKey = keyOf(location.pathname);
  var lastEditor = null;
  var warnedLanguage = "";
  var stopped = false;

  function finish() {
    stopped = true;
    clearInterval(timer);
    document.removeEventListener("keydown", onUserInput, true);
    document.removeEventListener("beforeinput", onUserInput, true);
    document.removeEventListener("paste", onUserInput, true);
  }

  function announce() {
    var editor = lastEditor;
    var before = previous;
    var canUndo = editor && typeof before === "string" && !same(before, code);
    toast("Code pasted from your editor", false, canUndo ? function () {
      try {
        editor.set(before);
      } catch (e) {
        /* the editor is gone: nothing to restore */
      }
    } : null);
  }

  /** The user started typing in the editor: whatever is there now is theirs, so stop touching it. */
  function onUserInput(event) {
    if (stopped || !event || !event.isTrusted || pasteCount === 0) return;
    var target = event.target;
    if (!target || typeof target.closest !== "function") return;
    if (!target.closest(".monaco-editor, .ace_editor, .CodeMirror, .cm-editor, textarea")) return;
    if (event.type === "keydown" && (event.ctrlKey || event.metaKey || event.altKey) && !/^(v|x|z|y)$/i.test(String(event.key))) return;
    finish();
    announce();
  }
  document.addEventListener("keydown", onUserInput, true);
  document.addEventListener("beforeinput", onUserInput, true);
  document.addEventListener("paste", onUserInput, true);

  function step() {
    if (stopped) return;
    if (isBotCheckPage()) {
      finish();
      return;
    }
    if (problemKey && pathParts(location.pathname).indexOf(problemKey) < 0) {
      // The page moved on to another problem (in-site navigation): this code is not for it.
      finish();
      return;
    }
    if (Date.now() - startedAt > deadlineMs) {
      finish();
      if (pasteCount > 0) announce();
      return;
    }
    var editor;
    try {
      editor = findEditor();
    } catch (e) {
      editor = null;
    }
    if (!editor) {
      stuckChecks = 0;
      return;
    }
    try {
      var siteLang = String(editor.language() || "").toLowerCase();
      var accepted = LANGUAGE_ALIASES[wantedLang] || [];
      if (siteLang && accepted.length && accepted.indexOf(siteLang) < 0) {
        // Don't overwrite the draft of another language; wait for the user to switch.
        if (warnedLanguage !== siteLang) {
          warnedLanguage = siteLang;
          deadlineMs = Math.max(deadlineMs, Date.now() - startedAt + 60000);
          toast("Editor is set to " + (SITE_LANGUAGE_NAMES[siteLang] || siteLang) + ", your code is " + (LANGUAGE_NAMES[wantedLang] || wantedLang) + ". Switch the language here and it will be pasted.", true);
        }
        stuckChecks = 0;
        return;
      }
      if (!editor.get) {
        // Blind editor: wait until it has been on the page for a few checks
        // (so a restored draft has landed), paste once and stop.
        stuckChecks += 1;
        if (stuckChecks >= 6) {
          editor.set(code);
          pasteCount += 1;
          finish();
          toast("Code pasted from your editor (Ctrl+Z in the editor undoes it)");
        }
        return;
      }
      var current = editor.get();
      if (same(current, code)) {
        // Sites restore their saved draft a moment after the editor mounts, so
        // only stop once the code has stayed put for a few checks.
        stuckChecks += 1;
        if (stuckChecks >= 4) {
          finish();
          if (pasteCount > 0) announce();
        }
        return;
      }
      stuckChecks = 0;
      if (pasteCount >= MAX_PASTES) {
        // Something on the page keeps changing the editor: stop instead of fighting it.
        finish();
        toast("The page keeps changing the editor. Your code is on the clipboard: paste it with Ctrl+V.", true);
        return;
      }
      // A site may restore the user's saved draft after our first paste: that draft is what Undo must bring back.
      previous = current;
      editor.set(code);
      lastEditor = editor;
      pasteCount += 1;
    } catch (e) {
      stuckChecks = 0;
    }
  }

  /**
   * Once the page has been read: take the fragment out of the address bar. The exception is a
   * bot-check page ("Just a moment..."), which loads the real page afterwards at the address it
   * was opened with, fragment included; this script then runs again there, so here it stands down.
   */
  function isBotCheckPage() {
    return typeof window._cf_chl_opt !== "undefined";
  }

  function onPageRead() {
    if (isBotCheckPage()) {
      finish();
      return;
    }
    clearFragment();
  }

  var timer = setInterval(step, 500);
  if (document.readyState === "loading" && typeof document.addEventListener === "function") {
    document.addEventListener("DOMContentLoaded", onPageRead);
  } else {
    onPageRead();
  }
  if (!stopped) step();
})();
