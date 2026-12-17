const ANALYTICS_LINK_CHECK_STORAGE_KEY = "analyticsLinkCheckResults";
const savedAnalyticsLinkCheck = safeLocalStorageGet(
  ANALYTICS_LINK_CHECK_STORAGE_KEY,
  null,
  isValidAnalyticsLinkCheckSnapshot
);
const analyticsLinkCheckResults = new Map(
  (savedAnalyticsLinkCheck?.results || []).map((result) => [result.url, result])
);
let analyticsLinkCheckCheckedAt = savedAnalyticsLinkCheck?.checkedAt ?? null;
let analyticsLinkCheckComplete = savedAnalyticsLinkCheck?.complete === true;
const analyticsLinkCheckControllers = new Set();
let analyticsLinkCheckRunId = 0;
let analyticsLinkCheckPermissionPending = false;
let analyticsLinkCheckSaveTimer = null;

function getOnlineLinkCheckCandidates() {
  const candidates = new Map();
  columns.forEach((column) => {
    (column.children || []).forEach((bookmark) => {
      const url = getPublicHttpUrlForCheck(bookmark.url);
      if (!url || candidates.has(url)) return;
      candidates.set(url, {
        url,
        label: bookmark.title || url,
        host: new URL(url).hostname,
      });
    });
  });
  return Array.from(candidates.values());
}

function saveAnalyticsOnlineResults() {
  try {
    localStorage.setItem(ANALYTICS_LINK_CHECK_STORAGE_KEY, JSON.stringify({
      checkedAt: analyticsLinkCheckCheckedAt,
      complete: analyticsLinkCheckComplete,
      results: Array.from(analyticsLinkCheckResults.values()),
    }));
    return true;
  } catch (error) {
    console.error("Failed to save online link-check results:", error);
    return false;
  }
}

function scheduleAnalyticsOnlineResultsSave() {
  if (analyticsLinkCheckSaveTimer !== null) clearTimeout(analyticsLinkCheckSaveTimer);
  analyticsLinkCheckSaveTimer = setTimeout(() => {
    analyticsLinkCheckSaveTimer = null;
    if (!saveAnalyticsOnlineResults()) {
      const status = document.getElementById("analytics-link-check-status");
      if (status) status.textContent = "The check is running, but results could not be saved locally.";
    }
  }, 250);
}

function flushAnalyticsOnlineResultsSave() {
  if (analyticsLinkCheckSaveTimer !== null) {
    clearTimeout(analyticsLinkCheckSaveTimer);
    analyticsLinkCheckSaveTimer = null;
  }
  return saveAnalyticsOnlineResults();
}

function renderAnalyticsOnlineLastRun() {
  const lastRun = document.getElementById("analytics-link-check-last-run");
  if (!lastRun) return;
  if (analyticsLinkCheckCheckedAt === null) {
    lastRun.textContent = "No saved online check yet.";
    return;
  }

  const checkedAt = new Date(analyticsLinkCheckCheckedAt);
  const checkedAtLabel = Number.isNaN(checkedAt.getTime()) ? "an unknown time" : checkedAt.toLocaleString();
  const completionLabel = analyticsLinkCheckComplete ? "completed" : "incomplete";
  const count = analyticsLinkCheckResults.size;
  lastRun.textContent = `Last check ${completionLabel}: ${checkedAtLabel} · ${count} result${count === 1 ? "" : "s"}.`;
}

function renderAnalyticsOnlineResults() {
  const list = document.getElementById("analytics-link-check-results");
  if (!list) return;
  list.replaceChildren();

  const results = Array.from(analyticsLinkCheckResults.values());
  if (!results.length) {
    const empty = document.createElement("p");
    empty.className = "analytics-empty";
    empty.textContent = analyticsLinkCheckCheckedAt !== null
      ? "No results were saved from the last online check."
      : "Online checks have not been run yet.";
    list.appendChild(empty);
    renderAnalyticsOnlineLastRun();
    return;
  }

  results.forEach((result) => {
    const item = document.createElement("div");
    item.className = `analytics-item analytics-link-result analytics-link-result-${result.status}`;
    const label = document.createElement("span");
    label.className = "analytics-item-title";
    label.textContent = result.label;
    const meta = document.createElement("span");
    meta.className = "analytics-item-meta";
    meta.textContent = `${result.message} · ${result.host}`;
    item.append(label, meta);
    list.appendChild(item);
  });
  renderAnalyticsOnlineLastRun();
}

