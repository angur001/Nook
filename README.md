# Nook

A small, calm app that answers two questions:

1. **Where was I** on this project?
2. **What am I doing today?**

Everything stays on your computer. Nook has no account, does no syncing and never goes online.

---

## Install on Windows

1. Download **`Nook_0.1.0_x64-setup.exe`** from the [Releases page](../../releases) (or from the latest run on the **Actions** tab, under *Artifacts* → `nook-windows`).
2. Double-click it.
3. Windows will probably show a blue box saying **"Windows protected your PC"**. This appears because Nook isn't signed with a paid certificate; it doesn't mean anything is wrong.
   Click **More info**, then **Run anyway**.
4. Follow the installer. It installs just for you and needs no administrator password.
5. Nook opens. You can also find it in the Start menu.

**To uninstall:** Settings → Apps → Installed apps → Nook → Uninstall. Your notes stay in your data folder (see [Your data](#your-data)) in case you reinstall.

## Install on Linux

There are two downloads. Pick one:

- **`.deb`**, for Ubuntu, Linux Mint, Debian, Pop!_OS and similar
- **`.AppImage`**, for any other distribution, or if you'd rather not install anything

Get them from the [Releases page](../../releases) (or from the **Actions** tab → latest run → *Artifacts* → `nook-linux`).

### The .deb

Double-click the file and choose **Install** in the software centre. Or, in a terminal, from the folder you downloaded it to:

```
sudo apt install ./Nook_0.1.0_amd64.deb
```

Then open **Nook** from your applications menu.

**To uninstall:** `sudo apt remove nook`

### The AppImage

1. Move the file somewhere you'll keep it, for example a folder called `Applications` in your home folder. (Start at login and the shortcut below remember where it is.)
2. Allow it to run: right-click it → **Properties** → **Permissions** → tick **Allow executing file as program**. Or, in a terminal: `chmod +x Nook_0.1.0_amd64.AppImage`
3. Double-click it.

**To uninstall:** delete the file.

### The tray icon on Linux

When you close Nook's window, Nook keeps running in the system tray (the icons near the clock). Use its menu to **Open**, add a **Quick note**, or **Quit**.

On **GNOME** (default Fedora, Debian and others) there's no tray unless the **"AppIndicator and KStatusNotifierItem Support"** extension is on. Ubuntu has it on already. Without it, Nook still works, but to quit it you'd have to log out.

---

## Using Nook

- **Projects:** each card shows where you stopped, your next step and your open tasks, with no clicks needed. Drag cards to reorder them.
- **Checkpoint:** inside a project, write *Where I am* and *Next step*, then press **Ctrl+Enter**. Old checkpoints are kept in the History.
- **Tasks:** type and press Enter. Click the **sun** next to a task to add it to **Today**.
- **Today:** every task you picked for today, from all your projects. You can also add a task straight from Today: pick a project in the list next to the field, or leave it on **No project** for things like "call the bank". It stays in Today until you tick it off or delete it.
- **Deleting:** the × next to a task (in a project or in Today) deletes it right away. **Delete…** at the top of a project page asks first. To put a project away without losing it, use **Archive** instead. In Today, clicking the **sun** takes a task out of Today but keeps it in its project.

### Quick note from anywhere

Press **Ctrl+Alt+N** in any app. A small window opens with your last project already chosen:

- type where you are (or switch to **Task**; pick **No project · Today** in the list to add a plain to-do to Today)
- **Ctrl+Enter** saves and closes
- **Esc** closes. What you typed is kept for next time.

You can change the shortcut in **Settings** (the gear, top right).

### Linux with Wayland: set the shortcut yourself

On many Linux computers (those using *Wayland*, the default on recent Ubuntu and Fedora) apps can't set up global shortcuts themselves. Nook's Settings page tells you if this applies to you and shows the exact command to use. Add the shortcut in your system settings:

**GNOME (Ubuntu, Fedora…)**
1. Settings → **Keyboard** → **View and Customize Shortcuts** → **Custom Shortcuts** → **+**
2. Name: `Nook quick note`
3. Command: `nook --quick-note` (for the .deb), or the AppImage's full path followed by `--quick-note`, for example
   `/home/you/Applications/Nook_0.1.0_amd64.AppImage --quick-note`
4. Click **Set Shortcut** and press **Ctrl+Alt+N** (or any keys you like).

**KDE Plasma**
1. System Settings → **Shortcuts** → **Add New** → **Command or Script**
2. Paste the same command, then set the keys.

The command opens the quick note window in the Nook that's already running (or starts Nook if it isn't).

### Daily reminder

Off until you turn it on in Settings. You choose the time and get one notification: *"Want to note where you stopped?"*

- At most once a day, and only while Nook is running (in the tray counts).
- If your computer is off or asleep at that time, that day's reminder is skipped.
- If no notification appears, check that notifications are turned on in your system settings (Windows: Settings → System → Notifications).

### Light and dark

Nook follows your computer's light or dark mode. To always use one, go to **Settings → Appearance**. On some Linux desktops the automatic choice may stay light; pick **Dark** there instead.

### Rewards

- Finishing tasks close together plays a rising note each time. Take a longer break and it starts again from the bottom.
- **Big tasks:** click the little stone next to a task to mark it as big. You then hold its checkbox for a moment (mouse, Space or Enter) to complete it, and it gets a bigger celebration.
- **Today's jar:** every task you finish today drops a pebble into the jar on the Today page. It empties at midnight.
- Now and then the dog does a little trick when you finish a task. Turn this off with **Dog surprises** in Settings.
- Ticking the same task again on the same day doesn't replay the sound.

### The dog

A little dog naps at the bottom of the window. Click it to wake it up. It lies still when you are not using Nook. If you'd rather not have it, turn off **Sleeping dog** in **Settings → Appearance**.

### Sound and animations

Finishing a task, saving a checkpoint or clearing your Today list plays a small sound and animation. You can turn sound and animations off separately in Settings. If your system asks for reduced motion, Nook keeps animations off.

---

## Your data

Everything is in one file:

- **Windows:** `%APPDATA%\dev.nook.desktop\nook-data.json`
- **Linux:** `~/.local/share/dev.nook.desktop/nook-data.json`

Settings → **Open data folder** takes you there. **Export data** saves a copy to your Downloads folder.

Nook keeps a backup from each of the last 7 days in the `backups` folder next to it. If the file ever gets damaged, Nook won't touch it. It shows you the problem and offers to restore one of those backups, keeping the damaged file beside it.

## Troubleshooting

- **No sound on Linux (.deb):** install the sound plugins: `sudo apt install gstreamer1.0-plugins-base gstreamer1.0-plugins-good`
- **The shortcut does nothing:** another app may already use it. Settings shows a message if so; pick another one with **Change**. On Linux with Wayland, see [above](#linux-with-wayland-set-the-shortcut-yourself).
- **Nook doesn't open when I click it:** it may already be running in the tray. Clicking it again brings the window back.

---

## For developers

Built with Tauri 2 and plain TypeScript, HTML and CSS (no UI framework). Vite is used only for building.

**Requirements:** Node.js 22+, Rust (stable), and on Linux the WebKitGTK packages listed in `.github/workflows/build.yml`.

```
npm install
npm run tauri dev        # run the app with live reload
npm test                 # data model tests (Node's built-in test runner)
npm run test:rust        # storage tests (atomic writes, backups, recovery)
npx tauri build          # build installers into src-tauri/target/release/bundle
```

GitHub Actions builds the Windows installer, the `.deb` and the AppImage on every push to `main`. To make a release, push a tag such as `v0.1.0`. The files are attached to a draft release that you then publish.

Fonts: Nunito, under the SIL Open Font License (`src/assets/fonts/OFL.txt`).
