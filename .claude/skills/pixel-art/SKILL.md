---
name: pixel-art
description: Generate or edit Nook's pixel art (sprites, dog animation frames, icons) with the PixelLab MCP and put it into the app. Use for any new or changed art asset.
---

Provenance is in `docs/design/pixel/manifest.md`: read it first for the settings that worked (tools, seeds, prompts, sizes).

1. Check `mcp__pixellab__get_balance`, then tell the owner which generations you plan and what they cost before running them.
2. Generate with the palette `docs/design/pixel/palette.png` forced (`color_image_base64`) where the tool takes one, no background, black outline. `animate_image` and `create_image_pixen` take no palette: snap their output to the palette afterwards (nearest colour, redmean; alpha cut at 128).
3. Save raw outputs in `docs/design/pixel/raw/`, the cleaned files next to the manifest, and add one table row per generation (used or not, with cost and why).
4. Copy into `src/assets/pixel/`:
   - `dog.png` is one sheet of 80x64 frames. Append new frames at the end, update the frame list in the `src/fx/dog.ts` comment and the manifest.
   - `spine-tint.png`/`spine-keep.png` must stay in step with `STYLES` in `src/fx/spine.ts`.
5. Draw at whole-number scale with smoothing off, and check both themes with the `app-test` skill.
