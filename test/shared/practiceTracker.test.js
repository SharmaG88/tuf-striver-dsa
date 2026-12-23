"use strict";
/** Problem timer and practice sessions, driven by an injected clock. */
const assert = require("assert");
const path = require("path");
const { vscode } = require("../support/register");
const { ROOT, test, tempDir } = require("../support/harness");
const { PracticeTracker, computePace, formatClock, formatDuration, progressBar } = require(path.join(ROOT, "out/practice/practiceTracker.js"));

const state = vscode.__state;
let clock = 1000000;

function advance(tracker, seconds, step = 1) {
  for (let done = 0; done < seconds; done += step) {
    clock += step * 1000;
    tracker.tick();
  }
}

function withTracker(fn, context = vscode.makeContext(tempDir("ctx"))) {
  const create = () =>
    new PracticeTracker(context, { configSection: "x", commandPrefix: "x", label: "X", now: () => clock, autoTick: false });
  return async () => {
    state.messages.length = 0;
    state.messageAnswer = undefined;
    state.quickPickAnswer = undefined;
    state.inputAnswers = [];
    state.config = {};
    const tracker = create();
    try {
      await fn(tracker, { context, create });
    } finally {
      tracker.dispose();
    }
  };
}

test("formatClock and formatDuration", () => {
  assert.strictEqual(formatClock(0), "00:00");
  assert.strictEqual(formatClock(75), "01:15");
  assert.strictEqual(formatClock(3725), "1:02:05");
  assert.strictEqual(formatClock(-5), "00:00");
  assert.strictEqual(formatDuration(42), "42s");
  assert.strictEqual(formatDuration(65), "1m 05s");
  assert.strictEqual(formatDuration(3700), "1h 1m");
});

test("progressBar fills proportionally and never overflows", () => {
  assert.strictEqual(progressBar(3, 10), "▰▰▰▱▱▱▱▱▱▱");
  assert.strictEqual(progressBar(0, 3), "▱▱▱");
  assert.strictEqual(progressBar(5, 3), "▰▰▰");
  assert.strictEqual(progressBar(10, 20).length, 10);
});

test("pace levels for 10 problems in 60 minutes", () => {
  const level = (solved, minutes) => computePace({ target: 10, solved, elapsedSec: minutes * 60, durationSec: 3600 }).level;
  assert.strictEqual(level(0, 0), "green");
  assert.strictEqual(level(0, 5), "green", "still inside the first problem's slot");
  assert.strictEqual(level(0, 6.1), "orange", "one behind");
  assert.strictEqual(level(0, 12.1), "red", "two behind");
  assert.strictEqual(level(1, 12.1), "orange");
  assert.strictEqual(level(2, 12.1), "green");
  assert.strictEqual(level(9, 61), "red", "time is up, target missed");
  assert.strictEqual(level(10, 61), "green", "target reached");
  const half = computePace({ target: 10, solved: 4, elapsedSec: 1800, durationSec: 3600 });
  assert.strictEqual(half.remainingProblems, 6);
  assert.strictEqual(Math.round(half.neededSecPerProblem), 300);
});

test("the timer counts only the active problem, from wall-clock deltas", withTracker((tracker) => {
  tracker.setActiveProblem({ id: "a", title: "A" });
  advance(tracker, 10);
  tracker.setActiveProblem({ id: "b", title: "B" });
  advance(tracker, 7);
  assert.strictEqual(tracker.getSeconds("a"), 10);
  assert.strictEqual(tracker.getSeconds("b"), 7);
  tracker.setActiveProblem({ id: "a", title: "A" });
  advance(tracker, 5);
  assert.strictEqual(tracker.getSeconds("a"), 15);
  clock += 3000;
  tracker.tick();
  assert.strictEqual(tracker.getSeconds("a"), 18, "one late tick still counts its 3 seconds");
  clock += 3600000;
  tracker.noteActivity();
  tracker.tick();
  assert.ok(tracker.getSeconds("a") <= 23, "an hour asleep is capped");
}));

test("manual pause, resume and reset", withTracker((tracker) => {
  tracker.setActiveProblem({ id: "p", title: "P" });
  advance(tracker, 4);
  tracker.togglePause();
  advance(tracker, 30);
  assert.strictEqual(tracker.getSeconds("p"), 4);
  assert.strictEqual(tracker.isRunning(), false);
  tracker.togglePause();
  advance(tracker, 3);
  assert.strictEqual(tracker.getSeconds("p"), 7);
  tracker.resetActiveTimer();
  assert.strictEqual(tracker.getSeconds("p"), 0);
}));

