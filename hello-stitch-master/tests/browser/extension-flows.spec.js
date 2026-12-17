const { test, expect } = require("@playwright/test");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const appUrl = pathToFileURL(path.resolve(__dirname, "../../index.html")).href;
const popupUrl = pathToFileURL(path.resolve(__dirname, "../../popup.html")).href;
const bookmarkTree = [{
  id: "0",
  title: "",
  children: [{
    id: "1",
    title: "Bookmarks bar",
    children: [{
      id: "2",
      title: "Work",
      children: [
        {
          id: "201",
          title: "Project Plan",
          url: "https://alpha.example.org/plan",
          parentId: "2",
          index: 0,
          dateAdded: 1700000000000
        },
        {
          id: "202",
          title: "Status Dashboard",
          url: "https://beta.example.org/status",
          parentId: "2",
          index: 1,
          dateAdded: 1700000001000
        }
      ]
    }]
  }]
}];

test.beforeEach(async ({ page }) => {
  await page.route("https://**/*", (route) => route.abort());
  await page.addInitScript((tree) => {
    globalThis.__browserTest = { permissionRequests: [], fetchCalls: [] };
    const storageChangeListeners = [];
    const emitStorageChanges = (changes, areaName) => {
      queueMicrotask(() => storageChangeListeners.forEach((listener) => listener(changes, areaName)));
    };
    const createStorageArea = (name) => {
      const storageKey = `__helloStitchTestStorage_${name}`;
      const data = JSON.parse(sessionStorage.getItem(storageKey) || "{}");
      const persist = () => sessionStorage.setItem(storageKey, JSON.stringify(data));
      return {
        __data: data,
        get(keys, callback) {
          const names = Array.isArray(keys) ? keys : typeof keys === "string" ? [keys] : Object.keys(keys || {});
          const result = {};
          names.forEach((key) => {
            if (Object.prototype.hasOwnProperty.call(data, key)) result[key] = data[key];
          });
          callback(result);
        },
        set(values, callback) {
          const changes = {};
          Object.entries(values).forEach(([key, value]) => {
            changes[key] = { oldValue: data[key], newValue: value };
            data[key] = value;
          });
          persist();
          callback?.();
          if (name === "sync") emitStorageChanges(changes, name);
        },
        remove(keys, callback) {
          const names = Array.isArray(keys) ? keys : [keys];
          const changes = {};
          names.forEach((key) => {
            changes[key] = { oldValue: data[key], newValue: undefined };
            delete data[key];
          });
          persist();
          callback?.();
          if (name === "sync") emitStorageChanges(changes, name);
        },
      };
    };
    globalThis.chrome = {
      runtime: {
        lastError: null,
        getURL(path) {
          return new URL(path, location.href).href;
        }
      },
      bookmarks: {
        getTree(callback) {
          setTimeout(() => callback(tree), 0);
        },
        onCreated: { addListener() {} },
        onChanged: { addListener() {} },
        onRemoved: { addListener() {} }
      },
      history: {
        search(query, callback) {
          setTimeout(() => callback([]), 0);
        }
      },
      tabs: {
        onRemoved: { addListener() {} },
        create(options, callback) {
          if (callback) callback({ id: 1 });
        },
        remove(ids, callback) {
          if (callback) callback();
        }
      },
      permissions: {
        request(options, callback) {
          globalThis.__browserTest.permissionRequests.push(options.origins);
          setTimeout(() => callback(true), 0);
        }
      },
      storage: {
        local: createStorageArea("local"),
        sync: createStorageArea("sync"),
        onChanged: {
          addListener(listener) {
            storageChangeListeners.push(listener);
          }
        }
      }
    };
    globalThis.fetch = async (url, options) => {
      globalThis.__browserTest.fetchCalls.push({ url: String(url), method: options?.method });
      return new Response(null, { status: 200 });
    };
  }, bookmarkTree);
  await page.goto(appUrl);
  await expect(page.locator("#settings-button")).toBeVisible();
});

test("shortcut and search tools are collapsed until requested", async ({ page }) => {
  const disclosure = page.locator("#home-tools-disclosure");
  expect(await disclosure.evaluate((element) => element.open)).toBe(false);
  await expect(disclosure.locator(".quick-links")).not.toBeVisible();
  await disclosure.locator("summary").click();
  await expect(disclosure.locator(".quick-links")).toBeVisible();
  await expect(page.locator("#search-history-toggle")).toBeVisible();
  await expect(page.locator("#smart-suggestions-toggle")).toBeVisible();
});

test("bookmark columns stay centered and capped on wide desktops", async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 1080 });
  const container = page.locator("#container.loaded");
  await expect(container).toBeVisible();

  const wideLayout = await container.evaluate((element) => {
    const { left, width } = element.getBoundingClientRect();
    return { left, width, viewportWidth: window.innerWidth };
  });
  expect(wideLayout.width).toBeLessThanOrEqual(1280);
  expect(Math.abs(wideLayout.left - (wideLayout.viewportWidth - wideLayout.width) / 2)).toBeLessThanOrEqual(1);
});

test("bookmark actions use matching SVG icons and 36px hit areas", async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 900 });
  const actions = page.locator(".bookmark-actions").first();
  await expect(actions).toBeVisible();
  const measurements = await actions.locator("button").evaluateAll((buttons) =>
    buttons.map((button) => {
      const { width, height } = button.getBoundingClientRect();
      return {
        width,
        height,
        svg: button.querySelector("svg.bookmark-action-icon")?.getAttribute("viewBox"),
        ariaLabel: button.getAttribute("aria-label"),
      };
    })
  );

  expect(measurements).toHaveLength(5);
  measurements.forEach(({ width, height, svg, ariaLabel }) => {
    expect(width).toBe(36);
    expect(height).toBe(36);
    expect(svg).toBe("0 0 24 24");
    expect(ariaLabel).toBeTruthy();
  });
});

test("Work Mode profiles keep folders, shortcuts, and themes separate", async ({ page }) => {
  await page.locator("#home-tools-disclosure > summary").click();
  const tree = [{
    id: "0",
    title: "",
    children: [{
      id: "1",
      title: "Bookmarks bar",
      children: [
        {
          id: "2",
          title: "Work",
          children: [{
            id: "201",
            title: "Project Plan",
            url: "https://alpha.example.org/plan",
            parentId: "2",
            index: 0,
            dateAdded: 1700000000000
          }]
        },
        {
          id: "3",
          title: "School",
          children: [{
            id: "301",
            title: "Class Portal",
            url: "https://school.example.org/",
            parentId: "3",
            index: 0,
            dateAdded: 1700000001000
          }]
        }
      ]
    }]
  }];
  await page.evaluate((bookmarkTree) => {
    chrome.bookmarks.getTree = (callback) => setTimeout(() => callback(bookmarkTree), 0);
    refreshBookmarks();
  }, tree);
  await expect(page.locator(".dynamic-column")).toHaveCount(2);
  await page.locator("#bookmark-filter-dropdown .work-mode-filter-group > summary").click();
  await page.locator("#configure-work-mode").click();

  await page.locator("#workmode-folder-list input[value='Work']").check();
  await page.locator("#workmode-profile-add").click();
  await page.locator("#workmode-profile-name").fill("School");
  await page.locator("#workmode-folder-list input[value='Work']").uncheck();
  await page.locator("#workmode-folder-list input[value='School']").check();
  await page.locator("#workmode-profile-theme").selectOption("ocean");
  await page.locator("#workmode-profile-shortcuts input[value='builtin:chatgpt-button']").uncheck();
  await page.locator("#workmode-ok").click();
  await expect(page.locator("#workmode-modal")).toHaveAttribute("aria-hidden", "true");

  const profiles = await page.evaluate(() => JSON.parse(localStorage.getItem("workModeProfiles")));
  expect(profiles).toHaveLength(2);
  expect(profiles[0].folderPaths).toEqual(["Work"]);
  expect(profiles[1]).toMatchObject({
    name: "School",
    folderPaths: ["School"],
    theme: "ocean"
  });
  expect(profiles[1].shortcutKeys).not.toContain("builtin:chatgpt-button");
  expect(profiles[0].shortcutKeys).toContain("builtin:chatgpt-button");

  await page.locator("#manual-work-mode-button").click();
  await expect(page.locator(".bookmark-item")).toHaveCount(1);
  await expect(page.locator(".bookmark-item")).toContainText("Class Portal");
  await expect(page.locator("body")).toHaveClass(/theme-ocean/);
  await expect(page.locator("#chatgpt-button")).toBeHidden();
  await expect(page.locator("#youtube-button")).toBeVisible();

  await page.locator("#work-mode-profile-select").selectOption("work-default");
  await expect(page.locator(".bookmark-item")).toHaveCount(1);
  await expect(page.locator(".bookmark-item")).toContainText("Project Plan");
  await expect(page.locator("body")).not.toHaveClass(/theme-ocean/);
  await expect(page.locator("#chatgpt-button")).toBeVisible();
});

