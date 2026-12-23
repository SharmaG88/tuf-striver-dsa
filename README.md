# TUF Striver DSA

Custom Antigravity IDE & VS Code extension for solving **takeUforward (Striver's A2Z DSA Course, Striver's SDE Sheet & Planly Study Plans)** problems locally.

## Features

- **Structured Curriculum Explorer:**
  - `1. Striver's A2Z DSA Sheet` (all 20 Prep Hub steps, 511 items in exact subtopic sequence without Easy/Medium/Hard grouping, with LeetCode, GeeksforGeeks & Codeforces links, topic/pattern tags, duration, TUF Prep Hub links, Editorial Blog links, and Striver YouTube links)
  - `2. Striver's SDE Sheet` (all 29 numbered topics, 174 problems grouped into **Easy**, **Medium**, and **Hard**)
  - `3. Planly` (354 sequential items in exact order without day or difficulty grouping)
  - `4. Pattern Mastery` (179 sequential items in exact order showing topic and pattern names without day or difficulty grouping)
- **Standalone Local C++ Workflow:**
  - Automatically creates structured solution files under `<workspace>/<tufStriver.workspaceStorageFolder>/A2Z/<Step>/<Subtopic>/<NN>. <id>/<id>.cpp`, `<workspace>/<tufStriver.workspaceStorageFolder>/SDE Sheet/<Topic>/<Easy|Medium|Hard>/<id>/<id>.cpp`, `<workspace>/<tufStriver.workspaceStorageFolder>/Planly/<NNN>. <id>/<id>.cpp`, and `<workspace>/<tufStriver.workspaceStorageFolder>/Pattern Mastery/<NNN>. <id>/<id>.cpp`.
  - Uses full standalone C++ templates (`#include <bits/stdc++.h>`, `using namespace std;`, `class Solution { ... };`, `int main()` with fast I/O).
  - Supports **Run Samples** locally with automatic Windows MSYS2/MinGW `g++` detection (plus C, Java, Python, and JavaScript).
  - LeetCode problems run in LeetCode's own format in C++: the examples fill one box per argument (`nums`, `target`), and your `Solution` method is called and checked without a `main()`. Design problems and problems whose arguments LeetCode prepares itself still need a `main()`; the panel says so.
- **1-Click LeetCode, GeeksforGeeks & Codeforces Match, Tags & Submit:**
  - Cross-matched across LeetCode (`293` A2Z / `121` SDE / `245` Mark), GeeksforGeeks (`150` A2Z / `72` SDE / `112` Mark), and Codeforces problems with topic & pattern tags.
  - Filter by any topic/pattern tag (`TUF: Filter by Topic Tag`), search by LeetCode `#ID`, GfG/LC slug, Codeforces ID, or tag, and link/change matches live across LeetCode, GeeksforGeeks, or Codeforces (`TUF: Find / Link LeetCode, GfG or Codeforces Match`).
  - **Submit to LeetCode**, **Submit to GeeksforGeeks**, and **Submit to Codeforces** directly from the Problem Panel (with automatic `LEETCODE_SESSION` direct submission + verdict card on LeetCode, clean `class Solution` extraction on GeeksforGeeks, and standalone solution copy + contest submit page on Codeforces).
- **Progress Tracking & Filtering:**
  - Track `unsolved`, `attempted`, and `solved` statuses, search by keyword, and filter by difficulty or completion state.

## Install on Any Device

### Option 1: Direct 1-Click Download (`.vsix`)
- **[Download `tuf-striver-dsa-1.6.1.vsix`](https://github.com/SharmaG88/tuf-striver-dsa/raw/main/tuf-striver-dsa-1.6.1.vsix)**
- Install via Extensions -> **`...`** -> **Install from VSIX...**, or via CLI:

```bash
antigravity-ide --install-extension tuf-striver-dsa-1.6.1.vsix --force
# or for VS Code:
code --install-extension tuf-striver-dsa-1.6.1.vsix --force
```

**Windows PowerShell One-Liner (Downloads & Installs Automatically):**
```powershell
Invoke-WebRequest "https://github.com/SharmaG88/tuf-striver-dsa/raw/main/tuf-striver-dsa-1.6.1.vsix" -OutFile "$env:TEMP\tuf-striver-dsa-1.6.1.vsix"; antigravity-ide --install-extension "$env:TEMP\tuf-striver-dsa-1.6.1.vsix" --force
```

### Option 2: Install Script via Git (Antigravity IDE & VS Code)

**Windows (PowerShell):**
```powershell
git clone https://github.com/SharmaG88/tuf-striver-dsa.git
cd tuf-striver-dsa
.\install.ps1
```

**macOS / Linux:**
```bash
git clone https://github.com/SharmaG88/tuf-striver-dsa.git
cd tuf-striver-dsa
chmod +x install.sh
./install.sh
```

## Build VSIX from Source (Windows)

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-vsix.ps1
```

## License

MIT License — Copyright (c) 2026 SharmaG88. Not affiliated with takeUforward.