async function checkBookmarkOnline(candidate) {
  const controller = new AbortController();
  analyticsLinkCheckControllers.add(controller);
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(candidate.url, {
      method: "HEAD",
      credentials: "omit",
      cache: "no-store",
      redirect: "follow",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
    if (response.status === 404 || response.status === 410) {
      return { ...candidate, status: "dead", message: `Likely missing (${response.status})` };
    }
    if (response.ok) {
      return { ...candidate, status: "reachable", message: `Responded (${response.status})` };
    }
    return { ...candidate, status: "uncertain", message: `Needs review (${response.status})` };
  } catch (error) {
    return {
      ...candidate,
      status: "uncertain",
      message: error.name === "AbortError" ? "Could not verify (timed out)" : "Could not verify (blocked or unavailable)",
    };
  } finally {
    clearTimeout(timeout);
    analyticsLinkCheckControllers.delete(controller);
  }
}

async function runAnalyticsOnlineCheck(candidates, runId) {
  let nextIndex = 0;
  let completed = 0;
  const workerCount = Math.min(4, candidates.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (runId === analyticsLinkCheckRunId && nextIndex < candidates.length) {
      const candidate = candidates[nextIndex++];
      const result = await checkBookmarkOnline(candidate);
      if (runId !== analyticsLinkCheckRunId) return;
      analyticsLinkCheckResults.set(result.url, result);
      analyticsLinkCheckCheckedAt = Date.now();
      scheduleAnalyticsOnlineResultsSave();
      completed++;
      renderAnalyticsOnlineResults();
      const status = document.getElementById("analytics-link-check-status");
      if (status) status.textContent = `Checked ${completed} of ${candidates.length} links.`;
    }
  });
  await Promise.all(workers);

  if (runId !== analyticsLinkCheckRunId) return;
  analyticsLinkCheckComplete = true;
  analyticsLinkCheckCheckedAt = Date.now();
  const saved = flushAnalyticsOnlineResultsSave();
  renderAnalyticsOnlineResults();
  const checkButton = document.getElementById("analytics-check-links");
  const cancelButton = document.getElementById("analytics-cancel-link-check");
  const status = document.getElementById("analytics-link-check-status");
  if (checkButton) checkButton.disabled = false;
  if (cancelButton) cancelButton.hidden = true;
  if (status) {
    status.textContent = `Finished checking ${completed} links. Review any “Likely missing” results; other failures may be inconclusive.` +
      (saved ? "" : " Results could not be saved locally.");
  }
}

function startAnalyticsOnlineCheck() {
  const candidates = getOnlineLinkCheckCandidates();
  const status = document.getElementById("analytics-link-check-status");
  if (!candidates.length) {
    if (status) status.textContent = "No eligible public HTTP(S) bookmarks were found. Private/local addresses are skipped.";
    return;
  }

  const origins = Array.from(new Set(candidates.map((candidate) => {
    const url = new URL(candidate.url);
    return `${url.protocol}//${url.hostname}/*`;
  })));
  if (!chrome.permissions || typeof chrome.permissions.request !== "function") {
    if (status) status.textContent = "This browser does not support optional site permissions, so no links were checked.";
    return;
  }

  const checkButton = document.getElementById("analytics-check-links");
  const cancelButton = document.getElementById("analytics-cancel-link-check");
  if (checkButton) checkButton.disabled = true;
  if (cancelButton) cancelButton.hidden = false;
  if (status) status.textContent = `Requesting access to ${origins.length} bookmark site${origins.length === 1 ? "" : "s"}…`;
  const runId = ++analyticsLinkCheckRunId;
  analyticsLinkCheckPermissionPending = true;

  try {
    chrome.permissions.request({ origins }, (granted) => {
      if (runId !== analyticsLinkCheckRunId) return;
      analyticsLinkCheckPermissionPending = false;
      const error = chrome.runtime && chrome.runtime.lastError;
      if (error || granted !== true) {
        if (checkButton) checkButton.disabled = false;
        if (cancelButton) cancelButton.hidden = true;
        if (status) {
          status.textContent = error
            ? `Could not request site access: ${error.message}`
            : "Site access was not granted; no links were checked.";
        }
        return;
      }
      analyticsLinkCheckResults.clear();
      analyticsLinkCheckCheckedAt = Date.now();
      analyticsLinkCheckComplete = false;
      renderAnalyticsOnlineResults();
      runAnalyticsOnlineCheck(candidates, runId);
    });
  } catch (error) {
    analyticsLinkCheckPermissionPending = false;
    if (checkButton) checkButton.disabled = false;
    if (cancelButton) cancelButton.hidden = true;
    if (status) status.textContent = `Could not start the online check: ${error.message}`;
  }
}

function stopAnalyticsOnlineCheck() {
  const permissionPending = analyticsLinkCheckPermissionPending;
  analyticsLinkCheckPermissionPending = false;
  analyticsLinkCheckRunId++;
  analyticsLinkCheckControllers.forEach((controller) => controller.abort());
  analyticsLinkCheckControllers.clear();
  const checkButton = document.getElementById("analytics-check-links");
  const cancelButton = document.getElementById("analytics-cancel-link-check");
  const status = document.getElementById("analytics-link-check-status");
  if (checkButton) checkButton.disabled = false;
  if (cancelButton) cancelButton.hidden = true;
  if (permissionPending) {
    renderAnalyticsOnlineResults();
    if (status) status.textContent = "Check stopped before site access was granted; previous saved results were kept.";
    return;
  }

  analyticsLinkCheckComplete = false;
  analyticsLinkCheckCheckedAt = Date.now();
  const saved = flushAnalyticsOnlineResultsSave();
  renderAnalyticsOnlineResults();
  if (status) {
    status.textContent = `Check stopped. Kept ${analyticsLinkCheckResults.size} results completed so far.` +
      (saved ? "" : " Results could not be saved locally.");
  }
}
