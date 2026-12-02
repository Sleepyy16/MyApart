(function (global) {
  var api = global.MyApart.api;
  var utils = global.MyApart.utils;

  var state = {
    period: (global.MyApartConfig && global.MyApartConfig.DEFAULT_PERIOD) || "2026-11",
    allPeriods: false,
    statusFilter: "",
    search: "",
    billings: [],
  };

  function openPayModal(billing, onPaid) {
    var app = global.MyApart.app;
    var periodShort = utils.formatPeriodShort(billing.period);
    var html =
      '<div class="modal-header">' +
      '<h3 class="modal-title">Konfirmasi Pembayaran &mdash; ' + utils.escapeHtml(billing.resident_name) + "</h3>" +
      '<button class="modal-close" type="button" data-close-modal>&times;</button>' +
      "</div>" +
      '<form id="pay-form">' +
      '<div class="modal-body">' +
      '<p class="modal-summary-text">Tagihan unit <strong>' + utils.escapeHtml(billing.unit_number) + "</strong> periode <strong>" + utils.escapeHtml(periodShort) + "</strong> sebesar <strong>" + utils.formatRupiah(billing.total_amount) + "</strong>.</p>" +
      '<div class="form-grid">' +
      '<div class="form-group">' +
      '<label class="form-label" for="p-method">Metode Pembayaran</label>' +
      '<select id="p-method" class="form-select">' +
      '<option value="Transfer">Transfer</option>' +
      '<option value="QRIS">QRIS</option>' +
      '<option value="Virtual Account">Virtual Account</option>' +
      '<option value="Tunai">Tunai</option>' +
      "</select>" +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="p-date">Tanggal Bayar</label>' +
      '<input id="p-date" class="form-input" type="date" required value="2026-11-25" />' +
      "</div>" +
      '<div class="form-group full">' +
      '<label class="form-label" for="p-notes">Catatan (opsional)</label>' +
      '<input id="p-notes" class="form-input" placeholder="Misal: Pembayaran lunas via transfer BCA" value="' + utils.escapeHtml(billing.notes || "") + '" />' +
      "</div>" +
      "</div>" +
      "</div>" +
      '<div class="modal-footer">' +
      '<button class="btn btn-outline" type="button" data-close-modal>Batal</button>' +
      '<button class="btn btn-success" type="submit">Konfirmasi Lunas</button>' +
      "</div>" +
      "</form>";

    app.openModal(html);

    document.getElementById("pay-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var payload = {
        payment_method: document.getElementById("p-method").value,
        payment_date: document.getElementById("p-date").value,
        paid_amount: billing.total_amount,
        notes: document.getElementById("p-notes").value.trim(),
      };
      try {
        await api.payBilling(billing.billing_id, payload);
        app.showToast("Tagihan " + billing.unit_number + " (" + billing.resident_name + ") ditandai Lunas.", "success");
        app.closeModal();
        if (onPaid) onPaid();
      } catch (err) {
        app.showToast(err.message, "error");
      }
    });
  }

  async function openCreateBillingModal(defaultPeriod, onSaved) {
    var app = global.MyApart.app;
    var activeResidents = [];
    try {
      activeResidents = await api.getResidents({ status: "Active" });
      activeResidents = activeResidents.filter(function (r) { return Boolean(r.unit_id); });
    } catch (err) {
      app.showToast(err.message, "error");
      return;
    }

    if (!activeResidents.length) {
      app.showToast("Belum ada penghuni aktif yang menempati unit.", "error");
      return;
    }

    var optionsHtml = activeResidents
      .map(function (r) {
        return (
          '<option value="' + utils.escapeHtml(r.resident_id) + '" data-rate="' + (r.unit_monthly_rate || 0) + '" data-unit="' + utils.escapeHtml(r.unit_number) + '">' +
          utils.escapeHtml(r.full_name + " (" + r.unit_number + " — " + utils.formatRupiah(r.unit_monthly_rate) + ")") +
          "</option>"
        );
      })
      .join("");

    var first = activeResidents[0];
    var pVal = defaultPeriod || "2026-11";
    var html =
      '<div class="modal-header">' +
      '<h3 class="modal-title">Tambah Tagihan Baru (Auto-Kalkulasi)</h3>' +
      '<button class="modal-close" type="button" data-close-modal>&times;</button>' +
      "</div>" +
      '<form id="billing-create-form">' +
      '<div class="modal-body">' +
      '<div class="form-grid">' +
      '<div class="form-group full">' +
      '<label class="form-label" for="b-resident">Penghuni &amp; Unit *</label>' +
      '<select id="b-resident" class="form-select">' + optionsHtml + "</select>" +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="b-period">Periode Tagihan *</label>' +
      '<input id="b-period" class="form-input" type="month" required value="' + utils.escapeHtml(pVal) + '" />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="b-due">Jatuh Tempo *</label>' +
      '<input id="b-due" class="form-input" type="date" required value="' + utils.escapeHtml(pVal + "-10") + '" />' +
      "</div>" +
      '<div class="form-group full">' +
      '<div id="b-auto-preview" class="form-preview-box">Tarif otomatis (Sewa + IPL unit ' + utils.escapeHtml(first.unit_number) + "): <strong>" + utils.formatRupiah(first.unit_monthly_rate) + "</strong></div>" +
      "</div>" +
      '<div class="form-group full">' +
      '<label class="form-label" for="b-notes">Catatan</label>' +
      '<input id="b-notes" class="form-input" placeholder="Menunggu pembayaran" />' +
      "</div>" +
      "</div>" +
      "</div>" +
      '<div class="modal-footer">' +
      '<button class="btn btn-outline" type="button" data-close-modal>Batal</button>' +
      '<button class="btn btn-primary" type="submit">Terbitkan Tagihan</button>' +
      "</div>" +
      "</form>";

    app.openModal(html);

    var resSelect = document.getElementById("b-resident");
    var periodEl = document.getElementById("b-period");
    var dueEl = document.getElementById("b-due");
    var previewEl = document.getElementById("b-auto-preview");

    resSelect.addEventListener("change", function () {
      var opt = resSelect.options[resSelect.selectedIndex];
      var rate = opt.getAttribute("data-rate");
      var unitNo = opt.getAttribute("data-unit");
      previewEl.innerHTML =
        "Tarif otomatis (Sewa + IPL unit " + utils.escapeHtml(unitNo) + "): <strong>" + utils.formatRupiah(rate) + "</strong>";
    });

    periodEl.addEventListener("change", function () {
      if (periodEl.value) dueEl.value = periodEl.value + "-10";
    });

    document.getElementById("billing-create-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var payload = {
        resident_id: resSelect.value,
        period: periodEl.value,
        due_date: dueEl.value,
        notes: document.getElementById("b-notes").value.trim(),
      };
      try {
        await api.createBilling(payload);
        app.showToast("Tagihan baru berhasil diterbitkan.", "success");
        app.closeModal();
        if (onSaved) onSaved();
      } catch (err) {
        app.showToast(err.message, "error");
      }
    });
  }

  function openEditBillingModal(billing, onSaved) {
    var app = global.MyApart.app;
    var html =
      '<div class="modal-header">' +
      '<h3 class="modal-title">Edit Tagihan &mdash; ' + utils.escapeHtml(billing.unit_number + " (" + billing.resident_name + ")") + "</h3>" +
      '<button class="modal-close" type="button" data-close-modal>&times;</button>' +
      "</div>" +
      '<form id="billing-edit-form">' +
      '<div class="modal-body">' +
      '<div class="form-grid">' +
      '<div class="form-group">' +
      '<label class="form-label" for="be-rent">Tarif Sewa (Rp)</label>' +
      '<input id="be-rent" class="form-input" type="number" min="0" required value="' + billing.monthly_rent + '" />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="be-ipl">Biaya IPL (Rp)</label>' +
      '<input id="be-ipl" class="form-input" type="number" min="0" required value="' + billing.ipl_fee + '" />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="be-due">Jatuh Tempo</label>' +
      '<input id="be-due" class="form-input" type="date" required value="' + utils.escapeHtml(billing.due_date) + '" />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="be-status">Status</label>' +
      '<select id="be-status" class="form-select">' +
      '<option value="Unpaid"' + (billing.status === "Unpaid" ? " selected" : "") + ">Belum Lunas</option>" +
      '<option value="Paid"' + (billing.status === "Paid" ? " selected" : "") + ">Lunas</option>" +
      "</select>" +
      "</div>" +
      '<div class="form-group full">' +
      '<label class="form-label" for="be-notes">Catatan</label>' +
      '<input id="be-notes" class="form-input" value="' + utils.escapeHtml(billing.notes || "") + '" />' +
      "</div>" +
      "</div>" +
      "</div>" +
      '<div class="modal-footer">' +
      '<button class="btn btn-outline" type="button" data-close-modal>Batal</button>' +
      '<button class="btn btn-primary" type="submit">Simpan Perubahan</button>' +
      "</div>" +
      "</form>";

    app.openModal(html);

    document.getElementById("billing-edit-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var payload = {
        monthly_rent: parseInt(document.getElementById("be-rent").value, 10),
        ipl_fee: parseInt(document.getElementById("be-ipl").value, 10),
        due_date: document.getElementById("be-due").value,
        status: document.getElementById("be-status").value,
        notes: document.getElementById("be-notes").value.trim(),
      };
      try {
        await api.updateBilling(billing.billing_id, payload);
        app.showToast("Tagihan berhasil diperbarui.", "success");
        app.closeModal();
        if (onSaved) onSaved();
      } catch (err) {
        app.showToast(err.message, "error");
      }
    });
  }

  async function render(container) {
    container.innerHTML = '<div class="loading-box">Memuat data tagihan &amp; pembayaran...</div>';

    try {
      state.billings = await api.getBillings({
        period: state.allPeriods ? "" : state.period,
        status: state.statusFilter,
        search: state.search,
      });
    } catch (err) {
      container.innerHTML = '<div class="card empty-box">' + utils.escapeHtml(err.message) + "</div>";
      return;
    }

    var rowsHtml = "";
    if (!state.billings.length) {
      rowsHtml = '<tr><td colspan="8" class="empty-box">Tidak ada tagihan yang sesuai filter.</td></tr>';
    } else {
      rowsHtml = state.billings
        .map(function (b) {
          var statusBadge =
            b.status === "Paid"
              ? '<span class="badge badge-green">Lunas</span>'
              : '<span class="badge badge-red">Belum Lunas</span>';

          var overdueHtml = b.is_overdue
            ? '<div class="overdue-pill">Terlambat ' + b.days_overdue + " hari</div>"
            : "";

          var paymentInfo =
            b.status === "Paid"
              ? utils.formatDateId(b.payment_date) + " (" + utils.escapeHtml(b.payment_method || "-") + ")"
              : utils.escapeHtml(b.notes || "Menunggu pembayaran");

          var payBtn =
            b.status !== "Paid"
              ? '<button class="btn btn-success btn-sm" data-pay-billing="' + utils.escapeHtml(b.billing_id) + '" type="button">Tandai Lunas</button>'
              : "";

          return (
            "<tr>" +
            '<td class="cell-main">' + utils.escapeHtml(utils.formatPeriodShort(b.period)) + "</td>" +
            "<td>" + utils.escapeHtml(b.resident_name) + "</td>" +
            '<td><span class="badge badge-blue">' + utils.escapeHtml(b.unit_number) + "</span></td>" +
            '<td><div class="cell-main">' + utils.formatRupiah(b.total_amount) + '</div><div class="cell-sub">Sewa ' + utils.formatRupiah(b.monthly_rent) + " + IPL " + utils.formatRupiah(b.ipl_fee) + "</div></td>" +
            "<td><div>" + utils.formatDateId(b.due_date) + "</div>" + overdueHtml + "</td>" +
            "<td>" + statusBadge + "</td>" +
            '<td class="cell-sub">' + paymentInfo + "</td>" +
            '<td><div class="action-group">' +
            payBtn +
            '<button class="btn btn-outline btn-sm" data-edit-billing="' + utils.escapeHtml(b.billing_id) + '" type="button">Edit</button>' +
            '<button class="btn btn-danger btn-sm" data-delete-billing="' + utils.escapeHtml(b.billing_id) + '" type="button">Hapus</button>' +
            "</div></td>" +
            "</tr>"
          );
        })
        .join("");
    }

    container.innerHTML =
      '<div class="toolbar">' +
      '<div class="toolbar-group">' +
      '<input id="bill-period-input" class="input-control" type="month" value="' + utils.escapeHtml(state.period) + '"' + (state.allPeriods ? " disabled" : "") + " />" +
      '<button id="bill-all-periods" class="btn ' + (state.allPeriods ? "btn-primary" : "btn-outline") + '" type="button">Semua Periode</button>' +
      '<div class="segmented-control">' +
      '<button class="seg-btn ' + (state.statusFilter === "" ? "active" : "") + '" data-bill-status="" type="button">Semua</button>' +
      '<button class="seg-btn ' + (state.statusFilter === "Paid" ? "active" : "") + '" data-bill-status="Paid" type="button">Lunas</button>' +
      '<button class="seg-btn ' + (state.statusFilter === "Unpaid" ? "active" : "") + '" data-bill-status="Unpaid" type="button">Belum Lunas</button>' +
      "</div>" +
      '<input id="bill-search-input" class="input-control" type="search" placeholder="Cari penghuni / unit..." value="' + utils.escapeHtml(state.search) + '" />' +
      "</div>" +
      '<div class="toolbar-group">' +
      '<button id="btn-generate-billings" class="btn btn-outline" type="button">Generate Tagihan Bulan Ini</button>' +
      '<button id="btn-add-billing" class="btn btn-primary" type="button">+ Tambah Tagihan</button>' +
      "</div>" +
      "</div>" +
      '<section class="card">' +
      '<div class="table-wrap">' +
      '<table class="data-table">' +
      "<thead><tr><th>PERIODE</th><th>PENGHUNI</th><th>UNIT</th><th>NOMINAL</th><th>JATUH TEMPO</th><th>STATUS</th><th>PEMBAYARAN / CATATAN</th><th>AKSI</th></tr></thead>" +
      "<tbody>" + rowsHtml + "</tbody>" +
      "</table>" +
      "</div>" +
      "</section>";

    document.getElementById("bill-period-input").addEventListener("change", function (e) {
      if (e.target.value) {
        state.period = e.target.value;
        state.allPeriods = false;
        render(container);
      }
    });

    document.getElementById("bill-all-periods").addEventListener("click", function () {
      state.allPeriods = !state.allPeriods;
      render(container);
    });

    container.querySelectorAll("[data-bill-status]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.statusFilter = btn.getAttribute("data-bill-status");
        render(container);
      });
    });

    var searchInput = document.getElementById("bill-search-input");
    searchInput.addEventListener(
      "input",
      utils.debounce(function () {
        state.search = searchInput.value;
        render(container);
      }, 280)
    );

    document.getElementById("btn-generate-billings").addEventListener("click", async function () {
      try {
        var res = await api.generateBillings({ period: state.period });
        global.MyApart.app.showToast(res.message, "success");
        state.allPeriods = false;
        render(container);
      } catch (err) {
        global.MyApart.app.showToast(err.message, "error");
      }
    });

    document.getElementById("btn-add-billing").addEventListener("click", function () {
      openCreateBillingModal(state.period, function () { render(container); });
    });

    container.querySelectorAll("[data-pay-billing]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var bid = btn.getAttribute("data-pay-billing");
        var target = state.billings.find(function (x) { return x.billing_id === bid; });
        if (target) openPayModal(target, function () { render(container); });
      });
    });

    container.querySelectorAll("[data-edit-billing]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var bid = btn.getAttribute("data-edit-billing");
        var target = state.billings.find(function (x) { return x.billing_id === bid; });
        if (target) openEditBillingModal(target, function () { render(container); });
      });
    });

    container.querySelectorAll("[data-delete-billing]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var bid = btn.getAttribute("data-delete-billing");
        var target = state.billings.find(function (x) { return x.billing_id === bid; });
        if (!target) return;
        global.MyApart.app.openConfirm(
          "Hapus Tagihan",
          "Hapus tagihan unit " + target.unit_number + " periode " + utils.formatPeriodShort(target.period) + "?",
          async function () {
            await api.deleteBilling(bid);
            global.MyApart.app.showToast("Tagihan berhasil dihapus.", "success");
            render(container);
          }
        );
      });
    });
  }

  global.MyApart = global.MyApart || {};
  global.MyApart.views = global.MyApart.views || {};
  global.MyApart.views.billings = {
    render: render,
    openPayModal: openPayModal,
  };
})(window);
