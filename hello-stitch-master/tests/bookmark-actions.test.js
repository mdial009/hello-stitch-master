const assert = require("assert");
const {
  getBookmarkById,
  moveBookmarkToFolder,
  removeBookmarkById,
  restoreBookmarkFromTrash,
  updateBookmarkAndMove,
} = require("../bookmark-actions");

function createApi() {
  const nodes = new Map([
    ["one", { id: "one", title: "First copy", url: "https://same.example/", parentId: "folder-a" }],
    ["two", { id: "two", title: "Second copy", url: "https://same.example/", parentId: "folder-a" }],
  ]);
  const calls = [];
  return {
    nodes,
    calls,
    api: {
      update(id, changes, callback) {
        const node = nodes.get(id);
        Object.assign(node, changes);
        calls.push(["update", id]);
        callback(node);
      },
      get(id, callback) {
        callback([nodes.get(id)]);
      },
      move(id, destination, callback) {
        nodes.get(id).parentId = destination.parentId;
        calls.push(["move", id, destination.parentId]);
        callback(nodes.get(id));
      },
      remove(id, callback) {
        calls.push(["remove", id]);
        nodes.delete(id);
        callback();
      },
    },
  };
}

async function run() {
  const { api, nodes, calls } = createApi();
  await updateBookmarkAndMove(api, {}, "two", {
    title: "Edited second copy",
    url: "https://same.example/",
  }, "folder-b");
  assert.strictEqual(nodes.get("two").title, "Edited second copy");
  assert.strictEqual(nodes.get("two").parentId, "folder-b");
  assert.strictEqual(nodes.get("one").title, "First copy");
  assert.deepStrictEqual(calls.slice(0, 2), [["update", "two"], ["move", "two", "folder-b"]]);

  assert.strictEqual((await getBookmarkById(api, {}, "one")).title, "First copy");
  assert.strictEqual(await moveBookmarkToFolder(api, {}, "one", "folder-b"), true);
  assert.strictEqual(await moveBookmarkToFolder(api, {}, "one", "folder-b"), false);
  assert.strictEqual(nodes.get("one").parentId, "folder-b");
  assert.deepStrictEqual(calls[2], ["move", "one", "folder-b"]);
  await removeBookmarkById(api, {}, "one");
  assert.strictEqual(nodes.has("one"), false);
  assert.strictEqual(nodes.has("two"), true);
  assert.deepStrictEqual(calls[3], ["remove", "one"]);

  await assert.rejects(() => removeBookmarkById(api, {}, ""), /ID is required/);

  const restoreTree = [{
    id: "root",
    children: [
      { id: "original", title: "Original", children: [] },
      { id: "fallback", title: "Fallback", children: [] },
    ],
  }];
  const createdBookmarks = [];
  const restoreApi = {
    getTree(callback) {
      callback(restoreTree);
    },
    create(details, callback) {
      const bookmark = { id: `restored-${createdBookmarks.length + 1}`, ...details };
      const parent = restoreTree[0].children.find((folder) => folder.id === details.parentId);
      if (Number.isInteger(details.index)) parent.children.splice(details.index, 0, bookmark);
      else parent.children.push(bookmark);
      createdBookmarks.push(bookmark);
      callback(bookmark);
    },
  };
  const trashEntry = {
    title: "Recovered",
    url: "https://recover.example/",
    parentId: "original",
    index: 0,
  };
  const restored = await restoreBookmarkFromTrash(restoreApi, {}, trashEntry, "fallback");
  assert.strictEqual(restored.restoredToOriginalFolder, true);
  assert.strictEqual(createdBookmarks[0].parentId, "original");
  assert.strictEqual(createdBookmarks[0].index, 0);

  restoreTree[0].children = restoreTree[0].children.filter((folder) => folder.id !== "original");
  const fallbackRestore = await restoreBookmarkFromTrash(restoreApi, {}, trashEntry, "fallback");
  assert.strictEqual(fallbackRestore.restoredToOriginalFolder, false);
  assert.strictEqual(createdBookmarks[1].parentId, "fallback");
}

run().then(() => {
  console.log("bookmark actions tests passed");
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
