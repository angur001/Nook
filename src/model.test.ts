import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  activeProjects,
  newId,
  bookSize,
  contrastRatio,
  shelfSelection,
  SPINE_INK,
  SPINE_STYLES,
  spineInk,
  spineStyle,
  addCheckpoint,
  archivedProjects,
  createProject,
  deleteProject,
  editLatestCheckpoint,
  emptyData,
  latestNextStep,
  latestWhere,
  moveProject,
  openTaskCount,
  parseData,
  renameProject,
  setArchived,
  timeAgo,
  localDate,
  PROJECT_COLORS,
  SCHEMA_VERSION,
  addTask,
  editTask,
  completeTask,
  reopenTask,
  deleteTask,
  openTasks,
  doneTasks,
  moveTask,
  setToday,
  todayTasks,
  todayOpenCount,
  msUntilMidnight,
  effectiveShortcut,
  nextReminderAt,
  shouldRemind,
  shortcutFromKey,
  pruneLooseDone,
  feedTreat,
  treatPile,
  parseBigPrefix,
  clearCompletedToday,
  todayDoneTasks,
  openTasksFor,
  captureSelection,
  CAPTURE_LOOSE,
  setBig,
} from "./model.ts";

const names = (ps: { name: string }[]) => ps.map((p) => p.name);

