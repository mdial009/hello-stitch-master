(() => {
  const ENABLED_KEY = "newTabRedirectEnabled";
  const URL_KEY = "newTabRedirectUrl";

  function normalizeUrl(value) {
    if (typeof value !== "string" || !value.trim()) return null;

    const trimmed = value.trim();
    const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(trimmed);
    let url;
    try {
      url = new URL(hasScheme ? trimmed : `https://${trimmed}`);
    } catch {
      return null;
    }

    if (
      !["http:", "https:"].includes(url.protocol) ||
      !url.hostname ||
      url.username ||
      url.password
    ) {
      return null;
    }
    return url.href;
  }

  window.HelloStitchNewTabRedirect = { normalizeUrl };

  if (new URLSearchParams(window.location.search).get("showHelloStitch") === "1") return;
  if (localStorage.getItem(ENABLED_KEY) !== "true") return;
  const url = normalizeUrl(localStorage.getItem(URL_KEY));
  if (url) window.location.replace(url);
})();
