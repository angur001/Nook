// sample.ts <out.json>: sample data with six projects (one per colour, the first with a checkpoint), 10 Today tasks, 7 done.
import { writeFileSync } from "node:fs";
import { addCheckpoint, addTask, completeTask, createProject, emptyData } from "../../../src/model.ts";
const d = emptyData();
const names = ["Nook app", "Garden", "Learn Japanese", "Wedding plans", "Bike repair", "Reading list 2027"];
const ps = names.map((n, i) => createProject(d, n, Date.now() - (6 - i) * 3600_000));
addCheckpoint(d, ps[0].id, "Pixel art is in", "Test it in the app");
const tasks = ["Water the plants", "Reply to the landlord", "Read 20 pages", "Stretch for ten minutes", "Plan Sunday's lunch", "Buy brake pads", "Book the venue", "Practise kana", "Sweep the balcony", "Call grandma"];
const ts = tasks.map((t, i) => addTask(d, i < 6 ? ps[i % 6].id : null, t, Date.now(), true));
ts.slice(0, 7).forEach((t) => completeTask(d, t.id));
writeFileSync(process.argv[2], JSON.stringify(d));
console.log("projects", d.projects.length, "tasks", ts.length);
