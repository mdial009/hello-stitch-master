// simple Node-based tests for utility functions
const assert = require('assert');
const {
  normalizeUrl,
  isESTJobsTimeAndWorkday,
  trunc,
  safeLocalStorageGet,
  sortBookmarksInManualOrder,
  searchSettingsSections,
  searchBookmarks,
  isSafeBookmarkUrl,
  getPublicHttpUrlForCheck,
  getFaviconUrl,
  isValidAnalyticsLinkCheckSnapshot,
  validateBookmarkImport,
  parseBookmarkBackup,
  createBookmarkHtmlExport,
  isValidWorkHoursConfig,
  isWithinWorkHoursAt,
  getWorkModeScheduleStatus,
  filterWorkModeColumns,
  getSavedWorkModeProfiles,
  getActiveWorkModeProfileId,
  saveWorkModeProfiles,
  isValidWorkModeProfiles,
} = require('../utils');

// normalizeUrl
assert.strictEqual(normalizeUrl('https://example.com/'), 'example.com');
assert.strictEqual(normalizeUrl('http://sub.domain.net/path/'), 'sub.domain.net/path');
assert.strictEqual(normalizeUrl('ftp://notchanged'), 'ftp://notchanged');
assert.deepStrictEqual(
  sortBookmarksInManualOrder([
    { title: "Third", manualOrder: 2 },
    { title: "First", manualOrder: 0 },
    { title: "Second", manualOrder: 1 },
  ]).map((bookmark) => bookmark.title),
  ["First", "Second", "Third"]
);

const settingsSections = [
  {
    title: "Theme",
    searchText: "Choose an appearance",
    options: ["Default", "Ocean", "Sunset"],
  },
  {
    title: "Typography",
    searchText: "Choose a font",
    options: ["Open Sans", "Poppins"],
  },
  {
    title: "Accessibility",
    searchText: "Café and reduced motion",
    options: ["Disable animations"],
  },
];
assert.deepStrictEqual(
  searchSettingsSections(settingsSections, "oCeAn").map(({ title, matchingOptions }) => ({
    title,
    matchingOptions,
  })),
  [{ title: "Theme", matchingOptions: ["Ocean"] }]
);
assert.deepStrictEqual(
  searchSettingsSections(settingsSections, "cafe motion").map(({ title }) => title),
  ["Accessibility"]
);
assert.strictEqual(searchSettingsSections(settingsSections, "   ").length, 0);

const searchableBookmarks = [
  { title: "Café Guide", url: "https://example.com/articles" },
  { title: "Project Board", url: "https://tasks.example.net/board", folderLabel: "Work" },
];
const bookmarkTags = {
  "https://example.com/articles": ["recipes", "reference"],
  "https://tasks.example.net/board": ["planning"],
};
const bookmarkNotes = {
  "https://example.com/articles": "Café itinerary for spring break",
};
assert.deepStrictEqual(
  searchBookmarks(searchableBookmarks, "cafe recipes", bookmarkTags).map(({ title }) => title),
  ["Café Guide"]
);
assert.deepStrictEqual(
  searchBookmarks(searchableBookmarks, "tasks board planning", bookmarkTags).map(({ title }) => title),
  ["Project Board"]
);
assert.deepStrictEqual(
  searchBookmarks(searchableBookmarks, "cafe spring", bookmarkTags, bookmarkNotes).map(({ title }) => title),
  ["Café Guide"]
);
assert.deepStrictEqual(searchBookmarks(searchableBookmarks, "missing", bookmarkTags), []);
assert.deepStrictEqual(searchBookmarks(searchableBookmarks, "   ", bookmarkTags), []);

// trunc
assert.strictEqual(trunc('hello', 2), 'h…');
assert.strictEqual(trunc('short', 10), 'short');

