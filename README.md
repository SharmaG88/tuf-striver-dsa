# TUF Striver DSA

Custom Antigravity IDE & VS Code extension for solving **takeUforward (Striver's A2Z DSA Course, Striver's SDE Sheet & Planly Study Plans)** problems locally.

## Features

- **Structured Curriculum Explorer:**
  - `1. Striver's A2Z DSA Sheet` (all 20 Prep Hub steps, 511 items: 453 practice problems, 42 theory lessons, 16 contests, with subtopic hierarchy, topic/pattern tags, duration, LeetCode links, TUF Prep Hub links, Editorial Blog links, and Striver YouTube links)
  - `2. Striver's SDE Sheet` (all 29 numbered topics, 174 problems)
  - `3. Planly: Mark` (8-day Planly study schedule, 354 items, `2026-12-19` to `2026-12-26`, listed in exact daily Planly sequence without Easy/Medium/Hard grouping)
  - A2Z & SDE Sheet are organized into **Easy**, **Medium**, and **Hard** inside every step/subtopic/topic.
- **Standalone Local C++ Workflow:**
  - Automatically creates structured solution files under `<workspace>/<tufStriver.workspaceStorageFolder>/<A2Z|SDE Sheet>/<Step-or-Topic>/[<Subtopic>/]<Easy|Medium|Hard>/<id>/<id>.cpp`, and `<workspace>/<tufStriver.workspaceStorageFolder>/Planly Mark/<Day>/<NN>. <id>/<id>.cpp` for Planly Mark.
  - Uses full standalone C++ templates (`#include <bits/stdc++.h>`, `using namespace std;`, `class Solution { ... };`, `int main()` with fast I/O).
  - Supports **Run Samples** locally with automatic Windows MSYS2/MinGW `g++` detection (plus C, Java, Python, and JavaScript).
- **1-Click LeetCode Match, Tags & Direct Submit:**
  - Automatically matches TUF A2Z (`293` LC links, `453` tagged items), SDE Sheet (`121` LC links, `135` tagged items), and Planly Mark (`245` LC links, `336` tagged items) against LeetCode IDs and official LeetCode topic tags.
  - Filter by any topic/pattern tag (`TUF: Filter by Topic Tag`), search by LeetCode `#ID`, slug, or tag, and link/change any LeetCode match on the fly (`TUF: Find / Link LeetCode Match`).
  - **Submit to LeetCode** directly from the editor title bar or Problem Panel (extracts `class Solution { ... };`, signs in via `LEETCODE_SESSION`, shows testcase verdict + runtime/memory, and auto-marks solved on `Accepted`), or use **Copy & Open in Browser** anytime.
- **Progress Tracking & Filtering:**
  - Track `unsolved`, `attempted`, and `solved` statuses, search by keyword, and filter by difficulty or completion state.

## Install on Any Device

### Option 1: Direct 1-Click Download (`.vsix`)
- **[Download `tuf-striver-dsa-1.4.1.vsix`](https://github.com/SharmaG88/tuf-striver-dsa/raw/main/tuf-striver-dsa-1.4.1.vsix)**
- Install via Extensions -> **`...`** -> **Install from VSIX...**, or via CLI:

```bash
antigravity-ide --install-extension tuf-striver-dsa-1.4.1.vsix --force
# or for VS Code:
code --install-extension tuf-striver-dsa-1.4.1.vsix --force
```

**Windows PowerShell One-Liner (Downloads & Installs Automatically):**
```powershell
Invoke-WebRequest "https://github.com/SharmaG88/tuf-striver-dsa/raw/main/tuf-striver-dsa-1.4.1.vsix" -OutFile "$env:TEMP\tuf-striver-dsa-1.4.1.vsix"; antigravity-ide --install-extension "$env:TEMP\tuf-striver-dsa-1.4.1.vsix" --force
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
