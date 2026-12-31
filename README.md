# TUF Striver DSA (`v2.0.0`)

Standalone Antigravity IDE & VS Code extension for **Striver's A2Z DSA Sheet**, **Striver's SDE Sheet**, **Planly**, **Pattern Mastery**, and **Suggested Practice A2Z**, modeled after Codeforces Pro (`wiroxa.cf-codeforces-solver`).

## Features

1. **TUF Striver Activity Bar (`tuf-striver-container`)**
   - **Problems Explorer (`tufExplorer`)**:
     - `Favourites ★`, `1. Striver's A2Z DSA Sheet` (20 Steps), `2. Striver's SDE Sheet` (29 Topics), `3. Planly` (354 Items), `4. Pattern Mastery` (179 Items), `5. Suggested Practice A2Z` (4,690+ LC+GfG problems), and `By Difficulty`
     - Difficulty colorization & badges (`EZ` / `MD` / `HD`), Hide Solved toggle, QuickPick Search, Topic/Pattern Tag filter, Difficulty filter, Sort, Pick One, Refresh, and Workspace Folder Organizer
   - **Glassmorphic Judge Webview (`tuf.judgeView`)**:
     - Supports LeetCode `class Solution` argument boxes (`lcRunner`), GeeksforGeeks driver harnesses (`gfgCases`), and standard stdin/stdout across **9 languages** (`cpp`, `c`, `python`, `java`, `javascript`, `rust`, `go`, `ruby`, `csharp`)
     - `AC`, `WA`, `TLE`, `RE`, `CE` verdicts, execution time in ms, summary banner, compiler diagnostics, and `.tuf-judge/*.prob` persistence

2. **Problem Workflow**
   - **Preview / Show Problem**: Statement webview with KaTeX math, links (LeetCode, GfG, Codeforces, takeUforward, Editorial, YouTube), Sample Copy buttons, and **Code Now** CTA (plus `In File Comment` / `Both` modes)
   - **Custom Templates & 9 Languages**: Configurable `tuf.general.defaultLanguage` and `tuf.general.defaultLanguageTemplateFileLocation` (`CLASS_NAME`, `PROBLEM_NAME`, `PROBLEM_URL`)
   - **Keybindings**: `Ctrl+Alt+B` (Test Solution), `Ctrl+Alt+S` (Smart Submit with `browser-helper` auto-paste), `Ctrl+Alt+D` (Focus Judge)
   - **Context Menus**: Explorer & Editor (`TUF Striver` submenu)

3. **Practice Tracking**
   - LeetCode (`sky_13` default) & GeeksforGeeks handle sync, `LEETCODE_SESSION` sign-in/out, sheet progress status bar, timed **Practice Sessions** (`N` problems in `M` minutes), and status-bar **Problem Timer** with idle auto-pause

## Install on Any Device

- **[Download `tuf-striver-dsa-2.0.0.vsix`](https://github.com/SharmaG88/tuf-striver-dsa/raw/main/tuf-striver-dsa-2.0.0.vsix)**

```bash
antigravity-ide --install-extension tuf-striver-dsa-2.0.0.vsix --force
code --install-extension tuf-striver-dsa-2.0.0.vsix --force
```

Or clone and run `.\install.ps1` (Windows) / `./install.sh` (macOS/Linux).

## Build & Test from Source

```bash
npm install
npm run typecheck
npm run build
npm test
npm run package
```

## License

MIT License — Copyright (c) 2026 SharmaG88. Not affiliated with takeUforward.
