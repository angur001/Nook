# Nook: app specification (v1)

"Nook" is a working name.

## 1. Purpose

A small desktop app that answers two questions:
1. **Where was I** on this project?
2. **What am I doing today?**

It is used for code, studies and work. It must stay a single-purpose tool. If a feature is not in the specs, do not add it.

**The specs:** this file, `gamify-spec.md` (rewards) and `bookshelf-spec.md` (the Projects tab), all in `docs/`. The two others extend this one and win in their own area. Previews in `docs/design/` are demos for look and motion; where a preview and a spec differ, the spec wins.

## 2. Users and platforms

- Two people, each with their own copy and their own data. One uses Windows, one uses Linux.
- Offline only. No accounts, no sync, no server, no telemetry, no network requests.
- Interface language: English.

## 3. Principles (in priority order)

1. **Fast.** Capturing a note takes under 10 seconds.
2. **Lightweight.** Few dependencies, no heavy frameworks.
3. **Calm at rest, exciting on achievement.**
4. **Not intrusive.** It never steals focus or interrupts unless the user turned the reminder on.

## 4. Features

### 4.1 Projects
- Create, rename, reorder and archive. Each has a name and a soft colour.
- Delete from the project page or the archive; it always asks for confirmation.
- On the project page, Archive and Delete sit in the title row, right after the name and colour dots.
- The Projects tab is a bookshelf: one book per active project, and the selected book opens below the shelf with its name, latest "where I am" note, next step, how long ago it was last updated, and its tasks. `bookshelf-spec.md` describes it and wins where the two differ.

### 4.2 Checkpoints (the core feature)
- A checkpoint has **Where I am** (free text) and **Next step** (one line), plus a timestamp.
- Either field may be left empty, but not both.
- Saving adds to the project's history and never overwrites earlier entries.
- The open book shows the latest "where I am" and the latest non-empty next step.
- The latest checkpoint can be edited, to fix typos.
- On the project page, "Save a checkpoint" is one wide button. Clicking it (or pressing `C`) opens a dialog with **Where I am** and **Next step**; `Ctrl+Enter` saves, `Esc` cancels.
- The project page's **History** is folded by default every time the page opens (its heading shows the count). It opens with one click or Enter.

### 4.3 Tasks
- Add (type and press Enter), edit, complete, undo, delete (no confirmation), reorder.
- A task belongs to one project, or to none (a loose task, see Today).
- Completed tasks move to a collapsed "Done" section (project page and the open book on Projects; Today has its own Completed section, see 4.4).
- Typing `!big` at the start of a task (any case, followed by a space) creates it as a big task, and `!big` is removed from the text. This works wherever a task is added: project page, Today, quick capture. A task that is only `!big` is not added.

### 4.4 Today
- The user marks tasks for today with one click.
- The Today view lists them across all projects.
- Tasks can be added directly in Today, picking a project or "No project". Loose tasks (no project) live only in Today, carry over until completed or deleted, and are deleted rather than removed from Today.
- Unfinished ones stay in Today until completed or removed by the user.
- The title row shows "Today" with the date right beside it on the same line (e.g. "Today · Sunday 13 December").
- Tasks completed today move to a **Completed (N)** section under the open tasks, folded by default, until midnight. Unticking one there puts it back in the open list.
- Completed has a **Clear completed** button. It asks for confirmation, then deletes every task in that section (project and loose ones). Their treats stay in the basket (`gamify-spec.md`, section 4).
- Ticking, deleting or removing a task never changes the scroll position.

### 4.5 Quick capture
- A global shortcut (default `Ctrl+Alt+N`, configurable) opens a small window of fixed size (520×480); it never resizes with its content.
- Pick a project, then add either a checkpoint or a task. In task mode the list also offers "No project · Today", which adds a loose task to Today; this works even with no projects.
- The window always opens in Task mode on "No project · Today" (shortcut, tray and `--quick-note` alike); unsaved text stays in its fields. Switching to Task mode also selects "No project · Today", not the checkpoint's project. Checkpoint mode preselects the last used project.
- Below the fields, in both modes, it lists all open tasks of the selected project (for "No project · Today": the open loose tasks). Only this list scrolls, vertically, with a pixel-style scrollbar. Long task text wraps (a very long word breaks), with the checkbox level with the first line; nothing scrolls sideways or is cut off. Moving through the tasks with the keyboard scrolls the focused one into view.
- A task can be ticked there with a click or `Space` (big tasks: hold, as in the app). The main window does the completion, so it counts as usual (combo, treat, reward once a day). The pop and confetti play in the quick note window, and the task slides out of the list smoothly.
- Fully usable by keyboard (see 4.7). `Enter` in a one-line field (the task, or Next step) saves and keeps the window open for the next entry, with a short "saved" note; `Ctrl+Enter` and the Save button save and close; `Esc` closes.
- Keep unsaved text if the window is closed by accident.
- **Linux/Wayland:** in-app global shortcuts may not work. Support a `--quick-note` command line argument that opens the capture window in the already running instance (single instance), so the user can bind it in their system's keyboard settings. Detect Wayland and show these instructions in Settings.

