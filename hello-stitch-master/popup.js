const TAGS_KEY = "bookmarkTags";
const BOOKMARK_ROOT_ID_KEY = "bookmarkRootFolderId";
const BOOKMARK_ROOT_TITLE = /(bookmarks(\s*tool)?\s*bar|favou?rites bar)/i;
const SESSIONS_FOLDER_TITLE = "Saved Sessions";
const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "ftp:", "file:"]);

const currentPageLabel = document.getElementById("current-page");
const titleInput = document.getElementById("bookmark-title");
const folderSelect = document.getElementById("bookmark-folder");
const tagsInput = document.getElementById("bookmark-tags");
const saveButton = document.getElementById("save-bookmark");
const saveStatus = document.getElementById("save-status");
const sessionNameInput = document.getElementById("session-name");
const saveSessionButton = document.getElementById("save-session");
const sessionStatus = document.getElementById("session-status");
const savedSessionSelect = document.getElementById("saved-session-select");
const openSessionButton = document.getElementById("open-session");
let activeTab = null;
let bookmarkTree = [];

function callChromeApi(method, ...args) {
  return new Promise((resolve, reject) => {
    method(...args, (result) => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve(result);
    });
  });
}

function collectFolders(tree) {
  const folders = [];
  function visit(node, path) {
    if (!Array.isArray(node.children)) return;
    const nextPath = node.title ? [...path, node.title] : path;
    if (String(node.id) !== "0") {
      folders.push({
        id: String(node.id),
        title: node.title || "Bookmarks",
        path: nextPath.join(" / "),
      });
    }
    node.children.forEach((child) => visit(child, nextPath));
  }
  tree.forEach((root) => visit(root, []));
  return folders;
}

function findFolderById(nodes, folderId) {
  for (const node of nodes) {
    if (String(node.id) === String(folderId) && Array.isArray(node.children)) return node;
    const found = findFolderById(node.children || [], folderId);
    if (found) return found;
  }
  return null;
}

function isBookmarkableUrl(value) {
  try {
    return ALLOWED_PROTOCOLS.has(new URL(value).protocol);
  } catch {
    return false;
  }
}

function getSessionFolders(tree, parentId) {
  const parentFolder = findFolderById(tree, parentId);
  const sessionsFolder = parentFolder?.children?.find((node) =>
    Array.isArray(node.children) && node.title === SESSIONS_FOLDER_TITLE
  );
  return (sessionsFolder?.children || []).filter((node) =>
    Array.isArray(node.children) && node.children.some((child) => isBookmarkableUrl(child.url))
  );
}

function populateSavedSessions(tree, parentId, preferredSessionId = savedSessionSelect.value) {
  const sessions = getSessionFolders(tree, parentId);
  savedSessionSelect.replaceChildren();
  if (!sessions.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "No saved sessions";
    savedSessionSelect.appendChild(option);
    savedSessionSelect.disabled = true;
    openSessionButton.disabled = true;
    return;
  }

  sessions.slice().reverse().forEach((session) => {
    const tabCount = session.children.filter((child) => isBookmarkableUrl(child.url)).length;
    const option = document.createElement("option");
    option.value = String(session.id);
    option.textContent = `${session.title} (${tabCount} tabs)`;
    savedSessionSelect.appendChild(option);
  });
  savedSessionSelect.disabled = false;
  savedSessionSelect.value = sessions.some((session) => String(session.id) === preferredSessionId)
    ? preferredSessionId
    : String(sessions[sessions.length - 1].id);
  openSessionButton.disabled = false;
}

function populateFolders(tree) {
  const folders = collectFolders(tree);
  folderSelect.replaceChildren();
  folders.forEach((folder) => {
    const option = document.createElement("option");
    option.value = folder.id;
    option.textContent = folder.path;
    option.dataset.title = folder.title;
    folderSelect.appendChild(option);
  });

  if (!folders.length) throw new Error("No bookmark folders are available. Create one in your browser first.");

  const savedFolderId = localStorage.getItem(BOOKMARK_ROOT_ID_KEY);
  const preferredFolder = folders.find((folder) => folder.id === savedFolderId) ||
    folders.find((folder) => BOOKMARK_ROOT_TITLE.test(folder.title)) ||
    folders[0];
  folderSelect.value = preferredFolder.id;
  populateSavedSessions(tree, folderSelect.value);
}