test("Work Mode dialog uses one scroll area and theme-aware controls on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.body.classList.add("theme-ocean"));
  await page.locator("#bookmark-filter-dropdown .work-mode-filter-group > summary").click();
  await page.locator("#configure-work-mode").click();

  const layout = await page.evaluate(() => {
    const form = document.querySelector("#workmode-form");
    const footer = form.querySelector(".modal-footer");
    const schedule = form.querySelector(".workdays-config");
    const profileSelect = document.querySelector("#workmode-profile-theme");
    const timeInput = document.querySelector("#workmode-start-time");
    const customButton = document.querySelector("#workmode-profile-add");
    const style = (element) => getComputedStyle(element);
    return {
      formOverflow: style(form).overflowY,
      formScrollHeight: form.scrollHeight,
      formClientHeight: form.clientHeight,
      folderListOverflow: style(document.querySelector("#workmode-folder-list")).overflowY,
      shortcutsOverflow: style(document.querySelector("#workmode-profile-shortcuts")).overflowY,
      footerPosition: style(footer).position,
      footerTop: footer.getBoundingClientRect().top,
      scheduleBottom: schedule.getBoundingClientRect().bottom,
      colorScheme: style(timeInput).colorScheme,
      profileSelectBackground: style(profileSelect).backgroundColor,
      timeInputBackground: style(timeInput).backgroundColor,
      addButtonBackground: style(customButton).backgroundColor,
    };
  });

  expect(layout.formOverflow).toBe("auto");
  expect(layout.formScrollHeight).toBeGreaterThan(layout.formClientHeight);
  expect(layout.folderListOverflow).toBe("visible");
  expect(layout.shortcutsOverflow).toBe("visible");
  expect(layout.footerPosition).toBe("static");
  expect(layout.footerTop).toBeGreaterThan(layout.scheduleBottom);
  expect(layout.colorScheme).toContain("dark");
  expect(layout.profileSelectBackground).toBe("rgb(0, 34, 68)");
  expect(layout.timeInputBackground).toBe("rgb(0, 34, 68)");
  expect(layout.addButtonBackground).toBe("rgb(0, 34, 68)");
});

test("Ctrl+A selects bookmarks, Enter opens them, and large batches require confirmation", async ({ page }) => {
  await expect(page.locator(".bookmark-item")).toHaveCount(2);
  await page.evaluate(() => {
    globalThis.__openedBookmarkUrls = [];
    chrome.tabs.create = (options, callback) => {
      globalThis.__openedBookmarkUrls.push(options.url);
      callback?.({ id: globalThis.__openedBookmarkUrls.length });
    };
  });

  await page.keyboard.press("Control+a");
  await expect(page.locator(".bookmark-checkbox:checked")).toHaveCount(2);
  expect(await page.evaluate(() => globalThis.__openedBookmarkUrls)).toEqual([]);
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => globalThis.__openedBookmarkUrls.length)).toBe(2);

  let acceptNextConfirmation = true;
  let confirmationCount = 0;
  page.on("dialog", async (dialog) => {
    confirmationCount += 1;
    if (acceptNextConfirmation) await dialog.accept();
    else await dialog.dismiss();
  });
  const manyUrls = Array.from({ length: 11 }, (_, index) => `https://example.org/${index}`);
  await page.evaluate((urls) => window.openTabsSafely(urls), manyUrls);
  expect(confirmationCount).toBe(1);
  await expect.poll(() => page.evaluate(() => globalThis.__openedBookmarkUrls.length)).toBe(13);

  acceptNextConfirmation = false;
  await page.evaluate((urls) => window.openTabsSafely(urls), manyUrls);
  expect(confirmationCount).toBe(2);
  expect(await page.evaluate(() => globalThis.__openedBookmarkUrls.length)).toBe(13);
});

test("bookmark search supports arrow-key selection and opening results with Enter", async ({ page }) => {
  await page.route("https://beta.example.org/status", (route) => route.fulfill({
    status: 200,
    contentType: "text/html",
    body: "<title>Opened bookmark</title>"
  }));
  await page.keyboard.press("Control+k");

  const input = page.locator("#bookmark-command-input");
  const results = page.locator("#bookmark-command-results .bookmark-command-result");
  await expect(input).toBeFocused();
  await input.fill("example.org");
  await expect(results).toHaveCount(2);
  await expect(results.nth(0)).toHaveAttribute("aria-selected", "true");

  await input.press("ArrowDown");
  await expect(results.nth(0)).toHaveAttribute("aria-selected", "false");
  await expect(results.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(input).toHaveAttribute("aria-activedescendant", "bookmark-command-option-1");

  await input.press("ArrowUp");
  await expect(results.nth(0)).toHaveAttribute("aria-selected", "true");
  await input.press("ArrowUp");
  await expect(results.nth(1)).toHaveAttribute("aria-selected", "true");
  await input.press("Enter");

  await expect(page).toHaveURL("https://beta.example.org/status");
});

test("bookmark notes save locally and are searchable with Ctrl+K", async ({ page }) => {
  await expect(page.locator(".bookmark-item")).toHaveCount(2);
  const project = page.locator(".bookmark-item").filter({ hasText: "Project Plan" });
  await project.locator(".notes-btn").click();
  await expect(page.locator("#notes-modal")).toHaveAttribute("aria-hidden", "false");
  await page.locator("#notes-textarea").fill("Remember to review the migration plan before launch");
  await page.locator("#notes-save").click();

  await expect(page.locator("#notes-modal")).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator(".bookmark-note-preview")).toContainText("migration plan");
  const savedNotes = await page.evaluate(() => JSON.parse(localStorage.getItem("bookmarkNotes")));
  expect(savedNotes["https://alpha.example.org/plan"]).toContain("migration plan");
  expect(await page.evaluate(() => chrome.storage.local.__data.bookmarkNotes)).toEqual(savedNotes);

  await page.keyboard.press("Control+k");
  const input = page.locator("#bookmark-command-input");
  await input.fill("migration launch");
  const result = page.locator("#bookmark-command-results .bookmark-command-result");
  await expect(result).toHaveCount(1);
  await expect(result.first()).toContainText("Project Plan");
  await expect(result.first()).toContainText("Note: Remember to review the migration plan before launch");
  await input.press("Escape");

  page.on("dialog", (dialog) => dialog.accept());
  await page.locator(".bookmark-item").filter({ hasText: "Project Plan" }).locator(".notes-btn").click();
  await page.locator("#notes-delete").click();
  await expect(page.locator("#notes-modal")).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator(".bookmark-note-preview")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => chrome.storage.local.__data.bookmarkNotes)).toEqual({});

  await page.keyboard.press("Control+k");
  await page.locator("#bookmark-command-input").fill("migration launch");
  await expect(page.locator("#bookmark-command-results .bookmark-command-result")).toHaveCount(0);
  await expect(page.locator(".bookmark-command-empty")).toContainText("Try another");
});

test("settings search opens the matching settings section", async ({ page }) => {
  await page.locator("#settings-button").click();
  await expect(page.locator("#settings-modal")).toHaveClass(/active/);

  await page.locator("#settings-search-input").fill("remote favicon");
  const searchResults = page.locator("#settings-search-results");
  await expect(searchResults).toBeVisible();
  const privacyResult = searchResults.locator(".settings-search-result").first();
  await expect(privacyResult).toContainText("Favicon Privacy");
  await privacyResult.click();

  await expect(page.locator("#settings-tab-data")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#remote-favicons-enabled")).toBeVisible();
});

test("new tabs can optionally redirect to a validated website and return to Hello Stitch", async ({ page }) => {
  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-data").click();
  const syncToggle = page.locator("#settings-sync-enabled");
  await expect(syncToggle).toBeEnabled();
  await syncToggle.check();
  await expect.poll(() =>
    page.evaluate(() => chrome.storage.sync.__data.helloStitchSyncedPreferences)
  ).toBeTruthy();

  await page.locator("#settings-tab-layout").click();

  const enabled = page.locator("#new-tab-redirect-enabled");
  const urlInput = page.locator("#new-tab-redirect-url");
  const bookmarkSelect = page.locator("#new-tab-redirect-bookmark");
  await expect(enabled).not.toBeChecked();
  await expect(urlInput).toBeDisabled();
  await expect(bookmarkSelect).toBeDisabled();

  await enabled.check();
  await urlInput.fill("javascript:alert(1)");
  await page.locator("#settings-save").click();
  await expect(urlInput).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#new-tab-redirect-status")).toContainText("valid HTTP or HTTPS");
  expect(await page.evaluate(() => localStorage.getItem("newTabRedirectEnabled"))).toBeNull();

  await expect(bookmarkSelect).toBeEnabled();
  await expect(bookmarkSelect.locator('option[value="https://alpha.example.org/plan"]')).toHaveCount(1);
  await bookmarkSelect.selectOption("https://alpha.example.org/plan");
  await expect(urlInput).toHaveValue("https://alpha.example.org/plan");
  await urlInput.fill("chatgpt.com");
  await page.locator("#settings-save").click();
  await expect(page.locator("#settings-modal")).toHaveAttribute("aria-hidden", "true");
  expect(await page.evaluate(() => localStorage.getItem("newTabRedirectEnabled"))).toBe("true");
  expect(await page.evaluate(() => localStorage.getItem("newTabRedirectUrl"))).toBe("https://chatgpt.com/");
  await expect.poll(() =>
    page.evaluate(() => chrome.storage.sync.__data.helloStitchSyncedPreferences.settings)
  ).not.toHaveProperty("newTabRedirectEnabled");
  expect(await page.evaluate(() =>
    Object.hasOwn(chrome.storage.sync.__data.helloStitchSyncedPreferences.settings, "newTabRedirectUrl")
  )).toBe(false);

  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-layout").click();
  await page.locator("#new-tab-redirect-enabled").uncheck();
  await page.locator("#settings-save").click();
  expect(await page.evaluate(() => localStorage.getItem("newTabRedirectEnabled"))).toBe("false");
});

test("enabled new-tab redirects happen before Hello Stitch renders and use only safe URLs", async ({ page }) => {
  await page.route("https://chatgpt.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Redirect target</title><p>Redirect target</p>" })
  );
  await page.evaluate(() => {
    localStorage.setItem("newTabRedirectEnabled", "true");
    localStorage.setItem("newTabRedirectUrl", "javascript:alert(1)");
  });
  await page.reload();
  await expect(page.locator("#settings-button")).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem("newTabRedirectUrl", "https://chatgpt.com");
  });
  await page.reload();
  await expect(page).toHaveURL("https://chatgpt.com/");
  await expect(page.locator("body")).toContainText("Redirect target");
});