### 4.6 Tray and reminder
- Closing the main window keeps the app in the system tray. The tray menu has Open, Quick note and Quit. Use the menu for all actions, including on Linux.
- Optional "start at login" setting, off by default.
- Daily reminder, **off by default**, with a configurable time: one system notification, "Want to note where you stopped?"
- It fires at most once a day, only while the app is running. If the time was missed, skip it. The settings screen says this.

### 4.7 Keyboard
The whole app works without a mouse. Single-letter shortcuts only apply when no text field has focus. Settings has an **About** section with the app version and this list.

| Where | Keys | Action |
|---|---|---|
| Quick note | `Ctrl+1` / `Ctrl+2` | Checkpoint / Task mode |
| Quick note | `Ctrl+P` | Focus the project list (`↑` `↓` to pick) |
| Quick note | `↓` from the last field | Move into the task list |
| Quick note | `Space` | Tick the focused task |
| Quick note | `Enter` (one-line field) | Save and stay open |
| Quick note | `Ctrl+Enter` / `Esc` | Save and close / Close |
| Main | `Ctrl+1` / `Ctrl+2` / `Ctrl+3` | Projects / Today / Settings |
| Main | `N` | Focus the "add a task" field (open book on Projects, project page, Today) |
| Main | `C` | Save a checkpoint (project page) |
| Main | `←` `→` | Move between books on the shelf (`Enter` or `Space` opens one) |
| Main | `↑` `↓` | Move between tasks |
| Main | `Space` | Tick the focused task (hold for a big task) |
| Main | `Enter` or `Space` on the treat basket | Feed the dog a treat (Today) |
| Main | `Alt+↑` `Alt+↓` | Reorder (books: `Alt+←` `Alt+→`) |
| Main | `E` or `F2` | Edit the focused task / rename the project |
| Main | `Delete` | Delete the focused task |
| Main | `Esc` | Close a dialog or cancel an edit |
| Main | `?` | Open Settings → About |

## 5. Look, motion and sound

**Style: soft, warm, cosy.** No neon, no glows, no saturated colours.

- Background warm cream `#FAF3E8`, cards `#FFFBF5`, text dark brown `#3E2F28`
- Accents: terracotta `#A85A3C`, sage `#8FA583`, honey `#E3B566`, dusty rose `#D4A0A0`
- Rounded corners, soft shadows, generous spacing, fonts bundled locally (see Pixel art)
- **Pixel art** (owner's choice, December 2026): a cosy pixel look mixed with a readable interface. Pixel illustrations for the dog, the treat basket and treats, the logo (the puppy asleep in an arched nook, 48x48, owner request December 2026; it is also the app icon, built from `src-tauri/icons/source.png` with `tauri icon`), and the bookshelf (spines, plank), drawn at 2x with whole pixels and no smoothing; all text in the pixel font Silkscreen (bundled, OFL), body text included (owner's choice after `docs/design/pixel-font-preview.html`), with Nunito as the fallback for characters Silkscreen lacks; text sizes are about 0.8x what a rounded font would use, 10px at the smallest; cards with stepped pixel borders. In the dark theme the sprites get a one-pixel light rim so their dark outlines stay visible. The art and how each piece was made: `docs/design/pixel/manifest.md`, previews `docs/design/pixel-preview.html` and `pixel-shelf-preview.html`.
- Layout: every page shares one top bar (logo, tabs, settings) that stays in the same place. Under it, the title row and the page body form one 720px column centred in the window (the Projects shelf too).
- Light and dark themes (setting: Match system / Light / Dark, default Match system). The dark theme stays warm (cocoa browns, cream text, the same soft accents). Text must stay readable (WCAG AA contrast) in both.