test("auto-pause when idle, resume on typing", withTracker((tracker) => {
  state.config["x.timer.idleMinutes"] = 1;
  tracker.setActiveProblem({ id: "i", title: "I" });
  advance(tracker, 59);
  assert.strictEqual(tracker.isRunning(), true);
  advance(tracker, 120);
  assert.strictEqual(tracker.isRunning(), false);
  const frozen = tracker.getSeconds("i");
  assert.ok(frozen >= 59 && frozen <= 61, `stops at the idle limit, got ${frozen}`);
  advance(tracker, 300);
  assert.strictEqual(tracker.getSeconds("i"), frozen);
  vscode.__events.doc.fire({});
  assert.strictEqual(tracker.isRunning(), true);
  advance(tracker, 5);
  assert.strictEqual(tracker.getSeconds("i"), frozen + 5);
}));

test("timer.enabled = false hides and stops the timer", withTracker((tracker) => {
  state.config["x.timer.enabled"] = false;
  tracker.setActiveProblem({ id: "z", title: "Z" });
  advance(tracker, 10);
  assert.strictEqual(tracker.getSeconds("z"), 0);
  assert.strictEqual(tracker.timerItem.visible, false);
}));

test("session: count, pace colours, and resuming after a reload", withTracker((tracker, { create }) => {
  tracker.startSession(60, 10);
  assert.match(tracker.sessionItem.text, /0\/10/);
  assert.strictEqual(tracker.sessionItem.color.id, "charts.green");
  assert.strictEqual(tracker.sessionItem.backgroundColor, undefined);
  advance(tracker, 7 * 60, 10);
  assert.strictEqual(tracker.sessionItem.backgroundColor.id, "statusBarItem.warningBackground");
  advance(tracker, 6 * 60, 10);
  assert.strictEqual(tracker.sessionItem.backgroundColor.id, "statusBarItem.errorBackground");
  tracker.markSolved("a", "A");
  tracker.markSolved("a", "A");
  tracker.markSolved("b", "B");
  assert.strictEqual(tracker.getSession().solved.length, 2, "the same problem counts once");
  assert.strictEqual(tracker.sessionItem.color.id, "charts.green");
  tracker.markUnsolved("b");
  assert.strictEqual(tracker.getSession().solved.length, 1);

  tracker.dispose();
  const reloaded = create();
  assert.strictEqual(reloaded.getSession().solved.length, 1);
  assert.strictEqual(reloaded.getSession().target, 10);
  assert.match(reloaded.sessionItem.text, /1\/10/);
  reloaded.dispose();
}));

test("session: one time-up warning, extending, one target-hit message, history", withTracker(async (tracker, { context }) => {
  tracker.startSession(60, 10);
  advance(tracker, 61 * 60, 30);
  assert.strictEqual(state.messages.filter((m) => m.kind === "warn" && /time is up/.test(m.text)).length, 1);
  assert.match(tracker.sessionItem.text, /time up/);
  tracker.extendSession(15);
  assert.match(tracker.sessionItem.text, /left/);
  for (const id of "abcdefghij") tracker.markSolved(id, id.toUpperCase());
  assert.strictEqual(state.messages.filter((m) => /target hit/.test(m.text)).length, 1);
  assert.strictEqual(tracker.sessionItem.color.id, "charts.green");
  const record = await tracker.endSession("ended");
  assert.strictEqual(record.solved.length, 10);
  assert.strictEqual(context.globalState.get("x.practice.sessionHistory").length, 1);
  assert.strictEqual(tracker.getSession(), null);
  assert.match(tracker.sessionItem.text, /Session/);
}));

test("an old time-up notification cannot end or extend a newer session", withTracker(async (tracker) => {
  const answers = [];
  const original = vscode.window.showWarningMessage;
  vscode.window.showWarningMessage = () => new Promise((resolve) => answers.push(resolve));
  try {
    tracker.startSession(1, 5);
    clock += 120000;
    tracker.tick();
    assert.strictEqual(answers.length, 1, "the time-up warning is showing");
  } finally {
    vscode.window.showWarningMessage = original;
  }
  await tracker.endSession("ended", true);
  const newer = tracker.startSession(30, 4);
  answers[0]("End session");
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(tracker.getSession() && tracker.getSession().id, newer.id);
  assert.strictEqual(tracker.getSession().durationSec, 1800);
}));