// localStorage parsing validates both JSON and the expected shape
const storedValues = new Map([['remoteFaviconsEnabled', 'false']]);
global.localStorage = {
  getItem: (key) => storedValues.get(key) ?? null,
  setItem: (key, value) => storedValues.set(key, String(value)),
};
assert.strictEqual(safeLocalStorageGet('missing', [], Array.isArray).length, 0);
assert.strictEqual(
  safeLocalStorageGet('remoteFaviconsEnabled', true, (value) => typeof value === 'boolean'),
  false
);
assert.strictEqual(getFaviconUrl('https://example.com/path'), '');
assert.strictEqual(isValidAnalyticsLinkCheckSnapshot({
  checkedAt: 1700000000000,
  complete: true,
  results: [{
    url: "https://example.com/",
    label: "Example",
    host: "example.com",
    message: "Responded (200)",
    status: "reachable",
  }],
}), true);
assert.strictEqual(isValidAnalyticsLinkCheckSnapshot({
  checkedAt: 1700000000000,
  complete: true,
  results: [{ url: "https://example.com/", status: "unknown" }],
}), false);
assert.strictEqual(isSafeBookmarkUrl('JAVASCRIPT:alert(1)'), false);
assert.strictEqual(isSafeBookmarkUrl('https://example.com'), true);
assert.strictEqual(
  getPublicHttpUrlForCheck("https://example.com/path?token=1#section"),
  "https://example.com/path?token=1"
);
assert.strictEqual(getPublicHttpUrlForCheck("http://127.0.0.1/admin"), null);
assert.strictEqual(getPublicHttpUrlForCheck("http://192.168.1.1/"), null);
assert.strictEqual(getPublicHttpUrlForCheck("http://172.16.0.1/"), null);
assert.strictEqual(getPublicHttpUrlForCheck("https://printer.local/"), null);
assert.strictEqual(getPublicHttpUrlForCheck("https://example.onion/"), null);
assert.strictEqual(getPublicHttpUrlForCheck("https://user:pass@example.com/"), null);
assert.strictEqual(getPublicHttpUrlForCheck("javascript:alert(1)"), null);
storedValues.set('remoteFaviconsEnabled', 'true');
assert.strictEqual(
  getFaviconUrl('https://example.com/path'),
  'https://www.google.com/s2/favicons?domain=example.com&sz=32'
);

// Backup validation rejects malformed folders and executable URLs before import.
const validImport = validateBookmarkImport([{
  title: 'Projects',
  children: [{
    title: 'Example',
    url: 'https://example.com/',
    path: ['Projects', 'Dev'],
    id: 'untrusted-source-id',
  }],
}]);
assert.deepStrictEqual(validImport, [{
  title: 'Projects',
  children: [{
    title: 'Example',
    url: 'https://example.com/',
    path: ['Projects', 'Dev'],
  }],
}]);
assert.throws(
  () => validateBookmarkImport([{ title: '/', children: [{ title: 'Bad', url: 'javascript:alert(1)' }] }]),
  /scheme/
);
assert.throws(() => validateBookmarkImport([{ title: 'Missing children' }]), /invalid format/);
const versionedBackup = parseBookmarkBackup({
  format: "hello-stitch-bookmarks",
  version: 1,
  bookmarks: [{
    title: "Folder",
    children: [
      { title: "Second", url: "https://second.example/", manualOrder: 1 },
      { title: "First", url: "https://first.example/", manualOrder: 0 },
    ],
  }],
});
assert.deepStrictEqual(versionedBackup.bookmarks[0].children.map((bookmark) => bookmark.title), ["First", "Second"]);
assert.strictEqual(versionedBackup.isFullBackup, false);
const fullBackup = parseBookmarkBackup({
  format: "hello-stitch-full-backup",
  version: 1,
  bookmarks: [{ title: "/", children: [] }],
  settings: { selectedTheme: "matrix" },
});
assert.deepStrictEqual(fullBackup.settings, { selectedTheme: "matrix" });
assert.strictEqual(fullBackup.isFullBackup, true);
const bookmarkHtml = createBookmarkHtmlExport([
  {
    title: "Work & <Dev>",
    children: [{
      title: "Docs > Notes",
      url: "https://example.com/?a=1&b=2",
      path: ["Work & <Dev>", "Nested"],
    }],
  },
  {
    title: "/",
    children: [{ title: "Root link", url: "https://root.example/", path: [] }],
  },
]);
assert(bookmarkHtml.startsWith("<!DOCTYPE NETSCAPE-Bookmark-file-1>"));
assert(bookmarkHtml.includes("<H3>Work &amp; &lt;Dev&gt;</H3>"));
assert(bookmarkHtml.includes("<H3>Nested</H3>"));
assert(bookmarkHtml.includes('HREF="https://example.com/?a=1&amp;b=2"'));
assert(bookmarkHtml.includes("Docs &gt; Notes"));
assert(bookmarkHtml.includes('<A HREF="https://root.example/">Root link</A>'));
assert.throws(() => parseBookmarkBackup({
  format: "hello-stitch-full-backup",
  version: 2,
  bookmarks: [],
  settings: {},
}), /supported/);
assert.throws(() => parseBookmarkBackup({
  format: "hello-stitch-full-backup",
  version: 1,
  bookmarks: [],
  settings: { selectedTheme: 7 },
}), /invalid settings/);
assert.strictEqual(isValidWorkHoursConfig({
  startTime: '08:00',
  endTime: '16:00',
  days: { mon: true, tue: true, wed: true, thu: true, fri: true, sat: false, sun: false },
}), true);
assert.strictEqual(isValidWorkHoursConfig({ startTime: '25:00', endTime: '16:00', days: {} }), false);
assert.strictEqual(isValidWorkHoursConfig({
  startTime: '16:00',
  endTime: '08:00',
  days: { mon: true, tue: true, wed: true, thu: true, fri: true, sat: false, sun: false },
}), false);
assert.strictEqual(isValidWorkHoursConfig({
  startTime: '08:00',
  endTime: '08:00',
  days: { mon: true, tue: true, wed: true, thu: true, fri: true, sat: false, sun: false },
}), false);