test("theme search input uses the shared accent and surface tokens", async ({ page }) => {
  const styles = await page.locator("#search-input").evaluate((input) => {
    document.body.classList.add("theme-aurora");
    const computed = getComputedStyle(input);
    return {
      borderColor: computed.borderTopColor,
      backgroundColor: computed.backgroundColor,
      color: computed.color,
    };
  });

  expect(styles).toEqual({
    borderColor: "rgb(0, 255, 159)",
    backgroundColor: "rgb(10, 10, 18)",
    color: "rgb(0, 255, 159)",
  });
});

test("appearance controls stay compact on desktop and fit mobile widths", async ({ page }) => {
  await page.locator("#settings-button").click();

  const searchInput = page.locator("#theme-search-input");
  const desktopWidth = await searchInput.evaluate((input) => input.getBoundingClientRect().width);
  const themeCardWidth = await page.locator(".settings-section-theme .settings-option").first()
    .evaluate((option) => option.getBoundingClientRect().width);
  expect(desktopWidth).toBeLessThanOrEqual(320);
  expect(themeCardWidth).toBeLessThan(88);

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileLayout = await searchInput.evaluate((input) => ({
    width: input.getBoundingClientRect().width,
    right: input.getBoundingClientRect().right,
    toolbarDirection: getComputedStyle(input.parentElement).flexDirection,
  }));
  expect(mobileLayout.toolbarDirection).toBe("column");
  expect(mobileLayout.width).toBeGreaterThan(200);
  expect(mobileLayout.right).toBeLessThanOrEqual(390);
});

test("Appearance theme and font filters report matching options", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#settings-button").click();

  const themeSearch = page.locator("#theme-search-input");
  const themeCount = page.locator(".settings-section-theme .settings-option-count");
  await expect(themeCount).toHaveText(/\d+ themes/);
  await themeSearch.fill("matrix");
  await expect(page.locator(".settings-section-theme .settings-option:not([hidden])")).toHaveCount(1);
  await expect(themeCount).toHaveText(/1 of \d+ themes/);

  await themeSearch.fill("");
  const fontSearch = page.locator("#font-search-input");
  const fontCount = page.locator(".settings-section-font .settings-option-count");
  await expect(fontCount).toHaveText(/\d+ fonts/);
  await fontSearch.fill("Poppins");
  await expect(page.locator(".settings-section-font .settings-option:not([hidden])")).toHaveCount(1);
  await expect(fontCount).toHaveText(/1 of \d+ fonts/);
});

test("Features tour search filters the long list and restores the overview", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#settings-button").click();
  await page.locator("#settings-info-button").click();
  await expect(page.locator("#features-modal")).toHaveClass(/active/);
  await expect(page.locator(".feature-item:visible")).toHaveCount(15);
  await expect(page.locator("#features-search-status")).toHaveText("15 features");
  const scrollLayout = await page.locator(".features-content").evaluate((content) => ({
    overflowY: getComputedStyle(content).overflowY,
    scrollHeight: content.scrollHeight,
    clientHeight: content.clientHeight,
  }));
  expect(scrollLayout.overflowY).toBe("auto");
  expect(scrollLayout.scrollHeight).toBeGreaterThan(scrollLayout.clientHeight);

  const search = page.locator("#features-search-input");
  await search.fill("work mode");
  await expect(page.locator(".feature-item:visible")).toHaveCount(1);
  await expect(page.locator(".feature-item:visible")).toContainText("Work Mode");
  await expect(page.locator("#features-search-status")).toHaveText("1 of 15 features");
  await expect(page.locator(".feature-previews")).toBeHidden();
  await expect(page.locator(".features-search")).toHaveCSS("position", "sticky");

  await search.fill("no matching feature");
  await expect(page.locator(".feature-item:visible")).toHaveCount(0);
  await expect(page.locator("#features-empty-state")).toBeVisible();
  await search.fill("");
  await expect(page.locator(".feature-item:visible")).toHaveCount(15);
  await expect(page.locator(".feature-previews")).toBeVisible();
});

test("mobile new-tab heading and search controls avoid overlap and fit", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("#header")).toHaveClass(/loaded/);

  const layout = await page.evaluate(() => {
    const bounds = (selector) => document.querySelector(selector).getBoundingClientRect();
    const settings = bounds("#settings-button");
    const welcome = bounds("#welcome");
    const searchInput = bounds("#search-input");
    const openBookmark = bounds("#bookmark-command-open");
    const searchBar = bounds(".search-bar");
    return {
      settingsBottom: settings.bottom,
      welcomeTop: welcome.top,
      searchInputWidth: searchInput.width,
      searchInputRight: searchInput.right,
      searchBarRight: searchBar.right,
      openBookmarkTop: openBookmark.top,
      searchInputBottom: searchInput.bottom,
    };
  });

  expect(layout.welcomeTop).toBeGreaterThanOrEqual(layout.settingsBottom);
  expect(layout.searchInputWidth).toBeGreaterThan(300);
  expect(layout.searchInputRight).toBeLessThanOrEqual(layout.searchBarRight);
  expect(layout.openBookmarkTop).toBeGreaterThanOrEqual(layout.searchInputBottom);

  await page.setViewportSize({ width: 320, height: 740 });
  const narrowMobileLayout = await page.evaluate(() => {
    const bounds = (selector) => document.querySelector(selector).getBoundingClientRect();
    return {
      settingsBottom: bounds("#settings-button").bottom,
      welcomeTop: bounds("#welcome").top,
      searchInputWidth: bounds("#search-input").width,
      openBookmarkRight: bounds("#bookmark-command-open").right,
      searchBarRight: bounds(".search-bar").right,
    };
  });
  expect(narrowMobileLayout.welcomeTop).toBeGreaterThanOrEqual(narrowMobileLayout.settingsBottom);
  expect(narrowMobileLayout.searchInputWidth).toBeGreaterThan(250);
  expect(narrowMobileLayout.openBookmarkRight).toBeLessThanOrEqual(narrowMobileLayout.searchBarRight);
});

test("settings category tabs remain visible and tappable on narrow mobile screens", async ({ page }) => {
  await page.locator("#settings-button").click();

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const tabLayout = await page.locator(".settings-tabs").evaluate((tabList) => {
      const bounds = tabList.getBoundingClientRect();
      const tabs = Array.from(tabList.querySelectorAll(".settings-tab")).map((tab) => {
        const rect = tab.getBoundingClientRect();
        return {
          left: rect.left,
          right: rect.right,
          width: rect.width,
          height: rect.height,
          clientWidth: tab.clientWidth,
          scrollWidth: tab.scrollWidth,
        };
      });
      return {
        left: bounds.left,
        right: bounds.right,
        clientWidth: tabList.clientWidth,
        scrollWidth: tabList.scrollWidth,
        tabs,
      };
    });

    expect(tabLayout.scrollWidth).toBeLessThanOrEqual(tabLayout.clientWidth);
    expect(tabLayout.tabs).toHaveLength(3);
    for (const tab of tabLayout.tabs) {
      expect(tab.left).toBeGreaterThanOrEqual(tabLayout.left);
      expect(tab.right).toBeLessThanOrEqual(tabLayout.right);
      expect(tab.width).toBeGreaterThan(60);
      expect(tab.height).toBeGreaterThanOrEqual(44);
      expect(tab.scrollWidth).toBeLessThanOrEqual(tab.clientWidth);
    }

    const privacyTab = page.locator("#settings-tab-data");
    await expect(privacyTab).toBeVisible();
    await privacyTab.click();
    await expect(privacyTab).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".settings-tab.active")).toHaveId("settings-tab-data");
  }
});

