# Hello Stitch

Hello Stitch is a customizable new-tab page and bookmarks manager for Chrome and Firefox. It works with your browser's bookmark folders, so you can organize, search, and open bookmarks without moving them into a separate service.

The default page keeps the search and bookmark list prominent. Open **Shortcuts & search tools** below the search bar to show quick links, search history, and suggestions.

![Hello Stitch new-tab page with sample bookmarks and shortcuts expanded](./screenshots/new-tab-overview.png)

## Find a feature

| Feature | How to get there |
| --- | --- |
| Search bookmarks | Type in **Search bookmarks...**. Press **Ctrl+K** (or **Cmd+K** on Mac), or select **Open bookmark**, to search bookmark titles, URLs, tags, folders, and notes. Use **↑ / ↓** to choose a result, **Enter** to open it, and **Esc** to close the palette. Expand **Shortcuts & search tools** to see local search history and suggestions. |
| Search from the address bar | In the browser address bar, type **bm**, press **Space** (or **Tab**), then enter words from a bookmark title, URL, folder, or note. Choose a suggestion to open that bookmark; Enter on the query opens its first match. |
| Save the current tab | Select the Hello Stitch toolbar icon or press **Alt+Shift+S** to open the compact save popup. The **Open Hello Stitch** link is at the top; set a title, choose a bookmark folder, and enter comma-separated tags to save the current page. Right-click a page and choose **Save page to Hello Stitch** to save directly to your selected collection folder. |
| Save and reopen a session | In the Hello Stitch toolbar popup, expand **Save or reopen a session**. Name and save the current window's bookmarkable tabs; the optional tabs permission is requested only when saving. Choose a saved session in the popup and confirm to reopen its tabs. Sessions are bookmark folders inside **Saved Sessions** under the selected collection folder. |
| Browse bookmarks on wide screens | Bookmark folders stay centered in a readable area capped at 1280px; resize the browser window to let the columns adapt to the available space. |
| Sync settings and pins | Open **Settings → Privacy & Data → Import & Export → Sync & automatic backups** and turn on **Sync settings and pins across devices**. This uses your browser account's extension sync; it syncs appearance/layout preferences, custom quick links, sort settings, and pinned URLs. Bookmark tags and notes, search history, Trash, Analytics, Work Mode profiles, privacy permissions, and the selected bookmark folder remain local. |
| Restore an automatic backup | In **Sync & automatic backups**, choose a local recovery snapshot and select **Restore selected backup**. The latest 5 distinct preference snapshots are kept on this device. Use **Export Full Backup** for bookmarks and the other extension settings and local data. |
| Filter a folder | Type in the filter field under that folder's heading. It matches bookmark titles, URLs, and tags. |
| Automatic tags | **Smart Auto-Tagging** suggests tags using local title, URL, and domain patterns; it is rule-based, not AI. Edit the suggestions from a bookmark's edit control. |
| Sort bookmarks and folders | Use **Most Visited**, **Date Added**, **A-Z**, or **Manual** above the bookmark folders. In **Manual**, drag bookmarks to reorder or move them between folders; drag a folder heading to reorder columns. Column order is saved locally in Hello Stitch and does not change Chrome’s folder order. |
| Pin, edit, or add a note | Use the bookmark action buttons to pin, copy, edit, delete, or add a note. Their outline icons and 36px hit areas are consistent; button labels are available to screen readers. Edit changes a bookmark’s title, URL, folder, and comma-separated tags. Notes remain local and searchable from **Ctrl+K** / **Cmd+K** and the **bm** address-bar search. |
| Apply bulk actions | Select bookmark checkboxes (or press **Ctrl+A** / **Cmd+A** when the page itself has focus), then press **Enter** to open the selection. Opening more than 10 bookmarks asks for confirmation. Use the action bar to move the selection to a folder, add comma-separated tags, or move it to Trash; bulk deletion can be undone as a batch. |
| Undo or restore a deletion | Confirm **Delete** to move a bookmark to Trash. Select **Undo** in the notice, or open **Settings → Privacy & Data → Bookmark Trash** to restore it. Trash is local to this device; permanent deletion from Trash cannot be undone. |
| Customize appearance | Select **Settings** in the top-right, then open **Appearance** for title, theme, font, and text-size options. Use **Filter themes...** and **Filter fonts...** to narrow the long option lists; live counts show how many results match. Font-size presets run from 14–30px; enter any positive custom pixel size, including decimals, below the presets. |
| Use the new tab on mobile | The welcome heading sits below Settings, and the search field uses the full row with **Open bookmark** beneath it. |
| Navigate Settings on mobile | Open **Settings**; all three category buttons, including **Privacy & Data**, fit on screen without horizontal scrolling. |
| Manage layout | In **Settings → Layout & Behavior**, use the section arrows to fold settings groups. **Quick Actions** can collapse, expand, or reset bookmark folders; folder collapse choices are saved locally. Quick Action buttons briefly highlight after use, while **Compact Mode** stays highlighted when enabled. |
| Open a favorite website on new tabs | Open **Settings → Layout & Behavior → New Tab Website**, enable the option, choose a saved bookmark or enter a website such as `chatgpt.com`, then select **Save Settings**. This is off by default and stays on this device. To return to Hello Stitch later, open the extension's toolbar menu, select **Open Hello Stitch**, and disable the option there. Only HTTP(S) addresses are accepted. |
| Add or arrange quick links | Open **Settings → Layout & Behavior → Custom Quick Links**. Enter a name and URL, optionally add a category or choose new-tab behavior, then select **Add Quick Link**. Reorder links there, or hide built-in shortcuts. Local monograms fill in when no favicon is available. |
| Create Work Mode profiles | Open **Settings → Layout & Behavior → Work Mode → Configure Work Mode**. Add profiles such as School or Weekend, then set each profile's folders, shortcuts, and theme. Choose the active profile in the **Work Mode** controls above the search bar; **Work Now** applies it manually. The existing weekday/time schedule applies to the selected profile. On mobile, the dialog uses one scroll area, keeps Save/Cancel after the fields, and styles native controls to match the active theme. |
| Review duplicate bookmarks | Open **Settings → Layout & Behavior → Quick Actions → Tools → Analytics**, then scroll to **Duplicate Bookmarks**. Move an individual copy to Trash after confirmation; the last remaining copy is not offered for removal in this view. |
| Resurface forgotten bookmarks | Open **Settings → Layout & Behavior → Quick Actions → Tools → Analytics → Forgotten Bookmarks**. It lists bookmarks saved at least 90 days ago with no recorded browser-history visit in the last 90 days. Select **Open** to revisit one. Cleared browser history can make a previously opened bookmark appear here. |
| Check whether links respond | In **Analytics**, scroll to **Optional Online Check** and select **Check Online Links**. The latest results and check time are saved locally for later review. See the privacy notes below before granting site access. |
| Read Analytics on mobile | The summary metrics reflow into two columns, with Health Score centered across the last row. |
| Import or export bookmarks | Open **Settings → Privacy & Data → Import & Export**. Use **Export HTML** for a browser-compatible bookmarks file, or **Export JSON** for a Hello Stitch bookmarks backup. **Import JSON / HTML** previews and merges either format without deleting existing bookmarks. The preview heading and dialog fit narrow screens. |
| Back up or restore all local data | In **Settings → Privacy & Data → Import & Export**, choose **Full Backup (JSON)** to include settings and local data, including Trash and notes. Restore it with the separate full-backup control; full backups remain JSON-only. |
| See the feature tour | Open **Settings** and select the **Features** (ⓘ) button in the header. Use **Find a feature...** to search feature names and descriptions; previews hide while searching so results are easier to scan. |