test("first run gives empty data with default settings", () => {
  const d = parseData(null);
  assert.equal(d.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(d.projects, []);
  assert.equal(d.settings.reminderOn, false);
  assert.equal(d.settings.startAtLogin, false);
  assert.equal(d.settings.shortcut, null);
  assert.equal(effectiveShortcut(d.settings), "Ctrl+Alt+N");
});

test("a stored old default shortcut is replaced by the new default; a chosen one is kept", () => {
  const stored = (shortcut: string) =>
    parseData(JSON.stringify({ schemaVersion: 1, projects: [], settings: { shortcut } })).settings;
  assert.equal(effectiveShortcut(stored("Ctrl+Alt+Space")), "Ctrl+Alt+N");
  assert.equal(effectiveShortcut(stored("Alt+Q")), "Alt+Q");
});

test("data survives a JSON round trip", () => {
  const d = emptyData();
  const p = createProject(d, "Thesis");
  addCheckpoint(d, p.id, "Chapter 2 draft", "Fix figure 3");
  const back = parseData(JSON.stringify(d));
  assert.deepEqual(back, d);
});

test("parseData fills missing settings and rejects newer formats", () => {
  const d = parseData(JSON.stringify({ schemaVersion: 1, projects: [], settings: { volume: 0.2 } }));
  assert.equal(d.settings.volume, 0.2);
  assert.equal(d.settings.soundOn, true);
  assert.deepEqual(d.tasks, []);
  assert.throws(() => parseData(JSON.stringify({ schemaVersion: 99, projects: [] })));
  assert.throws(() => parseData("{}"));
});

test("projects are created with a trimmed name and distinct soft colours", () => {
  const d = emptyData();
  const a = createProject(d, "  Work   stuff ");
  const b = createProject(d, "Code");
  assert.equal(a.name, "Work stuff");
  assert.ok(PROJECT_COLORS.includes(a.color as (typeof PROJECT_COLORS)[number]));
  assert.notEqual(a.color, b.color);
  assert.throws(() => createProject(d, "   "));
});

test("rename rejects empty names", () => {
  const d = emptyData();
  const p = createProject(d, "A");
  renameProject(d, p.id, "B");
  assert.equal(p.name, "B");
  assert.throws(() => renameProject(d, p.id, " "));
});

test("archive, restore and delete", () => {
  const d = emptyData();
  const a = createProject(d, "A");
  createProject(d, "B");
  d.tasks.push({ id: "t", projectId: a.id, text: "x", done: false, doneAt: null, today: false, createdAt: 0 });
  setArchived(d, a.id, true);
  assert.deepEqual(names(activeProjects(d)), ["B"]);
  assert.deepEqual(names(archivedProjects(d)), ["A"]);
  setArchived(d, a.id, false);
  assert.deepEqual(names(activeProjects(d)), ["A", "B"]);
  setArchived(d, a.id, true);
  deleteProject(d, a.id);
  assert.deepEqual(names(d.projects), ["B"]);
  assert.equal(d.tasks.length, 0, "tasks of a deleted project go too");
  // Active projects can be deleted too (the UI asks first).
  const b = d.projects[0];
  d.settings.lastProjectId = b.id;
  deleteProject(d, b.id);
  assert.deepEqual(d.projects, []);
  assert.equal(d.settings.lastProjectId, null);
});

test("a project task added from Today is marked for Today", () => {
  const d = emptyData();
  const p = createProject(d, "P");
  const t = addTask(d, p.id, "x", Date.now(), true);
  assert.equal(t.today, true);
  assert.deepEqual(todayTasks(d).map((x) => x.text), ["x"]);
  assert.equal(addTask(d, p.id, "y").today, false, "not by default");
});

test("reorder moves among active projects and leaves archived ones in place", () => {
  const d = emptyData();
  for (const n of ["A", "B", "C", "D"]) createProject(d, n);
  setArchived(d, d.projects[1].id, true); // B archived
  const id = (n: string) => d.projects.find((p) => p.name === n)!.id;
  moveProject(d, id("D"), 0);
  assert.deepEqual(names(activeProjects(d)), ["D", "A", "C"]);
  assert.deepEqual(names(d.projects), ["D", "B", "A", "C"]);
  moveProject(d, id("D"), 99);
  assert.deepEqual(names(activeProjects(d)), ["A", "C", "D"]);
});

test("checkpoints append, never overwrite, and need at least one field", () => {
  const d = emptyData();
  const p = createProject(d, "P", 1000);
  addCheckpoint(d, p.id, "first", "", 2000);
  addCheckpoint(d, p.id, "", "  step\nwith newline ", 3000);
  assert.equal(p.checkpoints.length, 2);
  assert.equal(p.checkpoints[0].whereIAm, "first");
  assert.equal(p.checkpoints[1].nextStep, "step with newline");
  assert.equal(p.updatedAt, 3000);
  assert.throws(() => addCheckpoint(d, p.id, "  ", "\n"));
  assert.equal(p.checkpoints.length, 2);
});

test("the card shows the latest non-empty where-I-am and next step", () => {
  const d = emptyData();
  const p = createProject(d, "P");
  assert.equal(latestWhere(p), undefined);
  assert.equal(latestNextStep(p), "");
  addCheckpoint(d, p.id, "where 1", "next 1");
  addCheckpoint(d, p.id, "where 2", "");
  assert.equal(latestWhere(p)?.whereIAm, "where 2");
  assert.equal(latestNextStep(p), "next 1");
  addCheckpoint(d, p.id, "", "next 3");
  assert.equal(latestWhere(p)?.whereIAm, "where 2");
  assert.equal(latestNextStep(p), "next 3");
});

test("only the latest checkpoint can be edited", () => {
  const d = emptyData();
  const p = createProject(d, "P");
  assert.throws(() => editLatestCheckpoint(d, p.id, "x", ""));
  addCheckpoint(d, p.id, "old", "");
  addCheckpoint(d, p.id, "tpyo", "nxt");
  editLatestCheckpoint(d, p.id, "typo", "next", 5);
  assert.equal(p.checkpoints[0].whereIAm, "old");
  assert.equal(p.checkpoints[1].whereIAm, "typo");
  assert.equal(p.checkpoints[1].editedAt, 5);
  assert.throws(() => editLatestCheckpoint(d, p.id, "", ""));
});

test("open task count ignores done tasks and other projects", () => {
  const d = emptyData();
  const t = (projectId: string, done: boolean) =>
    d.tasks.push({ id: Math.random().toString(), projectId, text: "t", done, doneAt: null, today: false, createdAt: 0 });
  t("a", false);
  t("a", false);
  t("a", true);
  t("b", false);
  assert.equal(openTaskCount(d, "a"), 2);
});

test("tasks: add, edit, complete, undo, delete", () => {
  const d = emptyData();
  const p = createProject(d, "P", 0);
  const a = addTask(d, p.id, "  write   intro ", 10);
  assert.equal(a.text, "write intro");
  assert.equal(p.updatedAt, 10);
  assert.throws(() => addTask(d, p.id, "   "));
  assert.throws(() => addTask(d, "nope", "x"));
  editTask(d, a.id, "write the intro", 20);
  assert.equal(a.text, "write the intro");
  assert.throws(() => editTask(d, a.id, " "));
  completeTask(d, a.id, 30);
  assert.equal(a.done, true);
  assert.equal(a.doneAt, 30);
  assert.deepEqual(openTasks(d, p.id), []);
  assert.deepEqual(doneTasks(d, p.id), [a]);
  reopenTask(d, a.id, 40);
  assert.equal(a.done, false);
  assert.equal(a.doneAt, null);
  deleteTask(d, a.id, 50);
  assert.equal(d.tasks.length, 0);
  assert.equal(p.updatedAt, 50);
});

test("done tasks are listed most recent first", () => {
  const d = emptyData();
  const p = createProject(d, "P");
  const a = addTask(d, p.id, "a");
  const b = addTask(d, p.id, "b");
  completeTask(d, a.id, 100);
  completeTask(d, b.id, 200);
  assert.deepEqual(doneTasks(d, p.id).map((t) => t.text), ["b", "a"]);
});

test("reordering tasks stays within the project's open tasks", () => {
  const d = emptyData();
  const p = createProject(d, "P");
  const q = createProject(d, "Q");
  const [a, b, c] = ["a", "b", "c"].map((t) => addTask(d, p.id, t));
  const other = addTask(d, q.id, "other");
  const done = addTask(d, p.id, "done");
  completeTask(d, done.id);
  moveTask(d, c.id, 0);
  assert.deepEqual(openTasks(d, p.id).map((t) => t.text), ["c", "a", "b"]);
  moveTask(d, c.id, 99);
  assert.deepEqual(openTasks(d, p.id).map((t) => t.text), ["a", "b", "c"]);
  assert.equal(d.tasks.length, 5);
  assert.ok(d.tasks.includes(other) && d.tasks.includes(done) && d.tasks.includes(a) && d.tasks.includes(b));
});

test("Today keeps unfinished tasks and shows today's completions until midnight", () => {
  const d = emptyData();
  const p = createProject(d, "P");
  const q = createProject(d, "Q");
  const day1 = new Date(2026, 3, 10, 9).getTime();
  const day1Late = new Date(2026, 3, 10, 23, 59).getTime();
  const day2 = new Date(2026, 3, 11, 8).getTime();
  const q1 = addTask(d, q.id, "q1");
  const p1 = addTask(d, p.id, "p1");
  const p2 = addTask(d, p.id, "p2");
  addTask(d, p.id, "not today");
  for (const t of [q1, p1, p2]) setToday(d, t.id, true);

  assert.deepEqual(todayTasks(d, day1).map((t) => t.text), ["p1", "p2", "q1"], "grouped by project order");
  completeTask(d, p1.id, day1);
  assert.deepEqual(todayTasks(d, day1Late).map((t) => t.text), ["p2", "q1", "p1"], "done ones last, still visible");
  assert.equal(todayOpenCount(d, day1Late), 2);
  assert.deepEqual(todayTasks(d, day2).map((t) => t.text), ["p2", "q1"], "gone after midnight; unfinished stay");

  setToday(d, q1.id, false);
  assert.deepEqual(todayTasks(d, day2).map((t) => t.text), ["p2"]);

  // Reopening a task finished on an earlier day does not put it back into Today.
  reopenTask(d, p1.id, day2);
  assert.equal(p1.today, false);
  // Reopening a task finished today keeps it in Today.
  completeTask(d, p2.id, day2);
  reopenTask(d, p2.id, day2);
  assert.equal(p2.today, true);
});

test("clearing Today is reported every time it empties, only for Today tasks, never for a re-tick", () => {
  const d = emptyData();
  const p = createProject(d, "P");
  const morning = new Date(2026, 3, 10, 9).getTime();
  const later = new Date(2026, 3, 10, 15).getTime();
  const nextDay = new Date(2026, 3, 11, 9).getTime();
  const a = addTask(d, p.id, "a");
  const b = addTask(d, p.id, "b");
  const notToday = addTask(d, p.id, "not today");
  setToday(d, a.id, true);
  setToday(d, b.id, true);

  assert.equal(completeTask(d, a.id, morning).todayCleared, false, "one still open");
  assert.equal(completeTask(d, notToday.id, morning).todayCleared, false, "not a Today task");
  assert.equal(completeTask(d, b.id, morning).todayCleared, true);
  assert.equal(d.celebratedOn, "2026-04-10");

  // Untick + re-tick earns nothing, so no second celebration.
  reopenTask(d, b.id, later);
  assert.equal(completeTask(d, b.id, later).todayCleared, false);

  // A task added later the same day: finishing it empties Today again.
  const e = addTask(d, p.id, "e", later, true);
  assert.equal(completeTask(d, e.id, later).todayCleared, true);

  // And the next day too.
  const c = addTask(d, p.id, "c");
  setToday(d, c.id, true);
  assert.equal(completeTask(d, c.id, nextDay).todayCleared, true);
});

test("loose tasks live in Today, first, carry over, and can only be deleted", () => {
  const d = emptyData();
  const p = createProject(d, "P");
  const day1 = new Date(2026, 3, 10, 9).getTime();
  const day2 = new Date(2026, 3, 11, 9).getTime();
  const pt = addTask(d, p.id, "project task", day1);
  setToday(d, pt.id, true);
  const loose = addTask(d, null, "  call   the bank ", day1);
  assert.equal(loose.projectId, null);
  assert.equal(loose.today, true);
  assert.equal(loose.text, "call the bank");
  assert.deepEqual(todayTasks(d, day1).map((t) => t.text), ["call the bank", "project task"], "loose first");
  assert.equal(openTaskCount(d, p.id), 1, "not counted in projects");

  setToday(d, loose.id, false);
  assert.equal(loose.today, true, "cannot be removed from Today");
  assert.deepEqual(todayTasks(d, day2).map((t) => t.text), ["call the bank", "project task"], "carries over");

  // Archiving or deleting projects leaves loose tasks alone.
  setArchived(d, p.id, true);
  deleteProject(d, p.id);
  assert.deepEqual(todayTasks(d, day2).map((t) => t.text), ["call the bank"]);

  deleteTask(d, loose.id, day2);
  assert.deepEqual(todayTasks(d, day2), []);
});

test("finished loose tasks count for Today, show until midnight, then are pruned", () => {
  const d = emptyData();
  const day1 = new Date(2026, 3, 10, 9).getTime();
  const day1Late = new Date(2026, 3, 10, 23, 59).getTime();
  const day2 = new Date(2026, 3, 11, 9).getTime();
  const a = addTask(d, null, "a", day1);
  const b = addTask(d, null, "b", day1);
  assert.equal(completeTask(d, a.id, day1).todayCleared, false);
  assert.equal(completeTask(d, b.id, day1).todayCleared, true, "a loose-only Today can be cleared");
  reopenTask(d, b.id, day1);
  completeTask(d, b.id, day1);
  assert.equal(todayTasks(d, day1Late).length, 2, "visible until midnight");
  assert.equal(pruneLooseDone(d, day1Late), false);
  addTask(d, null, "still open", day1);
  assert.equal(pruneLooseDone(d, day2), true);
  assert.deepEqual(d.tasks.map((t) => t.text), ["still open"]);
});

test("unknown theme values fall back to system", () => {
  assert.equal(emptyData().settings.theme, "system");
  assert.equal(emptyData().settings.showDog, true);
  const json = JSON.stringify({ schemaVersion: SCHEMA_VERSION, projects: [], settings: { theme: "neon" } });
  assert.equal(parseData(json).settings.theme, "system");
});

test("Today leaves out archived projects", () => {
  const d = emptyData();
  const p = createProject(d, "P");
  const t = addTask(d, p.id, "t");
  setToday(d, t.id, true);
  setArchived(d, p.id, true);
  assert.deepEqual(todayTasks(d), []);
});

test("msUntilMidnight", () => {
  assert.equal(msUntilMidnight(new Date(2026, 0, 1, 23, 0).getTime()), 3600_000);
});

test("timeAgo reads naturally", () => {
  const now = new Date(2026, 5, 15, 15, 0).getTime();
  const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime();
  assert.equal(timeAgo(now - 20_000, now), "just now");
  assert.equal(timeAgo(now - 5 * 60_000, now), "5 min ago");
  assert.equal(timeAgo(now - 3 * 3600_000, now), "3 h ago");
  assert.equal(timeAgo(at(2026, 5, 14, 23), now), "yesterday");
  assert.equal(timeAgo(at(2026, 5, 11), now), "4 days ago");
  assert.equal(timeAgo(at(2026, 4, 25), now), "3 weeks ago");
  assert.equal(timeAgo(at(2026, 0, 3), now), "3 Jan 2026");
});

test("localDate is YYYY-MM-DD in local time", () => {
  assert.equal(localDate(new Date(2026, 0, 5, 23, 59).getTime()), "2026-01-05");
});

test("nextReminderAt picks today if still ahead, otherwise tomorrow", () => {
  const now = new Date(2026, 4, 10, 17, 0).getTime();
  assert.equal(nextReminderAt("18:30", now), new Date(2026, 4, 10, 18, 30).getTime());
  assert.equal(nextReminderAt("09:00", now), new Date(2026, 4, 11, 9, 0).getTime());
  assert.equal(nextReminderAt("17:00", now), new Date(2026, 4, 11, 17, 0).getTime(), "exactly now counts as passed");
});

test("the reminder is off by default, at most once a day, and skipped if missed", () => {
  const d = emptyData();
  const due = new Date(2026, 4, 10, 18, 0).getTime();
  assert.equal(shouldRemind(d, due, due), false, "off by default");
  d.settings.reminderOn = true;
  assert.equal(shouldRemind(d, due, due - 1000), false, "not before its time");
  assert.equal(shouldRemind(d, due, due + 5 * 60_000), true);
  assert.equal(shouldRemind(d, due, due + 60 * 60_000), false, "missed: skipped");
  d.remindedOn = "2026-05-10";
  assert.equal(shouldRemind(d, due, due), false, "already shown today");
});

test("shortcutFromKey", () => {
  // keyCode as the browser reports it for the physical key in the given code (US layout).
  const usKeyCode = (code: string) =>
    /^Key[A-Z]$/.test(code) ? code.charCodeAt(3) : /^Digitd$/.test(code) ? code.charCodeAt(5) : code === "Space" ? 32 : /^Fd+$/.test(code) ? 111 + Number(code.slice(1)) : code === "Enter" ? 13 : 17;
  const k = (code: string, mods: Partial<{ ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean; keyCode: number }> = {}) =>
    shortcutFromKey({ code, keyCode: usKeyCode(code), ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods });
  assert.equal(k("KeyN", { ctrlKey: true, altKey: true }), "Ctrl+Alt+N");
  assert.equal(k("Space", { ctrlKey: true, shiftKey: true }), "Ctrl+Shift+Space");
  assert.equal(k("Digit5", { metaKey: true }), "Super+5");
  assert.equal(k("F9", { altKey: true }), "Alt+F9");
  assert.equal(k("KeyN"), "needs-modifier");
  assert.equal(k("KeyN", { shiftKey: true }), "needs-modifier");
  assert.equal(k("ControlLeft", { ctrlKey: true }), null);
  assert.equal(k("Enter", { ctrlKey: true }), null);
  // AZERTY: the key in the US "Q" position types A; the shortcut must say A.
  assert.equal(k("KeyQ", { ctrlKey: true, altKey: true, keyCode: 65 }), "Ctrl+Alt+A");
  // No keyCode available: fall back to the physical position.
  assert.equal(k("KeyK", { ctrlKey: true, keyCode: 0 }), "Ctrl+K");
});

test("format 1 data migrates to format 2: tasks get big and rewardedOn", () => {
  const v1 = JSON.stringify({
    schemaVersion: 1,
    projects: [{ id: "p", name: "P", color: "#A85A3C", archived: false, createdAt: 0, updatedAt: 0, checkpoints: [] }],
    tasks: [{ id: "t", projectId: "p", text: "x", done: false, doneAt: null, today: false, createdAt: 0 }],
  });
  const d = parseData(v1);
  assert.equal(d.schemaVersion, 2);
  assert.equal(d.tasks[0].big, false);
  assert.equal(d.tasks[0].rewardedOn, null);
  assert.equal(d.settings.surprisesOn, true);
  // Saved values survive a round trip.
  setBig(d, "t", true);
  assert.equal(parseData(JSON.stringify(d)).tasks[0].big, true);
  assert.throws(() => parseData(JSON.stringify({ schemaVersion: 3, projects: [] })), "newer formats are refused");
});

test("a task earns its reward once a day, also across a restart", () => {
  let d = emptyData();
  const p = createProject(d, "P");
  const t = addTask(d, p.id, "x");
  const morning = new Date(2026, 3, 10, 9).getTime();
  const noon = new Date(2026, 3, 10, 12).getTime();
  const nextDay = new Date(2026, 3, 11, 9).getTime();
  assert.equal(completeTask(d, t.id, morning).rewarded, true);
  reopenTask(d, t.id, morning);
  assert.equal(completeTask(d, t.id, morning).rewarded, false, "re-ticking earns nothing");
  reopenTask(d, t.id, noon);
  d = parseData(JSON.stringify(d)); // restart
  assert.equal(completeTask(d, t.id, noon).rewarded, false, "still nothing after a restart");
  reopenTask(d, t.id, nextDay);
  assert.equal(completeTask(d, t.id, nextDay).rewarded, true, "a new day earns again");
});

test("finishing a task earns a treat, golden for a big one, kept until eaten", () => {
  let d = emptyData();
  const p = createProject(d, "P");
  const a = addTask(d, p.id, "a");
  const b = addTask(d, null, "b");
  setBig(d, b.id, true);
  completeTask(d, a.id);
  completeTask(d, b.id);
  assert.deepEqual(d.treats, [{ id: a.id, golden: false }, { id: b.id, golden: true }]);
  deleteTask(d, a.id);
  d = parseData(JSON.stringify(d)); // restart
  assert.equal(d.treats.length, 2, "deleting the task keeps its treat");
  assert.deepEqual(feedTreat(d, a.id), { id: a.id, golden: false });
  assert.equal(feedTreat(d, a.id), null, "eaten only once");
  assert.deepEqual(d.treats, [{ id: b.id, golden: true }]);
});

test("a task gives at most one treat a day", () => {
  let d = emptyData();
  const t = addTask(d, null, "t");
  const day = (n: number) => new Date(2026, 3, n, 9).getTime();
  completeTask(d, t.id, day(10));
  reopenTask(d, t.id, day(10));
  assert.equal(d.treats.length, 0, "unticking takes it back");
  completeTask(d, t.id, day(10));
  assert.equal(d.treats.length, 1, "re-ticking returns it");
  feedTreat(d, t.id, day(10));
  reopenTask(d, t.id, day(10));
  d = parseData(JSON.stringify(d));
  completeTask(d, t.id, day(10));
  assert.equal(d.treats.length, 0, "already eaten today, also after a restart");
  reopenTask(d, t.id, day(11));
  completeTask(d, t.id, day(11));
  assert.equal(d.treats.length, 1, "a new day earns again");
});

test("golden treats lie on top of the pile and are never left out before biscuits", () => {
  const t = (id: string, golden = false) => ({ id, golden });
  const all = [t("a"), t("G", true), t("b"), t("c"), t("H", true)];
  const ids = (room: number) => treatPile(all, room).map((x) => x.id).join("");
  assert.equal(ids(9), "abcGH");
  assert.equal(ids(3), "aGH");
  assert.equal(ids(1), "G");
});

test("files without treats load with an empty basket, and broken treats are dropped", () => {
  const d = emptyData() as Partial<AppData>;
  delete d.treats;
  assert.deepEqual(parseData(JSON.stringify(d)).treats, []);
  assert.deepEqual(parseData(JSON.stringify({ ...d, treats: [null, { id: 3 }, { id: "x" }] })).treats, [{ id: "x", golden: false }]);
});

test("!big at the start makes a big task and is removed from the text", () => {
  assert.deepEqual(parseBigPrefix("!big Write it"), { text: "Write it", big: true });
  assert.deepEqual(parseBigPrefix("  !BIG   Write it"), { text: "Write it", big: true });
  assert.deepEqual(parseBigPrefix("!bigger things"), { text: "!bigger things", big: false });
  assert.deepEqual(parseBigPrefix("not !big"), { text: "not !big", big: false });
  const d = emptyData();
  const p = createProject(d, "P");
  const t = addTask(d, p.id, "!Big   Ship it");
  assert.equal(t.text, "Ship it");
  assert.equal(t.big, true);
  assert.equal(addTask(d, null, "small").big, false);
  assert.throws(() => addTask(d, p.id, "!big"), "only the prefix: nothing to add");
  assert.throws(() => addTask(d, p.id, "!big   "));
});

test("clear completed deletes today's done tasks and the basket keeps their treats", () => {
  let d = emptyData();
  const p = createProject(d, "P");
  const day = (h: number) => new Date(2026, 3, 10, h).getTime();
  const a = addTask(d, p.id, "a", day(8), true);
  const b = addTask(d, null, "b", day(8));
  const open = addTask(d, null, "open", day(8));
  const notToday = addTask(d, p.id, "elsewhere", day(8));
  completeTask(d, a.id, day(9));
  completeTask(d, b.id, day(10));
  completeTask(d, notToday.id, day(10));
  assert.deepEqual(todayDoneTasks(d, day(11)).map((t) => t.id), [b.id, a.id], "loose first, as in Today");
  assert.equal(clearCompletedToday(d, day(11)), 2);
  assert.deepEqual(todayTasks(d, day(11)).map((t) => t.id), [open.id]);
  assert.ok(d.tasks.some((t) => t.id === notToday.id), "a done task not in Today stays");
  d = parseData(JSON.stringify(d)); // survives a restart
  assert.deepEqual(d.treats.map((x) => x.id), [a.id, b.id, notToday.id]);
  completeTask(d, open.id, day(13));
  clearCompletedToday(d, day(14));
  assert.equal(d.treats.length, 4);
  assert.equal(clearCompletedToday(d, day(16)), 0);
});

test("the quick note lists a project's open tasks, or the open loose ones", () => {
  const d = emptyData();
  const p = createProject(d, "P");
  const a = addTask(d, p.id, "a");
  const done = addTask(d, p.id, "done");
  completeTask(d, done.id);
  const loose = addTask(d, null, "loose");
  assert.deepEqual(openTasksFor(d, p.id).map((t) => t.id), [a.id]);
  assert.deepEqual(openTasksFor(d, null).map((t) => t.id), [loose.id]);
});

test("book sizes stay in range and never change for a project", () => {
  for (let i = 0; i < 500; i++) {
    const id = newId();
    const a = bookSize(id);
    assert.ok(a.width >= 58 && a.width <= 72, `width ${a.width}`);
    assert.ok(a.height >= 190 && a.height <= 230, `height ${a.height}`);
    assert.deepEqual(bookSize(id), a);
  }
  const widths = new Set(Array.from({ length: 200 }, () => bookSize(newId()).width));
  assert.ok(widths.size > 5, "sizes vary between projects");
});

test("spine designs: every design is used, and a project always wears the same one", () => {
  const seen = new Set<number>();
  for (let i = 0; i < 500; i++) {
    const id = newId();
    const s = spineStyle(id);
    assert.ok(Number.isInteger(s) && s >= 0 && s < SPINE_STYLES, `style ${s}`);
    assert.equal(spineStyle(id), s);
    seen.add(s);
  }
  assert.equal(seen.size, SPINE_STYLES);
});

test("the shelf opens the last selected book, else the most recently updated", () => {
  const d = emptyData();
  assert.equal(shelfSelection(d), null);
  const a = createProject(d, "A", 1000);
  const b = createProject(d, "B", 2000);
  assert.equal(shelfSelection(d), b.id);
  d.settings.shelfProjectId = a.id;
  assert.equal(shelfSelection(d), a.id);
  setArchived(d, a.id, true);
  assert.equal(shelfSelection(d), b.id, "an archived book is not on the shelf");
  d.settings.shelfProjectId = b.id;
  deleteProject(d, b.id);
  assert.equal(d.settings.shelfProjectId, null);
  assert.equal(parseData(JSON.stringify({ schemaVersion: 2, projects: [], settings: {} })).settings.shelfProjectId, null);
});

test("spine names meet WCAG AA on every project colour", () => {
  for (const c of PROJECT_COLORS) {
    const ink = SPINE_INK[spineInk(c)];
    assert.ok(contrastRatio(c, ink) >= 4.5, `${c} with ${ink}: ${contrastRatio(c, ink).toFixed(2)}`);
  }
  assert.equal(spineInk("#A85A3C"), "light");
  assert.equal(spineInk("#E3B566"), "dark");
});

test("quick note selection: the asked entry, else the last project, else the first", () => {
  const task = [CAPTURE_LOOSE, "a", "b"];
  const checkpoint = ["a", "b"];
  assert.equal(captureSelection(task, CAPTURE_LOOSE, "b"), CAPTURE_LOOSE, "opening or switching to Task picks No project");
  assert.equal(captureSelection(checkpoint, CAPTURE_LOOSE, "b"), "b", "Checkpoint has no loose entry: last used");
  assert.equal(captureSelection(checkpoint, "a", "b"), "a");
  assert.equal(captureSelection(checkpoint, "gone", "gone too"), "a");
  assert.equal(captureSelection(checkpoint, null, null), "a");
  assert.equal(captureSelection([], CAPTURE_LOOSE, "a"), null);
});

test("SCHEMA_VERSION matches storage.rs", () => {
  const rs = readFileSync(new URL("../src-tauri/src/storage.rs", import.meta.url), "utf8");
  const m = rs.match(/pub const SCHEMA_VERSION: u64 = (\d+);/);
  assert.ok(m, "SCHEMA_VERSION not found in storage.rs");
  assert.equal(Number(m[1]), SCHEMA_VERSION, "bump SCHEMA_VERSION in model.ts and storage.rs together");
});