**The dog:** a small sleeping pixel golden retriever puppy sits in the bottom-right corner of the main window (`src/fx/dog.ts`). It is fixed to the window, not the page, like a game HUD: it stays put while the page scrolls. Pages leave enough room at the bottom that the end of a list can always scroll above it, and clicks pass through everything but the dog itself. Clicking it wakes it briefly (only when animations are allowed). It eats the treats dragged onto it (`gamify-spec.md`, section 4). It never covers content, never takes keyboard focus, holds still when Nook is not the active window or after 20 s without input, and can be hidden in Settings.

**Easter egg for Walae** (owner request, December 2026; everyone can find it): clicking the dog 5 times within 2 s makes it hop twice and smile while a pixel heart rises above its head, a soft heartbeat-and-sparkle sound plays (synthesised, like every Nook sound), and a speech bubble with stepped pixel edges shows one of the owner's notes for about 4.5 s, never the same note twice in a row. The notes are `WALAE_NOTES` in `src/fx/rewards.ts`. With animations off or "reduce motion" on, only the note and the sound play. It ignores the dog surprises setting, since it only happens when asked for.

**Rewards** (the part that should feel exciting). `gamify-spec.md` extends these (combo sounds, dog surprises, big tasks, treats) and wins where the two differ:

| Event | Animation | Sound |
|---|---|---|
| Task completed | Checkbox fills and bounces, a few warm confetti pieces (more as the combo grows, pixel stars at the top step: gamify-spec section 1), task slides to Done | Soft wooden "pop" |
| Checkpoint saved | The checkpoint button (or, after a quick note, the project's book) gently pulses, small leaf or sparkle | Gentle two-note chime |
| Today list cleared (every time the last open task is completed; not for an untick + re-tick) | Larger, short celebration with a warm message | Short rising melody |

- Vary the pitch and particle pattern slightly so it does not get repetitive.
- Animations never block input. Task and checkpoint effects last under 1 s, the daily one under 2.5 s.
- Settings: sound on/off, volume, animations on/off, dog surprises on/off, show dog on/off. Respect the system "reduce motion" preference.
- Make sounds with the Web Audio API (no audio files or audio libraries).

## 6. Technical choices

- **Tauri 2** with **plain TypeScript, HTML and CSS**. Vite for building only. No React or other UI framework, no component or animation libraries.
- Official Tauri plugins only where needed: global shortcut, single instance, notification, autostart.
- Ask before adding any other dependency.
- **Storage:** one JSON file in the OS app data folder, with a `schemaVersion`. Write atomically (temporary file, then rename). Keep the last 7 daily backups. If the file is unreadable, never overwrite it: tell the user and offer a backup.
- Settings includes "Export data" and "Open data folder".

### Performance targets
- Quick capture appears in under 150 ms when the app is running (keep the window preloaded and hidden).
- Cold start under 1.5 s.
- No polling loops and no animation running while idle.
- Measure these and report the real numbers, plus idle memory use.

## 7. Packaging

- Windows: `.exe` installer. Linux: `.deb` (the AppImage was dropped after v0.3.0).
- Build both with GitHub Actions. Make sure sound works in the Linux packages (GStreamer dependencies).
- README with install steps for a non-developer, including the Wayland shortcut setup and the Windows warning for unsigned installers.

## 8. Not in v1

Sync, sharing, mobile, accounts, automatic activity tracking, AI features, calendar, due dates, priorities, tags, sub-tasks, statistics, streaks, recurring tasks, other languages.

## 9. Build order

Stop after each step so the user can try it.

1. Project setup, data storage with tests, projects and checkpoints
2. Tasks and Today view
3. Quick capture, shortcut, `--quick-note`, tray
4. Visual style, animations, sounds
5. Reminder and settings
6. Packaging and README, tested on both Windows and Linux

## 10. Done when

- [ ] After a restart, all data is still there.
- [ ] From another app, a checkpoint can be saved by keyboard only in under 10 seconds.
- [ ] The open book shows where the user stopped without any click.
- [ ] Sound and animations can be turned off separately.
- [ ] With the reminder off, the app never sends a notification.
- [ ] It installs and runs on both Windows and the girlfriend's Linux computer.