test("Analytics summary cards stay balanced across desktop, tablet, and mobile", async ({ page }) => {
  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-layout").click();
  await page.locator("#settings-analytics-button").click();
  await expect(page.locator("#analytics-modal")).toHaveClass(/active/);

  for (const width of [1024, 900, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const layout = await page.locator(".analytics-grid").evaluate((grid) => {
      const bounds = grid.getBoundingClientRect();
      const cards = Array.from(grid.querySelectorAll(".analytics-card")).map((card) => {
        const rect = card.getBoundingClientRect();
        return {
          left: rect.left,
          right: rect.right,
          top: rect.top,
          width: rect.width,
        };
      });
      return { left: bounds.left, right: bounds.right, cards };
    });

    expect(layout.cards).toHaveLength(5);
    if (width > 900) {
      expect(new Set(layout.cards.map((card) => Math.round(card.top))).size).toBe(1);
      continue;
    }

    const healthCard = layout.cards[4];
    const gridCenter = (layout.left + layout.right) / 2;
    expect(healthCard.width).toBeGreaterThan(layout.cards[0].width * 1.8);
    expect(Math.abs((healthCard.left + healthCard.right) / 2 - gridCenter)).toBeLessThan(1);
    if (width === 390) {
      expect(Math.round(layout.cards[0].top)).toBe(Math.round(layout.cards[1].top));
      expect(Math.round(layout.cards[2].top)).toBe(Math.round(layout.cards[3].top));
      expect(Math.round(layout.cards[3].top)).toBeLessThan(Math.round(healthCard.top));
    }
  }
});

test("import preview heading stays compact and within narrow screens", async ({ page }) => {
  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-data").click();
  const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
    <TITLE>Bookmarks</TITLE><H1>Bookmarks</H1>
    <DL><p><DT><H3>Bookmarks bar</H3><DL><p>
    <DT><A HREF="https://imported.example/">Imported Site</A>
    </DL><p></DL><p>`;
  await page.locator("#settings-import-file").setInputFiles({
    name: "browser-bookmarks.html",
    mimeType: "text/html",
    buffer: Buffer.from(html),
  });
  await expect(page.locator("#bookmark-import-preview-modal")).toHaveClass(/active/);

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const layout = await page.evaluate(() => {
      const dialog = document.querySelector("#bookmark-import-preview-modal .extension-dialog");
      const title = document.querySelector("#bookmark-import-preview-title");
      const dialogBounds = dialog.getBoundingClientRect();
      const titleBounds = title.getBoundingClientRect();
      return {
        dialogLeft: dialogBounds.left,
        dialogRight: dialogBounds.right,
        titleWidth: titleBounds.width,
        titleHeight: titleBounds.height,
        titleFontSize: parseFloat(getComputedStyle(title).fontSize),
        titleScrollWidth: title.scrollWidth,
        titleClientWidth: title.clientWidth,
      };
    });

    expect(layout.dialogLeft).toBeGreaterThanOrEqual(0);
    expect(layout.dialogRight).toBeLessThanOrEqual(width);
    expect(layout.titleHeight).toBeLessThan(32);
    expect(layout.titleFontSize).toBeLessThanOrEqual(22);
    expect(layout.titleScrollWidth).toBeLessThanOrEqual(layout.titleClientWidth);
  }
});

test("remaining settings text inputs are sized for their purpose", async ({ page }) => {
  await page.locator("#settings-button").click();

  const globalSearchWidth = await page.locator("#settings-search-input")
    .evaluate((input) => input.getBoundingClientRect().width);
  const titleWidth = await page.locator("#settings-title-input")
    .evaluate((input) => input.getBoundingClientRect().width);
  expect(globalSearchWidth).toBeLessThanOrEqual(544);
  expect(titleWidth).toBeLessThanOrEqual(480);

  await page.locator("#settings-tab-layout").click();
  const quickLinkWidths = await page.evaluate(() => [
    document.getElementById("settings-quicklink-name").getBoundingClientRect().width,
    document.getElementById("settings-quicklink-url").getBoundingClientRect().width,
    document.getElementById("settings-quicklink-category").getBoundingClientRect().width,
  ]);
  expect(quickLinkWidths[1]).toBeGreaterThan(quickLinkWidths[0] * 1.5);
  expect(Math.abs(quickLinkWidths[0] - quickLinkWidths[2])).toBeLessThan(2);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#settings-tab-appearance").click();
  const mobileAppearanceFields = await page.locator("#settings-search-input, #settings-title-input")
    .evaluateAll((inputs) => inputs.map((input) => {
      const bounds = input.getBoundingClientRect();
      return { width: bounds.width, right: bounds.right };
    }));
  expect(mobileAppearanceFields.every((field) => field.width > 200 && field.right <= 390)).toBe(true);

  await page.locator("#settings-tab-layout").click();
  const mobileQuickLinkFields = await page.locator(
    "#settings-quicklink-name, #settings-quicklink-url, #settings-quicklink-category"
  ).evaluateAll((inputs) => inputs.map((input) => {
    const bounds = input.getBoundingClientRect();
    return { width: bounds.width, right: bounds.right };
  }));
  expect(
    mobileQuickLinkFields.every((field) => field.width > 200 && field.right <= 390),
    JSON.stringify(mobileQuickLinkFields)
  ).toBe(true);
});

test("settings cards and footer keep spacing compact without shrinking buttons", async ({ page }) => {
  await page.locator("#settings-button").click();

  const spacing = await page.evaluate(() => ({
    cardPadding: parseFloat(getComputedStyle(document.querySelector(".settings-tab-panel.active .settings-section")).paddingTop),
    sectionGap: parseFloat(getComputedStyle(document.querySelector(".settings-tab-panel.active")).rowGap),
    footerPadding: parseFloat(getComputedStyle(document.querySelector(".settings-footer")).paddingTop),
    saveButtonHeight: document.getElementById("settings-save").getBoundingClientRect().height,
  }));
  expect(spacing.cardPadding).toBeLessThanOrEqual(14);
  expect(spacing.sectionGap).toBeLessThanOrEqual(12);
  expect(spacing.footerPadding).toBeLessThanOrEqual(11);
  expect(spacing.saveButtonHeight).toBeGreaterThanOrEqual(36);
});

test("font size presets span 14-30px and custom sizes apply and persist", async ({ page }) => {
  await page.locator("#settings-button").click();

  const presetSizes = await page.locator('input[name="fontSize"]').evaluateAll((inputs) =>
    inputs.map((input) => input.value)
  );
  expect(presetSizes).toEqual(["14", "16", "18", "20", "22", "24", "26", "28", "30"]);
  await expect(page.locator("#settings-font-size-range")).toHaveText("Presets: 14-30 px");

  const customSizeInput = page.locator("#custom-font-size-input");
  await customSizeInput.fill("17.5");
  await page.locator("#apply-custom-font-size-button").click();
  await expect(page.locator("#settings-current-font-size")).toHaveText("17.5px");
  await expect(page.locator(".bookmark-link").first()).toHaveCSS("font-size", "17.5px");
  expect(await page.evaluate(() => localStorage.getItem("selectedFontSize"))).toBe("17.5");
  await expect(page.locator('input[name="fontSize"]:checked')).toHaveCount(0);

  await customSizeInput.fill("0");
  await page.locator("#apply-custom-font-size-button").click();
  await expect(customSizeInput).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#custom-font-size-status")).toHaveText("Enter a number greater than 0 px.");
  expect(await page.evaluate(() => localStorage.getItem("selectedFontSize"))).toBe("17.5");

  await page.locator('input[name="fontSize"][value="30"]').check({ force: true });
  await expect(customSizeInput).toHaveValue("30");
  await expect(customSizeInput).not.toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#custom-font-size-status")).toBeEmpty();
  await customSizeInput.fill("17.5");
  await page.locator("#apply-custom-font-size-button").click();

  await page.reload();
  await page.locator("#settings-button").click();
  await expect(page.locator("#custom-font-size-input")).toHaveValue("17.5");
  await expect(page.locator("#settings-current-font-size")).toHaveText("17.5px");
  await expect(page.locator(".bookmark-link").first()).toHaveCSS("font-size", "17.5px");

  await page.locator('input[name="fontSize"][value="30"]').check({ force: true });
  await expect(page.locator("#custom-font-size-input")).toHaveValue("30");
  await expect(page.locator(".bookmark-link").first()).toHaveCSS("font-size", "30px");
});

test("settings quick actions show state and preserve layout changes", async ({ page }) => {
  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-layout").click();

  const sectionToggleMappings = await page.locator("#settings-modal .settings-collapse-toggle").evaluateAll((buttons) =>
    buttons.map((button) => ({
      expanded: button.getAttribute("aria-expanded"),
      controls: button.getAttribute("aria-controls"),
      targetExists: Boolean(document.getElementById(button.getAttribute("aria-controls"))),
    }))
  );
  expect(sectionToggleMappings.length).toBeGreaterThan(0);
  expect(sectionToggleMappings.every((mapping) =>
    mapping.expanded === "true" && mapping.controls && mapping.targetExists
  )).toBe(true);

  const quickActions = page.locator(".settings-section-quick-actions");
  const sectionToggle = quickActions.locator(".settings-collapse-toggle");
  const sectionBody = quickActions.locator(".settings-section-body");
  await expect(sectionToggle).toHaveAttribute("aria-expanded", "true");
  await sectionToggle.click();
  await expect(sectionToggle).toHaveAttribute("aria-expanded", "false");
  await expect(sectionBody).toHaveCSS("max-height", "0px");
  await sectionToggle.click();
  await expect(sectionBody).toBeVisible();

  const collapseAllButton = page.locator("#settings-collapse-all-button");
  await collapseAllButton.hover();
  const hoverBackground = await collapseAllButton.evaluate((button) => getComputedStyle(button).backgroundColor);
  await collapseAllButton.click();
  await expect(page.locator(".dynamic-column").first()).toHaveClass(/collapsed/);
  await expect(collapseAllButton).toHaveClass(/is-just-clicked/);
  const clickedBackground = await collapseAllButton.evaluate((button) => getComputedStyle(button).backgroundColor);
  expect(clickedBackground).not.toBe(hoverBackground);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bookmarkColumnCollapsedState"))))
    .toEqual([{ title: "Work", collapsed: true }]);

  await page.reload();
  await expect(page.locator(".dynamic-column").first()).toHaveClass(/collapsed/);

  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-layout").click();
  await page.locator("#settings-reset-layout-button").click();
  await expect(page.locator(".dynamic-column").first()).not.toHaveClass(/collapsed/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bookmarkColumnCollapsedState"))))
    .toEqual([{ title: "Work", collapsed: false }]);

  await page.reload();
  await expect(page.locator(".dynamic-column").first()).not.toHaveClass(/collapsed/);
  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-layout").click();
  await page.locator("#settings-expand-all-button").click();
  await expect(page.locator(".dynamic-column").first()).not.toHaveClass(/collapsed/);
  await expect(page.locator("#settings-expand-all-button")).toHaveClass(/is-just-clicked/);

  const compactModeButton = page.locator("#settings-compact-mode-button");
  await compactModeButton.click();
  await expect(compactModeButton).toHaveAttribute("aria-pressed", "true");
  await compactModeButton.click();
  await expect(compactModeButton).toHaveAttribute("aria-pressed", "false");

  const analyticsButton = page.locator("#settings-analytics-button");
  await analyticsButton.click();
  await expect(analyticsButton).toHaveClass(/is-open/);
  await expect(page.locator("#analytics-modal")).toHaveAttribute("aria-hidden", "false");
  await page.locator("#analytics-close").click();
  await expect(analyticsButton).not.toHaveClass(/is-open/);
  await expect(page.locator("#analytics-modal")).toHaveAttribute("aria-hidden", "true");

  for (const [tabId, panelId] of [
    ["#settings-tab-appearance", "#settings-panel-appearance"],
    ["#settings-tab-layout", "#settings-panel-layout"],
    ["#settings-tab-data", "#settings-panel-data"],
  ]) {
    await page.locator(tabId).click();
    await expect(page.locator(tabId)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(panelId)).toHaveClass(/active/);
  }
});

test("manual mode reorders folder columns locally and keeps bookmark dragging", async ({ page }) => {
  const tree = [{
    id: "0",
    title: "",
    children: [{
      id: "1",
      title: "Bookmarks bar",
      children: [
        {
          id: "2",
          title: "Work",
          children: [{
            id: "201",
            title: "Project Plan",
            url: "https://alpha.example.org/plan",
            parentId: "2",
            index: 0,
            dateAdded: 1700000000000
          }]
        },
        {
          id: "3",
          title: "Personal",
          children: [{
            id: "301",
            title: "Reading List",
            url: "https://reading.example.org/",
            parentId: "3",
            index: 0,
            dateAdded: 1700000001000
          }]
        }
      ]
    }]
  }];
  await page.evaluate((bookmarkTree) => {
    chrome.bookmarks.getTree = (callback) => setTimeout(() => callback(bookmarkTree), 0);
    chrome.bookmarks.move = () => {
      globalThis.__browserTest.bookmarkMoveCalls = (globalThis.__browserTest.bookmarkMoveCalls || 0) + 1;
    };
    refreshBookmarks();
  }, tree);
  await expect(page.locator(".dynamic-column")).toHaveCount(2);
  expect(await page.locator(".column-summary").first().evaluate((summary) => summary.draggable)).toBe(false);

  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-layout").click();
  await page.locator("#settings-sort-select").selectOption("manual");
  await page.locator("#settings-save").click();
  await expect(page.locator(".column-summary").first()).toHaveAttribute("draggable", "true");
  await expect(page.locator(".bookmark-link").first()).toHaveAttribute("draggable", "true");

  const targetBounds = await page.locator(".dynamic-column").nth(1).boundingBox();
  await page.locator(".dynamic-column").first().locator(".column-summary")
    .dragTo(page.locator(".dynamic-column").nth(1), {
      targetPosition: { x: targetBounds.width - 4, y: 12 }
    });
  await expect(page.locator(".dynamic-column").first()).toHaveAttribute("data-folder-id", "3");
  await expect(page.locator(".dynamic-column.collapsed")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bookmarkFolderColumnOrder"))))
    .toEqual(["3", "2"]);
  expect(await page.evaluate(() => globalThis.__browserTest.bookmarkMoveCalls || 0)).toBe(0);
  expect(await page.locator(".bookmark-link").first().evaluate((link) => link.draggable)).toBe(true);

  await page.reload();
  await page.evaluate((bookmarkTree) => {
    chrome.bookmarks.getTree = (callback) => setTimeout(() => callback(bookmarkTree), 0);
    refreshBookmarks();
  }, tree);
  await expect(page.locator(".dynamic-column")).toHaveCount(2);
  await expect(page.locator(".dynamic-column").first()).toHaveAttribute("data-folder-id", "3");
});

test("deleted bookmarks can be undone, restored from Trash, or permanently deleted", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
  await page.evaluate((sourceTree) => {
    let tree = JSON.parse(JSON.stringify(sourceTree));
    let createdCount = 0;
    let failNextRemoval = false;
    globalThis.__browserTest.failNextRemoval = () => {
      failNextRemoval = true;
    };
    const findNode = (nodes, id) => {
      for (const node of nodes || []) {
        if (String(node.id) === String(id)) return node;
        const found = findNode(node.children, id);
        if (found) return found;
      }
      return null;
    };
    const removeNode = (nodes, id) => {
      for (const node of nodes || []) {
        const index = (node.children || []).findIndex((child) => String(child.id) === String(id));
        if (index >= 0) {
          node.children.splice(index, 1);
          return true;
        }
        if (removeNode(node.children, id)) return true;
      }
      return false;
    };
    chrome.bookmarks.getTree = (callback) => setTimeout(() => callback(tree), 0);
    chrome.bookmarks.get = (id, callback) => setTimeout(() => {
      const bookmark = findNode(tree, id);
      callback(bookmark ? [bookmark] : []);
    }, 0);
    chrome.bookmarks.remove = (id, callback) => {
      if (failNextRemoval) {
        failNextRemoval = false;
        chrome.runtime.lastError = { message: "Simulated removal failure." };
        setTimeout(() => {
          callback();
          chrome.runtime.lastError = null;
        }, 0);
        return;
      }
      removeNode(tree, id);
      setTimeout(callback, 0);
    };
    chrome.bookmarks.create = (details, callback) => {
      const parent = findNode(tree, details.parentId);
      const bookmark = {
        id: `restored-${++createdCount}`,
        title: details.title,
        url: details.url,
        parentId: details.parentId,
        index: Number.isInteger(details.index) ? details.index : parent.children.length
      };
      parent.children.splice(bookmark.index, 0, bookmark);
      setTimeout(() => callback(bookmark), 0);
    };
    refreshBookmarks();
  }, bookmarkTree);
  await expect(page.locator(".bookmark-item")).toHaveCount(2);

  await page.evaluate(() => __browserTest.failNextRemoval());
  await page.locator(".delete-bookmark-btn").first().click();
  await expect(page.locator(".bookmark-item")).toHaveCount(2);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bookmarkTrash")))).toHaveLength(0);
  await expect(page.locator("#bookmark-undo-toast")).toBeHidden();

  await page.locator(".delete-bookmark-btn").first().click();
  await expect(page.locator(".bookmark-item")).toHaveCount(1);
  await expect(page.locator("#bookmark-undo-toast")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bookmarkTrash")))).toHaveLength(1);
  await page.locator("#bookmark-undo-action").click();
  await expect(page.locator(".bookmark-item")).toHaveCount(2);
  await expect(page.locator("#bookmark-undo-toast")).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bookmarkTrash")))).toHaveLength(0);

  await page.locator(".delete-bookmark-btn").first().click();
  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-data").click();
  await expect(page.locator("#bookmark-trash-count")).toHaveText("1 item");
  await page.locator('.bookmark-trash-item [data-trash-action="restore"]').click();
  await expect(page.locator(".bookmark-item")).toHaveCount(2);
  await expect(page.locator("#bookmark-trash-count")).toHaveText("0 items");

  await page.locator("#settings-close").click();
  await page.locator(".delete-bookmark-btn").first().click();
  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-data").click();
  await page.locator('.bookmark-trash-item [data-trash-action="delete"]').click();
  await expect(page.locator("#bookmark-trash-count")).toHaveText("0 items");
  await expect(page.locator(".bookmark-item")).toHaveCount(1);
});

test("selected bookmarks can be moved, tagged, moved to Trash, and restored as a batch", async ({ page }) => {
  await page.evaluate((initialTree) => {
    const tree = JSON.parse(JSON.stringify(initialTree));
    const findNode = (nodes, id) => {
      for (const node of nodes) {
        if (String(node.id) === String(id)) return node;
        const found = findNode(node.children || [], id);
        if (found) return found;
      }
      return null;
    };
    const updateIndices = (children) => children.forEach((node, index) => {
      node.index = index;
    });
    findNode(tree, "1").children.push({ id: "3", title: "Reading", children: [] });
    globalThis.__bulkTree = tree;
    globalThis.chrome.bookmarks.getTree = (callback) => setTimeout(() => callback(tree), 0);
    globalThis.chrome.bookmarks.get = (id, callback) => {
      const node = findNode(tree, id);
      setTimeout(() => callback(node ? [node] : []), 0);
    };
    globalThis.chrome.bookmarks.move = (id, destination, callback) => {
      const bookmark = findNode(tree, id);
      const oldParent = findNode(tree, bookmark.parentId);
      oldParent.children.splice(oldParent.children.indexOf(bookmark), 1);
      updateIndices(oldParent.children);
      const newParent = findNode(tree, destination.parentId);
      bookmark.parentId = String(newParent.id);
      bookmark.index = newParent.children.length;
      newParent.children.push(bookmark);
      setTimeout(() => callback(bookmark), 0);
    };
    globalThis.chrome.bookmarks.remove = (id, callback) => {
      const bookmark = findNode(tree, id);
      const parent = findNode(tree, bookmark.parentId);
      parent.children.splice(parent.children.indexOf(bookmark), 1);
      updateIndices(parent.children);
      setTimeout(callback, 0);
    };
    let nextId = 800;
    globalThis.chrome.bookmarks.create = (details, callback) => {
      const parent = findNode(tree, details.parentId);
      const bookmark = {
        id: String(++nextId),
        title: details.title,
        url: details.url,
        parentId: String(details.parentId),
        index: Number.isInteger(details.index) ? details.index : parent.children.length,
      };
      parent.children.splice(bookmark.index, 0, bookmark);
      updateIndices(parent.children);
      setTimeout(() => callback(bookmark), 0);
    };
    populateBookmarkFolderDropdown(document.getElementById("multi-move-folder"), "1");
    refreshBookmarks();
  }, bookmarkTree);
  await expect(page.locator(".bookmark-item")).toHaveCount(2);
  await expect(page.locator("#multi-move-folder option[value='3']")).toHaveCount(1);

  await page.locator(".bookmark-checkbox").nth(0).check();
  await page.locator(".bookmark-checkbox").nth(1).check();
  await expect(page.locator("#multi-selection-count")).toHaveText("2 selected");

  await page.locator("#multi-move-folder").selectOption("3");
  await page.locator("#multi-move-button").click();
  await expect(page.locator("#multi-action-status")).toHaveText("Moved 2 bookmarks.");
  expect(await page.evaluate(() => {
    let count = 0;
    const visit = (nodes) => nodes.forEach((node) => {
      if (node.url && node.parentId === "3") count++;
      visit(node.children || []);
    });
    visit(__bulkTree);
    return count;
  })).toBe(2);

  await page.locator("#multi-tags-input").fill("batch, Reference, batch");
  await page.locator("#multi-add-tags-button").click();
  expect(await page.evaluate(() => {
    const tags = JSON.parse(localStorage.getItem("bookmarkTags"));
    return [
      tags["https://alpha.example.org/plan"],
      tags["https://beta.example.org/status"],
    ];
  })).toEqual([
    ["productivity", "learning", "batch", "Reference"],
    ["learning", "batch", "Reference"],
  ]);
  await expect(page.locator(".bookmark-tag[data-tag='batch']")).toHaveCount(2);

  page.on("dialog", (dialog) => dialog.accept());
  await page.locator("#multi-delete-button").click();
  await expect(page.locator(".bookmark-item")).toHaveCount(0);
  await expect(page.locator("#bookmark-undo-message")).toHaveText("2 bookmarks moved to Trash.");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bookmarkTrash")))).toHaveLength(2);

  await page.locator("#bookmark-undo-action").click();
  await expect(page.locator(".bookmark-item")).toHaveCount(2);
  await expect(page.locator("#bookmark-trash-count")).toHaveText("0 items");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bookmarkTrash")))).toHaveLength(0);
});

test("bookmark tags can be edited, deduplicated, and cleared", async ({ page }) => {
  await page.evaluate(() => {
    const findNode = (nodes, id) => {
      for (const node of nodes) {
        if (String(node.id) === String(id)) return node;
        const found = findNode(node.children || [], id);
        if (found) return found;
      }
      return null;
    };
    globalThis.chrome.bookmarks.get = (id, callback) => {
      globalThis.chrome.bookmarks.getTree((tree) => {
        const node = findNode(tree, id);
        callback(node ? [node] : []);
      });
    };
    globalThis.chrome.bookmarks.update = (id, changes, callback) => {
      globalThis.chrome.bookmarks.getTree((tree) => {
        const node = findNode(tree, id);
        Object.assign(node, changes);
        callback(node);
      });
    };
  });

  const firstBookmark = page.locator('.bookmark-item[data-url="https://alpha.example.org/plan"]');
  await firstBookmark.locator(".edit-bookmark-btn").click();
  await expect(page.locator("#edit-tags")).toHaveValue("productivity, learning");
  await page.locator("#edit-tags").fill("reference, Read later, reference");
  await page.locator("#edit-save").click();

  await expect(page.locator("#edit-modal")).not.toHaveClass(/active/);
  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("bookmarkTags"))["https://alpha.example.org/plan"]
  )).toEqual(["reference", "Read later"]);
  await expect(firstBookmark.locator(".bookmark-tags")).toContainText("reference");
  await page.locator("#bookmark-command-open").click();
  await page.locator("#bookmark-command-input").fill("reference");
  await expect(page.locator("#bookmark-command-results")).toContainText("Project Plan");
  await expect(page.locator("#bookmark-command-results")).toContainText("Tags: reference, Read later");
  await page.locator("#bookmark-command-input").press("Escape");

  await firstBookmark.locator(".edit-bookmark-btn").click();
  await page.locator("#edit-tags").fill("");
  await page.locator("#edit-save").click();
  await expect(page.locator("#edit-modal")).not.toHaveClass(/active/);
  await expect(firstBookmark.locator(".bookmark-tags")).toHaveCount(0);

  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("bookmarkTags"))["https://alpha.example.org/plan"]
  )).toEqual([]);
});

test("HTML bookmarks export in browser format and import through the merge preview", async ({ page }) => {
  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-data").click();

  const downloadPromise = page.waitForEvent("download");
  await page.locator("#settings-export-html-button").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("hello-stitch-bookmarks.html");
  const exportedHtml = await fs.readFile(await download.path(), "utf8");
  expect(exportedHtml).toContain("<!DOCTYPE NETSCAPE-Bookmark-file-1>");
  expect(exportedHtml).toContain("Project Plan");

  await page.evaluate((initialTree) => {
    const tree = JSON.parse(JSON.stringify(initialTree));
    globalThis.__importTree = tree;
    globalThis.__importCreates = [];
    let nextId = 500;
    const findNode = (nodes, id) => {
      for (const node of nodes) {
        if (String(node.id) === String(id)) return node;
        const found = findNode(node.children || [], id);
        if (found) return found;
      }
      return null;
    };
    const findParent = (nodes, parentId) => findNode(nodes, parentId);
    globalThis.chrome.bookmarks.getTree = (callback) =>
      setTimeout(() => callback(JSON.parse(JSON.stringify(tree))), 0);
    globalThis.chrome.bookmarks.create = (details, callback) => {
      globalThis.__importCreates.push(details);
      const parent = findParent(tree, details.parentId);
      const node = {
        id: String(++nextId),
        title: details.title,
        parentId: String(details.parentId),
        index: details.index ?? parent.children.length,
      };
      if (details.url) node.url = details.url;
      else node.children = [];
      parent.children.splice(node.index, 0, node);
      setTimeout(() => callback(JSON.parse(JSON.stringify(node))), 0);
    };
    globalThis.chrome.bookmarks.update = (id, changes, callback) => {
      const node = findNode(tree, id);
      Object.assign(node, changes);
      setTimeout(() => callback(node), 0);
    };
  }, bookmarkTree);

  const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
    <TITLE>Bookmarks</TITLE><H1>Bookmarks</H1>
    <DL><p><DT><H3>Bookmarks bar</H3><DL><p>
    <DT><H3>Imported</H3><DL><p>
    <DT><A HREF="https://imported.example/">Imported Site</A>
    </DL><p></DL><p></DL><p>`;
  await page.locator("#settings-import-file").setInputFiles({
    name: "browser-bookmarks.html",
    mimeType: "text/html",
    buffer: Buffer.from(html),
  });
  await expect(page.locator("#bookmark-import-preview-modal")).toHaveClass(/active/);
  await expect(page.locator("#bookmark-import-preview-items")).toContainText("Imported Site");
  expect(await page.locator("#bookmark-import-preview-counts").innerText()).toContain("1: New bookmarks");

  page.on("dialog", (dialog) => dialog.accept());
  await page.locator("#bookmark-import-confirm").click();
  await expect(page.locator("#bookmark-import-preview-modal")).toBeHidden();
  await expect(page.locator('.bookmark-link[href="https://imported.example/"]').first()).toContainText("Imported Site");
  expect(await page.evaluate(() => __importCreates)).toHaveLength(2);
  expect(await page.evaluate(() => {
    let matches = 0;
    const visit = (nodes) => nodes.forEach((node) => {
      if (node.url === "https://imported.example/") matches++;
      visit(node.children || []);
    });
    visit(__importTree);
    return matches;
  })).toBe(1);
});

test("Save current tab popup saves the chosen folder and local tags", async ({ page }) => {
  const existingTags = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("bookmarkTags") || "{}")
  );
  await page.addInitScript(() => {
    globalThis.__popupTest = { created: [] };
    globalThis.chrome.tabs.query = (query, callback) => callback([{
      id: 88,
      title: "Current Research",
      url: "https://research.example.org/topic",
    }]);
    globalThis.chrome.bookmarks.create = (details, callback) => {
      globalThis.__popupTest.created.push(details);
      callback({ id: "900", ...details });
    };
    localStorage.setItem("bookmarkRootFolderId", "2");
  });
  await page.goto(popupUrl);

  await expect(page.locator("#bookmark-title")).toHaveValue("Current Research");
  await expect(page.locator("#bookmark-folder")).toHaveValue("2");
  await page.locator("#bookmark-tags").fill("read later, Projects, read later");
  await page.locator("#save-bookmark").click();

  await expect(page.locator("#save-status")).toContainText('Saved "Current Research"');
  expect(await page.evaluate(() => __popupTest.created)).toEqual([{
    parentId: "2",
    title: "Current Research",
    url: "https://research.example.org/topic",
  }]);
  const savedTags = await page.evaluate(() => JSON.parse(localStorage.getItem("bookmarkTags")));
  expect(savedTags["https://research.example.org/topic"]).toEqual(["read later", "Projects"]);
  Object.entries(existingTags).forEach(([url, tags]) => {
    expect(savedTags[url]).toEqual(tags);
  });
});

