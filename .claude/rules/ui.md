---
paths:
  - "src/**/*.css"
  - "src/views/**"
  - "src/fx/**"
  - "src/main.ts"
  - "src/capture.ts"
  - "src/keys.ts"
  - "src/theme.ts"
  - "docs/design/*.html"
---

# Front end

- Colours are CSS variables with `:root[data-theme="dark"]` overrides: never hard-code one; keep both themes at WCAG AA. Known exceptions: project colours in `model.ts` (they are stored data) and confetti in `fx/effects.ts` (it keeps light and dark lists side by side).
- The look is pixel art, and all text is Silkscreen, body included. This was the owner's choice after comparing fonts, so don't suggest a more readable body font unless asked. New UI uses the stepped 2px pixel edges (see `.open-book`, `.card`).
- Both windows run with `--disable-gpu`, so CSS animation is expensive (an infinite loop cost 18-38% CPU). No infinite CSS loops: the dog's sleeping loop runs on a 4 fps timer (`dog-host.ts`) and its moves are timer-stepped canvas frames (`dog.ts`).
- Draw sprites at whole-number scale with smoothing off.
- Theme "system" follows Tauri's window theme, not prefers-color-scheme (unreliable on WebKitGTK).
- Shortcut recording uses `keyCode` (AZERTY), falling back to `code`.
- Refocus after a redraw with `focusQuiet` (views/tasks.ts), never plain `focus()`, or the page jumps.