test("two editor windows: times are merged, a session is shared and stays ended", async () => {
  const [one, two] = [vscode.makeContext(tempDir("w1")), vscode.makeContext(tempDir("w2"))];
  // Like VS Code: an update in one window reaches the other as a copy.
  for (const [from, to] of [[one, two], [two, one]]) {
    const update = from.globalState.update;
    from.sharedUpdate = update;
    from.globalState.update = (key, value) => {
      void to.sharedUpdate?.call(to.globalState, key, value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
      return update.call(from.globalState, key, value);
    };
  }
  await withTracker(async (a) => {
    // The second window has its own command registry.
    const { registerCommand } = vscode.commands;
    vscode.commands.registerCommand = () => ({ dispose() {} });
    let b;
    try {
      b = new PracticeTracker(two, { configSection: "x", commandPrefix: "x", label: "X", now: () => clock, autoTick: false });
    } finally {
      vscode.commands.registerCommand = registerCommand;
    }
    try {
      a.setActiveProblem({ id: "a", title: "A" });
      b.setActiveProblem({ id: "b", title: "B" });
      for (let i = 0; i < 60; i += 1) {
        clock += 1000;
        a.tick();
        b.tick();
      }
      a.persist();
      b.persist();
      assert.deepStrictEqual([b.getSeconds("a"), b.getSeconds("b")], [60, 60]);
      a.startSession(60, 5);
      b.tick();
      b.markSolved("b", "B");
      a.tick();
      assert.strictEqual(a.getSession().solved.length, 1);
      await a.endSession("ended", true);
      b.tick();
      b.persist();
      a.tick();
      assert.deepStrictEqual([a.getSession(), b.getSession()], [null, null]);
    } finally {
      b.dispose();
    }
  }, one)();
});

test("a session left open overnight: planned length in the record, extra minutes count from now", withTracker(async (tracker) => {
  tracker.startSession(60, 5);
  clock += 10 * 3600 * 1000;
  tracker.extendSession(15);
  assert.strictEqual(tracker.getSession().durationSec, 10 * 3600 + 15 * 60);
  clock += 24 * 3600 * 1000;
  const record = await tracker.endSession("ended", true);
  assert.strictEqual(record.elapsedSec, 10 * 3600 + 15 * 60);
}));

test("switching problems tells listeners once which clock stopped", withTracker((tracker) => {
  const seen = [];
  tracker.setActiveProblem({ id: "a", title: "A" });
  advance(tracker, 5);
  tracker.onDidTick((s) => seen.push([s.previousId, s.previousSeconds]));
  tracker.setActiveProblem({ id: "b", title: "B" });
  tracker.tick();
  assert.deepStrictEqual(seen.filter(([id]) => id), [["a", 5]]);
}));

test("solve time is recorded once; listeners get snapshots", withTracker((tracker) => {
  tracker.setActiveProblem({ id: "s", title: "S" });
  advance(tracker, 42);
  tracker.markSolved("s", "S");
  advance(tracker, 10);
  tracker.markSolved("s", "S");
  assert.strictEqual(tracker.times.s.solvedSeconds, 42);
  let snapshot = null;
  tracker.onDidTick((s) => (snapshot = s));
  tracker.tick();
  assert.strictEqual(snapshot.activeId, "s");
  assert.strictEqual(snapshot.running, true);
}));

test("commands are registered while alive and removed on dispose", withTracker((tracker) => {
  const names = ["startSession", "endSession", "sessionMenu", "timerMenu", "toggleTimer", "resetTimer"];
  for (const name of names) assert.ok(state.commands.has(`x.${name}`), name);
  tracker.dispose();
  for (const name of names) assert.ok(!state.commands.has(`x.${name}`), name);
}));

test("prompted start uses the two input boxes and rejects bad numbers", withTracker(async (tracker) => {
  state.inputAnswers = ["45", "6"];
  await tracker.promptStartSession();
  assert.strictEqual(tracker.getSession().durationSec, 2700);
  assert.strictEqual(tracker.getSession().target, 6);
  const { validateInput } = state.lastInput;
  assert.strictEqual(validateInput("5"), undefined);
  for (const bad of ["abc", "0", "-3", "1.5", ""]) assert.ok(validateInput(bad), `"${bad}" is rejected`);
}));

test("session and timer menus act on the picked entry", withTracker(async (tracker) => {
  const pick = (action) => (items) => items.find((item) => item.action === action);
  tracker.setActiveProblem({ id: "m", title: "M" });
  state.quickPickAnswer = pick("toggle");
  await tracker.showTimerMenu();
  assert.strictEqual(tracker.isRunning(), false);
  tracker.startSession(10, 2);
  state.quickPickAnswer = pick("extend");
  await tracker.showSessionMenu();
  assert.strictEqual(tracker.getSession().durationSec, 25 * 60);
  state.quickPickAnswer = pick("end");
  await tracker.showSessionMenu();
  assert.strictEqual(tracker.getSession(), null);
}));
