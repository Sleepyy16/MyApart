(function (global) {
  var api = global.MyApart.api;
  var utils = global.MyApart.utils;

  var VIEW_META = {
    dashboard: {
      title: "Dashboard",
      subtitle: "Ringkasan okupansi unit, pemasukan bulanan, dan tunggakan aktif",
    },
    units: {
      title: "Manajemen Unit",
      subtitle: "Kelola daftar unit apartemen, tower, tipe, tarif sewa + IPL, dan fasilitas",
    },
    residents: {
      title: "Data Penghuni",
      subtitle: "Kelola penghuni apartemen serta penempatan unit masing-masing",
    },
    billings: {
      title: "Tagihan & Pembayaran",
      subtitle: "Catat tagihan bulanan, generate tagihan otomatis, dan tandai lunas",
    },
    arrears: {
      title: "Rekap Tunggakan",
      subtitle: "Rekapitulasi piutang per penghuni dan filter status pembayaran",
    },
    "resident-portal": {
      title: "Portal Penghuni",
      subtitle: "Cek detail unit hunian, riwayat tagihan sewa/IPL, dan konfirmasi pembayaran",
    },
  };

  var currentView = "dashboard";
  var currentRole = "admin";

  function showToast(message, type) {
    var container = document.getElementById("toast-container");
    if (!container) return;
    var el = document.createElement("div");
    el.className = "toast toast-" + (type || "info");
    el.textContent = message;
    container.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3600);
  }

  function openModal(htmlContent) {
    var overlay = document.getElementById("modal-overlay");
    var card = document.getElementById("modal-card");
    card.innerHTML = htmlContent;
    overlay.classList.remove("hidden");

    card.querySelectorAll("[data-close-modal]").forEach(function (btn) {
      btn.addEventListener("click", closeModal);
    });
  }

  function closeModal() {
    var overlay = document.getElementById("modal-overlay");
    var card = document.getElementById("modal-card");
    overlay.classList.add("hidden");
    card.innerHTML = "";
  }

  function openConfirm(title, message, onConfirm) {
    var html =
      '<div class="modal-header">' +
      '<h3 class="modal-title">' + utils.escapeHtml(title) + "</h3>" +
      '<button class="modal-close" type="button" data-close-modal>&times;</button>' +
      "</div>" +
      '<div class="modal-body">' +
      '<p class="modal-summary-text">' + utils.escapeHtml(message) + "</p>" +
      "</div>" +
      '<div class="modal-footer">' +
      '<button class="btn btn-outline" type="button" data-close-modal>Batal</button>' +
      '<button id="confirm-ok-btn" class="btn btn-danger" type="button">Ya, Lanjutkan</button>' +
      "</div>";

    openModal(html);

    document.getElementById("confirm-ok-btn").addEventListener("click", async function () {
      try {
        await onConfirm();
        closeModal();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  async function refreshHealth() {
    var dot = document.getElementById("health-dot");
    var badge = document.getElementById("instance-badge");
    var datePill = document.getElementById("reference-date-pill");
    try {
      var h = await api.getHealth();
      if (dot) dot.classList.remove("offline");
      if (badge) badge.textContent = "Instance: " + (h.instance_hostname || "aws-node");
      if (datePill && h.reference_date) {
        datePill.textContent = utils.formatDateId(h.reference_date);
      }
    } catch (_) {
      if (dot) dot.classList.add("offline");
      if (badge) badge.textContent = "Backend: offline";
    }
  }

  function closeMobileSidebar() {
    var sb = document.getElementById("sidebar");
    var bd = document.getElementById("sidebar-backdrop");
    if (sb) sb.classList.remove("open");
    if (bd) bd.classList.add("hidden");
  }

  function navigate(viewName) {
    currentView = viewName;
    var meta = VIEW_META[viewName] || VIEW_META.dashboard;
    document.getElementById("page-title").textContent = meta.title;
    document.getElementById("page-subtitle").textContent = meta.subtitle;

    document.querySelectorAll(".sidebar-nav .nav-item").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-view") === viewName);
    });

    closeMobileSidebar();

    var container = document.getElementById("view-container");
    var views = global.MyApart.views;
    if (viewName === "dashboard") return views.dashboard.render(container);
    if (viewName === "units") return views.units.render(container);
    if (viewName === "residents") return views.residents.render(container);
    if (viewName === "billings") return views.billings.render(container);
    if (viewName === "arrears") return views.arrears.render(container);
    if (viewName === "resident-portal") return views.residentPortal.render(container);
  }

  function switchRole(role) {
    currentRole = role;
    var adminBtn = document.getElementById("role-admin-btn");
    var resBtn = document.getElementById("role-resident-btn");
    var portalNav = document.getElementById("nav-resident-portal");
    var adminViews = ["dashboard", "units", "residents", "billings", "arrears"];

    adminBtn.classList.toggle("active", role === "admin");
    resBtn.classList.toggle("active", role === "resident");

    document.querySelectorAll(".sidebar-nav .nav-item").forEach(function (btn) {
      var v = btn.getAttribute("data-view");
      if (adminViews.indexOf(v) !== -1) {
        btn.classList.toggle("hidden", role !== "admin");
      }
    });

    if (portalNav) {
      portalNav.classList.toggle("hidden", role !== "resident");
    }

    if (role === "resident") {
      navigate("resident-portal");
    } else if (currentView === "resident-portal") {
      navigate("dashboard");
    } else {
      navigate(currentView);
    }
  }

  function init() {
    document.querySelectorAll(".sidebar-nav .nav-item").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var view = btn.getAttribute("data-view");
        if (view) navigate(view);
      });
    });

    document.getElementById("role-admin-btn").addEventListener("click", function () {
      switchRole("admin");
    });

    document.getElementById("role-resident-btn").addEventListener("click", function () {
      switchRole("resident");
    });

    document.getElementById("reset-demo-btn").addEventListener("click", function () {
      openConfirm(
        "Reset Data Demo",
        "Kembalikan seluruh data Units, Residents, dan Billings in-memory ke kondisi awal demo?",
        async function () {
          var res = await api.resetDemo();
          showToast(res.message || "Data berhasil di-reset.", "success");
          navigate(currentView);
        }
      );
    });

    document.getElementById("mobile-menu-btn").addEventListener("click", function () {
      document.getElementById("sidebar").classList.add("open");
      document.getElementById("sidebar-backdrop").classList.remove("hidden");
    });

    document.getElementById("sidebar-backdrop").addEventListener("click", closeMobileSidebar);

    document.getElementById("modal-overlay").addEventListener("click", function (e) {
      if (e.target && e.target.id === "modal-overlay") {
        closeModal();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeModal();
    });

    refreshHealth();
    navigate("dashboard");
  }

  global.MyApart = global.MyApart || {};
  global.MyApart.app = {
    navigate: navigate,
    showToast: showToast,
    openModal: openModal,
    closeModal: closeModal,
    openConfirm: openConfirm,
  };

  document.addEventListener("DOMContentLoaded", init);
})(window);