function parseTags(value) {
  const seen = new Set();
  return value.split(",")
    .map((tag) => tag.trim())
    .filter((tag) => {
      const key = tag.toLowerCase();
      if (!tag || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function saveTags(url, tags) {
  if (!tags.length) return;
  const raw = localStorage.getItem(TAGS_KEY);
  const tagsByUrl = raw ? JSON.parse(raw) : {};
  if (!tagsByUrl || typeof tagsByUrl !== "object" || Array.isArray(tagsByUrl)) {
    throw new Error("Saved tag data has an invalid format.");
  }
  const existingTags = Array.isArray(tagsByUrl[url]) ? tagsByUrl[url] : [];
  if (!existingTags.every((tag) => typeof tag === "string")) {
    throw new Error("Saved tags for this bookmark have an invalid format.");
  }
  tagsByUrl[url] = parseTags([...existingTags, ...tags].join(","));
  localStorage.setItem(TAGS_KEY, JSON.stringify(tagsByUrl));
}

function setSessionStatus(message, state) {
  sessionStatus.textContent = message;
  sessionStatus.dataset.state = state;
}

function createDefaultSessionName() {
  return `Session ${new Date().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`;
}

async function initializePopup() {
  document.getElementById("open-hello-stitch").href =
    chrome.runtime.getURL("index.html?showHelloStitch=1");
  const [tab] = await callChromeApi(
    chrome.tabs.query.bind(chrome.tabs),
    { active: true, currentWindow: true }
  );
  let currentTabError = null;
  if (!tab) {
    currentTabError = "Could not read the current browser tab.";
  } else {
    try {
      const url = new URL(tab.url);
      if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
        throw new Error("This type of page cannot be saved as a bookmark.");
      }
      activeTab = tab;
      titleInput.value = tab.title || url.href;
      currentPageLabel.textContent = tab.title || url.href;
    } catch (error) {
      currentTabError = error.message;
      currentPageLabel.textContent = tab.title || tab.url || "Current tab unavailable";
    }
  }

  const tree = await callChromeApi(chrome.bookmarks.getTree.bind(chrome.bookmarks));
  bookmarkTree = tree;
  populateFolders(tree);
  if (activeTab) {
    saveButton.disabled = false;
  } else {
    saveStatus.textContent = currentTabError;
    saveStatus.dataset.state = "error";
  }
  saveSessionButton.disabled = false;
  sessionNameInput.value = createDefaultSessionName();
}

document.getElementById("save-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeTab) return;
  saveButton.disabled = true;
  saveStatus.textContent = "";
  const selectedFolder = folderSelect.selectedOptions[0];
  const title = titleInput.value.trim() || activeTab.url;
  try {
    const bookmark = await callChromeApi(
      chrome.bookmarks.create.bind(chrome.bookmarks),
      {
        parentId: folderSelect.value,
        title,
        url: activeTab.url,
      }
    );
    try {
      saveTags(activeTab.url, parseTags(tagsInput.value));
      saveStatus.textContent = `Saved "${bookmark.title}" to ${selectedFolder.textContent}.`;
    } catch (error) {
      console.error("Bookmark saved, but its tags could not be stored:", error);
      saveStatus.textContent = `Bookmark saved, but tags could not be saved: ${error.message}`;
      saveStatus.dataset.state = "warning";
      return;
    }
    saveStatus.dataset.state = "success";
  } catch (error) {
    console.error("Could not save the current tab:", error);
    saveStatus.textContent = `Could not save bookmark: ${error.message}`;
    saveStatus.dataset.state = "error";
    saveButton.disabled = false;
  }
});

folderSelect.addEventListener("change", () => {
  populateSavedSessions(bookmarkTree, folderSelect.value);
});

document.getElementById("save-session-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  saveSessionButton.disabled = true;
  setSessionStatus("", "");
  let savedCount = 0;
  try {
    const granted = await callChromeApi(
      chrome.permissions.request.bind(chrome.permissions),
      { permissions: ["tabs"] }
    );
    if (!granted) throw new Error("Tab access was not granted; no session was saved.");

    const tabs = await callChromeApi(
      chrome.tabs.query.bind(chrome.tabs),
      { currentWindow: true }
    );
    const eligibleTabs = tabs.filter((tab) => isBookmarkableUrl(tab.url));
    const skippedCount = tabs.length - eligibleTabs.length;
    if (!eligibleTabs.length) throw new Error("No bookmarkable tabs were found in this window.");

    bookmarkTree = await callChromeApi(chrome.bookmarks.getTree.bind(chrome.bookmarks));
    const parentFolder = findFolderById(bookmarkTree, folderSelect.value);
    if (!parentFolder) throw new Error("The selected bookmark folder no longer exists.");

    let sessionsFolder = parentFolder.children.find((node) =>
      Array.isArray(node.children) && node.title === SESSIONS_FOLDER_TITLE
    );
    if (!sessionsFolder) {
      sessionsFolder = await callChromeApi(
        chrome.bookmarks.create.bind(chrome.bookmarks),
        { parentId: String(parentFolder.id), title: SESSIONS_FOLDER_TITLE }
      );
    }

    const sessionName = sessionNameInput.value.trim();
    if (!sessionName) throw new Error("Enter a name for this session.");
    const sessionFolder = await callChromeApi(
      chrome.bookmarks.create.bind(chrome.bookmarks),
      { parentId: String(sessionsFolder.id), title: sessionName }
    );

    let failedCount = 0;
    for (const tab of eligibleTabs) {
      try {
        await callChromeApi(
          chrome.bookmarks.create.bind(chrome.bookmarks),
          {
            parentId: String(sessionFolder.id),
            title: tab.title || tab.url,
            url: tab.url,
          }
        );
        savedCount++;
      } catch (error) {
        failedCount++;
        console.error(`Could not save session tab "${tab.title || tab.url}":`, error);
      }
    }

    bookmarkTree = await callChromeApi(chrome.bookmarks.getTree.bind(chrome.bookmarks));
    populateSavedSessions(bookmarkTree, folderSelect.value, String(sessionFolder.id));
    const details = [
      skippedCount ? `Skipped ${skippedCount} unbookmarkable tab${skippedCount === 1 ? "" : "s"}.` : "",
      failedCount ? `${failedCount} tab${failedCount === 1 ? "" : "s"} could not be saved.` : "",
    ].filter(Boolean).join(" ");
    const complete = savedCount === eligibleTabs.length && skippedCount === 0;
    setSessionStatus(
      `Saved ${savedCount} of ${eligibleTabs.length} tabs to "${sessionName}".${details ? ` ${details}` : ""}`,
      complete ? "success" : "warning"
    );
  } catch (error) {
    console.error("Could not save the browser session:", error);
    const message = savedCount
      ? `Saved ${savedCount} tabs, but could not finish: ${error.message}`
      : `Could not save session: ${error.message}`;
    setSessionStatus(message, "error");
  } finally {
    saveSessionButton.disabled = false;
  }
});

openSessionButton.addEventListener("click", async () => {
  openSessionButton.disabled = true;
  setSessionStatus("", "");
  try {
    const selectedSessionId = savedSessionSelect.value;
    bookmarkTree = await callChromeApi(chrome.bookmarks.getTree.bind(chrome.bookmarks));
    populateSavedSessions(bookmarkTree, folderSelect.value, selectedSessionId);
    const sessionFolder = findFolderById(bookmarkTree, selectedSessionId);
    if (!sessionFolder) throw new Error("That saved session no longer exists.");

    const sessionTabs = sessionFolder.children.filter((child) => isBookmarkableUrl(child.url));
    if (!sessionTabs.length) throw new Error("This saved session has no bookmarkable tabs.");
    if (!window.confirm(`Open ${sessionTabs.length} tabs from "${sessionFolder.title}" in this window?`)) {
      setSessionStatus("Opening session cancelled.", "warning");
      return;
    }

    let openedCount = 0;
    for (const [index, bookmark] of sessionTabs.entries()) {
      try {
        await callChromeApi(
          chrome.tabs.create.bind(chrome.tabs),
          { url: bookmark.url, active: index === 0 }
        );
        openedCount++;
      } catch (error) {
        console.error(`Could not open session tab "${bookmark.title}":`, error);
      }
    }
    const failedCount = sessionTabs.length - openedCount;
    setSessionStatus(
      failedCount
        ? `Opened ${openedCount} of ${sessionTabs.length} tabs; ${failedCount} could not be opened.`
        : `Opened ${openedCount} tabs from "${sessionFolder.title}".`,
      failedCount ? "warning" : "success"
    );
  } catch (error) {
    console.error("Could not open the saved session:", error);
    setSessionStatus(`Could not open session: ${error.message}`, "error");
  } finally {
    openSessionButton.disabled = !savedSessionSelect.value;
  }
});

initializePopup().catch((error) => {
  console.error("Could not initialize the Save current tab popup:", error);
  currentPageLabel.textContent = "Current tab unavailable";
  saveStatus.textContent = error.message;
  saveStatus.dataset.state = "error";
});
