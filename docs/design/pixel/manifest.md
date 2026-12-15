# Pixel art manifest

Every PixelLab generation for the pixel overhaul. Raw outputs are in `raw/`; the files next to this one are what the previews use.

Shared palette: `palette.png` (20 colours: the theme colours from `src/styles.css` plus golden-retriever tones `#f3dca8`, `#b8784a`). It was passed as `color_image_base64` (forced palette) to every generation below.

| Date | File | Tool | Settings | Cost | Notes |
|---|---|---|---|---|---|
| 2026-12-13 | `raw/dog-sleep.png` (80x64) | create_image_pixflux | "cute golden retriever puppy sleeping curled up, lying down, eyes closed, fluffy ears, side view, cozy"; side view, black outline, basic shading, medium detail, seed 7, no background | 1 | Used as is: `dog-sleep.png`. Faces the viewer more than side-on. |
| 2026-12-13 | `raw/jar.png` (48x64) | create_image_pixflux | "empty glass jar with a wooden cork lid, clear glass, small highlight, front view, simple cute item icon"; side view, black outline, basic shading, low detail, seed 7, no background | 1 | `jar.png` = raw jar with its cream glass inside and floor made translucent (alpha 60 and 110), so pebbles show through. |
| 2026-12-13 | `raw/logo.png` (32x32) | create_image_pixflux | "tiny cozy house icon with a warm glowing window and a small heart, rounded roof, cute app logo, front view"; black outline, flat shading, low detail, seed 7, no background | 1 | Used as is: `logo.png`. |
| 2026-12-13 | `raw/dog-awake-key.png` (80x64) | create_image_pixflux (img2img from `dog-sleep.png`, strength 170) | "same cute golden retriever puppy lying down, now awake: head lifted up, eyes wide open, ears perked, happy surprised face"; black outline, seed 7, forced palette | 1 | Not used: eyes open but the head stayed down and the face read as sad. |
| 2026-12-13 | `raw/dog-wake/frame_0-8.png` (80x64) | animate_image (first frame `dog-sleep.png`, 8 frames) | "sleeping puppy wakes up: lifts its head, opens its eyes, ears perk up, looks around happily, stays lying down"; seed 7, no background | 1 | Frame 0 is the input. animate_image takes no palette, so frames came back with ~30 colours: `dog-wake/` holds them snapped to `dog-sleep.png`'s colours + `palette.png` (nearest colour, redmean). The preview plays 1-2-3-4-3-5-6-7-8-7-8-1-0 (~3 s): 4 is a glance, 8 a drowsy blink. |
| 2026-12-13 | `raw/dog-tilt-try1/frame_0-4.png` (80x64) | animate_image (first frame `dog-wake/frame_7.png`, 4 frames) | "puppy lying down tilts its head to one side curiously, one ear flops, then holds the tilt; stays lying down, body still"; seed 7 | 1 | Not used: the head barely tilts, reads as a sleepy blink. |
| 2026-12-13 | `raw/dog-tilt/frame_0-4.png` (80x64) | animate_image (first frame `dog-wake/frame_7.png`, 4 frames) | "head tilt: the puppy rotates its whole head sideways about 20 degrees to its right, like a curious dog hearing a sound, eyes stay wide open, one ear lifts; body stays still lying down"; seed 21 | 1 | Snapped into `dog-tilt/`. 2 is a wink, 3-4 the tilt with an ear up. Replaces the spin surprise. Preview: wake to frame 7, tilt, hold, back, fall asleep (~3.3 s). |
| 2026-12-13 | `raw/dog-yawn/frame_0-6.png` (80x64) | animate_image (first frame `dog-sleep.png`, 6 frames) | "sleeping puppy yawns with eyes closed: mouth opens wide, tongue curls, head stretches up a little, then mouth closes and it settles back to sleep; stays lying down"; seed 7 | 1 | Snapped into `dog-yawn/`. 2-3 mouth open, 4 smile, 5-6 settling. Replaces the leaf surprise. Preview ~1.8 s. |
| 2026-12-13 | `raw/spines.png` (128x128) | create_image_pixflux | "four tall narrow hardcover book spines standing upright side by side, front view, each with a plain light grey cloth cover and a different simple gold decoration: two thin bands near top and bottom, a small label plate at the top, a little star at top and bottom, ribbed bands at the top; the long middle of each spine is plain and empty"; side view, black outline, basic shading, low detail, seed 7, no background, no forced palette (greys needed for tinting) | 1 | Four 20x108 designs at x = 12, 40, 68, 96. Split into `spine-tint.png` (greys rescaled so the cover grey is white, multiplied by the project colour) and `spine-keep.png` (gold and white details). `pixel-shelf-preview.html` slices them to any book size. |
| 2026-12-13 | `raw/plank.png` (128x16) | create_image_pixflux | "long horizontal wooden bookshelf plank seen from the front, warm honey brown wood grain, lighter top edge, darker bottom edge, simple and tileable"; side view, lineless, basic shading, low detail, seed 7, forced palette | 1 | `plank.png` as is (end caps); `plank-tile.png` = columns 4-123, repeats without seams. Dimmed with a CSS filter in the dark theme. |

Not generated:
- The easter egg's heart (11x10 art pixels, `fx/dog-host.ts`) is placed pixel by pixel in code, coloured from the theme variables (`--terracotta-dark` outline, `--terracotta` fill, `--rose` shine). The dog's hop reuses sheet frame 7 drawn 2-3 art pixels higher, then the yawn's smile (16-18).
- Heading font: Silkscreen (SIL OFL 1.1), from github.com/google/fonts, in `fonts/` with its licence. Pixelify Sans was compared and dropped (its 5 reads as an S).

