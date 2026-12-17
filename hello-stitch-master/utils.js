// Utility functions
const trunc = (text, maxLen) => {
  const s = String(text ?? "");
  const max = typeof maxLen === "number" ? maxLen : 50;
  if (s.length <= max) return s;
  if (max <= 1) return "…";
  return s.substring(0, max - 1) + "…";
};

function searchBookmarks(bookmarks, query, tagsByUrl = {}, notesByUrl = {}) {
  const terms = normalizeAccents(query).toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!Array.isArray(bookmarks) || !terms.length) return [];
  const bookmarkTags = tagsByUrl && typeof tagsByUrl === "object" ? tagsByUrl : {};
  const bookmarkNotes = notesByUrl && typeof notesByUrl === "object" ? notesByUrl : {};

  return bookmarks.filter((bookmark) => {
    if (!bookmark || typeof bookmark !== "object") return false;
    const tags = Array.isArray(bookmarkTags[bookmark.url]) ? bookmarkTags[bookmark.url].join(" ") : "";
    const note = typeof bookmarkNotes[bookmark.url] === "string" ? bookmarkNotes[bookmark.url] : "";
    const searchableText = normalizeAccents(
      `${bookmark.title || ""} ${bookmark.url || ""} ${tags} ${bookmark.folderLabel || ""} ${note}`
    ).toLowerCase();
    return terms.every((term) => searchableText.includes(term));
  });
}

/**
 * Sanitize HTML to prevent XSS attacks
 * @param {string} str - The string to sanitize
 * @returns {string} - Sanitized string safe for innerHTML
 */
function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  const div = document.createElement("div");
  div.textContent = String(str);
  return div.innerHTML;
}

/**
 * Safely parse JSON from localStorage with fallback
 * @param {string} key - localStorage key
 * @param {any} fallback - Default value if parse fails
 * @returns {any} - Parsed value or fallback
 */
function safeLocalStorageGet(key, fallback, isValid) {
  try {
    const item = localStorage.getItem(key);
    if (!item) return fallback;
    const value = JSON.parse(item);
    if (isValid && !isValid(value)) {
      console.warn(`Invalid value in localStorage key "${key}"`);
      return fallback;
    }
    return value;
  } catch (e) {
    console.warn(`Failed to parse localStorage key "${key}":`, e);
    return fallback;
  }
}

function normalizeUrl(url) {
  try {
    return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  } catch (e) {
    return url;
  }
}

function sortBookmarksInManualOrder(bookmarks) {
  return bookmarks
    .map((bookmark, originalIndex) => ({ bookmark, originalIndex }))
    .sort((a, b) => {
      const orderA = Number.isFinite(a.bookmark.manualOrder) ? a.bookmark.manualOrder : a.originalIndex;
      const orderB = Number.isFinite(b.bookmark.manualOrder) ? b.bookmark.manualOrder : b.originalIndex;
      return orderA - orderB || a.originalIndex - b.originalIndex;
    })
    .map(({ bookmark }) => bookmark);
}

function searchSettingsSections(sections, query) {
  const terms = normalizeAccents(query).toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];

  return sections.flatMap((section) => {
    const options = section.options || [];
    const searchableText = `${section.searchText || ""} ${options.join(" ")}`;
    const normalizedText = normalizeAccents(searchableText).toLowerCase();
    if (!terms.every((term) => normalizedText.includes(term))) return [];

    const matchingOptions = options.filter((option) => {
      const normalizedOption = normalizeAccents(option).toLowerCase();
      return terms.every((term) => normalizedOption.includes(term));
    });
    return [{ ...section, matchingOptions }];
  });
}

function isSafeBookmarkUrl(url) {
  try {
    return !["javascript:", "data:", "vbscript:", "blob:"].includes(new URL(url).protocol.toLowerCase());
  } catch (e) {
    return false;
  }
}

function getPublicHttpUrlForCheck(value) {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;

    const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
    if (
      hostname.includes(":") ||
      !hostname.includes(".") ||
      /\.(localhost|local|internal|intranet|lan|corp|home|home\.arpa|test|invalid|example|onion)$/.test(hostname)
    ) {
      return null;
    }

    const octets = hostname.split(".").map(Number);
    if (octets.length === 4 && octets.every((octet) => Number.isInteger(octet) && octet >= 0 && octet <= 255)) {
      const [first, second, third] = octets;
      if (
        first === 0 || first === 10 || first === 127 || first >= 224 ||
        (first === 169 && second === 254) ||
        (first === 172 && second >= 16 && second <= 31) ||
        (first === 192 && (second === 168 || (second === 0 && third === 0) || (second === 0 && third === 2))) ||
        (first === 100 && second >= 64 && second <= 127) ||
        (first === 198 && (second === 18 || second === 19 || (second === 51 && third === 100))) ||
        (first === 203 && second === 0 && third === 113)
      ) {
        return null;
      }
    }

    url.hash = "";
    return url.href;
  } catch (e) {
    return null;
  }
}

// Clean URL for display - shows domain + path, removes tracking parameters
function cleanUrlForDisplay(url) {
  try {
    const urlObj = new URL(url);
    let cleanPath = urlObj.pathname;
    let cleanUrl = urlObj.hostname + (cleanPath === "/" ? "" : cleanPath);
    
    // Extended tracking parameters list including SharePoint/OneDrive and other common services
    const trackingParams = [
      // Standard marketing tracking
      'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 
      'fbclid', 'gclid', 'ref', 'source', 'mc_cid', 'mc_eid', 
      'vero_id', 'vero_conv', '_ga', '_gl', 'yclid',
      // SharePoint/OneDrive specific parameters
      'CT', 'OR', 'CID', 'e', 'sharingv2', 'fromShare', 'at', 'FolderCTID', 
      'id', 'parent', 'xsdata', 'sdata', 'ovuser', 'clickparams',
      // Microsoft/O365 parameters
      'wt', 'mc', '暗', 'nobacking', 'noresize', 'navpanes', 'web',
      // Additional common tracking
      'tid', 'ss', 'mkt', 'form', 'mbid', 'trk', 'trkCampaign', 's_kwcid',
      'msclkid', 'zanpid', '_hsenc', '_hsmi', 'hsCtaTracking',
      // Social media tracking
      'twclid', 'igshid', 'linkedin_oid', 'li_fat_id',
      // Email tracking
      'email', 'recipientid', 'campaignid', 'userid'
    ];
    
    const searchParams = new URLSearchParams(urlObj.search);
    trackingParams.forEach(param => searchParams.delete(param));
    
    // Only add query string if there are non-tracking params
    const remainingParams = searchParams.toString();
    if (remainingParams) {
      cleanUrl += "?" + remainingParams;
    }
    
    // Truncate if too long (max 60 characters for display)
    const maxLen = 60;
    if (cleanUrl.length > maxLen) {
      // Find the last meaningful separator to cut at
      const truncPoint = cleanUrl.lastIndexOf('/', cleanUrl.length - 20);
      if (truncPoint > 0 && truncPoint > cleanUrl.length - maxLen) {
        cleanUrl = cleanUrl.substring(0, truncPoint) + "…";
      } else {
        cleanUrl = cleanUrl.substring(0, maxLen - 1) + "…";
      }
    }
    
    return cleanUrl;
  } catch (e) {
    // Fallback to simple normalization
    return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  }
}

