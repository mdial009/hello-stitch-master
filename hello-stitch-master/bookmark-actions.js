function callBookmarkAction(runtime, method, ...args) {
  return new Promise((resolve, reject) => {
    method(...args, (result) => {
      const error = runtime && runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve(result);
    });
  });
}

async function updateBookmarkAndMove(bookmarksApi, runtime, bookmarkId, changes, destinationParentId) {
  const updated = await callBookmarkAction(runtime, bookmarksApi.update.bind(bookmarksApi), String(bookmarkId), changes);
  if (!destinationParentId) return updated;
  const current = await callBookmarkAction(runtime, bookmarksApi.get.bind(bookmarksApi), String(bookmarkId));
  const bookmark = Array.isArray(current) ? current[0] : current;
  if (!bookmark) throw new Error("The bookmark no longer exists.");
  if (String(bookmark.parentId) === String(destinationParentId)) return updated;
  return callBookmarkAction(runtime, bookmarksApi.move.bind(bookmarksApi), String(bookmarkId), {
    parentId: String(destinationParentId),
  });
}

function removeBookmarkById(bookmarksApi, runtime, bookmarkId) {
  if (!bookmarkId) return Promise.reject(new Error("A bookmark ID is required."));
  return callBookmarkAction(runtime, bookmarksApi.remove.bind(bookmarksApi), String(bookmarkId));
}

async function moveBookmarkToFolder(bookmarksApi, runtime, bookmarkId, destinationParentId) {
  if (!bookmarkId) throw new Error("A bookmark ID is required.");
  if (!destinationParentId) throw new Error("A destination folder ID is required.");
  const bookmark = await getBookmarkById(bookmarksApi, runtime, bookmarkId);
  if (!bookmark.url) throw new Error("Only individual bookmarks can be moved.");
  if (String(bookmark.parentId) === String(destinationParentId)) return false;
  await callBookmarkAction(runtime, bookmarksApi.move.bind(bookmarksApi), String(bookmarkId), {
    parentId: String(destinationParentId),
  });
  return true;
}

function getBookmarkById(bookmarksApi, runtime, bookmarkId) {
  if (!bookmarkId) return Promise.reject(new Error("A bookmark ID is required."));
  return callBookmarkAction(runtime, bookmarksApi.get.bind(bookmarksApi), String(bookmarkId))
    .then((result) => {
      const bookmark = Array.isArray(result) ? result[0] : result;
      if (!bookmark) throw new Error("The bookmark no longer exists.");
      return bookmark;
    });
}

function findBookmarkFolder(nodes, folderId) {
  if (!Array.isArray(nodes) || !folderId) return null;
  for (const node of nodes) {
    if (String(node.id) === String(folderId) && Array.isArray(node.children)) return node;
    const nested = findBookmarkFolder(node.children, folderId);
    if (nested) return nested;
  }
  return null;
}

async function restoreBookmarkFromTrash(bookmarksApi, runtime, trashEntry, fallbackFolderId) {
  if (!trashEntry || !trashEntry.title || !trashEntry.url) {
    throw new Error("The trash entry is missing its bookmark title or URL.");
  }
  const tree = await callBookmarkAction(runtime, bookmarksApi.getTree.bind(bookmarksApi));
  const originalFolder = findBookmarkFolder(tree, trashEntry.parentId);
  const destinationFolder = originalFolder || findBookmarkFolder(tree, fallbackFolderId);
  if (!destinationFolder) {
    throw new Error("The original bookmark folder and fallback folder are unavailable.");
  }

  const details = {
    parentId: String(destinationFolder.id),
    title: String(trashEntry.title),
    url: String(trashEntry.url),
  };
  if (originalFolder && Number.isInteger(trashEntry.index)) {
    details.index = Math.min(Math.max(trashEntry.index, 0), originalFolder.children.length);
  }

  const bookmark = await callBookmarkAction(runtime, bookmarksApi.create.bind(bookmarksApi), details);
  return { bookmark, restoredToOriginalFolder: Boolean(originalFolder) };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    getBookmarkById,
    moveBookmarkToFolder,
    restoreBookmarkFromTrash,
    updateBookmarkAndMove,
    removeBookmarkById,
  };
}