const easternWeekdays = {
  mon: true,
  tue: true,
  wed: true,
  thu: true,
  fri: true,
  sat: false,
  sun: false,
};
const easternHours = { startTime: '08:00', endTime: '16:00', days: easternWeekdays };
assert.strictEqual(isWithinWorkHoursAt(easternHours, new Date('2026-10-15T12:00:00Z')), true);
assert.strictEqual(isWithinWorkHoursAt(easternHours, new Date('2026-10-15T11:59:00Z')), false);
assert.strictEqual(isWithinWorkHoursAt(easternHours, new Date('2026-10-15T20:00:00Z')), false);
assert.strictEqual(isWithinWorkHoursAt(easternHours, new Date('2026-01-15T13:00:00Z')), true);
assert.strictEqual(isWithinWorkHoursAt(easternHours, new Date('2026-10-16T19:59:00Z')), true);
assert.strictEqual(isWithinWorkHoursAt({
  ...easternHours,
  days: { ...easternWeekdays, fri: false },
}, new Date('2026-10-16T19:59:00Z')), false);
assert.strictEqual(
  getWorkModeScheduleStatus(true, 0, easternHours, new Date('2026-10-15T12:00:00Z')),
  'Select at least one work folder'
);
assert.strictEqual(
  getWorkModeScheduleStatus(true, 1, { ...easternHours, days: Object.fromEntries(Object.keys(easternWeekdays).map((day) => [day, false])) }, new Date('2026-10-15T12:00:00Z')),
  'Choose at least one active day'
);
assert.strictEqual(
  getWorkModeScheduleStatus(true, 1, easternHours, new Date('2026-10-15T12:00:00Z')),
  'Active until 4:00 PM ET'
);
assert.strictEqual(
  getWorkModeScheduleStatus(true, 1, easternHours, new Date('2026-10-15T11:00:00Z')),
  'Next active Today at 8:00 AM ET'
);
assert.strictEqual(
  getWorkModeScheduleStatus(true, 1, easternHours, new Date('2026-10-15T21:00:00Z')),
  'Next active Friday at 8:00 AM ET'
);

const parentBookmark = { id: 'bookmark-1', title: 'Project', url: 'https://example.com', path: ['Work', 'Projects'] };
const distinctDuplicateUrl = { id: 'bookmark-2', title: 'Project copy', url: 'https://example.com', path: ['Work'] };
assert.deepStrictEqual(
  filterWorkModeColumns([
    { title: 'Work', children: [parentBookmark, distinctDuplicateUrl] },
    { title: 'Personal', children: [{ id: 'bookmark-3', title: 'Other', url: 'https://other.example', path: ['Personal'] }] },
  ], ['Work', 'Work / Projects']).map((column) => ({
    title: column.title,
    ids: column.children.map((bookmark) => bookmark.id),
  })),
  [{ title: 'Work', ids: ['bookmark-1', 'bookmark-2'] }]
);

storedValues.set("workModeFolders", JSON.stringify(["Work"]));
storedValues.set("selectedTheme", "ocean");
const migratedWorkProfiles = getSavedWorkModeProfiles();
assert.deepStrictEqual(migratedWorkProfiles.map(({ name, folderPaths, theme }) => ({
  name,
  folderPaths,
  theme,
})), [{
  name: "Work",
  folderPaths: ["Work"],
  theme: "ocean",
}]);
assert.strictEqual(getActiveWorkModeProfileId(), "work-default");
const schoolProfile = {
  id: "school",
  name: "School",
  folderPaths: ["School"],
  theme: "matrix",
  shortcutKeys: ["builtin:youtube-button"],
};
assert.strictEqual(saveWorkModeProfiles([...migratedWorkProfiles, schoolProfile]), true);
storedValues.set("workModeActiveProfile", "school");
assert.strictEqual(getActiveWorkModeProfileId(), "school");
assert.strictEqual(isValidWorkModeProfiles([
  schoolProfile,
  { ...schoolProfile, name: "School 2" },
]), false);

// isESTJobsTimeAndWorkday can't be reliably asserted without mocking date, but ensure it returns a boolean
assert.strictEqual(typeof isESTJobsTimeAndWorkday(), 'boolean');

console.log('utils tests passed');