test("Save session stores this window's tabs in a folder and reopens them", async ({ page }) => {
  await page.addInitScript((sourceTree) => {
    const tree = JSON.parse(JSON.stringify(sourceTree));
    let nextId = 900;
    globalThis.__popupTest = { created: [], tabsCreated: [], permissionRequests: [], tree };
    const findNode = (nodes, id) => {
      for (const node of nodes) {
        if (String(node.id) === String(id)) return node;
        const found = findNode(node.children || [], id);
        if (found) return found;
      }
      return null;
    };
    chrome.tabs.query = (query, callback) => {
      const currentTab = {
        id: 88,
        title: "New Tab",
        url: "chrome://newtab/",
      };
      callback(query.active ? [currentTab] : [
        currentTab,
        { id: 91, title: "Current Research", url: "https://research.example.org/topic" },
        { id: 89, title: "Reference Notes", url: "https://notes.example.org/reference" },
      ]);
    };
    chrome.tabs.create = (options, callback) => {
      globalThis.__popupTest.tabsCreated.push(options);
      callback({ id: 100 + globalThis.__popupTest.tabsCreated.length, ...options });
    };
    chrome.permissions.request = (options, callback) => {
      globalThis.__popupTest.permissionRequests.push(options);
      callback(true);
    };
    chrome.bookmarks.getTree = (callback) => callback(JSON.parse(JSON.stringify(tree)));
    chrome.bookmarks.create = (details, callback) => {
      const parent = findNode(tree, details.parentId);
      const node = {
        id: String(++nextId),
        title: details.title,
        parentId: String(details.parentId),
      };
      if (details.url) node.url = details.url;
      else node.children = [];
      parent.children.push(node);
      globalThis.__popupTest.created.push(details);
      callback({ ...node });
    };
    localStorage.setItem("bookmarkRootFolderId", "2");
  }, bookmarkTree);
  await page.goto(popupUrl);

  await page.locator("#session-heading").click();
  await page.locator("#session-name").fill("Monday planning");
  await expect(page.locator("#save-bookmark")).toBeDisabled();
  await expect(page.locator("#save-session")).toBeEnabled();
  await page.locator("#save-session").click();
  await expect(page.locator("#session-status")).toContainText("Saved 2 of 2 tabs");
  await expect(page.locator("#session-status")).toContainText("Skipped 1 unbookmarkable tab");
  await expect(page.locator("#saved-session-select")).toContainText("Monday planning (2 tabs)");
  expect(await page.evaluate(() => __popupTest.permissionRequests)).toEqual([
    { permissions: ["tabs"] },
  ]);
  expect(await page.evaluate(() => __popupTest.created)).toEqual([
    { parentId: "2", title: "Saved Sessions" },
    { parentId: "901", title: "Monday planning" },
    {
      parentId: "902",
      title: "Current Research",
      url: "https://research.example.org/topic",
    },
    {
      parentId: "902",
      title: "Reference Notes",
      url: "https://notes.example.org/reference",
    },
  ]);

  page.on("dialog", (dialog) => dialog.accept());
  await page.locator("#open-session").click();
  await expect(page.locator("#session-status")).toContainText("Opened 2 tabs");
  expect(await page.evaluate(() => __popupTest.tabsCreated)).toEqual([
    { url: "https://research.example.org/topic", active: true },
    { url: "https://notes.example.org/reference", active: false },
  ]);
});

