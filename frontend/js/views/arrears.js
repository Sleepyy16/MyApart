(function (global) {
  var api = global.MyApart.api;
  var utils = global.MyApart.utils;

  var state = {
    statusFilter: "Unpaid",
    period: "",
    data: null,
  };

  async function render(container) {
    container.innerHTML = '<div class="loading-box">Memuat rekapitulasi tunggakan...</div>';

    try {
      state.data = await api.getArrears({
        status: state.statusFilter,
        period: state.period,
      });
    } catch (err) {
      container.innerHTML = '<div class="card empty-box">' + utils.escapeHtml(err.message) + "</div>";
      return;
    }

    var d = state.data;

    var summaryRows = "";
    if (!d.resident_summary.length) {
      summaryRows = '<tr><td colspan="6" class="empty-box">Tidak ada penghuni menunggak pada filter ini.</td></tr>';
    } else {
      summaryRows = d.resident_summary
        .map(function (r) {
          return (
            "<tr>" +
            '<td class="cell-main">' + utils.escapeHtml(r.resident_name) + "</td>" +
            '<td><span class="badge badge-blue">' + utils.escapeHtml(r.unit_number) + "</span></td>" +
            "<td>" + utils.escapeHtml(r.resident_phone) + "</td>" +
            '<td><span class="badge badge-amber">' + r.unpaid_count + " bulan</span></td>" +
            "<td>" + utils.escapeHtml(utils.formatPeriodShort(r.oldest_period)) + "</td>" +
            '<td class="text-red">' + utils.formatRupiah(r.total_unpaid) + "</td>" +
            "</tr>"
          );
        })
        .join("");
    }

    var detailRows = "";
    if (!d.filtered_billings.length) {
      detailRows = '<tr><td colspan="7" class="empty-box">Tidak ada rincian tagihan untuk filter ini.</td></tr>';
    } else {
      detailRows = d.filtered_billings
        .map(function (b) {
          var overdueBadge = b.is_overdue
            ? '<div class="overdue-pill">Lewat ' + b.days_overdue + " hari</div>"
            : "";
          var statusBadge =
            b.status === "Paid"
              ? '<span class="badge badge-green">Lunas</span>'
              : '<span class="badge badge-red">Belum Lunas</span>';
          var actionCell =
            b.status !== "Paid"
              ? '<button class="btn btn-success btn-sm" data-arrear-pay="' + utils.escapeHtml(b.billing_id) + '" type="button">Tandai Lunas</button>'
              : '<span class="cell-sub">' + utils.formatDateId(b.payment_date) + " (" + utils.escapeHtml(b.payment_method || "-") + ")</span>";

          return (
            "<tr>" +
            '<td class="cell-main">' + utils.escapeHtml(utils.formatPeriodShort(b.period)) + "</td>" +
            "<td>" + utils.escapeHtml(b.resident_name) + "</td>" +
            '<td><span class="badge badge-blue">' + utils.escapeHtml(b.unit_number) + "</span></td>" +
            '<td class="cell-main">' + utils.formatRupiah(b.total_amount) + "</td>" +
            "<td><div>" + utils.formatDateId(b.due_date) + "</div>" + overdueBadge + "</td>" +
            "<td>" + statusBadge + "</td>" +
            "<td>" + actionCell + "</td>" +
            "</tr>"
          );
        })
        .join("");
    }

    container.innerHTML =
      '<div class="toolbar">' +
      '<div class="toolbar-group">' +
      '<div class="segmented-control">' +
      '<button class="seg-btn ' + (state.statusFilter === "Unpaid" ? "active" : "") + '" data-arr-status="Unpaid" type="button">Belum Lunas</button>' +
      '<button class="seg-btn ' + (state.statusFilter === "Paid" ? "active" : "") + '" data-arr-status="Paid" type="button">Lunas</button>' +
      '<button class="seg-btn ' + (state.statusFilter === "" ? "active" : "") + '" data-arr-status="" type="button">Semua</button>' +
      "</div>" +
      '<input id="arr-period-input" class="input-control" type="month" value="' + utils.escapeHtml(state.period) + '" />' +
      '<button id="arr-all-periods" class="btn ' + (state.period === "" ? "btn-primary" : "btn-outline") + '" type="button">Semua Periode</button>' +
      "</div>" +
      "</div>" +
      '<section class="kpi-grid-3">' +
      '<div class="kpi-card border-red">' +
      '<div class="kpi-label">Total Tunggakan</div>' +
      '<div class="kpi-value">' + utils.formatRupiah(d.total_arrears_amount) + "</div>" +
      '<div class="kpi-meta">' + (state.period ? "Periode " + utils.formatPeriodShort(state.period) : "Akumulasi semua periode") + "</div>" +
      "</div>" +
      '<div class="kpi-card border-amber">' +
      '<div class="kpi-label">Penghuni Menunggak</div>' +
      '<div class="kpi-value">' + d.delinquent_residents_count + " Penghuni</div>" +
      '<div class="kpi-meta">Diurutkan dari nominal terbesar</div>' +
      "</div>" +
      '<div class="kpi-card border-blue">' +
      '<div class="kpi-label">Jumlah Tagihan Ditampilkan</div>' +
      '<div class="kpi-value">' + d.displayed_billings_count + " Tagihan</div>" +
      '<div class="kpi-meta">Filter status: ' + (state.statusFilter === "Unpaid" ? "Belum Lunas" : state.statusFilter === "Paid" ? "Lunas" : "Semua") + "</div>" +
      "</div>" +
      "</section>" +
      '<section class="card">' +
      '<div class="card-header">' +
      '<div><div class="card-title">Ringkasan Tunggakan per Penghuni</div><div class="card-subtitle">Menggabungkan data penghuni, unit, dan tagihan belum lunas</div></div>' +
      "</div>" +
      '<div class="table-wrap">' +
      '<table class="data-table">' +
      "<thead><tr><th>PENGHUNI</th><th>UNIT</th><th>NO. TELEPON</th><th>JUMLAH TUNGGAKAN</th><th>PERIODE TERLAMA</th><th>TOTAL NOMINAL</th></tr></thead>" +
      "<tbody>" + summaryRows + "</tbody>" +
      "</table>" +
      "</div>" +
      "</section>" +
      '<section class="card">' +
      '<div class="card-header">' +
      '<div><div class="card-title">Rincian Tagihan</div><div class="card-subtitle">Daftar tagihan sesuai filter status &amp; periode</div></div>' +
      "</div>" +
      '<div class="table-wrap">' +
      '<table class="data-table">' +
      "<thead><tr><th>PERIODE</th><th>PENGHUNI</th><th>UNIT</th><th>NOMINAL</th><th>JATUH TEMPO</th><th>STATUS</th><th>TINDAKAN / INFO BAYAR</th></tr></thead>" +
      "<tbody>" + detailRows + "</tbody>" +
      "</table>" +
      "</div>" +
      "</section>";

    container.querySelectorAll("[data-arr-status]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.statusFilter = btn.getAttribute("data-arr-status");
        render(container);
      });
    });

    document.getElementById("arr-period-input").addEventListener("change", function (e) {
      state.period = e.target.value || "";
      render(container);
    });

    document.getElementById("arr-all-periods").addEventListener("click", function () {
      state.period = "";
      render(container);
    });

    container.querySelectorAll("[data-arrear-pay]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var bid = btn.getAttribute("data-arrear-pay");
        var target = d.filtered_billings.find(function (x) { return x.billing_id === bid; });
        if (target) {
          global.MyApart.views.billings.openPayModal(target, function () {
            render(container);
          });
        }
      });
    });
  }

  global.MyApart = global.MyApart || {};
  global.MyApart.views = global.MyApart.views || {};
  global.MyApart.views.arrears = {
    render: render,
  };
})(window);
