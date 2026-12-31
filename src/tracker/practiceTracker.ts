import * as vscode from "vscode";

const MAX_TICK_GAP_MS = 5000;
const PERSIST_EVERY_MS = 15000;
const HISTORY_LIMIT = 50;

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${String(sec).padStart(2, "0")}s`;
  return `${sec}s`;
}

export function progressBar(solved: number, target: number, width = 10): string {
  const safeTarget = Math.max(1, target);
  const cells = Math.min(width, Math.max(1, safeTarget));
  const filled = Math.max(0, Math.min(cells, Math.floor((solved / safeTarget) * cells + 1e-9)));
  return "▰".repeat(filled) + "▱".repeat(cells - filled);
}

export interface PaceInfo {
  level: "green" | "orange" | "red";
  done: boolean;
  timeUp: boolean;
  expected: number;
  deficit: number;
  remainingSec: number;
  remainingProblems: number;
  neededSecPerProblem: number;
}

export function computePace(params: {
  target: number;
  solved: number;
  elapsedSec: number;
  durationSec: number;
}): PaceInfo {
  const safeTarget = Math.max(1, params.target);
  const safeDuration = Math.max(1, params.durationSec);
  const done = params.solved >= safeTarget;
  const timeUp = params.elapsedSec >= safeDuration;
  const expected = safeTarget * Math.min(1, Math.max(0, params.elapsedSec) / safeDuration);
  const deficit = expected - params.solved;
  const remainingSec = Math.max(0, safeDuration - params.elapsedSec);
  const remainingProblems = Math.max(0, safeTarget - params.solved);
  const neededSecPerProblem = remainingProblems > 0 ? remainingSec / remainingProblems : 0;

  let level: "green" | "orange" | "red";
  if (done) level = "green";
  else if (timeUp) level = "red";
  else if (deficit < 1) level = "green";
  else if (deficit < 2) level = "orange";
  else level = "red";

  return {
    level,
    done,
    timeUp,
    expected,
    deficit,
    remainingSec,
    remainingProblems,
    neededSecPerProblem,
  };
}

export interface ProblemTimeEntry {
  seconds: number;
  title?: string;
  solvedSeconds?: number;
  solvedAt?: number;
}

export interface PracticeSession {
  id: string;
  startedAt: number;
  durationSec: number;
  target: number;
  solved: Array<{ id: string; title: string; at: number; seconds: number }>;
  timeUpNotified: boolean;
  targetNotified: boolean;
}

export class PracticeTracker implements vscode.Disposable {
  private readonly context: vscode.ExtensionContext;
  private readonly configSection: string;
  private readonly commandPrefix: string;
  private readonly label: string;
  private readonly shortPrefix: string;
  private readonly startButtonText: string;
  private readonly now: () => number;
  private readonly keys: { times: string; session: string; history: string };

  private times: Record<string, ProblemTimeEntry>;
  private session: PracticeSession | null;
  private active: { id: string; title: string } | null = null;
  private paused = false;
  private autoPaused = false;
  private lastTickAt: number;
  private lastActivityAt: number;
  private lastPersistAt: number;
  private dirty = false;
  private changedIds = new Set<string>();
  private disposables: vscode.Disposable[] = [];

  private readonly sessionItem: vscode.StatusBarItem;
  private readonly timerItem: vscode.StatusBarItem;

  constructor(
    context: vscode.ExtensionContext,
    options: {
      configSection: string;
      commandPrefix: string;
      label: string;
      shortPrefix?: string;
      startButtonText?: string;
      now?: () => number;
      autoTick?: boolean;
      priority?: number;
    }
  ) {
    this.context = context;
    this.configSection = options.configSection;
    this.commandPrefix = options.commandPrefix;
    this.label = options.label;
    this.shortPrefix = options.shortPrefix ?? "TUF ";
    this.startButtonText = options.startButtonText ?? "$(target) TUF Session";
    this.now = options.now ?? (() => Date.now());

    this.keys = {
      times: `${options.commandPrefix}.practice.times`,
      session: `${options.commandPrefix}.practice.session`,
      history: `${options.commandPrefix}.practice.sessionHistory`,
    };

    this.times = { ...(context.globalState.get<Record<string, ProblemTimeEntry>>(this.keys.times) ?? {}) };
    this.session = context.globalState.get<PracticeSession | null>(this.keys.session) ?? null;
    this.lastTickAt = this.now();
    this.lastActivityAt = this.now();
    this.lastPersistAt = this.now();

    const priority = options.priority ?? 46;
    this.sessionItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, priority + 1);
    this.sessionItem.command = `${this.commandPrefix}.sessionMenu`;
    this.timerItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, priority);
    this.timerItem.command = `${this.commandPrefix}.timerMenu`;
    this.disposables.push(this.sessionItem, this.timerItem);

    const onActivity = () => this.noteActivity();
    this.disposables.push(
      vscode.workspace.onDidChangeTextDocument(onActivity),
      vscode.window.onDidChangeTextEditorSelection(onActivity),
      vscode.window.onDidChangeActiveTextEditor(onActivity),
      vscode.window.onDidChangeWindowState((s) => {
        if (s?.focused) onActivity();
      }),
      vscode.commands.registerCommand(`${this.commandPrefix}.startSession`, () => this.promptStartSession()),
      vscode.commands.registerCommand(`${this.commandPrefix}.endSession`, () => this.endSession("ended")),
      vscode.commands.registerCommand(`${this.commandPrefix}.sessionMenu`, () => this.showSessionMenu()),
      vscode.commands.registerCommand(`${this.commandPrefix}.timerMenu`, () => this.showTimerMenu()),
      vscode.commands.registerCommand(`${this.commandPrefix}.toggleTimer`, () => this.togglePause()),
      vscode.commands.registerCommand(`${this.commandPrefix}.resetTimer`, () => this.resetActiveTimer())
    );

    if (options.autoTick !== false) {
      const interval = setInterval(() => this.tick(), 1000);
      this.disposables.push({ dispose: () => clearInterval(interval) });
    }

    context.subscriptions.push(this);
    this.render();
  }

  private config<T>(key: string, fallback: T): T {
    return vscode.workspace.getConfiguration(this.configSection).get<T>(key, fallback);
  }

  get timerEnabled(): boolean {
    return this.config<boolean>("timer.enabled", true) !== false;
  }

  setActiveProblem(problem: { id: string; title?: string } | null): void {
    this.tick();
    const next = problem?.id ? { id: String(problem.id), title: String(problem.title || problem.id) } : null;
    if (this.active?.id === next?.id) {
      if (next && this.active) this.active.title = next.title;
      return;
    }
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
  }

  private touch(id: string): void {
    this.changedIds.add(id);
    this.dirty = true;
  }

  getSeconds(problemId: string): number {
    const entry = this.times[String(problemId)];
    return entry ? Math.floor(entry.seconds || 0) : 0;
  }

  isRunning(): boolean {
    return Boolean(this.active) && this.timerEnabled && !this.paused && !this.autoPaused;
  }

  isAutoPaused(): boolean {
    return this.autoPaused;
  }

  noteActivity(): void {
    this.lastActivityAt = this.now();
    if (this.autoPaused) {
      this.autoPaused = false;
      this.lastTickAt = this.now();
      this.render();
    }
  }

  togglePause(): void {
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
  }

  resetActiveTimer(): void {
    if (!this.active) return;
    const entry = this.times[this.active.id] || { seconds: 0, title: this.active.title };
    entry.seconds = 0;
    delete entry.solvedSeconds;
    this.times[this.active.id] = entry;
    this.touch(this.active.id);
    this.lastTickAt = this.now();
    this.persist();
    this.render();
  }

  tick(): void {
    const now = this.now();
    const delta = now - this.lastTickAt;
    this.lastTickAt = now;

    if (this.active && this.timerEnabled && !this.paused && !this.autoPaused && delta > 0) {
      const idleMs = Math.max(1, Number(this.config<number>("timer.idleMinutes", 5)) || 5) * 60000;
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
  }

  markSolved(problemId: string, title?: string): void {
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
      this.session.solved.push({
        id,
        title: entry.title || id,
        at: this.now(),
        seconds: Math.floor(entry.seconds || 0),
      });
      sessionChanged = true;
    }

    this.touch(id);
    this.persist(sessionChanged);
    this.checkSessionEvents(this.now());
    this.render();
  }

  markUnsolved(problemId: string): void {
    const id = String(problemId);
    const entry = this.times[id];
    if (entry) {
      delete entry.solvedSeconds;
      delete entry.solvedAt;
    }
    if (this.session) {
      this.session.solved = this.session.solved.filter((s) => s.id !== id);
      if (this.session.solved.length < this.session.target) {
        this.session.targetNotified = false;
      }
    }
    this.touch(id);
    this.persist(Boolean(this.session));
    this.render();
  }

  getSession(): PracticeSession | null {
    return this.session;
  }

  sessionPace(now = this.now()): PaceInfo | null {
    if (!this.session) return null;
    return computePace({
      target: this.session.target,
      solved: this.session.solved.length,
      elapsedSec: (now - this.session.startedAt) / 1000,
      durationSec: this.session.durationSec,
    });
  }

  startSession(minutes: number, target: number): PracticeSession {
    const durationSec = Math.max(60, Math.round(Number(minutes) * 60));
    this.session = {
      id: `s${this.now()}`,
      startedAt: this.now(),
      durationSec,
      target: Math.max(1, Math.round(Number(target))),
      solved: [],
      timeUpNotified: false,
      targetNotified: false,
    };
    this.persist(true);
    this.render();
    return this.session;
  }

  async promptStartSession(): Promise<void> {
    if (this.session) {
      const choice = await vscode.window.showWarningMessage(
        `${this.label}: a practice session is already running. End it and start a new one?`,
        { modal: true },
        "End and start new"
      );
      if (choice !== "End and start new") return;
      await this.endSession("replaced", true);
    }

    const positive = (text: string) =>
      /^\d+$/.test(String(text).trim()) && Number(text) > 0
        ? undefined
        : "Enter a whole number greater than 0";

    const minutes = await vscode.window.showInputBox({
      title: `${this.label}: Start Practice Session (1/2)`,
      prompt: "How long is the session, in minutes?",
      value: String(this.config<number>("session.defaultMinutes", 60)),
      validateInput: positive,
    });
    if (minutes === undefined) return;

    const target = await vscode.window.showInputBox({
      title: `${this.label}: Start Practice Session (2/2)`,
      prompt: "How many problems do you want to solve in that time?",
      value: String(this.config<number>("session.defaultTarget", 10)),
      validateInput: positive,
    });
    if (target === undefined) return;

    const session = this.startSession(Number(minutes), Number(target));
    const each = formatDuration(session.durationSec / session.target);
    vscode.window.showInformationMessage(
      `${this.label}: session started — ${session.target} problem(s) in ${Number(minutes)} min (~${each} each).`
    );
  }

  extendSession(minutes: number): void {
    if (!this.session) return;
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
    const elapsedSec = Math.max(0, Math.min((this.now() - s.startedAt) / 1000, s.durationSec));
    const record = {
      id: s.id,
      startedAt: s.startedAt,
      endedAt: this.now(),
      durationSec: s.durationSec,
      elapsedSec: Math.round(elapsedSec),
      target: s.target,
      solved: s.solved,
      reason,
    };
    const history = [
      ...(this.context.globalState.get<any[]>(this.keys.history) ?? []),
      record,
    ].slice(-HISTORY_LIMIT);

    this.session = null;
    this.persist(true);
    await this.context.globalState.update(this.keys.history, history);
    this.render();

    if (!silent) {
      const n = record.solved.length;
      const avg = n > 0 ? ` Average ${formatDuration(record.elapsedSec / n)} per problem.` : "";
      vscode.window.showInformationMessage(
        `${this.label}: session over — ${n}/${record.target} solved in ${formatDuration(record.elapsedSec)}.${avg}`
      );
    }
    return record;
  }

  private checkSessionEvents(now: number): void {
    const s = this.session;
    if (!s) return;
    const pace = this.sessionPace(now);
    if (!pace) return;

    if (pace.done && !s.targetNotified) {
      s.targetNotified = true;
      this.persist(true);
      vscode.window
        .showInformationMessage(
          `${this.label}: target hit — ${s.solved.length}/${s.target} solved with ${formatClock(pace.remainingSec)} left!`,
          "End session",
          "Keep going"
        )
        .then((choice) => {
          if (choice === "End session" && this.session?.id === s.id) {
            void this.endSession("target-reached");
          }
        });
    } else if (pace.timeUp && !pace.done && !s.timeUpNotified) {
      s.timeUpNotified = true;
      this.persist(true);
      vscode.window
        .showWarningMessage(
          `${this.label}: time is up — ${s.solved.length}/${s.target} solved.`,
          "Extend 15 min",
          "End session"
        )
        .then((choice) => {
          if (!this.session || this.session.id !== s.id) return;
          if (choice === "Extend 15 min") this.extendSession(15);
          else if (choice === "End session") void this.endSession("time-up");
        });
    }
  }

  async showSessionMenu(): Promise<void> {
    if (!this.session) {
      await this.promptStartSession();
      return;
    }
    const pace = this.sessionPace()!;
    const items: Array<{ label: string; action: string }> = [];
    if (this.active && !this.session.solved.some((s) => s.id === this.active!.id)) {
      items.push({ label: `$(check) Mark "${this.active.title}" solved`, action: "markActive" });
    }
    items.push(
      { label: "$(debug-stop) End session", action: "end" },
      { label: "$(add) Extend by 15 minutes", action: "extend" },
      { label: "$(list-unordered) Show solved in this session", action: "list" },
      { label: "$(debug-restart) Start a new session", action: "new" }
    );

    const picked = await vscode.window.showQuickPick(items, {
      placeHolder: `${this.session.solved.length}/${this.session.target} solved, ${formatClock(pace.remainingSec)} left`,
    });
    if (!picked) return;

    if (picked.action === "markActive" && this.active) {
      this.markSolved(this.active.id, this.active.title);
    } else if (picked.action === "end") {
      await this.endSession("ended");
    } else if (picked.action === "extend") {
      this.extendSession(15);
    } else if (picked.action === "new") {
      await this.promptStartSession();
    } else if (picked.action === "list") {
      if (!this.session.solved.length) {
        vscode.window.showInformationMessage(`${this.label}: nothing solved in this session yet.`);
      } else {
        await vscode.window.showQuickPick(
          this.session.solved.map((p, i) => ({
            label: `${i + 1}. ${p.title}`,
            description: `time on problem ${formatClock(p.seconds)}`,
          })),
          { placeHolder: "Solved in this session" }
        );
      }
    }
  }

  async showTimerMenu(): Promise<void> {
    if (!this.active) return;
    const running = this.isRunning();
    const picked = await vscode.window.showQuickPick(
      [
        { label: running ? "$(debug-pause) Pause timer" : "$(debug-start) Resume timer", action: "toggle" },
        { label: "$(discard) Reset this problem's timer", action: "reset" },
        { label: this.session ? "$(target) Session options" : "$(target) Start a practice session", action: "session" },
      ],
      { placeHolder: `${this.active.title} — ${formatClock(this.getSeconds(this.active.id))}` }
    );
    if (!picked) return;
    if (picked.action === "toggle") this.togglePause();
    else if (picked.action === "reset") this.resetActiveTimer();
    else await this.showSessionMenu();
  }

  render(): void {
    if (this.active && this.timerEnabled) {
      const running = this.isRunning();
      const icon = running ? "$(watch)" : "$(debug-pause)";
      this.timerItem.text = `${icon} ${this.shortPrefix}${formatClock(this.getSeconds(this.active.id))}`;
      const state = running ? "running" : this.autoPaused ? "paused (idle)" : "paused";
      this.timerItem.tooltip = `${this.label} timer — ${this.active.title}\nState: ${state}. Click for options.`;
      this.timerItem.show();
    } else {
      this.timerItem.hide();
    }

    if (!this.session) {
      if (this.config<boolean>("session.showStartButton", true) !== false) {
        this.sessionItem.text = this.startButtonText;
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
    const pace = this.sessionPace()!;
    const solved = s.solved.length;
    const timeText = pace.timeUp ? "time up" : `${formatClock(pace.remainingSec)} left`;
    this.sessionItem.text = `$(target) ${this.shortPrefix}${solved}/${s.target} ${progressBar(solved, s.target)} ${timeText}`;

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

    this.sessionItem.tooltip = `${this.label} session: ${solved}/${s.target} solved (${timeText})`;
    this.sessionItem.show();
  }

  private persist(sessionToo = false): void {
    this.lastPersistAt = this.now();
    this.dirty = false;
    const merged = { ...(this.context.globalState.get<Record<string, ProblemTimeEntry>>(this.keys.times) ?? {}) };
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

  dispose(): void {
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
  }
}
