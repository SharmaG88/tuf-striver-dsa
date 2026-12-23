"use strict";
/**
 * Per-problem timer and timed practice sessions, shown in the status bar.
 *
 *  - Timer: starts when a problem becomes active, stops when another one does,
 *    and pauses by itself after a few minutes without editor activity. Time is
 *    added from wall-clock deltas so a throttled interval doesn't lose seconds.
 *  - Session: "N problems in M minutes". The status bar shows solved/target, a
 *    progress bar and the time left, coloured by pace: green when on pace,
 *    orange when about one problem behind, red when two or more behind or out
 *    of time.
 *
 * The same file is used by all three practice extensions; everything that
 * differs (setting section, command prefix, label) comes in through `options`.
 */
const vscode = require("vscode");

const MAX_TICK_GAP_MS = 5000; // a longer gap means the machine slept; don't count it
const PERSIST_EVERY_MS = 15000;
const HISTORY_LIMIT = 50;

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${String(sec).padStart(2, "0")}s`;
  return `${sec}s`;
}

function progressBar(solved, target, width = 10) {
  const safeTarget = Math.max(1, target);
  const cells = Math.min(width, Math.max(1, safeTarget));
  const filled = Math.max(0, Math.min(cells, Math.floor((solved / safeTarget) * cells + 1e-9)));
  return "▰".repeat(filled) + "▱".repeat(cells - filled);
}

/**
 * Where a session stands. `deficit` is how many problems behind an even pace
 * the user is: being inside the current problem's time slot is still "on pace".
 */
function computePace({ target, solved, elapsedSec, durationSec }) {
  const safeTarget = Math.max(1, target);
  const safeDuration = Math.max(1, durationSec);
  const done = solved >= safeTarget;
  const timeUp = elapsedSec >= safeDuration;
  const expected = safeTarget * Math.min(1, Math.max(0, elapsedSec) / safeDuration);
  const deficit = expected - solved;
  const remainingSec = Math.max(0, safeDuration - elapsedSec);
  const remainingProblems = Math.max(0, safeTarget - solved);
  const neededSecPerProblem = remainingProblems > 0 ? remainingSec / remainingProblems : 0;
  let level;
  if (done) level = "green";
  else if (timeUp) level = "red";
  else if (deficit < 1) level = "green";
  else if (deficit < 2) level = "orange";
  else level = "red";
  return { level, done, timeUp, expected, deficit, remainingSec, remainingProblems, neededSecPerProblem };
}

class PracticeTracker {
  /**
   * @param {vscode.ExtensionContext} context
   * @param {{configSection: string, commandPrefix: string, label: string, timer?: boolean, now?: () => number, priority?: number, autoTick?: boolean}} options
   */
  constructor(context, options) {
    this.context = context;
    this.configSection = options.configSection;
    this.commandPrefix = options.commandPrefix;
    this.label = options.label;
    this.countHint = options.countHint || "Problems you mark solved or pass count towards it.";
    this.timerFeature = options.timer !== false;
    this.now = options.now || (() => Date.now());
    this.keys = {
      times: `${options.commandPrefix}.practice.times`,
      session: `${options.commandPrefix}.practice.session`,
      history: `${options.commandPrefix}.practice.sessionHistory`
    };
    this.times = { ...(context.globalState.get(this.keys.times) || {}) };
    this.session = context.globalState.get(this.keys.session) || null;
    this.active = null;
    this.paused = false;
    this.autoPaused = false;
    this.lastTickAt = this.now();
    this.lastActivityAt = this.now();
    this.lastPersistAt = this.now();
    this.dirty = false;
    this.changedIds = new Set(); // problems whose time changed in this window since the last save
    this.previousActive = null; // problem that just stopped being timed; reported once in the next snapshot
    this.listeners = new Set();
    this.disposables = [];

    const priority = options.priority ?? 40;
    this.sessionItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, priority + 1);
    this.sessionItem.command = `${this.commandPrefix}.sessionMenu`;
    this.timerItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, priority);
    this.timerItem.command = `${this.commandPrefix}.timerMenu`;
    this.disposables.push(this.sessionItem, this.timerItem);

    const activity = () => this.noteActivity();
    this.disposables.push(
      vscode.workspace.onDidChangeTextDocument(activity),
      vscode.window.onDidChangeTextEditorSelection(activity),
      vscode.window.onDidChangeActiveTextEditor(activity),
      vscode.window.onDidChangeWindowState((state) => {
        if (state && state.focused) activity();
      }),
      vscode.commands.registerCommand(`${this.commandPrefix}.startSession`, () => this.promptStartSession()),
      vscode.commands.registerCommand(`${this.commandPrefix}.endSession`, () => this.endSession("ended")),
      vscode.commands.registerCommand(`${this.commandPrefix}.sessionMenu`, () => this.showSessionMenu())
    );
    if (this.timerFeature) {
      // An extension with its own problem timer (timer: false) only gets the session commands.
      this.disposables.push(
        vscode.commands.registerCommand(`${this.commandPrefix}.timerMenu`, () => this.showTimerMenu()),
        vscode.commands.registerCommand(`${this.commandPrefix}.toggleTimer`, () => this.togglePause()),
        vscode.commands.registerCommand(`${this.commandPrefix}.resetTimer`, () => this.resetActiveTimer())
      );
    }
    if (options.autoTick !== false) {
      const handle = setInterval(() => this.tick(), 1000);
      this.disposables.push({ dispose: () => clearInterval(handle) });
    }
    context.subscriptions.push(this);
    this.render();
  }

  config(key, fallback) {
    return vscode.workspace.getConfiguration(this.configSection).get(key, fallback);
  }

  get timerEnabled() {
    return this.timerFeature && this.config("timer.enabled", true) !== false;
  }

  // ---- timer -------------------------------------------------------------

  /** Call when a problem is opened or its file gets focus. Pass null when no problem is active. */
  setActiveProblem(problem) {
    this.tick();
    const next = problem && problem.id ? { id: String(problem.id), title: String(problem.title || problem.id) } : null;
    if ((this.active && this.active.id) === (next && next.id)) {
      if (next) this.active.title = next.title;
      return;
    }
    if (this.active) this.previousActive = this.active.id;
    this.active = next;
    this.paused = false;
    this.autoPaused = false;
    this.lastActivityAt = this.now();
    if (next) {
      const entry = this.times[next.id] || { seconds: 0 };
      entry.title = next.title;
      this.times[next.id] = entry;
      this.touch(next.id);
    }
    this.render();
    this.emit();
  }

  /** Marks a problem's time entry as changed here, so the next save writes it. */
  touch(problemId) {
    this.changedIds.add(String(problemId));
    this.dirty = true;
  }

  getSeconds(problemId) {
    const entry = this.times[String(problemId)];
    return entry ? Math.floor(entry.seconds || 0) : 0;
  }

  isRunning() {
    return Boolean(this.active) && this.timerEnabled && !this.paused && !this.autoPaused;
  }

  noteActivity() {
    this.lastActivityAt = this.now();
    if (this.autoPaused) {
      this.autoPaused = false;
      this.lastTickAt = this.now();
      this.render();
      this.emit();
    }
  }

  togglePause() {
    if (!this.active) return;
    this.tick();
    if (this.autoPaused) {
      this.autoPaused = false;
      this.paused = false;
    } else {
      this.paused = !this.paused;
    }
    this.lastActivityAt = this.now();
    this.lastTickAt = this.now();
    this.render();
    this.emit();
  }

  resetActiveTimer() {
    if (!this.active) return;
    const entry = this.times[this.active.id] || { seconds: 0, title: this.active.title };
    entry.seconds = 0;
    delete entry.solvedSeconds;
    this.times[this.active.id] = entry;
    this.touch(this.active.id);
    this.lastTickAt = this.now();
    this.persist();
    this.render();
    this.emit();
  }

  /** Advances the clock. Runs every second; safe to call any time. */
  tick() {
    const now = this.now();
    const delta = now - this.lastTickAt;
    this.lastTickAt = now;
    this.adoptStoredSession();
    if (this.active && this.timerEnabled && !this.paused && !this.autoPaused && delta > 0) {
      const idleMs = Math.max(1, Number(this.config("timer.idleMinutes", 5)) || 5) * 60000;
      if (now - this.lastActivityAt > idleMs) {
        this.autoPaused = true;
      } else {
        const entry = this.times[this.active.id] || { seconds: 0, title: this.active.title };
        entry.seconds = (entry.seconds || 0) + Math.min(delta, MAX_TICK_GAP_MS) / 1000;
        this.times[this.active.id] = entry;
        this.touch(this.active.id);
      }
    }
    this.checkSessionEvents(now);
    if (this.dirty && now - this.lastPersistAt >= PERSIST_EVERY_MS) {
      this.persist();
    }
    this.render();
    this.emit();
  }

  // ---- solved hooks ------------------------------------------------------

  /** Call when a problem becomes solved (marked by the user or by a passing run/submit). */
  markSolved(problemId, title) {
    const id = String(problemId);
    this.tick();
    const entry = this.times[id] || { seconds: 0 };
    if (title) entry.title = String(title);
    if (entry.solvedSeconds === undefined) {
      entry.solvedSeconds = Math.floor(entry.seconds || 0);
      entry.solvedAt = this.now();
    }
    this.times[id] = entry;
    let sessionChanged = false;
    if (this.session && !this.session.solved.some((s) => s.id === id)) {
      this.session.solved.push({ id, title: entry.title || id, at: this.now(), seconds: Math.floor(entry.seconds || 0) });
      sessionChanged = true;
    }
    this.touch(id);
    this.persist(sessionChanged);
    this.checkSessionEvents(this.now());
    this.render();
    this.emit();
  }

  /** Call when a problem stops being solved; it no longer counts for the running session. */
  markUnsolved(problemId) {
    const id = String(problemId);
    const entry = this.times[id];
    if (entry) {
      delete entry.solvedSeconds;
      delete entry.solvedAt;
    }
    if (this.session) {
      this.session.solved = this.session.solved.filter((s) => s.id !== id);
      if (this.session.solved.length < this.session.target) this.session.targetNotified = false;
    }
    this.touch(id);
    this.persist(Boolean(this.session));
    this.render();
    this.emit();
  }

  // ---- sessions ----------------------------------------------------------

  getSession() {
    return this.session;
  }

  sessionPace(now = this.now()) {
    if (!this.session) return null;
    return computePace({
      target: this.session.target,
      solved: this.session.solved.length,
      elapsedSec: (now - this.session.startedAt) / 1000,
      durationSec: this.session.durationSec
    });
  }

  startSession(minutes, target) {
    const durationSec = Math.max(60, Math.round(Number(minutes) * 60));
    this.session = {
      id: `s${this.now()}`,
      startedAt: this.now(),
      durationSec,
      target: Math.max(1, Math.round(Number(target))),
      solved: [],
      timeUpNotified: false,
      targetNotified: false
    };
    this.persist(true);
    this.render();
    this.emit();
    return this.session;
  }

  async promptStartSession() {
    if (this.session) {
      const choice = await vscode.window.showWarningMessage(
        `${this.label}: a practice session is already running. End it and start a new one?`,
        { modal: true },
        "End and start new"
      );
      if (choice !== "End and start new") return;
      await this.endSession("replaced", true);
    }
    const positive = (text) => (/^\d+$/.test(String(text).trim()) && Number(text) > 0 ? undefined : "Enter a whole number greater than 0");
    const minutes = await vscode.window.showInputBox({
      title: `${this.label}: start practice session (1/2)`,
      prompt: "How long is the session, in minutes?",
      value: String(this.config("session.defaultMinutes", 60)),
      validateInput: positive
    });
    if (minutes === undefined) return;
    const target = await vscode.window.showInputBox({
      title: `${this.label}: start practice session (2/2)`,
      prompt: "How many problems do you want to solve in that time?",
      value: String(this.config("session.defaultTarget", 10)),
      validateInput: positive
    });
    if (target === undefined) return;
    const session = this.startSession(Number(minutes), Number(target));
    const each = formatDuration(session.durationSec / session.target);
    vscode.window.showInformationMessage(
      `${this.label}: session started - ${session.target} problem(s) in ${Number(minutes)} min (about ${each} each). ${this.countHint}`
    );
  }

  extendSession(minutes) {
    if (!this.session) return;
    // After the time has run out the extra minutes count from now, not from the old end.
    const elapsedSec = Math.round((this.now() - this.session.startedAt) / 1000);
    this.session.durationSec = Math.max(this.session.durationSec, elapsedSec) + Math.round(minutes * 60);
    this.session.timeUpNotified = false;
    this.persist(true);
    this.render();
  }

  async endSession(reason = "ended", silent = false) {
    if (!this.session) {
      if (!silent) vscode.window.showInformationMessage(`${this.label}: no practice session is running.`);
      return null;
    }
    const s = this.session;
    // A session left open (overnight, say) is reported as its planned length, not as the wall-clock gap.
    const elapsedSec = Math.max(0, Math.min((this.now() - s.startedAt) / 1000, s.durationSec));
    const record = {
      id: s.id,
      startedAt: s.startedAt,
      endedAt: this.now(),
      durationSec: s.durationSec,
      elapsedSec: Math.round(elapsedSec),
      target: s.target,
      solved: s.solved,
      reason
    };
    const history = [...(this.context.globalState.get(this.keys.history) || []), record].slice(-HISTORY_LIMIT);
    this.session = null;
    this.persist(true); // before any await: a tick in between must not pick the old session up again
    await this.context.globalState.update(this.keys.history, history);
    this.render();
    this.emit();
    if (!silent) {
      const n = record.solved.length;
      const avg = n > 0 ? ` Average ${formatDuration(record.elapsedSec / n)} per solved problem.` : "";
      vscode.window.showInformationMessage(
        `${this.label}: session over - ${n}/${record.target} solved in ${formatDuration(record.elapsedSec)}.${avg}`
      );
    }
    return record;
  }

  checkSessionEvents(now) {
    const s = this.session;
    if (!s) return;
    const pace = this.sessionPace(now);
    if (pace.done && !s.targetNotified) {
      s.targetNotified = true;
      this.persist(true);
      vscode.window
        .showInformationMessage(
          `${this.label}: target hit - ${s.solved.length}/${s.target} solved with ${formatClock(pace.remainingSec)} to spare.`,
          "End session",
          "Keep going"
        )
        .then((choice) => {
          // The notification can be answered much later; only act if it is still about the running session.
          if (choice === "End session" && this.session && this.session.id === s.id) this.endSession("target-reached");
        });
    } else if (pace.timeUp && !pace.done && !s.timeUpNotified) {
      s.timeUpNotified = true;
      this.persist(true);
      vscode.window
        .showWarningMessage(
          `${this.label}: time is up - ${s.solved.length}/${s.target} solved.`,
          "Extend 15 min",
          "End session"
        )
        .then((choice) => {
          if (!this.session || this.session.id !== s.id) return;
          if (choice === "Extend 15 min") this.extendSession(15);
          else if (choice === "End session") this.endSession("time-up");
        });
    }
  }

  async showSessionMenu() {
    if (!this.session) {
      await this.promptStartSession();
      return;
    }
    const pace = this.sessionPace();
    const items = [
      { label: "$(debug-stop) End session", action: "end" },
      { label: "$(add) Extend by 15 minutes", action: "extend" },
      { label: "$(list-unordered) Show solved in this session", action: "list" },
      { label: "$(debug-restart) Start a new session", action: "new" }
    ];
    const picked = await vscode.window.showQuickPick(items, {
      placeHolder: `${this.session.solved.length}/${this.session.target} solved, ${formatClock(pace.remainingSec)} left`
    });
    if (!picked) return;
    if (picked.action === "end") await this.endSession("ended");
    else if (picked.action === "extend") this.extendSession(15);
    else if (picked.action === "new") await this.promptStartSession();
    else if (picked.action === "list") {
      const solved = this.session.solved;
      if (!solved.length) {
        vscode.window.showInformationMessage(`${this.label}: nothing solved in this session yet.`);
      } else {
        await vscode.window.showQuickPick(
          solved.map((p, i) => ({ label: `${i + 1}. ${p.title}`, description: `time on problem ${formatClock(p.seconds)}` })),
          { placeHolder: "Solved in this session" }
        );
      }
    }
  }

  async showTimerMenu() {
    if (!this.active) return;
    const running = this.isRunning();
    const picked = await vscode.window.showQuickPick(
      [
        { label: running ? "$(debug-pause) Pause timer" : "$(debug-start) Resume timer", action: "toggle" },
        { label: "$(discard) Reset this problem's timer", action: "reset" },
        { label: this.session ? "$(target) Session options" : "$(target) Start a practice session", action: "session" }
      ],
      { placeHolder: `${this.active.title} - ${formatClock(this.getSeconds(this.active.id))}` }
    );
    if (!picked) return;
    if (picked.action === "toggle") this.togglePause();
    else if (picked.action === "reset") this.resetActiveTimer();
    else await this.showSessionMenu();
  }

  // ---- rendering / plumbing ---------------------------------------------

  render() {
    // Timer
    if (this.active && this.timerEnabled) {
      const running = this.isRunning();
      const icon = running ? "$(watch)" : "$(debug-pause)";
      this.timerItem.text = `${icon} ${formatClock(this.getSeconds(this.active.id))}`;
      const state = running ? "running" : this.autoPaused ? "paused (no activity)" : "paused";
      this.timerItem.tooltip = `${this.label} timer - ${this.active.title}\n${state}. Click to pause, resume or reset.`;
      this.timerItem.show();
    } else {
      this.timerItem.hide();
    }
    // Session
    if (!this.session) {
      if (this.config("session.showStartButton", true) !== false) {
        this.sessionItem.text = "$(target) Session";
        this.sessionItem.tooltip = `${this.label}: start a timed practice session (N problems in M minutes)`;
        this.sessionItem.color = undefined;
        this.sessionItem.backgroundColor = undefined;
        this.sessionItem.show();
      } else {
        this.sessionItem.hide();
      }
      return;
    }
    const s = this.session;
    const pace = this.sessionPace();
    const solved = s.solved.length;
    const timeText = pace.timeUp ? "time up" : `${formatClock(pace.remainingSec)} left`;
    this.sessionItem.text = `$(target) ${solved}/${s.target} ${progressBar(solved, s.target)} ${timeText}`;
    if (pace.level === "green") {
      this.sessionItem.color = new vscode.ThemeColor("charts.green");
      this.sessionItem.backgroundColor = undefined;
    } else if (pace.level === "orange") {
      this.sessionItem.color = undefined;
      this.sessionItem.backgroundColor = new vscode.ThemeColor("statusBarItem.warningBackground");
    } else {
      this.sessionItem.color = undefined;
      this.sessionItem.backgroundColor = new vscode.ThemeColor("statusBarItem.errorBackground");
    }
    const lines = [`${this.label} practice session: ${solved}/${s.target} solved`];
    if (pace.done) lines.push("Target reached.");
    else if (pace.timeUp) lines.push("Time is up.");
    else {
      const behind = pace.deficit >= 1 ? `${Math.floor(pace.deficit)} problem(s) behind an even pace` : "on pace";
      lines.push(`Pace: ${behind}.`);
      lines.push(`To finish: one problem every ${formatDuration(pace.neededSecPerProblem)} (${pace.remainingProblems} left, ${formatClock(pace.remainingSec)} remaining).`);
    }
    if (s.solved.length) {
      lines.push("", "Solved:");
      s.solved.forEach((p, i) => lines.push(`${i + 1}. ${p.title} (${formatClock(p.seconds)})`));
    }
    lines.push("", "Click for session options.");
    this.sessionItem.tooltip = lines.join("\n");
    this.sessionItem.show();
  }

  /** Subscribe to once-a-second updates, e.g. to show the timer in a webview. */
  onDidTick(listener) {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  }

  snapshot() {
    const previousId = this.previousActive && (!this.active || this.previousActive !== this.active.id) ? this.previousActive : null;
    return {
      // set once after the timed problem changed, so its panel can show the clock as stopped
      previousId,
      previousSeconds: previousId ? this.getSeconds(previousId) : 0,
      activeId: this.active ? this.active.id : null,
      seconds: this.active ? this.getSeconds(this.active.id) : 0,
      running: this.isRunning(),
      timerEnabled: this.timerEnabled,
      session: this.session
        ? { solved: this.session.solved.length, target: this.session.target, pace: this.sessionPace() }
        : null
    };
  }

  emit() {
    if (!this.listeners.size) return;
    const snap = this.snapshot();
    this.previousActive = null;
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {
        // a closed webview must not stop the clock
      }
    }
  }

  /**
   * The session is shared by every window of the editor. Each change is saved
   * at once, so what is stored is the truth: pick up a session another window
   * started, changed or ended.
   */
  adoptStoredSession() {
    const stored = this.context.globalState.get(this.keys.session) || null;
    if (stored === this.session) return;
    if (JSON.stringify(stored) !== JSON.stringify(this.session)) this.session = stored;
  }

  /**
   * Saves the times this window changed on top of what is stored (another
   * window may have timed other problems meanwhile), and the session only
   * when this window just changed it.
   */
  persist(sessionToo = false) {
    this.lastPersistAt = this.now();
    this.dirty = false;
    const merged = { ...(this.context.globalState.get(this.keys.times) || {}) };
    for (const id of this.changedIds) {
      if (this.times[id]) merged[id] = this.times[id];
      else delete merged[id];
    }
    this.changedIds.clear();
    this.times = merged;
    void this.context.globalState.update(this.keys.times, merged);
    if (sessionToo) {
      void this.context.globalState.update(this.keys.session, this.session);
    }
  }

  dispose() {
    this.tick();
    this.persist(false);
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        // ignore
      }
    }
    this.disposables = [];
    this.listeners.clear();
  }
}

function createPracticeTracker(context, options) {
  return new PracticeTracker(context, options);
}

module.exports = { PracticeTracker, createPracticeTracker, computePace, formatClock, formatDuration, progressBar };
