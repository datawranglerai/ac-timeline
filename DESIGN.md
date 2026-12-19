# Design

## Source of truth
Active · 19 December 2026. The single-page Animus timeline and memory archive use [the V3 CSV](data/Assassin%27s%20Creed%20Timeline%20-%20Data%20V3.csv) (154 memories in this edition). The design follows the [explorer](index.html), [existing tokens](src/styles.css), local character artwork, desktop and phone browser baselines and the approved Memory Threads concept.

## Brand
The Animus Archive: a cinematic, considered historical field guide. Ink, antique gold, editorial serif headlines, restrained technical annotations. Trust comes from showing source labels, approximate dates, dataset limits, and explicit time compression. Avoid neon dashboards, excessive effects, and invented lore.

## Product goals
Make all supplied memories explorable, including the distant Isu era. Enable era navigation, continuous pan/zoom, game/category/character filters, search, and readable event details. Newly appended CSV records should appear without code changes. This is a fan-made dataset explorer, not an assertion that the supplied data already covers every game or event.

## Personas and jobs
Fans browse connections between games; lore enthusiasts locate characters and artifacts; the dataset owner adds new records. Desktop supports broad exploration; mobile supports focused browsing and details.

## Information architecture
One page: primary navigation, cinematic introduction, era navigation, filter toolbar, timeline/chronological-list switch, overview navigator, a chronological full-body character journey gallery with a shared lifespan strip, curated entry points, footer. Memory details use an accessible modal drawer that leaves the selected timeline point exposed. An About dialog explains sources and the scale.

Visitors enter Memory Threads from the toolbar or a memory’s **Connected memories** section. One thread at a time guides the timeline and list. Each stop explains the relationship and links back to the full memory. At an intersection, switching threads keeps the same memory. Exiting restores the previous search, filters, view, time scale and position.

## Design principles
History before interface chrome. Show the whole story, then reveal detail as users zoom. A segmented overview compresses empty centuries and gives populated periods room; a labeled linear alternative and real date labels preserve clarity. Never silently correct source dates or invent missing titles.

## Visual language
Background #111715, panel #18201d, warm text #edece4, muted text #a0aaa1, gold #c6ac79. Era colors: gold, sage, blue-gray, terracotta, muted violet, warm gray. Serif display type with clean sans UI and monospaced dates. Spacious 8px rhythm, fine rules, small radii, quiet hover states. Cinematic historical hero art is decorative, never evidence. SVG icons and plotting primitives are local assets/code.

## Components
The thread picker groups stories by theme. The active guide uses the gallery artwork, a short connection note, previous and next controls, and a sequence of selectable stops. The sequence shows reading order. Only the chart represents elapsed time. Antique gold curves connect linked memories, with dashes and a text label for gaps in the record. Nearby stops have individual targets and fine leader lines back to their dates. Dim the remaining points while following a thread. Grouping by proximity alone is labelled “Memories in this period”.

Shared buttons, segmented controls, filter popovers with native checkbox/select affordances, event markers, lane labels, memory drawer, chronology cards, era buttons, and overview brush. Media-backed markers use consistent 256px transparent headshots on matching ink-green circular backplates. Shared points show up to two distinct portraits; count badges continue to mean memories. Dense adjacent portraits may stagger vertically while retaining their exact time coordinate. Unmatched or failed portraits retain the original symbols. A horizontal character gallery includes every supplied identity and uses optimized transparent full-body art. Cards show sourced birth/death labels and sort by birth or earliest dated presence. A restrained four-row (two-row on mobile) lifespan strip follows the cards in view: solid physical-life segments, dashed incomplete/continued presence, open uncertain endpoints, and a shared year axis. Hover/focus highlights overlapping records; selecting a row opens its dates and sources. Compression is limited to empty gaps between physical spans, so Kassandra’s long physical life remains proportional. Cards with records open that person’s complete journey; cards without records show “No memories yet” and open an artwork preview without fabricated dates or changes to the current timeline. CSS custom properties own tokens. Data metadata generates filter options and counts.

## Accessibility
Target WCAG 2.2 AA: visible focus, labeled controls, keyboard equivalents for pan/zoom, touch targets, semantic buttons, dialogs with focus restoration, polite status announcements, reduced-motion support, and a chronological list alternative. No essential hover-only information; color always has a text equivalent.

## Responsive behavior
On compact screens, a disclosure opens the sequence vertically. Keep the current stop, previous and next actions, and exit available with it closed. Preserve the existing mobile drawer and its focus on the selected point.

At <=1000px tighten margins and hero; at <=700px stack hero metadata, simplify navigation, wrap filter controls, retain a scrollable era strip, and use a compact timeline with optional chronology view. The page must not overflow horizontally. Contextual memory panels occupy the side opposite the selected point; below 900px they occupy the space above or below it and scroll internally.

## Interaction states
Initial loading and fetch/parse errors are explicit with retry. Only a search/filter with no matching records uses the full no-match state. An empty date window retains the chart's geometry, axes, overview, and all navigation controls, with a quiet overlay offering to fit matching memories without clearing filters. Fast wheel input is accumulated and bounded per animation frame; reversals cancel and discrete navigation changes discard pending gestures. Interrupted drags release pointer capture. Selected filters show counts. Zoom is clamped; buttons disable at limits. Details preserve approximate dates, blank fields, and source labels. Opening a timeline memory or group dims the surrounding page but leaves a soft, unblurred spotlight on the actual selected marker, with a slow white pulse. Reduced motion keeps a steady glow and uses static GIF posters. Character GIFs load only in an open memory, with pause/play, per-character choices for shared records, and focus-preserving controls. Closing frees the animated media. Failed assets use stable session fallbacks instead of repeated retries during navigation. Paging memories updates the spotlight when the corresponding point is visible; closing removes it and restores focus. List-only memories use the standard drawer. Network is required only for initial local file loads; fonts have system fallbacks.

## Content voice
Inviting, succinct, lore-aware. Use “memories” for records, while explaining the dataset plainly. “All eras”, “Explore this era”, and “Reset view” are direct actions. Display BCE/CE explicitly and c. for approximate years. No false real-time connection or invented system status.

## Implementation constraints
Curated sequences in `src/thread-data.js` refer to permanent CSV identifiers. A relationship draws its evidence from the linked memories. Omit an incomplete thread rather than bridging missing evidence. Elapsed years skip year zero and retain date uncertainty. Never calculate an interval from an undated plotting position.

Dependency-free browser ES modules, HTML, CSS, and SVG; Node built-ins for local development/build/testing. This matches the existing static repository and permits static hosting without a chart license or CDN runtime. Individual character filters include both solo and shared memories, with explicit name aliases and unknown participants preserved. Event CSV values remain authoritative for event points; biography metadata is separately sourced and does not silently reuse speculative deaths or overwrite event dates. Each biography has source URLs, explicit unknowns, and notes for calendar conflicts, long life, suspension, and stored consciousness; a shared dataset path keeps runtime, downloads, build, and tests aligned. Points use Year/Era; a missing Era may be recovered from a matching signed Real Year with visible disclosure. Location and recorded Start/End fields remain available in details and search without changing the point-based chart. Test CSV parsing, date conversion, filtering, scale invertibility, zoom bounds, and real-data loading. Verify browser interactions at desktop/mobile sizes, keyboard access, and console errors.

## Open questions
- [ ] Dataset owner to review thread membership as new memories are added. A new memory can join several stories or stand alone.
