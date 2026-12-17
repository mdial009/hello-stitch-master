const SAVE_PAGE_MENU_ID = "hello-stitch-save-current-page";
const BOOKMARK_ROOT_ID_KEY = "bookmarkRootFolderId";
const BOOKMARK_NOTES_KEY = "bookmarkNotes";
const BOOKMARK_ROOT_TITLE = /(bookmarks(\s*tool)?\s*bar|favou?rites bar)/i;
const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "ftp:", "file:"]);

function setSaveStatus(success, message) {
  if (chrome.action?.setBadgeBackgroundColor) {
    chrome.action.setBadgeBackgroundColor({ color: success ? "#14804a" : "#b42318" });
  }
  if (chrome.action?.setBadgeText) {
    chrome.action.setBadgeText({ text: success ? "✓" : "!" });
  }
  if (chrome.action?.setTitle) {
    chrome.action.setTitle({ title: message });
  }
}

function findFolderById(nodes, folderId) {
  for (const node of nodes) {
    if (node.children && String(node.id) === String(folderId)) return node;
    const found = findFolderById(node.children || [], folderId);
    if (found) return found;
  }
  return null;
}

function findDefaultBookmarkFolder(tree) {
  return (tree[0]?.children || []).find((node) =>
    node.children && BOOKMARK_ROOT_TITLE.test(node.title || "")
  ) || null;
}

function savePageToBookmarks(tab) {
  let url;
  try {
    url = new URL(tab?.url);
  } catch {
    setSaveStatus(false, "This page does not have a bookmarkable URL.");
    return;
  }
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    setSaveStatus(false, "This type of page cannot be saved as a bookmark.");
    return;
  }

  chrome.storage.local.get(BOOKMARK_ROOT_ID_KEY, (stored) => {
    const storageError = chrome.runtime.lastError;
    if (storageError) {
      console.error("Could not read the selected bookmark folder:", storageError.message);
      setSaveStatus(false, "Could not read the selected Hello Stitch folder.");
      return;
    }

    chrome.bookmarks.getTree((tree) => {
      const treeError = chrome.runtime.lastError;
      if (treeError) {
        console.error("Could not load bookmark folders:", treeError.message);
        setSaveStatus(false, "Could not load bookmark folders.");
        return;
      }

      const selectedFolder = stored[BOOKMARK_ROOT_ID_KEY]
        ? findFolderById(tree, stored[BOOKMARK_ROOT_ID_KEY])
        : null;
      if (stored[BOOKMARK_ROOT_ID_KEY] && !selectedFolder) {
        setSaveStatus(false, "The selected Hello Stitch folder no longer exists.");
        return;
      }
      const folder = selectedFolder || findDefaultBookmarkFolder(tree);
      if (!folder) {
        setSaveStatus(false, "Create or choose a bookmark folder in Hello Stitch first.");
        return;
      }

      chrome.bookmarks.create({
        parentId: String(folder.id),
        title: String(tab.title || url.href),
        url: url.href,
      }, (bookmark) => {
        const createError = chrome.runtime.lastError;
        if (createError) {
          console.error("Could not save the current page:", createError.message);
          setSaveStatus(false, "Could not save this page.");
          return;
        }
        setSaveStatus(true, `Saved "${bookmark.title}" to ${folder.title}.`);
      });
    });
  });
}

function getBookmarkEntries(nodes, folderPath = [], entries = []) {
  (nodes || []).forEach((node) => {
    if (Array.isArray(node.children)) {
      const nextPath = node.title ? [...folderPath, node.title] : folderPath;
      getBookmarkEntries(node.children, nextPath, entries);
    } else if (typeof node.url === "string") {
      try {
        const url = new URL(node.url);
        if (ALLOWED_PROTOCOLS.has(url.protocol)) {
          entries.push({
            title: node.title || node.url,
            url: node.url,
            folderPath
          });
        }
      } catch (error) {
        console.warn("Skipping bookmark with an invalid URL:", node.url);
      }
    }
  });
  return entries;
}

