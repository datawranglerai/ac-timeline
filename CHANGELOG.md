# Changelog

This file records notable changes to the Animus Archive using the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.
For untagged releases, dates reflect when the changes reached `main`.

## [Unreleased]

## [Memory imagery] - 2026-12-19

### Added

- Each memory now credits the image’s source work and publisher or creator, with links to the source page and original file. The downloadable CSV includes these credits, links and alt text.
- The detail panel labels 99 stills as **Scene** and 55 as **Related image**. A caption explains what each related image shows.

### Changed

- Replaced repeated character GIFs and AI-edited timeline portraits with 154 distinct stills from games, official artwork, comics and film. The hero, character gallery and discovery cards keep their existing images.
- Timeline markers and Memory Threads use small local thumbnails. The larger image loads when you open the memory. If it fails to load, the thumbnail keeps the same credit.

## [Memory Threads] - 2026-12-19

### Added

- **Memory Threads** links 78 memories in 20 curated stories. Follow Reda across the centuries, trace the Spear of Leonidas through its owners or explore the Kenway family. At 21 shared memories, you can switch stories without losing your place.
- Gold lines connect memories on the timeline. Dashed lines mark gaps in the record. Each step explains the connection and shows how much time has passed when both dates are known.
- **Connected memories** in the detail panel shows neighbouring events, the threads they belong to and the sources for each connection.
- Step through a story with **Previous**, **Next** or the arrow keys. On mobile, expand the vertical list to jump to any memory. **Exit thread** restores your filters, zoom and previous position.
- The timeline CSV now includes a permanent `Memory ID` for each record. Links survive wording changes and row reordering. Older CSVs still load.

### Changed

- Renamed clusters of nearby events to **Memories in this period** so readers can distinguish them from story connections.

## [Chronology update] - 2026-12-19

### Added

- Added [28 sourced memories](docs/data-audit.md#chronology-update--18-december-2026), bringing the archive from 126 to 154 memories across 28 titles. Highlights include the Hidden Ones’ withdrawal from Britain, the Assassin state at Alamut and Kassandra’s meeting with Eivor on Skye.
- Two of the new memories cover crossovers. Bayek encounters characters from *Final Fantasy XV* in *Origins*, and DedSec from *Watch Dogs* helps the Assassins in *Forgotten Temple*.

### Changed

- Revised eight existing memories, including the Great Purge, Kassandra’s handover of the Staff to Layla and the link between Desmond’s actions in 2012 and the magnetic disturbances in 2020.
- Clarified dates and relationships in 13 descriptions and three lifespan notes. Naoe and Yasuke’s records now extend through *Claws of Awaji* in 1585. Their death dates remain unknown.

### Fixed

- Restored missing links between characters and shared memories. All 24 gallery characters now have at least one memory, and Kassandra’s journey includes the 2018 Staff handover.
- Replaced the duplicate account of Altaïr’s death with his decision to disperse the Brotherhood from Masyaf.
- Corrected the date of *Unity*’s finale to 28 July 1794, placing it before the events of *Dead Kings* on 7 August.

[Unreleased]: https://github.com/datawranglerai/ac-timeline/compare/f2bce15...HEAD
[Memory imagery]: https://github.com/datawranglerai/ac-timeline/compare/ef5e803...f2bce15
[Memory Threads]: https://github.com/datawranglerai/ac-timeline/compare/30ec6b0...ef5e803
[Chronology update]: https://github.com/datawranglerai/ac-timeline/compare/1de315d...30ec6b0
