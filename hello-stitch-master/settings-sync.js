(() => {
  const SYNC_STORAGE_KEY = "helloStitchSyncedPreferences";
  const BACKUPS_STORAGE_KEY = "helloStitchAutomaticBackups";
  const DEVICE_ID_STORAGE_KEY = "helloStitchDeviceId";
  const BACKUP_LIMIT = 5;
  const MAX_SYNC_BYTES = 7000;
  const SYNCABLE_SETTINGS_KEYS = [
    "selectedTheme",
    "selectedFont",
    "selectedFontSize",
    "customTitle",
    "bookmarkSortPreference",
    "pinnedBookmarks",
    "customQuickLinks",
    "builtInQuickLinkVisibility",
    "showMostVisitedQuickLinks",
    "animationsEnabled",
    "motionPreferences",
    "bookmarkColumnCollapsedState",
    "archivedFolders",
  ];
  const syncableKeySet = new Set(SYNCABLE_SETTINGS_KEYS);
  const syncCheckbox = document.getElementById("settings-sync-enabled");
  const syncStatus = document.getElementById("settings-sync-status");
  const backupNowButton = document.getElementById("settings-backup-now");
  const backupSelect = document.getElementById("settings-backup-select");
  const restoreBackupButton = document.getElementById("settings-restore-backup");
  const originalSetItem = Storage.prototype.setItem;
  const originalRemoveItem = Storage.prototype.removeItem;
  const originalClear = Storage.prototype.clear;
  let deviceId = null;
  let syncEnabled = false;
  let ready = false;
  let busy = false;
  let applyingSettings = false;
  let pendingLocalChanges = false;
  let persistTimer = null;
  let backupQueue = Promise.resolve();
  let syncQueue = Promise.resolve();
  let backups = [];

  function getStorageArea(areaName) {
    const area = chrome.storage && chrome.storage[areaName];
    if (!area || typeof area.get !== "function" || typeof area.set !== "function") {
      throw new Error(`Browser ${areaName} storage is unavailable.`);
    }
    return area;
  }

  function callStorage(area, method, ...args) {
    return new Promise((resolve, reject) => {
      if (typeof area[method] !== "function") {
        reject(new Error(`Browser storage method "${method}" is unavailable.`));
        return;
      }
      area[method](...args, (result) => {
        const error = chrome.runtime && chrome.runtime.lastError;
        if (error) reject(new Error(error.message));
        else resolve(result);
      });
    });
  }

  function setStatus(message, state = "") {
    if (!syncStatus) return;
    syncStatus.textContent = message;
    syncStatus.dataset.state = state;
  }

  function updateControls() {
    const syncAvailable = Boolean(chrome.storage?.sync);
    const localAvailable = Boolean(chrome.storage?.local);
    if (syncCheckbox) {
      syncCheckbox.checked = syncEnabled;
      syncCheckbox.disabled = !ready || busy || !syncAvailable;
    }
    if (backupNowButton) backupNowButton.disabled = !ready || busy || !localAvailable;
    if (backupSelect) backupSelect.disabled = !ready || !backups.length || !localAvailable;
    if (restoreBackupButton) {
      restoreBackupButton.disabled = !ready || busy || !backups.length || !localAvailable;
    }
  }

  function captureSettings() {
    return Object.fromEntries(SYNCABLE_SETTINGS_KEYS.map((key) => [
      key,
      localStorage.getItem(key),
    ]));
  }

  function normalizeSettings(settings) {
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
      throw new Error("The synced settings data has an invalid format.");
    }
    const normalized = {};
    for (const key of SYNCABLE_SETTINGS_KEYS) {
      const value = settings[key];
      if (value !== undefined && value !== null && typeof value !== "string") {
        throw new Error(`The synced value for "${key}" has an invalid format.`);
      }
      normalized[key] = value ?? null;
    }
    return normalized;
  }

  function settingsMatch(left, right) {
    return SYNCABLE_SETTINGS_KEYS.every((key) => (left[key] ?? null) === (right[key] ?? null));
  }

  function hasSavedSettings(settings) {
    return SYNCABLE_SETTINGS_KEYS.some((key) => settings[key] !== null);
  }

  function validateSyncPayload(payload) {
    if (
      !payload || typeof payload !== "object" || Array.isArray(payload) ||
      payload.version !== 1 || typeof payload.deviceId !== "string" ||
      !Number.isFinite(payload.updatedAt)
    ) {
      throw new Error("The browser-sync settings backup has an unsupported format.");
    }
    return normalizeSettings(payload.settings);
  }

  function applySettings(settings) {
    const normalized = normalizeSettings(settings);
    const current = captureSettings();
    if (settingsMatch(current, normalized)) return false;
    applyingSettings = true;
    try {
      SYNCABLE_SETTINGS_KEYS.forEach((key) => {
        const value = normalized[key];
        if (value === null) originalRemoveItem.call(localStorage, key);
        else originalSetItem.call(localStorage, key, value);
      });
    } finally {
      applyingSettings = false;
    }
    return true;
  }

  function createDeviceId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  async function getDeviceId() {
    const area = getStorageArea("local");
    const stored = await callStorage(area, "get", DEVICE_ID_STORAGE_KEY);
    if (typeof stored[DEVICE_ID_STORAGE_KEY] === "string") {
      return stored[DEVICE_ID_STORAGE_KEY];
    }
    const nextId = createDeviceId();
    await callStorage(area, "set", { [DEVICE_ID_STORAGE_KEY]: nextId });
    return nextId;
  }

  function validateBackups(value) {
    if (!Array.isArray(value)) throw new Error("Automatic backup data has an invalid format.");
    return value.map((backup) => {
      if (
        !backup || typeof backup !== "object" || typeof backup.id !== "string" ||
        !Number.isFinite(backup.createdAt)
      ) {
        throw new Error("An automatic backup entry has an invalid format.");
      }
      return {
        id: backup.id,
        createdAt: backup.createdAt,
        settings: normalizeSettings(backup.settings),
      };
    });
  }

  async function readBackups() {
    const area = getStorageArea("local");
    const stored = await callStorage(area, "get", BACKUPS_STORAGE_KEY);
    backups = stored[BACKUPS_STORAGE_KEY] === undefined
      ? []
      : validateBackups(stored[BACKUPS_STORAGE_KEY]);
    return backups;
  }

  async function refreshBackupOptions(preferredId) {
    const savedBackups = await readBackups();
    if (!backupSelect) {
      updateControls();
      return;
    }
    backupSelect.replaceChildren();
    if (!savedBackups.length) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "No automatic backups yet";
      backupSelect.appendChild(option);
    } else {
      savedBackups.forEach((backup) => {
        const option = document.createElement("option");
        option.value = backup.id;
        option.textContent = new Date(backup.createdAt).toLocaleString(undefined, {
          dateStyle: "short",
          timeStyle: "medium",
        });
        backupSelect.appendChild(option);
      });
      backupSelect.value = savedBackups.some((backup) => backup.id === preferredId)
        ? preferredId
        : savedBackups[0].id;
    }
    updateControls();
  }

  function recordBackup(settings) {
    const normalized = normalizeSettings(settings);
    if (!hasSavedSettings(normalized)) return Promise.resolve(false);
    const task = backupQueue.then(async () => {
      const savedBackups = await readBackups();
      if (savedBackups.some((backup) => settingsMatch(backup.settings, normalized))) {
        return false;
      }
      const backup = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        createdAt: Date.now(),
        settings: normalized,
      };
      const nextBackups = [backup, ...savedBackups].slice(0, BACKUP_LIMIT);
      await callStorage(getStorageArea("local"), "set", {
        [BACKUPS_STORAGE_KEY]: nextBackups,
      });
      backups = nextBackups;
      await refreshBackupOptions(backup.id);
      return true;
    });
    backupQueue = task.catch(() => {});
    return task;
  }

  function getPayloadSize(payload) {
    const serialized = JSON.stringify(payload);
    return typeof TextEncoder === "function"
      ? new TextEncoder().encode(serialized).length
      : serialized.length;
  }

  function writeSyncPayload(settings) {
    const normalized = normalizeSettings(settings);
    const payload = {
      version: 1,
      updatedAt: Date.now(),
      deviceId,
      settings: normalized,
    };
    if (getPayloadSize(payload) > MAX_SYNC_BYTES) {
      return Promise.reject(new Error(
        "These settings and pins exceed the browser's sync-storage limit. Use a full JSON backup instead."
      ));
    }
    const task = syncQueue.then(async () => {
      await callStorage(getStorageArea("sync"), "set", { [SYNC_STORAGE_KEY]: payload });
      syncEnabled = true;
      try {
        await recordBackup(normalized);
        setStatus("Settings and pins saved to browser sync. Local recovery backups are up to date.", "success");
      } catch (error) {
        setStatus(`Synced, but could not save a local recovery backup: ${error.message}`, "warning");
      }
      updateControls();
    });
    syncQueue = task.catch(() => {});
    return task;
  }

  async function persistLocalChanges() {
    const settings = captureSettings();
    let backupError = null;
    try {
      await recordBackup(settings);
    } catch (error) {
      backupError = error;
      console.error("Could not save a local settings recovery backup:", error);
    }
    if (syncEnabled) {
      try {
        await writeSyncPayload(settings);
      } catch (error) {
        console.error("Could not sync settings and pins:", error);
        setStatus(`Could not sync settings and pins: ${error.message}`, "error");
      }
    } else if (backupError) {
      setStatus(`Could not save a local recovery backup: ${backupError.message}`, "error");
    }
  }

  function schedulePersistence() {
    if (!ready || applyingSettings) {
      pendingLocalChanges = true;
      return;
    }
    clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      persistTimer = null;
      void persistLocalChanges();
    }, 350);
  }

  function trackLocalStorageChange(key) {
    if (applyingSettings) return;
    if (key === null || syncableKeySet.has(String(key))) schedulePersistence();
  }

  Storage.prototype.setItem = function(key, value) {
    const result = originalSetItem.call(this, key, value);
    if (this === localStorage) trackLocalStorageChange(key);
    return result;
  };
  Storage.prototype.removeItem = function(key) {
    const result = originalRemoveItem.call(this, key);
    if (this === localStorage) trackLocalStorageChange(key);
    return result;
  };
  Storage.prototype.clear = function() {
    const result = originalClear.call(this);
    if (this === localStorage) trackLocalStorageChange(null);
    return result;
  };

  async function enableSync() {
    if (!ready) throw new Error("Settings sync is still initializing.");
    busy = true;
    updateControls();
    try {
      await recordBackup(captureSettings());
      await writeSyncPayload(captureSettings());
      syncEnabled = true;
      setStatus("Sync is on. Cross-device updates depend on browser account sync being enabled.", "success");
    } finally {
      busy = false;
      updateControls();
    }
  }

  async function disableSync() {
    if (!ready) throw new Error("Settings sync is still initializing.");
    busy = true;
    const previousState = syncEnabled;
    let removed = false;
    syncEnabled = false;
    clearTimeout(persistTimer);
    persistTimer = null;
    updateControls();
    try {
      await syncQueue;
      await callStorage(getStorageArea("sync"), "remove", SYNC_STORAGE_KEY);
      removed = true;
      syncEnabled = false;
      await recordBackup(captureSettings());
      setStatus("Sync is off. Your settings and local recovery backups remain on this device.", "success");
    } catch (error) {
      if (!removed) {
        syncEnabled = previousState;
        throw error;
      }
      setStatus(`Sync is off, but a local recovery backup could not be saved: ${error.message}`, "warning");
    } finally {
      busy = false;
      updateControls();
    }
  }

  async function createBackupNow() {
    busy = true;
    updateControls();
    try {
      const created = await recordBackup(captureSettings());
      await refreshBackupOptions(backupSelect?.value);
      setStatus(
        created ? "Local recovery backup created." : "These settings already have a recent local backup.",
        "success"
      );
    } finally {
      busy = false;
      updateControls();
    }
  }

  async function restoreSelectedBackup() {
    const backupId = backupSelect?.value;
    if (!backupId) throw new Error("Choose a local backup to restore.");
    const savedBackups = await readBackups();
    const backup = savedBackups.find((entry) => entry.id === backupId);
    if (!backup) throw new Error("That local backup is no longer available.");
    if (!window.confirm("Restore this backup? It will replace the synced settings and pins on this device.")) {
      setStatus("Backup restore cancelled.", "warning");
      return;
    }

    busy = true;
    updateControls();
    try {
      const currentSettings = captureSettings();
      await recordBackup(currentSettings);
      const changed = applySettings(backup.settings);
      await recordBackup(backup.settings);
      if (syncEnabled) await writeSyncPayload(backup.settings);
      await refreshBackupOptions(backup.id);
      setStatus("Local backup restored.", "success");
      if (changed) setTimeout(() => window.location.reload(), 0);
    } finally {
      busy = false;
      updateControls();
    }
  }

  async function handleSyncChange(change) {
    if (!change) return;
    if (change.newValue === undefined) {
      syncEnabled = false;
      setStatus("Sync was turned off. This device's settings were kept.", "warning");
      updateControls();
      return;
    }

    const incomingSettings = validateSyncPayload(change.newValue);
    syncEnabled = true;
    if (change.newValue.deviceId === deviceId) {
      await recordBackup(incomingSettings);
      setStatus("Settings and pins saved to browser sync.", "success");
      updateControls();
      return;
    }

    const currentSettings = captureSettings();
    await recordBackup(currentSettings);
    const changed = applySettings(incomingSettings);
    await recordBackup(incomingSettings);
    setStatus(
      changed ? "Settings and pins updated from browser sync. Reloading this tab…" : "Settings and pins synced.",
      "success"
    );
    updateControls();
    if (changed) setTimeout(() => window.location.reload(), 0);
  }

  function handleStorageChanged(changes, areaName) {
    if (areaName !== "sync" || !changes[SYNC_STORAGE_KEY]) return;
    handleSyncChange(changes[SYNC_STORAGE_KEY]).catch((error) => {
      console.error("Could not apply synced settings:", error);
      setStatus(`Could not apply synced settings: ${error.message}`, "error");
    });
  }

  if (chrome.storage?.onChanged?.addListener) {
    chrome.storage.onChanged.addListener(handleStorageChanged);
  }

  if (syncCheckbox) {
    syncCheckbox.addEventListener("change", async () => {
      try {
        if (syncCheckbox.checked) await enableSync();
        else await disableSync();
      } catch (error) {
        console.error("Could not change settings sync:", error);
        setStatus(`Could not change settings sync: ${error.message}`, "error");
        syncCheckbox.checked = syncEnabled;
        updateControls();
      }
    });
  }

  if (backupNowButton) {
    backupNowButton.addEventListener("click", () => {
      createBackupNow().catch((error) => {
        console.error("Could not create a local settings backup:", error);
        setStatus(`Could not create a local backup: ${error.message}`, "error");
      });
    });
  }

  if (restoreBackupButton) {
    restoreBackupButton.addEventListener("click", () => {
      restoreSelectedBackup().catch((error) => {
        console.error("Could not restore a local settings backup:", error);
        setStatus(`Could not restore local backup: ${error.message}`, "error");
      });
    });
  }

  async function initialize() {
    const syncArea = getStorageArea("sync");
    deviceId = await getDeviceId();
    const stored = await callStorage(syncArea, "get", SYNC_STORAGE_KEY);
    const currentSettings = captureSettings();
    const payload = stored[SYNC_STORAGE_KEY];
    if (payload === undefined) {
      syncEnabled = false;
      await recordBackup(currentSettings);
      setStatus("Sync is off. Automatic recovery backups stay on this device.", "neutral");
    } else {
      const syncedSettings = validateSyncPayload(payload);
      syncEnabled = true;
      await recordBackup(currentSettings);
      const changed = applySettings(syncedSettings);
      await recordBackup(syncedSettings);
      setStatus("Sync is on. Cross-device updates depend on browser account sync being enabled.", "success");
      if (changed) setTimeout(() => window.location.reload(), 0);
    }
    await refreshBackupOptions();
    ready = true;
    updateControls();
    if (pendingLocalChanges) {
      pendingLocalChanges = false;
      schedulePersistence();
    }
  }

  window.HelloStitchSettingsSync = {
    ready: initialize().catch((error) => {
      console.error("Could not initialize settings sync:", error);
      ready = true;
      setStatus(`Settings sync is unavailable: ${error.message}`, "error");
      updateControls();
    }),
    syncStorageKey: SYNC_STORAGE_KEY,
    backupStorageKey: BACKUPS_STORAGE_KEY,
  };
})();
