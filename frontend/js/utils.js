(function (global) {
  var MONTHS_SHORT = [
    "",
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];

  var MONTHS_LONG = [
    "",
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ];

  function formatRupiah(amount) {
    var num = Number(amount || 0);
    if (Number.isNaN(num)) num = 0;
    return "Rp " + Math.round(num).toLocaleString("id-ID");
  }

  function formatDateId(isoDate) {
    if (!isoDate || typeof isoDate !== "string") return "-";
    var parts = isoDate.split("-");
    if (parts.length !== 3) return isoDate;
    var y = parts[0];
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    if (!m || !MONTHS_SHORT[m]) return isoDate;
    return String(d).padStart(2, "0") + " " + MONTHS_SHORT[m] + " " + y;
  }

  function formatPeriodShort(period) {
    if (!period || typeof period !== "string") return "-";
    var parts = period.split("-");
    if (parts.length !== 2) return period;
    var m = parseInt(parts[1], 10);
    return (MONTHS_SHORT[m] || parts[1]) + " " + parts[0];
  }

  function formatPeriodLong(period) {
    if (!period || typeof period !== "string") return "-";
    var parts = period.split("-");
    if (parts.length !== 2) return period;
    var m = parseInt(parts[1], 10);
    return (MONTHS_LONG[m] || parts[1]) + " " + parts[0];
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function debounce(fn, delayMs) {
    var timer = null;
    return function () {
      var ctx = this;
      var args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(ctx, args);
      }, delayMs || 250);
    };
  }

  function buildQueryString(params) {
    var pairs = [];
    Object.keys(params || {}).forEach(function (k) {
      var val = params[k];
      if (val !== undefined && val !== null && String(val).trim() !== "") {
        pairs.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(val)));
      }
    });
    return pairs.length ? "?" + pairs.join("&") : "";
  }

  global.MyApart = global.MyApart || {};
  global.MyApart.utils = {
    formatRupiah: formatRupiah,
    formatDateId: formatDateId,
    formatPeriodShort: formatPeriodShort,
    formatPeriodLong: formatPeriodLong,
    escapeHtml: escapeHtml,
    debounce: debounce,
    buildQueryString: buildQueryString,
  };
})(window);