## Screenshots

Screenshots use fictitious example bookmarks.

### New tab and bookmark folders

![New-tab page showing search, expanded shortcuts and search tools, sorting, and sample bookmark folders](./screenshots/new-tab-overview.png)

### Wide desktop bookmark layout

The bookmark area stays centered and capped on a wide display, so multi-column folders and their cards do not stretch across the entire screen.

![Wide desktop new-tab page with bookmark folders centered within a capped-width layout](./screenshots/wide-desktop-bookmark-layout.png)

### Bookmark action controls

Pin, copy, edit, delete, and note actions use matching outline icons with uniform 36px targets.

![Bookmark cards showing consistent outline action icons and evenly sized controls](./screenshots/bookmark-action-icons.png)

### Compact toolbar popup

The **Open Hello Stitch** link stays visible at the top of the popup. Session controls are tucked into a disclosure so the common save-tab action stays prominent.

![Compact toolbar popup with the Open Hello Stitch link visible and session controls collapsed](./screenshots/toolbar-popup-compact.png)

### Mobile new-tab layout

The welcome heading stays clear of Settings, and the bookmark search field remains wide and easy to use on a phone.

![Mobile new-tab page with the welcome heading below Settings and the search action on its own row](./screenshots/mobile-new-tab-layout.png)

### Mobile Settings navigation

The three Settings categories remain visible and tappable on narrow screens; select **Privacy & Data** directly without swiping a hidden tab strip.

![Settings modal on mobile with Appearance, Layout and Behavior, and Privacy and Data category buttons all visible](./screenshots/mobile-settings-tabs.png)

### Searching bookmark notes

![Command palette showing a bookmark result matched by its saved note](./screenshots/bookmark-notes-search.png)

### Finding Appearance options

![Appearance settings filtered to one theme with its live result count](./screenshots/appearance-list-filter.png)

### Searching the Features tour

![Mobile Features tour filtered to Work Mode, with its preview cards hidden](./screenshots/mobile-features-search.png)

### New tab website redirect

![Opt-in new-tab website redirect setting in Layout and Behavior settings](./screenshots/new-tab-website-setting.png)

