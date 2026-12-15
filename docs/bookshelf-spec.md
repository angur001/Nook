# Nook: bookshelf Projects view

Read `SPEC.md` and `gamify-spec.md` first. This replaces the project cards on the **Projects** tab only. All existing features and data must keep working.

`design/shelf-preview.html` is the reference for look and motion. Reuse its sizes and timings. Its data and script are a demo: connect the real app data and match the app's existing components and theme. Where it differs from this file, this file wins: the preview's press state is overridden by its hover state (the table below is right), and its colours are replaced by theme colours (see 2 and 3).

## 1. Layout
- Same centred 720 px column as every other page (SPEC 5), so it lines up with Today. The top bar stays as it is.
- From top to bottom: "Projects" title, shelf, open book.
- Books are centred on the shelf and stand on a plank. With many projects they wrap onto further shelves (row height 310 px).
- New projects are added with the dashed "+" slot after the last book (no "+ New project" button in the top bar: the owner removed it as redundant).
- Leave at least 140 px free at the bottom so the dog never covers content. The treat basket stays on Today only.

## 2. Books
- Pixel spines: four designs (bands, label plate, stars), one per book derived from the project ID like its size (`spineStyle`). The cover is tinted to exactly the project colour; the gold details stay as drawn. The books stand on a pixel wooden plank under every row (dimmed in the dark theme).
- Spine colour = project colour. Name written vertically in Silkscreen, cut with "..." if too long, in dark or light lettering, whichever meets WCAG AA on that colour.
- Width 58 to 72 px and height 190 to 230 px, derived from the project ID so a book never changes size.
- Order = project order. Drag, or `Alt+←` / `Alt+→`, to reorder.

## 3. Open book
- Left page: name, NOW, NEXT, last updated, "+ Checkpoint".
- Right page: the project's task section, as on the project page: add-task field, open tasks with their checkboxes (same component and rewards as elsewhere) and the folded Done section.
- "Open project" leads to the existing full project view (history, rename, archive).
- On start, show the last selected project, otherwise the most recently updated one.
- No projects: empty shelf, the "+" slot and one line: "Add your first project".
- Pages stack vertically in a narrow window.
- It is a pixel book (look: `docs/design/pixel-openbook-preview.html`): a hard cover in the project colour round the two pages, a fold between them, stacked page edges, and a gold ribbon bookmark. NOW and NEXT are written on ruled lines.
- The pages are paper in both themes: the light card colour `#FFFBF5` with the light theme's text colours (the preview's `#F3E6D6` fails WCAG AA for terracotta and honey text).

## 4. Motion
| Moment | What happens | Duration | Easing |
|---|---|---|---|
| Hover in (closed book) | Up 10 px, tilt -2°, shadow, 8% brighter | 180 ms | `cubic-bezier(.2,.8,.2,1)` |
| Hover out | Settles back | 260 ms | `ease-in-out` |
| Hover, after 350 ms | "Next: ..." tag fades in above the book | 150 ms | ease-out |
| Leaving | Tag disappears, no delay | 100 ms | default |
| Press | Dips and shrinks to 98% | 80 ms | default |
| Select | New book rises to 18 px with a small overshoot | 220 ms | `cubic-bezier(.34,1.45,.64,1)` |
| Deselect | Previous book settles | 260 ms | `ease-in-out` |
| Pages out | Fade out | 90 ms | default |
| Pages in | Fade in, rise 8 px | 220 ms | `cubic-bezier(.2,.8,.2,1)` |
| App start (once, not on tab change) | Books drop in, 40 ms apart | 320 ms each | overshoot |
| New project | Its book drops into place | 320 ms | overshoot |

Rules:
- The hit area (the button) never moves; only the spine inside it does. This prevents hover flicker at the edges.
- The selected book does not react further to hover and shows no tag.
- Clicking quickly between books: the last click wins, nothing queues.
- Clicking the selected book again opens its project page.
- Hover effects only on devices with a mouse or trackpad (`@media (hover: hover)`).
- Animate only `transform`, `opacity`, shadow and filter. No animation libraries, nothing loops.
- Animations off or "reduce motion": no movement; the selected book gets an outline.
- No sounds on hover.

## 5. Keyboard
- Tab reaches the shelf once; Left and Right move between books; Enter or Space selects, and on the selected book opens its project.
- Keyboard focus shows the same lift and tag as hover, plus a visible outline.

## Done when
- [ ] The column lines up with the Today view when switching tabs.
- [ ] Moving the mouse slowly along a book's edge causes no flicker.
- [ ] Every row of the motion table matches the preview.
- [ ] 15 projects wrap cleanly and stay usable.
- [ ] Everything works by keyboard and with animations off.
