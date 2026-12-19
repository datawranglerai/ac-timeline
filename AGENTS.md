# The Animus Archive

This is the source for [assassinscreed.fyi](https://assassinscreed.fyi/), an independent Assassin’s Creed chronology. The site helps readers follow people, artefacts and events across games and centuries. The UI calls each event a **memory**.

## Start here

- Run `git status --short --branch` and check recent commits. Preserve existing work. Pushes to `main` publish through [GitHub Pages](.github/workflows/pages.yml). Leave commits and deployment to the user unless requested.
- Use Node.js 20+ and `npm run dev`. Open `http://127.0.0.1:5173/#explorer`. Serve over HTTP so browser modules and the CSV load. No package installation is needed.
- Keep the app static and dependency-free. Use relative asset paths. The build recreates `dist/` from scratch. Keep local screenshots and review files in `output/`. Both directories are ignored.
- Consult [README.md](README.md) for setup and the CSV schema, [DESIGN.md](DESIGN.md) for interface decisions and [CHANGELOG.md](CHANGELOG.md) for recent work. Derive counts from the current files.

## Where to work

| Area | Files |
| --- | --- |
| Page, interactions and styling | `index.html`, `src/app.js`, `src/ui.js`, `src/styles.css` |
| CSV loading, search, filters and time scale | `src/data.js`, `src/timeline-model.js` |
| Memory Threads | `src/thread-data.js`, `src/thread-model.js`, `src/thread-view.js`, `src/threads.css` |
| Character aliases and independently sourced lifespans | `src/characters.js`, `src/lifespan-data.js`, `src/lifespan-model.js` |
| Memory artwork and credits | `src/memory-images.js`, [artwork provenance](assets/README.md) |
| Optional GoatCounter tracking | `src/analytics.js`. Keep raw searches and memory contents out of analytics. |

## Editing the chronology

1. **Use the active CSV.** `DATASET_PATH` in `src/data.js` points to `data/Assassin's Creed Timeline - Data V3.csv`. Several older copies have similar names. Append new rows and preserve file order. The app sorts by year.
2. **Keep IDs permanent.** Assign an unused `mem-NNN` ID once and retain it through edits. Use canonical participant names separated by semicolons. A name in the description alone won’t appear in character filters.
3. **Update the [audit ledger](data/audit/records.json) alongside the CSV.** For the first 110 records, preserve `original` and update `changes`. For later entries, mirror the full row in `additions[].row` with its one-based `publishedRecord`, excluding the header. Keep `descriptionFinal`, evidence and uncertainty in sync. See [the audit](docs/data-audit.md) and [integrity tests](tests/dataset-integrity.test.js).
4. **Preserve uncertainty.** Use positive `Year`, `BCE` or `CE`, and matching signed `Real Year`. There is no year zero. For an unknown date, set `Date Status` to `Undated`, set `Approx` to `TRUE` and leave `Start` and `End` blank. The year only positions the marker. Never invent a day or infer death from a last appearance.
5. **Supply distinct, credited imagery.** Use authentic captures or published artwork. No AI-generated imagery. Save WebPs as `assets/memories/<Memory ID>.webp` and `assets/memories/thumbs/<Memory ID>.webp`. Fill the image fields, including alt text, actual work, credit, source page and original file URL. Use `scene` for the event or `subject` for a related image. Keep lore citations in `Source`. Leave the hero, character gallery and discovery cards alone during memory edits.

## Editorial and interaction rules

- Focus on protagonists, consequential or recurring characters, Isu, Sages, Pieces of Eden, organisations, catastrophes and significant crossovers. Skip minor biographies. Verify claims against the original work where possible. Label disputed continuity and crossover references. For a gap review, propose sourced candidates before adding them.
- Use British English and [VOICE.md](VOICE.md). Preserve names, accents and caveats. When reviewing copy, show the original wording, the problem and the proposed edit.
- Curate thread steps by permanent ID in reading order. Each `relation` explains the link from the previous stop. Use `gap: true` for missing history and `evidence` for additional supporting memory IDs. A missing stop hides the thread. Nearby chart markers alone imply no story connection.
- Keep the ink and antique-gold palette, keyboard navigation, reduced motion and mobile layouts. **Reset view** keeps filters. **Clear filters** keeps the date range. **Exit thread** restores the previous view and position.

## Verification

- For code, data or asset changes, run `npm test`, `npm run check` and `npm run build` from the repository root. Use `npm run preview` to inspect the built site. Report any checks you couldn’t run.
- For UI changes, inspect desktop and mobile. With a local server running and Playwright available, use `npm run test:browser`. For tracking changes, run `npm run test:analytics`. The [README](README.md#build-and-verify) documents browser and port overrides.
- `node tests/dataset.browser.mjs` runs a narrower smoke test with Node 22+ and Chromium. It starts its own server and needs no Playwright package.
- Tests check structure and behaviour. Review lore, image relevance and attribution separately.
