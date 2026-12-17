# Hello Stitch

A customizable bookmarks manager and new-tab page for Chrome and Firefox.

The extension's source is in [`hello-stitch-master/`](./hello-stitch-master/), the folder containing `manifest.json`. The `Copy` folders are legacy copies, not the current development source.

![Hello Stitch new-tab page with sample bookmarks](./hello-stitch-master/screenshots/new-tab-overview.png)

## Features

- Search bookmarks, review recent searches, and use personalized local suggestions.
- Open the global bookmark command palette with **Ctrl+K** (**Cmd+K** on Mac) to match titles, URLs, and tags.
- Filter folders by bookmark title, URL, or tag; sort by visits, date, alphabetically, or manual browser order.
- In **Manual** mode, drag folder headings to reorder columns in Hello Stitch; this local view order does not change Chrome’s bookmark folders.
- Pin, edit, annotate, move, and remove bookmarks.
- Customize themes, fonts, and bookmark text size with 14–30px presets or any positive custom pixel value; configure quick links and scheduled Work Mode. Quick-link monograms are generated locally; remote favicons remain opt-in.
- Fold settings groups and manage folder visibility from **Settings → Layout & Behavior → Quick Actions**; folder collapse choices are saved locally and buttons give visual click feedback.
- Review duplicates and remove individual copies from **Settings → Layout & Behavior → Quick Actions → Tools → Analytics**.
- Optionally check eligible public links from **Analytics → Optional Online Check**. It requests access to the relevant sites and sends cookie-free HEAD requests directly to bookmark URLs; their paths and query strings are included, and sites can see your IP. The latest results and check time are saved locally, and no bookmarks are removed automatically.
- Import and export bookmark-only or full backups from **Settings → Privacy & Data → Import & Export**.

## Feature screenshots

These captures use fictitious example bookmarks. The link-check results shown are simulated for demonstration.

![Custom quick links settings](./hello-stitch-master/screenshots/quick-links-settings.png)

![Work Mode schedule and folder settings](./hello-stitch-master/screenshots/work-mode-settings.png)

![Duplicate review and optional online checker](./hello-stitch-master/screenshots/bookmark-cleanup-and-link-check.png)

![Illustrative simulated online-check results](./hello-stitch-master/screenshots/link-check-results.png)

## Getting started

1. Open Chrome's `chrome://extensions/` or Firefox's `about:debugging#/runtime/this-firefox`.
2. Load unpacked/temporary add-on and select the `hello-stitch-master/` folder (or its `manifest.json` in Firefox).
3. Open a new tab. Use **Settings** in the top-right to customize the page and find the feature directions.

See the [full user and developer guide](./hello-stitch-master/README.md) for step-by-step directions, privacy details, tests, and release links.
