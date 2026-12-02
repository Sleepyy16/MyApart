(function (global) {
  var utils = global.MyApart.utils;

  function getBaseUrl() {
    return (global.MyApartConfig && global.MyApartConfig.API_BASE_URL) || "http://localhost:8000";
  }

  async function request(path, options) {
    var opts = Object.assign(
      {
        method: "GET",
        headers: {},
      },
      options || {}
    );

    if (opts.body && typeof opts.body !== "string") {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(opts.body);
    }

    var response;
    try {
      response = await fetch(getBaseUrl() + path, opts);
    } catch (err) {
      throw new Error("Tidak dapat terhubung ke server backend (" + err.message + ").");
    }

    var text = await response.text();
    var data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (_) {
        data = { detail: text };
      }
    }

    if (!response.ok) {
      var detail =
        (data && data.detail) ||
        (data && data.message) ||
        "Permintaan gagal dengan status " + response.status;
      if (Array.isArray(detail)) {
        detail = detail.map(function (item) {
          return item.msg || JSON.stringify(item);
        }).join("; ");
      }
      throw new Error(detail);
    }

    return data;
  }

  global.MyApart = global.MyApart || {};
  global.MyApart.api = {
    getHealth: function () {
      return request("/api/health");
    },
    resetDemo: function () {
      return request("/api/reset", { method: "POST" });
    },
    getSummary: function (period) {
      return request("/api/summary" + utils.buildQueryString({ period: period }));
    },
    getArrears: function (params) {
      return request("/api/arrears" + utils.buildQueryString(params));
    },
    getUnits: function (params) {
      return request("/api/units" + utils.buildQueryString(params));
    },
    createUnit: function (payload) {
      return request("/api/units", { method: "POST", body: payload });
    },
    updateUnit: function (unitId, payload) {
      return request("/api/units/" + encodeURIComponent(unitId), {
        method: "PUT",
        body: payload,
      });
    },
    deleteUnit: function (unitId) {
      return request("/api/units/" + encodeURIComponent(unitId), {
        method: "DELETE",
      });
    },
    getResidents: function (params) {
      return request("/api/residents" + utils.buildQueryString(params));
    },
    createResident: function (payload) {
      return request("/api/residents", { method: "POST", body: payload });
    },
    updateResident: function (residentId, payload) {
      return request("/api/residents/" + encodeURIComponent(residentId), {
        method: "PUT",
        body: payload,
      });
    },
    deleteResident: function (residentId) {
      return request("/api/residents/" + encodeURIComponent(residentId), {
        method: "DELETE",
      });
    },
    getBillings: function (params) {
      return request("/api/billings" + utils.buildQueryString(params));
    },
    createBilling: function (payload) {
      return request("/api/billings", { method: "POST", body: payload });
    },
    generateBillings: function (payload) {
      return request("/api/billings/generate", { method: "POST", body: payload });
    },
    updateBilling: function (billingId, payload) {
      return request("/api/billings/" + encodeURIComponent(billingId), {
        method: "PUT",
        body: payload,
      });
    },
    payBilling: function (billingId, payload) {
      return request("/api/billings/" + encodeURIComponent(billingId) + "/pay", {
        method: "PUT",
        body: payload,
      });
    },
    deleteBilling: function (billingId) {
      return request("/api/billings/" + encodeURIComponent(billingId), {
        method: "DELETE",
      });
    },
  };
})(window);