test("declining tab access does not read or save session tabs", async ({ page }) => {
  await page.addInitScript((tree) => {
    globalThis.__popupTest = { permissionRequests: [], sessionQueries: 0, created: [] };
    chrome.tabs.query = (query, callback) => {
      if (query.active) {
        callback([{ id: 88, title: "Current Research", url: "https://research.example.org/topic" }]);
      } else {
        globalThis.__popupTest.sessionQueries++;
        callback([{ id: 88, title: "Current Research", url: "https://research.example.org/topic" }]);
      }
    };
    chrome.permissions.request = (options, callback) => {
      globalThis.__popupTest.permissionRequests.push(options);
      callback(false);
    };
    chrome.bookmarks.create = (details, callback) => {
      globalThis.__popupTest.created.push(details);
      callback({ id: "900", ...details });
    };
    localStorage.setItem("bookmarkRootFolderId", "2");
  }, bookmarkTree);
  await page.goto(popupUrl);

  await page.locator("#session-heading").click();
  await page.locator("#session-name").fill("Private session");
  await page.locator("#save-session").click();

  await expect(page.locator("#session-status")).toContainText("Tab access was not granted");
  expect(await page.evaluate(() => __popupTest.permissionRequests)).toEqual([
    { permissions: ["tabs"] },
  ]);
  expect(await page.evaluate(() => __popupTest.sessionQueries)).toBe(0);
  expect(await page.evaluate(() => __popupTest.created)).toEqual([]);
});

