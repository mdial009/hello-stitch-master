const assert = require("node:assert/strict");
const manifest = require("../manifest.json");

const installedListeners = [];
let contextMenuClick;
const contextMenus = [];
const createdBookmarks = [];
const badgeUpdates = [];
const omniboxInputChangedListeners = [];
const omniboxInputEnteredListeners = [];
const omniboxSuggestions = [];
const defaultSuggestions = [];
const updatedTabs = [];
const createdTabs = [];
const bookmarkNotes = {
  "https://beta.example.org/status": "Quarterly compliance follow-up",
};
const tree = [{
  id: "0",
  title: "",
  children: [{
    id: "1",
    title: "Bookmarks bar",
    children: [{
      id: "2",
      title: "Reading",
      children: [
        {
          id: "3",
          title: "Café <Alpha> Plan",
          url: "https://alpha.example.org/plan",
        },
        {
          id: "4",
          title: "Status report",
          url: "https://beta.example.org/status",
        },
      ],
    }],
  }],
}];

global.chrome = {
  runtime: {
    lastError: null,
    onInstalled: { addListener: (listener) => installedListeners.push(listener) },
  },
  contextMenus: {
    removeAll(callback) {
      contextMenus.length = 0;
      callback();
    },
    create(details, callback) {
      contextMenus.push(details);
      if (callback) callback();
    },
    onClicked: { addListener: (listener) => { contextMenuClick = listener; } },
  },
  storage: {
    local: {
      get(key, callback) {
        if (key === "bookmarkRootFolderId") callback({ [key]: "2" });
        else if (key === "bookmarkNotes") callback({ [key]: bookmarkNotes });
        else callback({});
      },
    },
  },
  bookmarks: {
    getTree(callback) {
      callback(tree);
    },
    create(details, callback) {
      createdBookmarks.push(details);
      callback({ title: details.title });
    },
  },
  omnibox: {
    setDefaultSuggestion: (details) => defaultSuggestions.push(details.description),
    onInputChanged: { addListener: (listener) => omniboxInputChangedListeners.push(listener) },
    onInputEntered: { addListener: (listener) => omniboxInputEnteredListeners.push(listener) },
  },
  tabs: {
    update: (details, callback) => {
      updatedTabs.push(details);
      callback();
    },
    create: (details, callback) => {
      createdTabs.push(details);
      callback();
    },
  },
  action: {
    setBadgeBackgroundColor() {},
    setBadgeText: (details) => badgeUpdates.push(details.text),
    setTitle() {},
  },
};

require("../background.js");
assert.equal(manifest.action.default_popup, "popup.html");
assert.equal(manifest.commands._execute_action.suggested_key.default, "Alt+Shift+S");
assert.equal(manifest.omnibox.keyword, "bm");
assert.equal(defaultSuggestions.at(-1), "Search bookmark titles, addresses, folders, and notes");
installedListeners[0]();
assert.deepEqual(contextMenus, [{
  id: "hello-stitch-save-current-page",
  title: "Save page to Hello Stitch",
  contexts: ["page"],
}]);

contextMenuClick(
  { menuItemId: "hello-stitch-save-current-page" },
  { title: "Saved Page", url: "https://example.org/page" }
);
assert.deepEqual(createdBookmarks, [{
  parentId: "2",
  title: "Saved Page",
  url: "https://example.org/page",
}]);
assert.equal(badgeUpdates.at(-1), "✓");

contextMenuClick(
  { menuItemId: "hello-stitch-save-current-page" },
  { title: "Browser Settings", url: "chrome://settings" }
);
assert.equal(createdBookmarks.length, 1);
assert.equal(badgeUpdates.at(-1), "!");

omniboxInputChangedListeners[0]("cafe alpha", (matches) => omniboxSuggestions.push(matches));
assert.equal(omniboxSuggestions.at(-1).length, 1);
assert.equal(omniboxSuggestions.at(-1)[0].content, "https://alpha.example.org/plan");
assert.match(omniboxSuggestions.at(-1)[0].description, /Café &lt;Alpha&gt; Plan/);
omniboxInputChangedListeners[0]("missing bookmark", (matches) => omniboxSuggestions.push(matches));
assert.deepEqual(omniboxSuggestions.at(-1), []);
assert.match(defaultSuggestions.at(-1), /No bookmarks match/);
omniboxInputChangedListeners[0]("quarterly compliance", (matches) => omniboxSuggestions.push(matches));
assert.equal(omniboxSuggestions.at(-1).length, 1);
assert.equal(omniboxSuggestions.at(-1)[0].content, "https://beta.example.org/status");
assert.match(omniboxSuggestions.at(-1)[0].description, /Quarterly compliance follow-up/);

omniboxInputEnteredListeners[0]("https://alpha.example.org/plan", "currentTab");
assert.deepEqual(updatedTabs, [{ url: "https://alpha.example.org/plan" }]);
omniboxInputEnteredListeners[0]("compliance follow-up", "newForegroundTab");
assert.deepEqual(createdTabs, [{
  url: "https://beta.example.org/status",
  active: true,
}]);

console.log("background tests passed");