Owner's verdict on the style test (2026-12-13): Silkscreen headings, keep the light rim round sprites in dark, keep this dog for now.

## In the app (2026-12-13)
App copies are in `src/assets/pixel/`, built from the files here:
- `dog.png`: one 1520x64 sheet of 80x64 frames: 0-8 = `dog-wake/` (0 asleep), 9-12 = `dog-tilt/` 1-4, 13-18 = `dog-yawn/` 1-6. Played by `src/fx/dog.ts`.
- (Removed 2026-12-15 with the jar) `jar-back.png` (translucent glass, alpha x0.6) and `jar-front.png` (opaque outline, lid, shine), split from `jar.png` so the pebbles sit between them and stay clear in the dark theme.
- `logo.png` (48x48, the dog in a nook since 2026-12-14), `star.png`, `spine-tint.png`, `spine-keep.png` as here; `shelf-row.png` = `plank-tile.png` at the bottom of a 120x155 tile (one 310px shelf row at 2x).

## Combo stars and the dog logo (2026-12-14)

| Date | File | Tool | Settings | Cost | Notes |
|---|---|---|---|---|---|
| 2026-12-14 | `raw/star.png` (16x16) | create_image_pixen | "small five-pointed gold star icon, warm golden yellow with a light highlight, dark brown outline, cute sparkle collectible"; single color outline, low detail, seed 7, no background | 1 | Pixen takes no palette: `star.png` = raw snapped to `palette.png` (nearest colour, redmean; alpha cut at 128). Thrown instead of confetti at the top combo step, at 1x or 2x. |
| 2026-12-14 | `raw/logo-dog-try1.png` (48x48) | create_image_pixflux | "app logo icon: a cute golden retriever puppy sleeping curled up inside a cozy rounded arched nook alcove, terracotta arch frame, warm cream glow inside, small cushion under the puppy, front view, centered, simple and readable"; side view, black outline, basic shading, low detail, seed 7, no background, forced palette | 1 | Used as is: `logo.png` (the old house is now `logo-house.png`). App icon: 20x nearest-neighbour into a 1024 canvas (`src-tauri/icons/source.png`), then `npx tauri icon`; the 32x32 size comes out soft (48 art pixels in 32). |

## Treat basket (2026-12-15)

Replaces Today's jar. 8 generations.

| Date | File | Tool | Settings | Cost | Notes |
|---|---|---|---|---|---|
| 2026-12-15 | `raw/basket.png` (56x48) | create_image_pixflux | "empty round woven wicker basket, wide open top showing the dark empty inside, thick woven rim, no handle, front view slightly from above, simple cute item icon"; low top-down, black outline, basic shading, low detail, seed 21, no background, forced palette | 1 | Used as is: `basket.png`. |
| 2026-12-15 | `raw/basket-try1.png` (56x48) | create_image_pixflux | same, seed 7 | 1 | Not used: darker, the weave is less clear. |
| 2026-12-15 | `raw/treat.png` (20x20) | create_image_pixen | "bone-shaped dog biscuit treat, tilted diagonally, plain baked light brown cookie, thick dark brown outline, small light highlight, simple cute icon"; single color outline, low detail, seed 7, no background | 1 | Came out orange, too close to the golden one: `treat.png` is recoloured by brightness to `#3e2f28 #8e6446 #c99c70 #f3dca8`. |
| 2026-12-15 | `raw/treat-golden.png` (20x20) | create_image_pixen | "shiny golden dog bone, tilted diagonally, bright gold with a white sparkle highlight, thick dark brown outline, simple cute icon"; same settings | 1 | `treat-golden.png`: recoloured to `#3e2f28 #b07a20 #f2c043 #fffbf5`. |
| 2026-12-15 | `raw/dog-mouth/frame_0-4.png` (80x64) | animate_image (first frame `dog-wake/frame_7.png`, 4 frames) | "puppy lying down looks up excitedly and opens its mouth very wide to catch a treat, tongue out, eyes wide open and happy, holds the mouth wide open; body stays still lying down"; seed 7 | 1 | 1, 2 and 4 snapped into `dog-mouth/`. |
| 2026-12-15 | `raw/dog-eat-try1/frame_0-8.png` (80x64) | animate_image (first frame `dog-wake/frame_7.png`, 8 frames) | "puppy lying down happily chews food: cheeks puff, jaw moves up and down munching, eyes squint with joy, then licks its lips with its tongue; body stays still lying down"; seed 7 | 1 | Not used: reads as falling asleep. |
| 2026-12-15 | `raw/dog-eat/frame_0-8.png` (80x64) | animate_image (first frame `raw/dog-mouth/frame_1.png`, 8 frames) | "happy puppy munching a biscuit: mouth closes with both cheeks puffed out full of food, chews with big jaw movements, mouth closed then open then closed, crumbs; eyes stay happily closed, body still"; seed 21 | 1 | 3, 4, 5, 6 and 8 snapped into `dog-eat/`. |
| 2026-12-15 | `raw/dog-lick/frame_0-8.png` (80x64) | animate_image (first frame `raw/dog-mouth/frame_1.png`, 8 frames) | "dog eating: jaw chews quickly, mouth shuts with bulging cheeks, smiles while chewing, then licks its nose with a pink tongue; eyes closed in joy, body still"; seed 7 | 1 | Only 1 used: `dog-eat/lick.png`. |

In the app: `basket-back.png` is `basket.png`; `basket-front.png` is its part below the front edge of the opening, drawn over the treats. `dog.png` is now 28 frames (2240x64): 19-21 = `dog-mouth/` 1, 2, 4; 22-26 = `dog-eat/` 3, 4, 5, 6, 8; 27 = `dog-eat/lick.png`.