### Custom quick links

![Custom quick links settings](./screenshots/quick-links-settings.png)

### Work Mode

![Work Mode schedule and folder settings](./screenshots/work-mode-settings.png)

![Work Mode profile editor with per-profile folders, shortcuts, and theme](./screenshots/work-mode-profiles.png)

![Mobile Work Mode dialog with theme-matched controls and Save and Cancel after the settings](./screenshots/mobile-work-mode-dialog.png)

### Duplicate review and online checking

![Analytics view with duplicate bookmark copies and the optional online checker](./screenshots/bookmark-cleanup-and-link-check.png)

![Mobile Analytics summary with four metrics in a two-column grid and Health Score centered below](./screenshots/mobile-analytics-summary.png)

The following image shows **simulated example responses** to illustrate the results UI; it is not a report of real websites being online.

![Online link-check results using simulated responses](./screenshots/link-check-results.png)

### Browser bookmark files

HTML import/export uses the standard Netscape bookmark format supported by common browsers. To move bookmarks between browsers, export an HTML bookmark file from the source browser, then open **Settings → Privacy & Data → Import & Export → Import JSON / HTML** in Hello Stitch and choose that file. Review the preview and select **Merge Bookmarks** to add missing bookmarks and update matching titles. Export with **Export HTML** to create a file for another browser. Full settings backups use JSON and are kept separate from browser bookmark files.

![Mobile bookmark import preview with a compact heading and the dialog fitting the screen](./screenshots/mobile-import-preview.png)

## Privacy

- Bookmark data and search history are managed locally in the browser.
- Bookmark notes stay on this device and are indexed locally for the command palette and address-bar search; note text is not sent to a service or included in cross-device settings sync.
- Address-bar bookmark search reads the local browser bookmark tree; it does not send search terms or bookmark data to a service.
- Forgotten-bookmark suggestions are calculated from local bookmark dates and browser history; history is not sent to Hello Stitch servers.
- Settings sync is opt-in and uses the browser's built-in extension sync. It stores only the documented preference set and pinned URLs in that browser account; local recovery snapshots stay on this device. Enable browser sync in Chrome or Firefox for cross-device updates.
- The optional new-tab website redirect is off by default, stored on this device, and does not add extension permissions. When enabled, new tabs navigate to the chosen HTTP(S) site instead of showing Hello Stitch; turn it off in settings to restore Hello Stitch.
- Work Mode profiles remain local because their folder selections refer to this browser's bookmark tree.
- The save-tab popup stores your chosen tags and folder locally; the right-click action saves the page directly into your selected collection. No page data is sent to Hello Stitch servers.
- Saving a session requests optional access to tab titles and addresses only after you select **Save session**. It saves bookmarkable tabs from the current window as local browser bookmarks; no page contents are read.
- Quick-link monograms are generated locally. Remote favicon lookups are off by default; enabling them requests optional access to Google and sends bookmark hostnames to Google.
- Online link checks are separate and off until you start one. They send cookie-free `HEAD` requests directly to eligible public HTTP(S) bookmark URLs, including each URL's path and query string. The sites can see your IP address. Local/private addresses are skipped, the latest results and check time are saved in the browser, and no bookmarks are removed automatically.
- The browser asks for optional access to the sites being checked. That access remains until you revoke it in your browser's extension settings. A failed check may mean that a site blocked the request or could not be reached; it does not necessarily mean the bookmark is dead.
- The Google Fonts stylesheet is a separate existing network request.

## Install for local development

The source of truth is this directory, the one containing `manifest.json`.

### Chrome

1. Open `chrome://extensions/`.
2. Turn on **Developer mode**.
3. Select **Load unpacked**.
4. Choose this directory.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Select **Load Temporary Add-on...**.
3. Choose `manifest.json` from this directory.

## Tests

From this directory, install the browser-test dependency once and run the complete suite:

```bash
npm install
npm test
```

`npm test` runs the existing Node tests and Playwright browser tests for bookmark command-palette keyboard navigation and note search, address-bar bookmark and note search, Work Mode profile isolation, forgotten bookmarks, validated opt-in new-tab redirects, settings search and sync, Analytics, bookmark HTML import/export, Save current tab, session saving and reopening, editable tags, and bulk bookmark actions. The browser tests use the locally installed Chrome browser and mock extension APIs and network responses.

Run either group on its own with `npm run test:node` or `npm run test:browser`.

The optional online link checker is isolated in `analytics-link-check.js`; its saved results and timestamp stay in browser-local storage.

## Releases and contributions

- [Firefox add-on](https://addons.mozilla.org/en-US/firefox/addon/hello-friend-new-tab/)
- [Chrome Web Store](https://chrome.google.com/webstore/detail/hello-friend/aehibelbdjcoffckialjmnilfimajain)
- [Issues and roadmap](https://github.com/mdial009/hello-stitch/issues)