function getFaviconUrl(url) {
  try {
    if (safeLocalStorageGet("remoteFaviconsEnabled", false, (value) => typeof value === "boolean") !== true) {
      return "";
    }
    const domain = new URL(url).hostname;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`;
  } catch (e) {
    return "";
  }
}

function isValidAnalyticsLinkCheckSnapshot(value) {
  const statuses = new Set(["dead", "reachable", "uncertain"]);
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Number.isFinite(value.checkedAt) && typeof value.complete === "boolean" &&
    Array.isArray(value.results) && value.results.every((result) =>
      result !== null && typeof result === "object" && !Array.isArray(result) &&
      typeof result.url === "string" && typeof result.label === "string" &&
      typeof result.host === "string" && typeof result.message === "string" &&
      statuses.has(result.status)
    );
}

function validateBookmarkImport(columns) {
  if (!Array.isArray(columns)) {
    throw new Error("The backup must contain a list of bookmark folders.");
  }

  const allowedProtocols = new Set(["http:", "https:", "ftp:", "file:", "mailto:"]);
  return columns.map((column, columnIndex) => {
    if (!column || typeof column !== "object" || Array.isArray(column) ||
        typeof column.title !== "string" || (!column.title.trim() && column.title !== "/") ||
        !Array.isArray(column.children)) {
      throw new Error(`Folder ${columnIndex + 1} has an invalid format.`);
    }

    const children = column.children.map((bookmark, bookmarkIndex) => {
      if (!bookmark || typeof bookmark !== "object" || Array.isArray(bookmark) ||
          typeof bookmark.title !== "string" || typeof bookmark.url !== "string") {
        throw new Error(`Bookmark ${bookmarkIndex + 1} in folder "${column.title}" has an invalid format.`);
      }

      let parsedUrl;
      try {
        parsedUrl = new URL(bookmark.url.trim());
      } catch (e) {
        throw new Error(`Bookmark "${bookmark.title}" has an invalid URL.`);
      }
      if (!isSafeBookmarkUrl(bookmark.url.trim()) || !allowedProtocols.has(parsedUrl.protocol)) {
        throw new Error(`Bookmark "${bookmark.title}" uses a URL scheme that cannot be imported.`);
      }

      const path = bookmark.path === undefined ? [] : bookmark.path;
      if (!Array.isArray(path) || !path.every((part) => typeof part === "string" && part.trim())) {
        throw new Error(`Bookmark "${bookmark.title}" has an invalid folder path.`);
      }

      const validated = {
        title: bookmark.title,
        url: bookmark.url.trim(),
        path: path.slice(),
      };
      if (Number.isInteger(bookmark.manualOrder) && bookmark.manualOrder >= 0) {
        validated.manualOrder = bookmark.manualOrder;
      }
      return validated;
    });
    const orderedChildren = sortBookmarksInManualOrder(children);

    return {
      title: column.title,
      children: orderedChildren,
    };
  });
}

function parseBookmarkBackup(value) {
  if (Array.isArray(value)) {
    return { bookmarks: validateBookmarkImport(value), settings: null, isFullBackup: false };
  }
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      !["hello-stitch-bookmarks", "hello-stitch-full-backup"].includes(value.format) ||
      value.version !== 1) {
    throw new Error("This is not a supported Hello Stitch backup.");
  }

  const bookmarks = validateBookmarkImport(value.bookmarks);
  if (value.format === "hello-stitch-bookmarks") {
    return { bookmarks, settings: null, isFullBackup: false };
  }
  if (!value.settings || typeof value.settings !== "object" || Array.isArray(value.settings) ||
      Object.entries(value.settings).some(([key, item]) =>
        !key || typeof item !== "string"
      )) {
    throw new Error("The full backup contains invalid settings.");
  }
  return { bookmarks, settings: value.settings, isFullBackup: true };
}

function parseBookmarkHtml(html) {
  const source = String(html ?? "").trim();
  if (!source) throw new Error("The selected HTML file is empty.");
  if (typeof DOMParser === "undefined") throw new Error("HTML bookmark import requires a browser parser.");

  const document = new DOMParser().parseFromString(source, "text/html");
  const rootList = document.querySelector("dl");
  if (!rootList) throw new Error("This file does not contain a bookmark list.");

  function parseList(list) {
    const entries = [];
    const directTerms = Array.from(list.querySelectorAll("dt"))
      .filter((term) => term.closest("dl") === list);
    directTerms.forEach((term) => {
      const heading = Array.from(term.querySelectorAll("h3"))
        .find((element) => element.closest("dt") === term);
      if (heading) {
        let nestedList = Array.from(term.querySelectorAll("dl"))
          .find((element) => element.closest("dt") === term);
        if (!nestedList) {
          let sibling = term.nextElementSibling;
          while (sibling) {
            if (sibling.tagName === "DT" && sibling.closest("dl") === list) break;
            if (sibling.tagName === "DL" && sibling.parentElement?.closest("dl") === list) {
              nestedList = sibling;
              break;
            }
            nestedList = sibling.querySelector("dl");
            if (nestedList && nestedList.parentElement?.closest("dl") === list) break;
            nestedList = null;
            sibling = sibling.nextElementSibling;
          }
        }
        entries.push({
          type: "folder",
          title: heading.textContent.trim(),
          children: nestedList ? parseList(nestedList) : [],
        });
        return;
      }

      const anchor = Array.from(term.querySelectorAll("a"))
        .find((element) => element.closest("dt") === term);
      const url = anchor?.getAttribute("href");
      if (anchor && url) {
        entries.push({
          type: "bookmark",
          title: anchor.textContent.trim() || url,
          url,
        });
      }
    });
    return entries;
  }

  const rootFolderNames = new Set([
    "bookmarks",
    "bookmarks bar",
    "bookmarks toolbar",
    "bookmarks menu",
    "mobile bookmarks",
    "other bookmarks",
    "unfiled bookmarks",
    "favorites bar",
    "favorites menu",
    "other favorites",
  ]);
  const topEntries = parseList(rootList).flatMap((entry) =>
    entry.type === "folder" && rootFolderNames.has(entry.title.toLowerCase())
      ? entry.children
      : [entry]
  );
  const columns = [];
  const columnsByTitle = new Map();

  function getColumn(title) {
    let column = columnsByTitle.get(title);
    if (!column) {
      column = { title, children: [] };
      columnsByTitle.set(title, column);
      columns.push(column);
    }
    return column;
  }

  function addEntries(entries, path = []) {
    entries.forEach((entry) => {
      if (entry.type === "folder") {
        if (entry.title) addEntries(entry.children, [...path, entry.title]);
        return;
      }

      const columnTitle = path[0] || "/";
      getColumn(columnTitle).children.push({
        title: entry.title,
        url: entry.url,
        path: [...path],
      });
    });
  }

  addEntries(topEntries);
  if (!columns.length) throw new Error("No bookmarks were found in this HTML file.");
  return validateBookmarkImport(columns);
}

function createBookmarkHtmlExport(columns) {
  if (!Array.isArray(columns)) throw new Error("Bookmarks must be a list of folders.");
  const root = { type: "folder", title: "Bookmarks bar", children: [] };

  function getFolder(parent, title) {
    let folder = parent.children.find((entry) => entry.type === "folder" && entry.title === title);
    if (!folder) {
      folder = { type: "folder", title, children: [] };
      parent.children.push(folder);
    }
    return folder;
  }

  columns.forEach((column) => {
    if (!column || typeof column.title !== "string" || !Array.isArray(column.children)) {
      throw new Error("A bookmark folder has an invalid format.");
    }
    let parent = column.title === "/" ? root : getFolder(root, column.title);
    column.children.forEach((bookmark) => {
      if (!bookmark || typeof bookmark.url !== "string") {
        throw new Error(`A bookmark in "${column.title}" has an invalid URL.`);
      }
      let path = Array.isArray(bookmark.path) ? bookmark.path.slice() : [];
      if (path[0] === column.title) path = path.slice(1);
      path.filter((part) => typeof part === "string" && part.trim())
        .forEach((folderName) => {
          parent = getFolder(parent, folderName);
        });
      parent.children.push({
        type: "bookmark",
        title: String(bookmark.title || bookmark.url),
        url: bookmark.url,
      });
      parent = column.title === "/" ? root : getFolder(root, column.title);
    });
  });

  const escapeText = (value) => String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const escapeAttribute = (value) => escapeText(value)
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
  function renderEntries(entries, depth) {
    const indent = "\t".repeat(depth);
    return entries.map((entry) => {
      if (entry.type === "folder") {
        return `${indent}<DT><H3>${escapeText(entry.title)}</H3>\n${indent}<DL><p>\n` +
          `${renderEntries(entry.children, depth + 1)}\n${indent}</DL><p>`;
      }
      return `${indent}<DT><A HREF="${escapeAttribute(entry.url)}">${escapeText(entry.title)}</A>`;
    }).join("\n");
  }

  return [
    "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    "<TITLE>Bookmarks</TITLE>",
    "<H1>Bookmarks</H1>",
    "<DL><p>",
    "\t<DT><H3>Bookmarks bar</H3>",
    "\t<DL><p>",
    renderEntries(root.children, 2),
    "\t</DL><p>",
    "</DL><p>",
    "",
  ].join("\n");
}

function isValidWorkHoursConfig(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const validTime = (time) => typeof time === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
  const days = value.days;
  return validTime(value.startTime) && validTime(value.endTime) &&
    value.endTime > value.startTime &&
    !!days && typeof days === "object" && !Array.isArray(days) &&
    ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].every((day) => typeof days[day] === "boolean");
}

function getSavedWorkModeFolders() {
  return safeLocalStorageGet("workModeFolders", [], (value) =>
    Array.isArray(value) && value.every((folder) => typeof folder === "string")
  );
}

const WORK_MODE_PROFILES_KEY = "workModeProfiles";
const WORK_MODE_ACTIVE_PROFILE_KEY = "workModeActiveProfile";

function isValidWorkModeProfile(profile) {
  return !!profile && typeof profile === "object" && !Array.isArray(profile) &&
    typeof profile.id === "string" && profile.id.length > 0 &&
    typeof profile.name === "string" && profile.name.trim().length > 0 &&
    typeof profile.theme === "string" &&
    Array.isArray(profile.folderPaths) && profile.folderPaths.every((path) => typeof path === "string") &&
    Array.isArray(profile.shortcutKeys) && profile.shortcutKeys.every((key) => typeof key === "string");
}

function isValidWorkModeProfiles(value) {
  return Array.isArray(value) && value.length > 0 &&
    value.every(isValidWorkModeProfile) &&
    new Set(value.map((profile) => profile.id)).size === value.length;
}

function getWorkModeCustomShortcutKey(link) {
  return `custom:${encodeURIComponent(link.url)}:${encodeURIComponent(link.label)}`;
}

function getWorkModeShortcutOptions() {
  const options = [];
  if (typeof document !== "undefined") {
    document.querySelectorAll(".quick-links button[id]").forEach((button) => {
      options.push({
        key: `builtin:${button.id}`,
        label: button.querySelector(".quick-link-label")?.textContent?.trim() ||
          button.getAttribute("aria-label")?.replace(/^Open\s+/, "") || button.id
      });
    });
  }
  const customLinks = safeLocalStorageGet("customQuickLinks", [], (value) =>
    Array.isArray(value) && value.every((link) =>
      link && typeof link.label === "string" && typeof link.url === "string"
    )
  );
  customLinks.forEach((link) => {
    options.push({ key: getWorkModeCustomShortcutKey(link), label: link.label });
  });
  options.push({ key: "most-visited", label: "Frequent sites" });
  return options;
}

function saveWorkModeProfiles(profiles) {
  if (!isValidWorkModeProfiles(profiles)) return false;
  try {
    localStorage.setItem(WORK_MODE_PROFILES_KEY, JSON.stringify(profiles));
    return true;
  } catch (error) {
    console.error("Failed to save Work Mode profiles:", error);
    return false;
  }
}

function getSavedWorkModeProfiles() {
  const saved = safeLocalStorageGet(WORK_MODE_PROFILES_KEY, null, isValidWorkModeProfiles);
  if (saved) return saved;

  const visibility = safeLocalStorageGet("builtInQuickLinkVisibility", {}, (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.values(value).every((visible) => typeof visible === "boolean")
  );
  const shortcuts = getWorkModeShortcutOptions()
    .filter(({ key }) => {
      if (key.startsWith("builtin:")) {
        return visibility[key.slice("builtin:".length)] !== false;
      }
      if (key === "most-visited") {
        return safeLocalStorageGet("showMostVisitedQuickLinks", false, (value) => typeof value === "boolean");
      }
      return true;
    })
    .map(({ key }) => key);
  const migrated = [{
    id: "work-default",
    name: "Work",
    folderPaths: getSavedWorkModeFolders(),
    theme: localStorage.getItem("selectedTheme") || "default",
    shortcutKeys: shortcuts
  }];
  saveWorkModeProfiles(migrated);
  try {
    if (!localStorage.getItem(WORK_MODE_ACTIVE_PROFILE_KEY)) {
      localStorage.setItem(WORK_MODE_ACTIVE_PROFILE_KEY, migrated[0].id);
    }
  } catch (error) {
    console.error("Failed to select the default Work Mode profile:", error);
  }
  return migrated;
}

function getActiveWorkModeProfileId() {
  const profiles = getSavedWorkModeProfiles();
  let savedId = "";
  try {
    savedId = localStorage.getItem(WORK_MODE_ACTIVE_PROFILE_KEY) || "";
  } catch (error) {
    console.error("Failed to read the active Work Mode profile:", error);
  }
  return profiles.some((profile) => profile.id === savedId) ? savedId : profiles[0].id;
}

function getActiveWorkModeProfile() {
  const profiles = getSavedWorkModeProfiles();
  const activeId = getActiveWorkModeProfileId();
  return profiles.find((profile) => profile.id === activeId) || profiles[0] || null;
}

function filterWorkModeColumns(columns, selectedFolders) {
  const seenBookmarks = new Set();

  return selectedFolders.map((selectedPath) => {
    const bookmarks = [];
    columns.forEach((column) => {
      const matches = column.title === selectedPath
        ? column.children
        : column.children.filter((bookmark) => (bookmark.path || []).join(" / ") === selectedPath);

      matches.forEach((bookmark) => {
        const identity = bookmark.id !== undefined && bookmark.id !== null
          ? `id:${bookmark.id}`
          : `url:${bookmark.url}|path:${(bookmark.path || []).join(" / ")}`;
        if (seenBookmarks.has(identity)) return;
        seenBookmarks.add(identity);
        bookmarks.push(bookmark);
      });
    });
    return { title: selectedPath, children: bookmarks };
  }).filter((column) => column.children.length > 0);
}

function getWorkModeEnabled() {
  return safeLocalStorageGet("workModeEnabled", false, (value) => typeof value === "boolean");
}

function getFolderIcon(folderTitle) {
  const title = String(folderTitle || "").toLowerCase();
  let icon = "📁";
  let color = "#ff9900";

  if (title.includes("work") || title.includes("job")) {
    icon = "💼";
    color = "#4caf50";
  } else if (title.includes("social") || title.includes("facebook") || title.includes("twitter") || title.includes("instagram")) {
    icon = "👥";
    color = "#2196f3";
  } else if (title.includes("video") || title.includes("youtube") || title.includes("twitch")) {
    icon = "🎬";
    color = "#f44336";
  } else if (title.includes("music") || title.includes("spotify") || title.includes("sound")) {
    icon = "🎵";
    color = "#e91e63";
  } else if (title.includes("dev") || title.includes("code") || title.includes("github") || title.includes("stack")) {
    icon = "💻";
    color = "#00bcd4";
  } else if (title.includes("news") || title.includes("blog") || title.includes("rss")) {
    icon = "📰";
    color = "#ff9800";
  } else if (title.includes("shop") || title.includes("store") || title.includes("amazon")) {
    icon = "🛒";
    color = "#ff5722";
  } else if (title.includes("learn") || title.includes("edu") || title.includes("course")) {
    icon = "📚";
    color = "#9c27b0";
  } else if (title.includes("game") || title.includes("play") || title.includes("steam")) {
    icon = "🎮";
    color = "#673ab7";
  } else if (title.includes("travel") || title.includes("map") || title.includes("flight")) {
    icon = "✈️";
    color = "#03a9f4";
  } else if (title.includes("food") || title.includes("recipe") || title.includes("restaurant")) {
    icon = "🍕";
    color = "#ff5722";
  } else if (title.includes("finance") || title.includes("bank") || title.includes("money")) {
    icon = "💰";
    color = "#4caf50";
  } else if (title.includes("health") || title.includes("fitness") || title.includes("medical")) {
    icon = "🏥";
    color = "#f44336";
  } else if (title.includes("art") || title.includes("design") || title.includes("photo")) {
    icon = "🎨";
    color = "#e91e63";
  } else if (title.includes("tool") || title.includes("util") || title.includes("helper")) {
    icon = "🔧";
    color = "#607d8b";
  } else if (title.includes("important") || title.includes("urgent") || title.includes("priority")) {
    icon = "⭐";
    color = "#ffc107";
  } else if (title.includes("archive") || title.includes("old") || title.includes("backup")) {
    icon = "📦";
    color = "#795548";
  } else if (title.includes("temp") || title.includes("tmp") || title.includes("scratch")) {
    icon = "🗑️";
    color = "#9e9e9e";
  }

  return { icon: icon, color: color };
}

function getBookmarkAge(dateAdded) {
  try {
    if (!dateAdded) return null;
    const now = Date.now();
    const diffMs = now - dateAdded;
    const diffSeconds = Math.floor(diffMs / 1000);
    const diffMinutes = Math.floor(diffSeconds / 60);
    const diffHours = Math.floor(diffMinutes / 60);
    const diffDays = Math.floor(diffHours / 24);
    const diffWeeks = Math.floor(diffDays / 7);
    const diffMonths = Math.floor(diffDays / 30);
    const diffYears = Math.floor(diffDays / 365);

    let label = "";
    let className = "";
    let title = "";

    if (diffSeconds < 60) {
      label = "Just now";
      className = "new";
      title = "Added less than a minute ago";
    } else if (diffMinutes < 60) {
      label = diffMinutes + "m";
      className = "new";
      title = "Added " + diffMinutes + " minute(s) ago";
    } else if (diffHours < 24) {
      label = diffHours + "h";
      className = "new";
      title = "Added " + diffHours + " hour(s) ago";
    } else if (diffDays < 7) {
      label = diffDays + "d";
      className = "recent";
      title = "Added " + diffDays + " day(s) ago";
    } else if (diffWeeks < 4) {
      label = diffWeeks + "w";
      className = "recent";
      title = "Added " + diffWeeks + " week(s) ago";
    } else if (diffMonths < 12) {
      label = diffMonths + "mo";
      className = "recent";
      title = "Added " + diffMonths + " month(s) ago";
    } else {
      label = diffYears + "y";
      className = "old";
      title = "Added " + diffYears + " year(s) ago";
    }

    return { label: label, className: className, title: title };
  } catch (e) {
    return null;
  }
}

function debounce(func, delay) {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), delay);
  };
}

function escapeRegExp(string) {
  return String(string).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeAccents(str) {
  try {
    return String(str || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  } catch (e) {
    return String(str || "");
  }
}

function getUSHolidays(year) {
  const holidays = [
    new Date(year, 0, 1),
    new Date(year, 6, 4),
    new Date(year, 10, 11),
    new Date(year, 11, 25),
  ];

  function nthWeekdayOfMonth(n, weekday, month) {
    const first = new Date(year, month, 1);
    let day = 1 + ((7 + weekday - first.getDay()) % 7) + (n - 1) * 7;
    return new Date(year, month, day);
  }
  function lastWeekdayOfMonth(weekday, month) {
    const last = new Date(year, month + 1, 0);
    let day = last.getDate() - ((7 + last.getDay() - weekday) % 7);
    return new Date(year, month, day);
  }

  holidays.push(nthWeekdayOfMonth(3, 1, 0));
  holidays.push(nthWeekdayOfMonth(3, 1, 1));
  holidays.push(lastWeekdayOfMonth(1, 4));
  holidays.push(nthWeekdayOfMonth(1, 1, 8));
  holidays.push(nthWeekdayOfMonth(2, 1, 9));
  holidays.push(nthWeekdayOfMonth(4, 4, 10));

  return holidays.map((date) => {
    if (date.getDay() === 0) {
      date.setDate(date.getDate() + 1);
    } else if (date.getDay() === 6) {
      date.setDate(date.getDate() - 1);
    }
    return date;
  });
}

function isUSHoliday(date) {
  const year = date.getFullYear();
  const holidays = getUSHolidays(year);
  return holidays.some(
    (holiday) =>
      holiday.getFullYear() === date.getFullYear() &&
      holiday.getMonth() === date.getMonth() &&
      holiday.getDate() === date.getDate()
  );
}

function isUSWorkdayEST() {
  const now = new Date();
  const estNow = new Date(
    now.toLocaleString("en-US", { timeZone: "America/New_York" })
  );
  const day = estNow.getDay();
  if (day === 0 || day === 6) return false;
  if (isUSHoliday(estNow)) return false;
  return true;
}

function isESTJobsTimeAndWorkday() {
  const now = new Date();
  const estNow = new Date(
    now.toLocaleString("en-US", { timeZone: "America/New_York" })
  );
  const hours = estNow.getHours();
  return hours >= 8 && hours < 16 && isUSWorkdayEST();
}

function isWithinWorkHours() {
  return isWithinWorkHoursAt(getWorkHoursConfig(), new Date());
}

function isWithinWorkHoursAt(config, date) {
  if (!isValidWorkHoursConfig(config) || !(date instanceof Date) || Number.isNaN(date.getTime())) {
    return false;
  }

  const values = getEasternDateTimeParts(date);
  const dayKey = {
    Mon: "mon",
    Tue: "tue",
    Wed: "wed",
    Thu: "thu",
    Fri: "fri",
    Sat: "sat",
    Sun: "sun"
  }[values.weekday];

  if (!dayKey || !config.days[dayKey]) return false;

  const currentTime = Number(values.hour) * 60 + Number(values.minute);
  const [startHour, startMinute] = config.startTime.split(":").map(Number);
  const [endHour, endMinute] = config.endTime.split(":").map(Number);
  const startTime = startHour * 60 + startMinute;
  const endTime = endHour * 60 + endMinute;

  return currentTime >= startTime && currentTime < endTime;
}

function getEasternDateTimeParts(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

function getWorkModeScheduleStatus(enabled, folderCount, config, date = new Date()) {
  if (!enabled) return "Schedule off";
  if (folderCount < 1) return "Select at least one work folder";
  if (!isValidWorkHoursConfig(config)) return "Set valid work hours";

  const hasActiveDays = Object.values(config.days).some(Boolean);
  if (!hasActiveDays) return "Choose at least one active day";

  const values = getEasternDateTimeParts(date);
  const dayKeys = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const today = new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day)));
  const todayKey = dayKeys[today.getUTCDay()];
  const currentTime = Number(values.hour) * 60 + Number(values.minute);
  const [startHour, startMinute] = config.startTime.split(":").map(Number);
  const [endHour, endMinute] = config.endTime.split(":").map(Number);
  const startTime = startHour * 60 + startMinute;
  const endTime = endHour * 60 + endMinute;

  if (config.days[todayKey] && currentTime >= startTime && currentTime < endTime) {
    return `Active until ${formatWorkModeTime(config.endTime)} ET`;
  }

  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = new Date(today.getTime() + offset * 86400000);
    const candidateKey = dayKeys[candidate.getUTCDay()];
    if (!config.days[candidateKey]) continue;
    if (offset === 0 && currentTime >= startTime) continue;

    const dayLabel = offset === 0 ? "Today" : dayNames[candidate.getUTCDay()];
    return `Next active ${dayLabel} at ${formatWorkModeTime(config.startTime)} ET`;
  }

  return "No upcoming active days";
}

function getWorkHoursConfig() {
  return safeLocalStorageGet("workHoursConfig", {
    startTime: "08:00",
    endTime: "16:00",
    days: { mon: true, tue: true, wed: true, thu: true, fri: true, sat: false, sun: false }
  }, isValidWorkHoursConfig);
}

function formatWorkModeTime(value) {
  if (!value) return "—";
  const [hours, minutes] = value.split(":").map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit"
  });
}

function showWorkModeModal(columns) {
  const modal = document.getElementById("workmode-modal");
  const folderList = document.getElementById("workmode-folder-list");
  if (!modal || !folderList || !columns) return;
  folderList.innerHTML = "";

  // Initialize the schedule controls with saved settings.
  const workModeToggle = document.getElementById("workmode-enabled-toggle");
  const workModeStatusText = document.getElementById("workmode-status-text");
  const startTimeInput = document.getElementById("workmode-start-time");
  const endTimeInput = document.getElementById("workmode-end-time");
  const dayPresetButtons = Array.from(modal.querySelectorAll("[data-days-preset]"));
  const folderSelectAllCheckbox = document.createElement("input");
  const folderCount = document.getElementById("workmode-folder-count");
  const emptyFoldersMessage = document.getElementById("workmode-empty-folders");
  const summary = document.getElementById("workmode-summary");
  const selectedFoldersSummary = document.getElementById("workmode-selected-folders-summary");
  const validationError = document.getElementById("workmode-validation-error");
  const form = document.getElementById("workmode-form");
  const profileSelect = document.getElementById("workmode-profile-select");
  const profileNameInput = document.getElementById("workmode-profile-name");
  const profileThemeSelect = document.getElementById("workmode-profile-theme");
  const profileShortcutList = document.getElementById("workmode-profile-shortcuts");
  const profileDeleteButton = document.getElementById("workmode-profile-delete");
  const opener = document.activeElement;
  let profiles = getSavedWorkModeProfiles().map((profile) => ({
    ...profile,
    folderPaths: [...profile.folderPaths],
    shortcutKeys: [...profile.shortcutKeys]
  }));
  let selectedProfileId = getActiveWorkModeProfileId();
  if (!profiles.some((profile) => profile.id === selectedProfileId)) {
    selectedProfileId = profiles[0].id;
  }
  const dayCheckboxIds = [
    "workmode-mon",
    "workmode-tue",
    "workmode-wed",
    "workmode-thu",
    "workmode-fri",
    "workmode-sat",
    "workmode-sun"
  ];
  const workModeEnabled = getWorkModeEnabled();
  const workHoursConfig = getWorkHoursConfig();

  function getDayCheckboxes() {
    return dayCheckboxIds
      .map((id) => document.getElementById(id))
      .filter(Boolean);
  }

  function getFolderCheckboxes() {
    return Array.from(folderList.querySelectorAll('input[type="checkbox"]:not(#workmode-folders-select-all)'));
  }

  function getSelectedProfile() {
    return profiles.find((profile) => profile.id === selectedProfileId) || profiles[0];
  }

  function getSelectedShortcutKeys() {
    return Array.from(profileShortcutList.querySelectorAll('input[type="checkbox"]:checked'))
      .map((checkbox) => checkbox.value);
  }

  function renderProfileEditor() {
    const profile = getSelectedProfile();
    if (!profile) return;
    selectedProfileId = profile.id;
    profileSelect.replaceChildren();
    profiles.forEach((item) => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.name;
      profileSelect.appendChild(option);
    });
    profileSelect.value = profile.id;
    profileNameInput.value = profile.name;
    profileThemeSelect.value = profile.theme;
    profileDeleteButton.disabled = profiles.length <= 1;
    getFolderCheckboxes().forEach((checkbox) => {
      checkbox.checked = profile.folderPaths.includes(checkbox.value);
    });
    profileShortcutList.replaceChildren();
    const selectedShortcuts = new Set(profile.shortcutKeys);
    getWorkModeShortcutOptions().forEach(({ key, label: shortcutLabel }) => {
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = key;
      checkbox.checked = selectedShortcuts.has(key);
      label.append(checkbox, document.createTextNode(shortcutLabel));
      profileShortcutList.appendChild(label);
    });
    updateFolderSelectAllState();
    updateSummary();
  }

  if (workModeToggle) workModeToggle.checked = workModeEnabled;
  if (startTimeInput) startTimeInput.value = workHoursConfig.startTime;
  if (endTimeInput) endTimeInput.value = workHoursConfig.endTime;
  getDayCheckboxes().forEach((checkbox) => {
    checkbox.checked = workHoursConfig.days[checkbox.id.replace("workmode-", "")];
  });

  function updateDaySelectAllState() {
    const boxes = getDayCheckboxes();
    const weekdays = boxes.filter((checkbox) => !["workmode-sat", "workmode-sun"].includes(checkbox.id));
    const everyDay = boxes.length > 0 && boxes.every((checkbox) => checkbox.checked);
    const weekdaysSelected = weekdays.length > 0 && weekdays.every((checkbox) => checkbox.checked) &&
      boxes.filter((checkbox) => ["workmode-sat", "workmode-sun"].includes(checkbox.id)).every((checkbox) => !checkbox.checked);
    dayPresetButtons.forEach((button) => {
      const selected = button.dataset.daysPreset === "every-day" ? everyDay : weekdaysSelected;
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  function updateFolderSelectAllState() {
    const boxes = getFolderCheckboxes();
    folderSelectAllCheckbox.checked = boxes.length > 0 && boxes.every((checkbox) => checkbox.checked);
    folderSelectAllCheckbox.indeterminate = boxes.some((checkbox) => checkbox.checked) && !folderSelectAllCheckbox.checked;
  }

  function updateSummary() {
    const selectedFolders = getFolderCheckboxes().filter((checkbox) => checkbox.checked).length;
    const dayCheckboxes = getDayCheckboxes();
    const selectedDays = dayCheckboxes.filter((checkbox) => checkbox.checked);
    const weekdays = dayCheckboxes.filter((checkbox) => !["workmode-sat", "workmode-sun"].includes(checkbox.id));
    let daySummary = "No days selected";
    if (selectedDays.length === dayCheckboxes.length) {
      daySummary = "Every day";
    } else if (weekdays.every((checkbox) => checkbox.checked) &&
      dayCheckboxes.filter((checkbox) => ["workmode-sat", "workmode-sun"].includes(checkbox.id)).every((checkbox) => !checkbox.checked)) {
      daySummary = "Weekdays";
    } else if (selectedDays.length) {
      daySummary = selectedDays.map((checkbox) => checkbox.labels[0].textContent.trim().slice(0, 3)).join(", ");
    }
    const folderSummary = selectedFolders === 1 ? "1 folder" : `${selectedFolders} folders`;
    const config = {
      startTime: startTimeInput.value,
      endTime: endTimeInput.value,
      days: Object.fromEntries(dayCheckboxes.map((checkbox) => [
        checkbox.id.replace("workmode-", ""),
        checkbox.checked
      ]))
    };

    if (folderCount) folderCount.textContent = `${selectedFolders} selected`;
    if (summary) {
      summary.textContent = `${daySummary} · ${formatWorkModeTime(startTimeInput.value)}–${formatWorkModeTime(endTimeInput.value)} ET · ${folderSummary}`;
    }
    if (selectedFoldersSummary) {
      const selectedFolderNames = getFolderCheckboxes()
        .filter((checkbox) => checkbox.checked)
        .map((checkbox) => checkbox.value);
      selectedFoldersSummary.textContent = selectedFolderNames.length
        ? `Selected folders: ${selectedFolderNames.join(", ")}`
        : "No work folders selected.";
    }
    if (workModeStatusText) {
      const scheduleStatus = getWorkModeScheduleStatus(
        workModeToggle.checked,
        selectedFolders,
        config
      );
      const needsSetup = [
        "Select at least one work folder",
        "Set valid work hours",
        "Choose at least one active day"
      ].includes(scheduleStatus);
      workModeStatusText.textContent = needsSetup ? "Setup required" : scheduleStatus;
      workModeStatusText.classList.toggle("needs-setup", needsSetup);
      workModeStatusText.classList.toggle("active", scheduleStatus.startsWith("Active until"));
    }
    if (validationError) {
      if (!workModeToggle.checked) {
        validationError.textContent = "";
        validationError.hidden = true;
      } else if (selectedFolders === 0) {
        validationError.textContent = uniqueFolders.length
          ? "Select at least one work folder to enable the schedule."
          : "Add a bookmark folder before enabling the schedule.";
        validationError.hidden = false;
      } else if (selectedDays.length === 0) {
        validationError.textContent = "Choose at least one active day to enable the schedule.";
        validationError.hidden = false;
      } else {
        validationError.textContent = "";
        validationError.hidden = true;
      }
    }
  }

  function validateTimeRange() {
    const valid = startTimeInput.value && endTimeInput.value && endTimeInput.value > startTimeInput.value;
    endTimeInput.setCustomValidity(valid ? "" : "End time must be later than start time.");
    return valid;
  }

  if (workModeStatusText) {
    workModeStatusText.textContent = workModeEnabled ? "Schedule on" : "Schedule off";
  }
  if (workModeToggle) {
    workModeToggle.onchange = () => {
      updateSummary();
    };
  }

  const allFolders = [];
  columns.forEach((col) => {
    if (col.title !== "/") {
      allFolders.push({ title: col.title, path: col.title });
    }
    col.children.forEach((bm) => {
      if (bm.path && bm.path.length > 0) {
        const subPath = bm.path.join(" / ");
        if (!allFolders.some((f) => f.path === subPath)) {
          allFolders.push({
            title: bm.path[bm.path.length - 1],
            path: subPath,
          });
        }
      }
    });
  });

  const uniqueFolders = Array.from(
    new Set(allFolders.map((f) => f.path))
  ).map((path) => allFolders.find((f) => f.path === path));

  const selectAllLabel = document.createElement("label");
  selectAllLabel.className = "workmode-select-all";
  folderSelectAllCheckbox.type = "checkbox";
  folderSelectAllCheckbox.id = "workmode-folders-select-all";
  selectAllLabel.appendChild(folderSelectAllCheckbox);
  selectAllLabel.appendChild(document.createTextNode("Select all folders"));
  folderList.appendChild(selectAllLabel);

  uniqueFolders.forEach((folder) => {
    const label = document.createElement("label");
    label.className = "workmode-folder-option";
    const depth = folder.path.split(" / ").length - 1;
    label.style.setProperty("--folder-depth", Math.min(depth, 4));
    label.title = folder.path;

    const indicator = document.createElement("span");
    indicator.className = "workmode-folder-icon";
    indicator.setAttribute("aria-hidden", "true");
    indicator.textContent = "📁";
    
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = folder.path;
    checkbox.setAttribute("aria-label", `Include ${folder.path}`);
    label.appendChild(indicator);
    label.appendChild(checkbox);
    label.appendChild(document.createTextNode(folder.path));
    folderList.appendChild(label);
  });

  const themeOptions = Array.from(document.querySelectorAll('input[name="theme"]')).map((radio) => ({
    value: radio.value,
    label: radio.closest(".settings-option")?.querySelector("span")?.textContent.trim() || radio.value
  }));
  profileThemeSelect.replaceChildren();
  themeOptions.forEach(({ value, label }) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    profileThemeSelect.appendChild(option);
  });
  if (!themeOptions.some((option) => option.value === getSelectedProfile()?.theme)) {
    getSelectedProfile().theme = themeOptions.some((option) => option.value === "default")
      ? "default"
      : themeOptions[0]?.value || "default";
  }
  renderProfileEditor();

  if (emptyFoldersMessage) emptyFoldersMessage.hidden = uniqueFolders.length > 0;
  folderSelectAllCheckbox.disabled = uniqueFolders.length === 0;

  folderSelectAllCheckbox.onchange = () => {
    getFolderCheckboxes().forEach((checkbox) => {
      checkbox.checked = folderSelectAllCheckbox.checked;
    });
    updateFolderSelectAllState();
    updateSummary();
  };

  folderList.onchange = (event) => {
    if (event.target !== folderSelectAllCheckbox) updateFolderSelectAllState();
    updateSummary();
  };

  profileSelect.onchange = () => {
    const currentProfile = getSelectedProfile();
    if (currentProfile) {
      currentProfile.name = profileNameInput.value.trim() || currentProfile.name;
      currentProfile.theme = profileThemeSelect.value;
      currentProfile.folderPaths = getFolderCheckboxes()
        .filter((checkbox) => checkbox.checked)
        .map((checkbox) => checkbox.value);
      currentProfile.shortcutKeys = getSelectedShortcutKeys();
    }
    selectedProfileId = profileSelect.value;
    renderProfileEditor();
  };
  profileNameInput.oninput = () => {
    profileNameInput.setCustomValidity("");
    const option = profileSelect.selectedOptions[0];
    if (option) option.textContent = profileNameInput.value.trim() || "Unnamed profile";
  };
  document.getElementById("workmode-profile-add").onclick = () => {
    const currentProfile = getSelectedProfile();
    if (currentProfile) {
      currentProfile.name = profileNameInput.value.trim() || currentProfile.name;
      currentProfile.theme = profileThemeSelect.value;
      currentProfile.folderPaths = getFolderCheckboxes()
        .filter((checkbox) => checkbox.checked)
        .map((checkbox) => checkbox.value);
      currentProfile.shortcutKeys = getSelectedShortcutKeys();
    }
    const id = `work-profile-${Date.now()}-${profiles.length}`;
    profiles.push({
      id,
      name: "New profile",
      folderPaths: currentProfile ? [...currentProfile.folderPaths] : [],
      theme: currentProfile?.theme || "default",
      shortcutKeys: currentProfile ? [...currentProfile.shortcutKeys] : []
    });
    selectedProfileId = id;
    renderProfileEditor();
    profileNameInput.focus();
    profileNameInput.select();
  };
  profileDeleteButton.onclick = () => {
    if (profiles.length <= 1) return;
    const profile = getSelectedProfile();
    if (!window.confirm(`Delete the "${profile.name}" profile?`)) return;
    profiles = profiles.filter((item) => item.id !== profile.id);
    selectedProfileId = profiles[0].id;
    renderProfileEditor();
  };

  dayPresetButtons.forEach((button) => {
    button.onclick = () => {
      const preset = button.dataset.daysPreset;
      getDayCheckboxes().forEach((checkbox) => {
        checkbox.checked = preset === "every-day" ||
          (preset === "weekdays" && !["workmode-sat", "workmode-sun"].includes(checkbox.id));
      });
      updateDaySelectAllState();
      updateSummary();
    };
  });
  getDayCheckboxes().forEach((checkbox) => {
    checkbox.onchange = () => {
      updateDaySelectAllState();
      updateSummary();
    };
  });
  [startTimeInput, endTimeInput].forEach((input) => {
    input.oninput = () => {
      validateTimeRange();
      updateSummary();
    };
  });
  updateDaySelectAllState();
  updateFolderSelectAllState();
  validateTimeRange();
  updateSummary();

  modal.classList.add("active");
  modal.setAttribute("aria-hidden", "false");
  form.scrollTop = 0;
  document.getElementById("workmode-title").focus({ preventScroll: true });
  form.scrollTop = 0;

  let statusIntervalId;
  const closeModal = () => {
    modal.classList.remove("active");
    modal.setAttribute("aria-hidden", "true");
    if (statusIntervalId) clearInterval(statusIntervalId);
    if (opener && typeof opener.focus === "function") opener.focus();
  };

  form.onkeydown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeModal();
      return;
    }
    if (event.key !== "Tab") return;

    const focusableElements = Array.from(form.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter((element) => element.getClientRects().length > 0);
    if (!focusableElements.length) {
      event.preventDefault();
      form.focus();
      return;
    }

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];
    if (event.shiftKey && (document.activeElement === firstElement || !form.contains(document.activeElement))) {
      event.preventDefault();
      lastElement.focus();
    } else if (!event.shiftKey && (document.activeElement === lastElement || !form.contains(document.activeElement))) {
      event.preventDefault();
      firstElement.focus();
    }
  };

  document.getElementById("workmode-cancel").onclick = closeModal;
  statusIntervalId = setInterval(updateSummary, 60000);

  form.onsubmit = (event) => {
    event.preventDefault();
    validateTimeRange();
    updateSummary();
    const selectedProfile = getSelectedProfile();
    const profileName = profileNameInput.value.trim();
    const duplicateName = profiles.some((profile) =>
      profile.id !== selectedProfile.id && profile.name.trim().toLowerCase() === profileName.toLowerCase()
    );
    profileNameInput.setCustomValidity(duplicateName ? "Profile names must be unique." : "");
    if (!form.reportValidity()) return;
    if (!validationError.hidden) {
      validationError.focus();
      return;
    }

    const enabled = workModeToggle.checked;
    const newWorkHoursConfig = {
      startTime: startTimeInput.value,
      endTime: endTimeInput.value,
      days: Object.fromEntries(getDayCheckboxes().map((checkbox) => [
        checkbox.id.replace("workmode-", ""),
        checkbox.checked
      ]))
    };
    const checkedFolders = getFolderCheckboxes()
      .filter((checkbox) => checkbox.checked)
      .map((checkbox) => checkbox.value);
    selectedProfile.name = profileName;
    selectedProfile.theme = profileThemeSelect.value;
    selectedProfile.folderPaths = checkedFolders;
    selectedProfile.shortcutKeys = getSelectedShortcutKeys();

    localStorage.setItem("workModeEnabled", JSON.stringify(enabled));
    localStorage.setItem("workHoursConfig", JSON.stringify(newWorkHoursConfig));
    localStorage.setItem("workModeFolders", JSON.stringify(checkedFolders));
    if (!saveWorkModeProfiles(profiles)) {
      validationError.textContent = "Could not save Work Mode profiles. Check available browser storage.";
      validationError.hidden = false;
      validationError.focus();
      return;
    }
    try {
      localStorage.setItem(WORK_MODE_ACTIVE_PROFILE_KEY, selectedProfile.id);
    } catch (error) {
      console.error("Failed to save the active Work Mode profile:", error);
      validationError.textContent = "Could not save the selected Work Mode profile.";
      validationError.hidden = false;
      validationError.focus();
      return;
    }

    closeModal();
    if (typeof autoApplyWorkMode === "function") autoApplyWorkMode();
    if (typeof updateWorkModeButton === "function") updateWorkModeButton();
  };
}

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      trunc,
      escapeHtml,
      safeLocalStorageGet,
      normalizeUrl,
      sortBookmarksInManualOrder,
      searchSettingsSections,
      searchBookmarks,
      isSafeBookmarkUrl,
      getPublicHttpUrlForCheck,
      cleanUrlForDisplay,
      getFaviconUrl,
      isValidAnalyticsLinkCheckSnapshot,
      getFolderIcon,
      getBookmarkAge,
      debounce,
      escapeRegExp,
      normalizeAccents,
      getUSHolidays,
      isUSHoliday,
      isUSWorkdayEST,
      isESTJobsTimeAndWorkday,
      isWithinWorkHours,
      isWithinWorkHoursAt,
      getWorkModeScheduleStatus,
      getWorkHoursConfig,
      validateBookmarkImport,
      parseBookmarkBackup,
      parseBookmarkHtml,
      createBookmarkHtmlExport,
      isValidWorkHoursConfig,
      getSavedWorkModeFolders,
      isValidWorkModeProfile,
      isValidWorkModeProfiles,
      getWorkModeCustomShortcutKey,
      getWorkModeShortcutOptions,
      saveWorkModeProfiles,
      getSavedWorkModeProfiles,
      getActiveWorkModeProfileId,
      getActiveWorkModeProfile,
      filterWorkModeColumns,
      getWorkModeEnabled,
      showWorkModeModal,
    };
  }
