# Tests

```
npm test                          # everything
node test/run-all.js runner sim   # only files whose path contains "runner" or "sim"
node test/tuf/runner.test.js      # one file, with every test listed
```

Plain Node 18.17+, no dependencies, no network, no editor or browser. `HOME` and the
temp folder point at a throw-away directory. Tests that need `g++`, `gcc`,
`javac`/`java`, `python3` or `node` report SKIP when the tool is missing.

A test written with `knownBug(...)` is correct but the extension does not pass it
yet. It counts as a failure. When the bug is fixed, change it to `test(...)`.

| File | Covers |
| --- | --- |
| `shared/practiceTracker` | problem timer, sessions, pace colours (injected clock) |
| `shared/testCaseUi` | the test-case block of the panel, run under a fake DOM |
| `shared/browserHelper` | payload, URL, helper installation, messages |
| `shared/contentScript` | `browser-helper/`: manifest, and `content.js` against fake editors |
| `shared/windows.sim` | the Windows branches of the shared modules (simulated) |
| `tuf/details` | GfG API response to problem detail, examples to judge input, the detail cache |
| `tuf/templates` | new solution files, submission code, driver detection, output comparison |
| `tuf/runner` | real compile and run in C++, C, Java, Python, JavaScript; other platforms' exact comparison |
| `tuf/lcHarness` | LeetCode's argument format: signatures, values, the generated program, real runs of nine problems |
| `tuf/search` | the bundled GfG catalogue and its ranking |
| `tuf/sheets` | cross links and favourites in the store and the tree |
| `tuf/panel` | panel HTML, escaping, CSP, its script under the fake DOM |
| `tuf/extension` | the activated extension: manifest, opening, test cases, runs, open-on-site |
| `tuf/windows.sim` | compiler lookup, commands and paths on Windows (simulated) |

`run-all.js`, `shared/` and `support/` are the same files as in the GfG extension:
the command prefix and settings section are read from `package.json`. Change them in
both places. The GfG problems in `tuf/fixtures/` are made up; `leetcode.json` holds answers
of LeetCode's public API with the statement text removed (the example outputs are kept).

## What is simulated

- **VS Code**: `support/vscode.js` is a small fake of the API.
- **Webview and web pages**: `support/dom.js` is a fake DOM. Layout and real browser
  behaviour are not tested.
- **LeetCode and GfG**: `tuf/support.js` answers `https.request` from the fixtures.
- **Windows**: the `windows.sim` files replace `process.platform`, `path`, `os`, the
  file system and `spawn` (`support/win32.js`). They check what the extension would
  start and how it handles typical answers. Nothing is executed on Windows.