test("toolbar popup keeps its recovery link visible and session controls compact by default", async ({ page }) => {
  await page.setViewportSize({ width: 340, height: 600 });
  await page.addInitScript((tree) => {
    chrome.tabs.query = (query, callback) => callback([{
      id: 88,
      title: "Current Research",
      url: "https://research.example.org/topic",
    }]);
    chrome.bookmarks.getTree = (callback) => callback(tree);
  }, bookmarkTree);
  await page.goto(popupUrl);

  const openHelloStitch = page.locator("#open-hello-stitch");
  await expect(openHelloStitch).toBeVisible();
  await expect(page.locator("#session-name")).toBeHidden();
  const popupLayout = await page.evaluate(() => ({
    documentHeight: document.documentElement.scrollHeight,
    viewportHeight: window.innerHeight,
    recoveryLinkBottom: document.querySelector("#open-hello-stitch").getBoundingClientRect().bottom,
  }));
  expect(popupLayout.recoveryLinkBottom).toBeLessThan(popupLayout.viewportHeight);
  expect(popupLayout.documentHeight).toBeLessThanOrEqual(popupLayout.viewportHeight);

  await page.locator("#session-heading").click();
  await expect(page.locator("#session-name")).toBeVisible();
});

test("toolbar popup opens Hello Stitch without applying the saved new-tab redirect", async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem("newTabRedirectEnabled", "true");
    localStorage.setItem("newTabRedirectUrl", "https://chatgpt.com/");
  });
  await page.goto(popupUrl);
  const openHelloStitch = page.locator("#open-hello-stitch");
  await expect(openHelloStitch).toHaveAttribute("href", /index\.html\?showHelloStitch=1$/);

  const helloStitchPagePromise = page.waitForEvent("popup");
  await openHelloStitch.click();
  const helloStitchPage = await helloStitchPagePromise;
  await expect(helloStitchPage).toHaveURL(/index\.html\?showHelloStitch=1$/);
  await expect(helloStitchPage.locator("#settings-button")).toBeVisible();
});