function normalizeOmniboxText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function searchBookmarkTree(tree, query, notesByUrl = {}) {
  const terms = normalizeOmniboxText(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const bookmarkNotes = notesByUrl && typeof notesByUrl === "object" && !Array.isArray(notesByUrl)
    ? notesByUrl
    : {};
  return getBookmarkEntries(tree)
    .filter((bookmark) => {
      const searchable = normalizeOmniboxText(
        `${bookmark.title} ${bookmark.url} ${bookmark.folderPath.join(" ")} ${bookmarkNotes[bookmark.url] || ""}`
      );
      return terms.every((term) => searchable.includes(term));
    })
    .slice(0, 6);
}

function escapeOmniboxDescription(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function setOmniboxDefaultSuggestion(description) {
  chrome.omnibox.setDefaultSuggestion({ description });
}

function getOmniboxSearchData(callback) {
  const readBookmarks = (notes) => {
    chrome.bookmarks.getTree((tree) => {
      const error = chrome.runtime.lastError;
      if (error) {
        console.error("Could not load bookmarks for address-bar search:", error.message);
        callback(error);
        return;
      }
      callback(null, tree, notes);
    });
  };
  const storage = chrome.storage?.local;
  if (!storage?.get) {
    readBookmarks({});
    return;
  }
  storage.get(BOOKMARK_NOTES_KEY, (stored) => {
    const error = chrome.runtime.lastError;
    if (error) {
      console.error("Could not load local bookmark notes for address-bar search:", error.message);
      callback(error);
      return;
    }
    const notes = stored?.[BOOKMARK_NOTES_KEY];
    if (notes === undefined) {
      readBookmarks({});
      return;
    }
    if (!notes || typeof notes !== "object" || Array.isArray(notes) ||
      !Object.values(notes).every((note) => typeof note === "string")) {
      const validationError = new Error("Stored bookmark notes have an invalid format.");
      console.error("Could not load local bookmark notes for address-bar search:", validationError.message);
      callback(validationError);
      return;
    }
    readBookmarks(notes);
  });
}

function openOmniboxBookmark(bookmark, disposition) {
  if (!chrome.tabs) {
    console.error("Could not open the bookmark because the tabs API is unavailable.");
    setOmniboxDefaultSuggestion("Could not open the selected bookmark.");
    return;
  }
  const onComplete = () => {
    const error = chrome.runtime.lastError;
    if (error) console.error("Could not open the selected bookmark:", error.message);
  };

  if (disposition === "newForegroundTab" || disposition === "newBackgroundTab") {
    chrome.tabs.create({
      url: bookmark.url,
      active: disposition === "newForegroundTab"
    }, onComplete);
  } else {
    chrome.tabs.update({ url: bookmark.url }, onComplete);
  }
}

function initializeBookmarkOmnibox() {
  if (!chrome.omnibox?.onInputChanged || !chrome.omnibox?.onInputEntered) return;
  setOmniboxDefaultSuggestion("Search bookmark titles, addresses, folders, and notes");
  chrome.omnibox.onInputChanged.addListener((text, suggest) => {
    const query = String(text || "").trim();
    if (!query) {
      setOmniboxDefaultSuggestion("Type to search your bookmarks");
      suggest([]);
      return;
    }

    getOmniboxSearchData((error, tree, notes) => {
      if (error) {
        setOmniboxDefaultSuggestion("Could not load local bookmarks and notes");
        suggest([]);
        return;
      }

      const matches = searchBookmarkTree(tree, query, notes);
      setOmniboxDefaultSuggestion(matches.length
        ? `Search bookmarks for <match>${escapeOmniboxDescription(query)}</match>`
        : `No bookmarks match <match>${escapeOmniboxDescription(query)}</match>`);
      suggest(matches.map((bookmark) => ({
        content: bookmark.url,
        description: `<match>${escapeOmniboxDescription(bookmark.title)}</match> <dim>${escapeOmniboxDescription(bookmark.url)}</dim>${notes[bookmark.url] ? ` <dim>${escapeOmniboxDescription(notes[bookmark.url].slice(0, 100))}</dim>` : ""}`
      })));
    });
  });

  chrome.omnibox.onInputEntered.addListener((text, disposition) => {
    const query = String(text || "").trim();
    getOmniboxSearchData((error, tree, notes) => {
      if (error) {
        setOmniboxDefaultSuggestion("Could not load local bookmarks and notes");
        return;
      }
      const entries = getBookmarkEntries(tree);
      const bookmark = entries.find((entry) => entry.url === query) || searchBookmarkTree(tree, query, notes)[0];
      if (!bookmark) {
        setOmniboxDefaultSuggestion(`No bookmark matches <match>${escapeOmniboxDescription(query)}</match>`);
        return;
      }
      openOmniboxBookmark(bookmark, disposition);
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    const removeError = chrome.runtime.lastError;
    if (removeError) {
      console.error("Could not reset Hello Stitch context menus:", removeError.message);
      return;
    }
    chrome.contextMenus.create({
      id: SAVE_PAGE_MENU_ID,
      title: "Save page to Hello Stitch",
      contexts: ["page"],
    }, () => {
      const createError = chrome.runtime.lastError;
      if (createError) console.error("Could not create Hello Stitch context menu:", createError.message);
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === SAVE_PAGE_MENU_ID) savePageToBookmarks(tab);
});

initializeBookmarkOmnibox();

