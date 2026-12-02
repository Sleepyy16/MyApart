(function (global) {
  function resolveApiBaseUrl() {
    var saved = null;
    try {
      saved = global.localStorage.getItem("MYAPART_API_URL");
    } catch (_) {
      saved = null;
    }
    if (saved && saved.trim()) {
      return saved.trim().replace(/\/+$/, "");
    }
    if (typeof global.MYAPART_API_URL === "string" && global.MYAPART_API_URL.trim()) {
      return global.MYAPART_API_URL.trim().replace(/\/+$/, "");
    }
    if (global.location && /^https?:$/i.test(global.location.protocol)) {
      return global.location.origin.replace(/\/+$/, "");
    }
    return "http://localhost:8000";
  }

  global.MyApartConfig = {
    API_BASE_URL: resolveApiBaseUrl(),
    DEFAULT_PERIOD: "2026-11",
  };
})(window);
