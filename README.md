# The Animus Archive

A single-page Assassin’s Creed timeline built around `data/Assassin's Creed Timeline - Data V3.csv`. A cinematic introduction leads into an interactive historical atlas, with memory details and a chronological archive.

## Run locally

Requires Node.js 20 or newer. No package installation is necessary.

```sh
npm run dev
```

Open **http://127.0.0.1:5173**. Reload after editing the code or CSV. To use another port, run `npm run dev -- --port 5174`. Serve over HTTP; opening `index.html` as a local file will block module/CSV loading in most browsers.

## Explore

- Drag to pan; scroll, use the zoom buttons, or press **+ / −** while the chart is focused.
- Use **← / →** to pan and **Home** to reset the focused chart.
- Jump between eras or adjust either handle in the overview navigator.
- Combine game, category, and character filters. Search includes titles, descriptions, characters, games, locations, and sources; **/** focuses search.
- Select a memory for its description, date, character, game, location, recorded start/end dates, and source. Numbered groups open all their memories and offer a closer view.
- Open **Memory threads** beside the filters or **Follow this thread** under a memory’s **Connected memories**. You can follow the Spear of Leonidas across six memories, for example, or switch to Kassandra’s journey when Myrrine gives her the Spear.
- Timeline markers and Memory Threads use small previews of the individual memories. A numbered group shows up to two thumbnails. The full still loads when you open a memory.
- **Scene** identifies an image from the event. **Related image** identifies a character, place or object that illustrates it. The caption credits the actual work and names the publisher, artist or capture source where known. Select the picture for the local full-size version or use the links to view its source page and original file.
- The **Walk in their footsteps** gallery includes all 24 supplied characters. Cards open a character’s timeline, or an artwork preview marked **No memories yet** when their timeline entries have not been added. Individual character filters and follow actions include memories shared with other characters.
- Character cards show sourced birth/death dates and are ordered by birth, or earliest known presence if birth is undated. **Lifetimes in view** aligns the visible cards on one shared scale, revealing overlaps and gaps as the gallery scrolls. Hover/focus highlights overlapping records; select a lifespan for its sources.
- Switch to the chronological list for an alternative to the chart.
- **Reset view** restores the full date range and retains filters. **Clear filters** retains the date range.
- Empty periods keep the chart, zoom/pan controls, and overview available. **Show matching memories** returns to the records matching your current filters. Fast wheel input is combined and bounded per frame; changing the view, filters, or scale cancels pending gestures.

The **Adaptive** scale gives long, unrecorded gaps a smaller visual footprint. Each gap over 2,000 years occupies the width of 240 ordinary years and is shown with a striped break. It is deliberately not a uniform time axis. **Linear** uses uniform spacing. BCE and CE are adjacent without a historical year zero.

The gallery’s separate lifespan strip uses thin solid lines for dated life and dashed lines for incomplete records or continued consciousness. Unknown endpoints stay open at the last dated evidence; they never become inferred deaths or extend to today. Empty gaps over 2,000 years can be compressed to 120 effective years and are marked with `//`. Physical lifespans themselves are not compressed internally. Approximate dates use `c.`, and Juno’s Isu-calendar birth remains unconverted.

Biography metadata lives in `src/lifespan-data.js`, with source links and notes for every character. It is separate from the event CSV: for example, the Fryes’ speculative 1917 death and Eivor’s speculative 920 death are not treated as confirmed lifespans; Basim’s biography uses the sourced c.844 estimate. These decisions are explained through **About these dates** and the individual source panels. Ubisoft materials and the linked character-reference wikis provide the evidence; unknowns remain unknown.

## Follow a thread

Gold curves connect memories on the chart. A dashed section marks a gap in the record, such as the missing history of the Spear between Herodotos and Layla. Where points crowd together, a fine line marks the original year. The controls above the chart give each stop equal room. On a phone, open **All memories** to see the sequence vertically.

Use **Previous**, **Next**, the left and right arrow keys in the guide, or an individual stop to move through a story. **Open memory** shows the full account, neighbouring memories and sources. The list view follows the same sequence. **Fit thread** brings all stops back into view. **Exit thread** or Escape outside a dialog restores your previous filters, view, scale and position.

## Extend the dataset

Append rows to `data/Assassin's Creed Timeline - Data V3.csv`, retaining its header. The shared `DATASET_PATH` in `src/data.js` controls the live app, About download, build and dataset tests. When renaming the CSV, also update the visible download link and the structured data in `index.html`. The discovery tests check that all three paths agree.

```csv
Year,Approx,Era,Real Year,Start,End,Category,Character,Game,Location,Source,Title,Image,Description,Date Status,Memory ID,Image Alt,Image Kind,Image Work,Image Credit,Image Source,Image Original
```

Give each new memory an unused permanent ID, e.g. `mem-155`. Keep it with the same memory when editing or reordering rows. Update the matching row in [the audit ledger](data/audit/records.json). Older CSVs and blank IDs still load with generated identifiers. Invalid and duplicate IDs produce warnings. Only unambiguous permanent IDs can join threads.

The [thread catalogue](src/thread-data.js) contains curated sequences in reading order. For each step, `id` points to a memory, `label` names the stop, `relation` describes the connection from the previous stop and `note` explains it. The first step introduces the thread. Use `gap: true` for missing history and `character` for optional character artwork in the thread guide. Both memories supply the sources for a link. List any additional supporting memory IDs in `evidence`. A missing step hides the incomplete thread, and the catalogue test catches broken references before deployment.

`Year` is a positive integer and `Era` is `BCE` or `CE`. `Approx` accepts `TRUE` or `FALSE`. The timeline point comes from `Year` and `Era`. If `Era` is blank, a signed `Real Year` with the same magnitude supplies it; this inference is disclosed in the app. An invalid or contradictory fallback never silently replaces an explicit date. `Start` and `End` are preserved and displayed as recorded dates in the details, including signed BCE years; they do not move the year-based point or create duration bars. `Date Status` is optional. Set it to `Undated` when no event date is established: the app labels the numeric year as a plotting position in markers, lists and details. Leave `Start` and `End` blank in those rows. Do not turn year-only evidence into a fabricated 1 January date. `Location` appears in details and is searchable. Quote CSV fields containing commas, quotes, or line breaks; double any quote within a quoted field.

Filters, counts, bounds, and compressed gaps update automatically on reload. Optional blank values receive explicit fallbacks. Invalid dates are skipped with a visible warning. Sources are attribution text; URLs are not invented from source labels. Imported rows can still use a relative path or an HTTP(S) URL for `Image`.

### Memory imagery

For the published archive, use an existing game capture, official artwork, film still or published comic panel. Check the source and compare it with the memory before choosing it. Keep the original framing. Use a distinct image for each memory.

- Set `Image` to `assets/memories/<Memory ID>.webp`. Save a smaller copy under `assets/memories/thumbs/` with the same filename. The build includes both. Keep full images at up to 1,200 pixels wide and thumbnails at 224 pixels wide. Avoid enlarging a small source.
- Write a factual `Image Alt` description. Set `Image Kind` to `scene` for the depicted event or `subject` for a related illustration. For a related image, the caption also displays this description.
- Record the title the image comes from in `Image Work` and identify the creator or publisher in `Image Credit`. Use `Image Source` for the original file’s attribution page and `Image Original` for the full-resolution file. Keep the memory’s lore citations in `Source`.
- The [audit ledger](data/audit/records.json) mirrors the published fields. The dataset tests check the links, local files and duplicate images. Test the visual match separately.

V3 includes Shadows, with Naoe, Yasuke, and the Artefacts category. Record counts, game counts, and date bounds are derived from the current CSV. The timeline preserves the supplied chronology rather than claiming complete coverage or verifying the underlying lore.

The [December 2026 chronology update](docs/data-audit.md#chronology-update--18-december-2026) brought the archive to 154 memories across 28 titles. The [record ledger](data/audit/records.json) preserves the original rows, corrections, sources and proposal IDs. The [November audit](docs/data-audit.md#dataset-audit--13-november-2026) and [prose review](docs/data-humanization.md) document the earlier 126-memory edition.

## Build and verify

```sh
npm test
npm run check
npm run build
npm run preview
```

Deploy the contents of `dist/` to any static host. The build includes the authoritative CSV and local assets. When the CSV changes, rebuild before publishing.

Unit tests exercise CSV edge cases, source records, filtering, chronological boundaries, scale inversion, compressed gaps, and viewport bounds. The check command validates JavaScript syntax, local asset references, and HTML IDs. This project uses JavaScript rather than TypeScript and has no runtime dependencies.

The deployment tests validate that every row of the current CSV loads with unique memory IDs and its source dates and metadata intact. Detailed parser and character-matching regressions use fixed examples, so adding records, characters, games, or editorial corrections does not require updating hardcoded dataset totals. Invalid dates or skipped rows still fail validation; disclosed recovery of a missing era from a matching signed year remains supported.

An optional Playwright suite checks desktop/mobile layouts, filters, search, zoom, pan, detail dialogs, data failures, and future CSV additions. It also stress-tests thousands of wheel events in adaptive and linear scales, empty-period recovery, input reversals, and interrupted navigation. If Playwright and its Chromium browser are already installed:

```sh
# Keep the development server running in another terminal.
npm run test:browser
```

To reuse a separate Playwright installation, set `PLAYWRIGHT_MODULE` to its absolute `index.mjs` path. `BROWSER_EXECUTABLE` can point to an existing Chromium executable; `TEST_BASE_URL` changes the server URL. Playwright is only a verification tool and is not bundled with the app. Screenshots are saved to the ignored `output/` directory.

## Publish with GitHub Pages

The entire app can run on GitHub Pages: JavaScript, CSV data, images, and GIFs are static files. No backend or package installation is required. Relative URLs support both the repository path `/ac-timeline/` and a custom domain.

The [deployment workflow](.github/workflows/pages.yml) runs unit tests, syntax/asset checks, and the production build on pull requests to `main`. Pushes to `main` also publish `dist/` through GitHub Actions. Deployment only runs after the build succeeds; feature branches and pull requests cannot publish. Future CSV, artwork, and code updates deploy through the same workflow.

To activate hosting:

1. Open [Settings → Pages](https://github.com/datawranglerai/ac-timeline/settings/pages) and choose **GitHub Actions** under **Build and deployment → Source**. Public repositories support Pages on GitHub Free; a private repository requires a [supported paid plan](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
2. Merge this workflow and the app into `main`. Follow **Deploy to GitHub Pages** in the repository’s **Actions** tab. To redeploy without a commit, choose **Run workflow** with the `main` branch.

The default Pages address **https://datawranglerai.github.io/ac-timeline/** redirects to **https://assassinscreed.fyi/**. The workflow also links to the deployed site. `dist/` is generated in Actions and does not need to be committed.

## Search visibility

The [sitemap](https://assassinscreed.fyi/sitemap.xml) lists the homepage. Filters, memories and character journeys are views within that page. The title, summary, preview metadata, `WebSite` and `Dataset` structured data and CSV download are available without JavaScript. [robots.txt](https://assassinscreed.fyi/robots.txt) keeps the public site open to all crawlers, including search and training bots. If the domain changes, update `index.html`, `robots.txt`, `sitemap.xml` and `tests/discovery.test.js` together.

After deployment, use the verified property in [Google Search Console](https://search.google.com/search-console/) to submit `https://assassinscreed.fyi/sitemap.xml` and inspect the homepage. Compare clicks, impressions and queries in the Performance report over equal periods before and after publication. Check GoatCounter referrers for search and chatbot visits. Some clients omit referrers, so these counts can miss visits.

## Traffic and interaction analytics

The async GoatCounter script in `index.html` sends pageviews to [the project’s dashboard](https://ac-timeline.goatcounter.com/). Its endpoint is `https://ac-timeline.goatcounter.com/count`. It sends one initial pageview; opening dialogs, scrolling to sections, and changing the timeline do not create additional pageviews.

`src/analytics.js` records the following deliberate interactions using the [GoatCounter event API](https://www.goatcounter.com/help/events):

| Event names | What they measure |
| --- | --- |
| `enter-timeline`, `view-timeline`, `view-list` | Entering the explorer and selecting a view |
| `era-*`, `discover-isu`, `discover-mirage`, `discover-shadows` | Era selections and discovery cards |
| `memory-open`, `memory-cluster-open`, `random-memory` | Opening individual/grouped memories and choosing a random memory |
| `character-*`, `character-follow` | Character gallery journeys and following a character from a memory |
| `filter-games`, `filter-categories`, `filter-characters` | Changes to each filter dimension |
| `scale-adaptive`, `scale-linear` | Time-scale selections |
| `about-open`, `help-open` | About and help dialogs |
| `download-csv`, `support-coffee` | CSV downloads and Buy Me a Coffee clicks |

Events use `no_session: true` to count repeated actions, while pageviews retain GoatCounter’s default session handling. Filter events describe the filter dimension, not its selected values. Search text, individual memory contents, continuous zoom/pan gestures, and hover activity are not sent as custom events. A random-memory click also opens a memory, so it records both the initiating action and the resulting memory open.

Click delegation covers dynamically recreated modal links without rebinding. Up to 25 early events wait for the async script; blocked or failing analytics cannot interrupt the timeline. [Localhost and common private-network visits are ignored by GoatCounter by default](https://www.goatcounter.com/help/skip-dev); this app does not enable `allow_local`.

Run `npm run test:analytics` against a running local server, with the same optional Playwright environment variables described above. These checks use a small fixture dataset and an intercepted tracker, verify event counts and blocked/delayed-script behavior, and never submit events to the production dashboard.

## Project structure

- `index.html` — page structure and accessible controls.
- `src/app.js` — rendering, interactions, grouping, details, and navigation.
- `src/thread-model.js` and `src/thread-view.js` — thread membership, evidence, elapsed time, chart geometry and guided navigation.
- `src/ui.js` — shared SVG icons and HTML escaping.
- `src/analytics.js` — best-effort GoatCounter events and delegated click tracking.
- `src/data.js` — CSV ingestion, normalized events, search, and filters.
- `src/memory-images.js` — memory thumbnails, stills, image credits and source links.
- `src/characters.js` — explicit character aliases and portrait, GIF, poster, and full-body media paths.
- `src/lifespan-data.js` — sourced biography dates, uncertainty, and continuity notes.
- `src/lifespan-model.js` — chronological ordering, overlap checks, and the shared lifespan scale.
- `src/timeline-model.js` — time scales and viewport math.
- `src/styles.css` and `src/threads.css` — responsive design, visual tokens and Memory Threads.
- `DESIGN.md` — maintained product and design decisions.
- `assets/` — insignia, optimized artwork, and [artwork provenance](assets/README.md).
- `assets/avatars/` — preserved uploads plus [prepared character artwork](assets/avatars/README.md).
- `tests/` — unit and optional browser verification.

The app starts at `index.html`. Earlier AmCharts/D3 experiments are preserved in Git history.

Assassin’s Creed belongs to Ubisoft. This is an independent fan project. The hero is the project creator’s PS5 screenshot from Assassin’s Creed Mirage. The discovery cards use their PS5 captures from Valhalla, Mirage, and Shadows; the latter two cards filter the timeline to the corresponding game and historical era. Google Fonts supplies the display/UI fonts with local system fallbacks if unavailable.
