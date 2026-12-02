(function (global) {
  var api = global.MyApart.api;
  var utils = global.MyApart.utils;

  var state = {
    selectedResidentId: "res-002",
  };

  async function render(container) {
    container.innerHTML = '<div class="loading-box">Memuat Portal Penghuni...</div>';

    var activeResidents = [];
    try {
      activeResidents = await api.getResidents({ status: "Active" });
    } catch (err) {
      container.innerHTML = '<div class="card empty-box">' + utils.escapeHtml(err.message) + "</div>";
      return;
    }

    if (!activeResidents.length) {
      container.innerHTML = '<div class="card empty-box">Belum ada penghuni aktif terdaftar.</div>';
      return;
    }

    var currentRes =
      activeResidents.find(function (r) { return r.resident_id === state.selectedResidentId; }) ||
      activeResidents[0];
    state.selectedResidentId = currentRes.resident_id;

    var residentUnit = null;
    var myBillings = [];
    try {
      var results = await Promise.all([
        currentRes.unit_id ? api.getUnits({}) : Promise.resolve([]),
        api.getBillings({ resident_id: currentRes.resident_id }),
      ]);
      var units = results[0];
      myBillings = results[1];
      if (currentRes.unit_id) {
        residentUnit = units.find(function (u) { return u.unit_id === currentRes.unit_id; }) || null;
      }
    } catch (err) {
      container.innerHTML = '<div class="card empty-box">' + utils.escapeHtml(err.message) + "</div>";
      return;
    }

    var selectorOptions = activeResidents
      .map(function (r) {
        var sel = r.resident_id === currentRes.resident_id ? " selected" : "";
        var unitTag = r.unit_number ? " (" + r.unit_number + ")" : "";
        return '<option value="' + utils.escapeHtml(r.resident_id) + '"' + sel + ">" + utils.escapeHtml(r.full_name + unitTag) + "</option>";
      })
      .join("");

    var unpaidTotal = myBillings
      .filter(function (b) { return b.status !== "Paid"; })
      .reduce(function (sum, b) { return sum + b.total_amount; }, 0);

    var paidTotal = myBillings
      .filter(function (b) { return b.status === "Paid"; })
      .reduce(function (sum, b) { return sum + b.total_amount; }, 0);

    var unitInfoHtml = '<div class="empty-box">Anda belum terhubung ke unit apartemen.</div>';
    if (residentUnit) {
      var tags = (residentUnit.facilities || [])
        .map(function (f) { return '<span class="facility-tag">' + utils.escapeHtml(f) + "</span>"; })
        .join("");
      unitInfoHtml =
        '<div class="kpi-grid-4">' +
        '<div><div class="kpi-label">Nomor Unit</div><div class="cell-main" style="font-size:18px;margin-top:4px;">' + utils.escapeHtml(residentUnit.unit_number) + "</div></div>" +
        '<div><div class="kpi-label">Tower &amp; Lantai</div><div class="cell-main" style="margin-top:4px;">' + utils.escapeHtml(residentUnit.tower) + " &bull; Lt. " + residentUnit.floor + " (" + utils.escapeHtml(residentUnit.unit_type) + ")</div></div>" +
        '<div><div class="kpi-label">Sewa + IPL / Bulan</div><div class="cell-main" style="margin-top:4px;">' + utils.formatRupiah(residentUnit.total_monthly_rate) + '</div><div class="cell-sub">Sewa ' + utils.formatRupiah(residentUnit.monthly_rent) + " + IPL " + utils.formatRupiah(residentUnit.ipl_fee) + "</div></div>" +
        '<div><div class="kpi-label">Fasilitas</div><div class="tag-list" style="margin-top:6px;">' + tags + "</div></div>" +
        "</div>";
    }

    var billRows = "";
    if (!myBillings.length) {
      billRows = '<tr><td colspan="7" class="empty-box">Belum ada riwayat tagihan untuk penghuni ini.</td></tr>';
    } else {
      billRows = myBillings
        .map(function (b) {
          var badge =
            b.status === "Paid"
              ? '<span class="badge badge-green">Lunas</span>'
              : '<span class="badge badge-red">Belum Lunas</span>';
          var overdue = b.is_overdue
            ? '<div class="overdue-pill">Lewat ' + b.days_overdue + " hari</div>"
            : "";
          var action =
            b.status !== "Paid"
              ? '<button class="btn btn-success btn-sm" data-portal-pay="' + utils.escapeHtml(b.billing_id) + '" type="button">Bayar &amp; Konfirmasi</button>'
              : '<span class="cell-sub">Dibayar ' + utils.formatDateId(b.payment_date) + " (" + utils.escapeHtml(b.payment_method || "-") + ")</span>";

          return (
            "<tr>" +
            '<td class="cell-main">' + utils.escapeHtml(utils.formatPeriodShort(b.period)) + "</td>" +
            '<td><span class="badge badge-blue">' + utils.escapeHtml(b.unit_number) + "</span></td>" +
            '<td><div class="cell-main">' + utils.formatRupiah(b.total_amount) + '</div><div class="cell-sub">Sewa ' + utils.formatRupiah(b.monthly_rent) + " + IPL " + utils.formatRupiah(b.ipl_fee) + "</div></td>" +
            "<td><div>" + utils.formatDateId(b.due_date) + "</div>" + overdue + "</td>" +
            "<td>" + badge + "</td>" +
            '<td class="cell-sub">' + utils.escapeHtml(b.notes || "-") + "</td>" +
            "<td>" + action + "</td>" +
            "</tr>"
          );
        })
        .join("");
    }

    container.innerHTML =
      '<div class="toolbar">' +
      '<div class="toolbar-group">' +
      '<span class="toolbar-label">Login Simulasi Penghuni (Actor: Resident):</span>' +
      '<select id="portal-resident-select" class="select-control">' + selectorOptions + "</select>" +
      "</div>" +
      "</div>" +
      '<section class="kpi-grid-3">' +
      '<div class="kpi-card border-blue">' +
      '<div class="kpi-label">Profil Penghuni</div>' +
      '<div class="kpi-value" style="font-size:18px;">' + utils.escapeHtml(currentRes.full_name) + "</div>" +
      '<div class="kpi-meta">' + utils.escapeHtml(currentRes.email) + " &bull; " + utils.escapeHtml(currentRes.phone) + "</div>" +
      "</div>" +
      '<div class="kpi-card border-red">' +
      '<div class="kpi-label">Tagihan Belum Dibayar</div>' +
      '<div class="kpi-value">' + utils.formatRupiah(unpaidTotal) + "</div>" +
      '<div class="kpi-meta">' + myBillings.filter(function (b) { return b.status !== "Paid"; }).length + " invoice menunggu pembayaran</div>" +
      "</div>" +
      '<div class="kpi-card border-green">' +
      '<div class="kpi-label">Total Sudah Dibayar</div>' +
      '<div class="kpi-value">' + utils.formatRupiah(paidTotal) + "</div>" +
      '<div class="kpi-meta">' + myBillings.filter(function (b) { return b.status === "Paid"; }).length + " invoice berstatus Lunas</div>" +
      "</div>" +
      "</section>" +
      '<section class="card">' +
      '<div class="card-header">' +
      '<div><div class="card-title">UC1: Informasi Unit Hunian Saya</div><div class="card-subtitle">Detail tarif sewa, biaya IPL, dan fasilitas unit</div></div>' +
      "</div>" +
      unitInfoHtml +
      "</section>" +
      '<section class="card">' +
      '<div class="card-header">' +
      '<div><div class="card-title">UC1 &amp; UC2: Tagihan &amp; Konfirmasi Pembayaran Saya</div><div class="card-subtitle">Cek tagihan sewa/IPL bulanan dan lakukan konfirmasi pembayaran</div></div>' +
      "</div>" +
      '<div class="table-wrap">' +
      '<table class="data-table">' +
      "<thead><tr><th>PERIODE</th><th>UNIT</th><th>TOTAL TAGIHAN</th><th>JATUH TEMPO</th><th>STATUS</th><th>CATATAN</th><th>AKSI</th></tr></thead>" +
      "<tbody>" + billRows + "</tbody>" +
      "</table>" +
      "</div>" +
      "</section>";

    document.getElementById("portal-resident-select").addEventListener("change", function (e) {
      state.selectedResidentId = e.target.value;
      render(container);
    });

    container.querySelectorAll("[data-portal-pay]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var bid = btn.getAttribute("data-portal-pay");
        var target = myBillings.find(function (x) { return x.billing_id === bid; });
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
  global.MyApart.views.residentPortal = {
    render: render,
  };
})(window);