test("settings and pins sync only after opt-in and local backups can restore a prior version", async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem("selectedTheme", "matrix");
    localStorage.setItem("pinnedBookmarks", JSON.stringify(["https://alpha.example.org/plan"]));
    localStorage.setItem("bookmarkTags", JSON.stringify({
      "https://device-only.example.org/": ["private local tag"],
    }));
    localStorage.setItem("searchHistory", JSON.stringify([{ term: "private query" }]));
  });
  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-data").click();

  const syncToggle = page.locator("#settings-sync-enabled");
  await expect(syncToggle).toBeEnabled();
  await expect(syncToggle).not.toBeChecked();
  await syncToggle.check();
  await expect(page.locator("#settings-sync-status")).toContainText("Sync is on");

  const syncKey = "helloStitchSyncedPreferences";
  const syncedSettings = await page.evaluate((key) => chrome.storage.sync.__data[key].settings, syncKey);
  expect(syncedSettings.selectedTheme).toBe("matrix");
  expect(JSON.parse(syncedSettings.pinnedBookmarks)).toEqual(["https://alpha.example.org/plan"]);
  expect(syncedSettings.bookmarkTags).toBeUndefined();
  expect(syncedSettings.searchHistory).toBeUndefined();
  expect(await page.evaluate(() =>
    chrome.storage.local.__data.helloStitchAutomaticBackups.length
  )).toBeGreaterThan(0);

  await page.evaluate(() => localStorage.setItem("selectedTheme", "ocean"));
  await page.waitForFunction((key) =>
    chrome.storage.sync.__data[key]?.settings.selectedTheme === "ocean", syncKey);
  await page.waitForFunction(() =>
    chrome.storage.local.__data.helloStitchAutomaticBackups.some(
      (backup) => backup.settings.selectedTheme === "matrix"
    )
  );
  const matrixBackupId = await page.evaluate(() =>
    chrome.storage.local.__data.helloStitchAutomaticBackups.find(
      (backup) => backup.settings.selectedTheme === "matrix"
    )?.id
  );
  expect(matrixBackupId).toBeTruthy();

  await page.locator("#settings-backup-select").selectOption(matrixBackupId);
  page.on("dialog", (dialog) => dialog.accept());
  await page.locator("#settings-restore-backup").click();
  await page.waitForFunction(async () => {
    const sync = window.HelloStitchSettingsSync;
    if (!sync) return false;
    await sync.ready;
    return localStorage.getItem("selectedTheme") === "matrix";
  });
  expect(await page.evaluate((key) =>
    chrome.storage.sync.__data[key].settings.selectedTheme, syncKey
  )).toBe("matrix");
  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("searchHistory"))[0].term
  )).toBe("private query");

  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-data").click();
  const restoredSyncToggle = page.locator("#settings-sync-enabled");
  await expect(restoredSyncToggle).toBeChecked();
  await restoredSyncToggle.uncheck();
  await expect(page.locator("#settings-sync-status")).toContainText("Sync is off");
  expect(await page.evaluate((key) => chrome.storage.sync.__data[key], syncKey)).toBeUndefined();
  expect(await page.evaluate(() => localStorage.getItem("selectedTheme"))).toBe("matrix");
});

test("incoming browser sync updates preferences without syncing local bookmark data", async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem("selectedTheme", "matrix");
    localStorage.setItem("pinnedBookmarks", JSON.stringify(["https://local.example.org/"]));
    localStorage.setItem("bookmarkTags", JSON.stringify({
      "https://local.example.org/": ["device-only"],
    }));
  });
  await page.waitForFunction(async () => {
    const sync = window.HelloStitchSettingsSync;
    if (!sync) return false;
    await sync.ready;
    return chrome.storage.local.__data.helloStitchAutomaticBackups?.length > 0;
  });

  await page.evaluate(() => {
    chrome.storage.sync.set({
      helloStitchSyncedPreferences: {
        version: 1,
        updatedAt: Date.now(),
        deviceId: "another-device",
        settings: {
          selectedTheme: "aurora",
          pinnedBookmarks: JSON.stringify(["https://synced.example.org/"]),
        },
      },
    }, () => {});
  });
  await page.waitForFunction(async () => {
    const sync = window.HelloStitchSettingsSync;
    if (!sync) return false;
    await sync.ready;
    return localStorage.getItem("selectedTheme") === "aurora";
  });
  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("pinnedBookmarks"))
  )).toEqual(["https://synced.example.org/"]);
  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("bookmarkTags"))["https://local.example.org/"]
  )).toEqual(["device-only"]);
});

test("automatic settings backups retain the five latest distinct versions", async ({ page }) => {
  await page.waitForFunction(async () => {
    const sync = window.HelloStitchSettingsSync;
    if (!sync) return false;
    await sync.ready;
    return true;
  });
  const themes = ["matrix", "ocean", "sunset", "forest", "nord", "dracula"];
  await page.evaluate(async (values) => {
    for (const theme of values) {
      localStorage.setItem("selectedTheme", theme);
      await new Promise((resolve) => setTimeout(resolve, 450));
    }
  }, themes);
  await page.waitForFunction(() =>
    chrome.storage.local.__data.helloStitchAutomaticBackups?.[0]?.settings.selectedTheme === "dracula"
  );

  const savedThemes = await page.evaluate(() =>
    chrome.storage.local.__data.helloStitchAutomaticBackups.map((backup) => backup.settings.selectedTheme)
  );
  expect(savedThemes).toHaveLength(5);
  expect(savedThemes).toEqual(themes.slice(1).reverse());
});

test("Analytics resurfaces bookmarks without a recorded visit in the last 90 days", async ({ page }) => {
  await expect(page.locator(".bookmark-item")).toHaveCount(2);
  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-layout").click();
  await page.locator("#settings-analytics-button").click();

  await page.evaluate(() => {
    const recent = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const old = Date.now() - 180 * 24 * 60 * 60 * 1000;
    chrome.history.search = () => Promise.resolve([
      { url: "https://alpha.example.org/plan", visitCount: 2, lastVisitTime: recent },
      { url: "https://beta.example.org/status", visitCount: 8, lastVisitTime: old },
    ]);
    updateVisitCounts(() => showAnalytics());
  });

  const forgottenList = page.locator("#analytics-forgotten-list");
  await expect(forgottenList).toContainText("Status Dashboard");
  await expect(forgottenList).not.toContainText("Project Plan");
  const openLink = forgottenList.locator(".analytics-forgotten-open");
  await expect(openLink).toHaveCount(1);
  await expect(openLink).toHaveAttribute("href", "https://beta.example.org/status");
  await expect(openLink).toHaveAttribute("target", "_blank");
  await expect(forgottenList).toContainText("Last opened");
  await openLink.click();
  await expect(forgottenList).not.toContainText("Status Dashboard");
});

test("Analytics runs checks, saves results, and restores them without rerunning", async ({ page }) => {
  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-layout").click();
  await page.locator("#settings-analytics-button").click();
  await expect(page.locator("#analytics-modal")).toHaveClass(/active/);

  await page.locator("#analytics-check-links").click();
  await expect(page.locator("#analytics-link-check-status")).toContainText("Finished checking 2 links.");
  await expect(page.locator("#analytics-link-check-results")).toContainText("Responded (200)");
  await expect(page.locator("#analytics-link-check-last-run")).toContainText("Last check completed");

  const storedSnapshot = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("analyticsLinkCheckResults"))
  );
  expect(storedSnapshot.complete).toBe(true);
  expect(storedSnapshot.results).toHaveLength(2);
  expect(await page.evaluate(() => __browserTest.fetchCalls)).toHaveLength(2);

  await page.reload();
  await page.locator("#settings-button").click();
  await page.locator("#settings-tab-layout").click();
  await page.locator("#settings-analytics-button").click();

  await expect(page.locator("#analytics-link-check-results")).toContainText("Responded (200)");
  await expect(page.locator("#analytics-link-check-last-run")).toContainText("Last check completed");
  expect(await page.evaluate(() => __browserTest.fetchCalls)).toHaveLength(0);
});
