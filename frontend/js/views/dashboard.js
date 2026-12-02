(function (global) {
  var api = global.MyApart.api;
  var utils = global.MyApart.utils;

  var state = {
    period: (global.MyApartConfig && global.MyApartConfig.DEFAULT_PERIOD) || "2026-11",
  };

  function buildTrendSvg(trend) {
    var maxVal = 1;
    trend.forEach(function (item) {
      if (item.collected > maxVal) maxVal = item.collected;
      if (item.unpaid > maxVal) maxVal = item.unpaid;
    });

    var width = 520;
    var height = 195;
    var padBottom = 28;
    var chartH = height - padBottom - 16;
    var colW = width / Math.max(trend.length, 1);

    var bars = trend
      .map(function (item, idx) {
        var cx = idx * colW + colW / 2;
        var greenH = item.collected > 0 ? Math.max(6, Math.round((item.collected / maxVal) * chartH)) : 3;
        var redH = item.unpaid > 0 ? Math.max(6, Math.round((item.unpaid / maxVal) * chartH)) : 3;
        var baseY = height - padBottom;
        var gY = baseY - greenH;
        var rY = baseY - redH;
        var titleG = utils.escapeHtml(item.label + " Terkumpul: " + utils.formatRupiah(item.collected));
        var titleR = utils.escapeHtml(item.label + " Belum Lunas: " + utils.formatRupiah(item.unpaid));

        return (
          '<g>' +
          '<rect x="' + (cx - 17) + '" y="' + gY + '" width="14" height="' + greenH + '" rx="4" fill="#16a34a">' +
          "<title>" + titleG + "</title>" +
          "</rect>" +
          '<rect x="' + (cx + 3) + '" y="' + rY + '" width="14" height="' + redH + '" rx="4" fill="#dc2626">' +
          "<title>" + titleR + "</title>" +
          "</rect>" +
          '<text x="' + cx + '" y="' + (height - 8) + '" text-anchor="middle" font-size="11" fill="#64748b">' +
          utils.escapeHtml(item.label) +
          "</text>" +
          "</g>"
        );
      })
      .join("");

    return (
      '<svg viewBox="0 0 ' + width + " " + height + '" style="width:100%;height:auto;display:block;" role="img" aria-label="Grafik Pemasukan vs Tunggakan">' +
      '<line x1="8" y1="' + (height - padBottom) + '" x2="' + (width - 8) + '" y2="' + (height - padBottom) + '" stroke="#e2e8f0" stroke-width="1" />' +
      bars +
      "</svg>"
    );
  }

  function tileBadgeClass(mapState) {
    if (mapState === "paid") return "badge-green";
    if (mapState === "unpaid") return "badge-red";
    if (mapState === "unbilled") return "badge-blue";
    if (mapState === "maintenance") return "badge-amber";
    return "badge-slate";
  }

  async function render(container) {
    container.innerHTML = '<div class="loading-box">Memuat ringkasan dashboard...</div>';

    var summary;
    try {
      summary = await api.getSummary(state.period);
    } catch (err) {
      container.innerHTML = '<div class="card empty-box">' + utils.escapeHtml(err.message) + "</div>";
      return;
    }

    var occ = summary.occupancy;
    var avail = summary.available_summary;
    var rev = summary.period_revenue;
    var arr = summary.arrears;
    var periodShort = utils.formatPeriodShort(summary.period);

    var mapHtml = summary.unit_status_map
      .map(function (tile) {
        var bottomText = tile.resident_name
          ? utils.escapeHtml(tile.resident_name)
          : utils.formatRupiah(tile.total_monthly_rate);
        return (
          '<div class="unit-map-tile state-' + utils.escapeHtml(tile.map_state) + '" data-tile-unit="' + utils.escapeHtml(tile.unit_id) + '">' +
          '<div class="tile-top">' +
          '<span class="tile-number">' + utils.escapeHtml(tile.unit_number) + "</span>" +
          '<span class="badge ' + tileBadgeClass(tile.map_state) + '">' + utils.escapeHtml(tile.badge_label) + "</span>" +
          "</div>" +
          '<div class="tile-meta">' + utils.escapeHtml(tile.unit_type) + " &bull; Lt. " + tile.floor + "</div>" +
          '<div class="tile-person">' + bottomText + "</div>" +
          "</div>"
        );
      })
      .join("");

    var emptyRowsHtml = "";
    if (!summary.available_units.length) {
      emptyRowsHtml = '<tr><td colspan="6" class="empty-box">Semua unit saat ini terisi atau dalam perbaikan.</td></tr>';
    } else {
      emptyRowsHtml = summary.available_units
        .map(function (u) {
          var tags = (u.facilities || [])
            .map(function (f) {
              return '<span class="facility-tag">' + utils.escapeHtml(f) + "</span>";
            })
            .join("");
          return (
            "<tr>" +
            '<td class="cell-main">' + utils.escapeHtml(u.unit_number) + "</td>" +
            '<td><span class="badge badge-blue">' + utils.escapeHtml(u.unit_type) + "</span></td>" +
            "<td>" + utils.escapeHtml(u.tower) + " &bull; Lantai " + u.floor + "</td>" +
            '<td class="cell-main">' + utils.formatRupiah(u.total_monthly_rate) + "</td>" +
            '<td><div class="tag-list">' + tags + "</div></td>" +
            '<td><button class="btn btn-primary btn-sm" data-assign-unit="' + utils.escapeHtml(u.unit_id) + '" type="button">+ Isi Penghuni</button></td>' +
            "</tr>"
          );
        })
        .join("");
    }

    container.innerHTML =
      '<div class="toolbar">' +
      '<div class="toolbar-group">' +
      '<span class="toolbar-label">Periode Laporan:</span>' +
      '<input id="dash-period-input" class="input-control" type="month" value="' + utils.escapeHtml(state.period) + '" />' +
      "</div>" +
      '<div class="toolbar-group">' +
      '<button id="dash-goto-billings" class="btn btn-outline" type="button">Kelola Tagihan</button>' +
      '<button id="dash-goto-arrears" class="btn btn-primary" type="button">Lihat Rekap Tunggakan</button>' +
      "</div>" +
      "</div>" +
      '<section class="kpi-grid-4">' +
      '<div class="kpi-card border-blue">' +
      '<div class="kpi-label">Okupansi Unit</div>' +
      '<div class="kpi-value">' + occ.occupied + " / " + occ.total + '<span class="kpi-sub-pct">(' + occ.percentage + "%)</span></div>" +
      '<div class="progress-track"><div class="progress-fill" style="width:' + occ.percentage + '%"></div></div>' +
      '<div class="kpi-meta">' + occ.active_residents + " penghuni aktif terdaftar</div>" +
      "</div>" +
      '<div class="kpi-card border-amber">' +
      '<div class="kpi-label">Unit Kosong</div>' +
      '<div class="kpi-value">' + avail.count + " Unit</div>" +
      '<div class="kpi-meta">Potensi penuh: ' + utils.formatRupiah(avail.full_potential_revenue) + "/bln</div>" +
      "</div>" +
      '<div class="kpi-card border-green">' +
      '<div class="kpi-label">Pemasukan (' + utils.escapeHtml(periodShort) + ")</div>" +
      '<div class="kpi-value">' + utils.formatRupiah(rev.collected) + "</div>" +
      '<div class="kpi-meta">' + rev.paid_count + " tagihan lunas dari target " + utils.formatRupiah(rev.target) + "</div>" +
      "</div>" +
      '<div class="kpi-card border-red">' +
      '<div class="kpi-label">Total Tunggakan (Semua Periode)</div>' +
      '<div class="kpi-value">' + utils.formatRupiah(arr.total_amount) + "</div>" +
      '<div class="kpi-meta">Periode ini: ' + arr.unpaid_count_period + " belum lunas (" + arr.overdue_count_all + " lewat jatuh tempo)</div>" +
      "</div>" +
      "</section>" +
      '<section class="dashboard-split">' +
      '<div class="card">' +
      '<div class="card-header">' +
      '<div><div class="card-title">Tren Pemasukan vs Tunggakan</div><div class="card-subtitle">6 bulan terakhir hingga ' + utils.escapeHtml(periodShort) + "</div></div>" +
      "</div>" +
      buildTrendSvg(summary.monthly_trend) +
      '<div class="chart-legend">' +
      '<span class="legend-item"><span class="legend-dot dot-green"></span>Terkumpul</span>' +
      '<span class="legend-item"><span class="legend-dot dot-red"></span>Belum Lunas</span>' +
      "</div>" +
      "</div>" +
      '<div class="card">' +
      '<div class="card-header">' +
      '<div><div class="card-title">Peta Status Unit (' + utils.escapeHtml(periodShort) + ')</div><div class="card-subtitle">Gabungan data Units, Residents, dan Billings</div></div>' +
      "</div>" +
      '<div class="unit-map-grid">' + mapHtml + "</div>" +
      '<div class="chart-legend">' +
      '<span class="legend-item"><span class="legend-dot dot-green"></span>Terisi &amp; Lunas</span>' +
      '<span class="legend-item"><span class="legend-dot dot-red"></span>Terisi &amp; Tunggak</span>' +
      '<span class="legend-item"><span class="legend-dot dot-blue"></span>Belum Ditagih</span>' +
      '<span class="legend-item"><span class="legend-dot dot-slate"></span>Kosong</span>' +
      "</div>" +
      "</div>" +
      "</section>" +
      '<section class="card">' +
      '<div class="card-header">' +
      '<div><div class="card-title">Daftar Unit Kosong Tersedia</div><div class="card-subtitle">Unit siap huni beserta tarif bulanan (Sewa + IPL) dan fasilitas</div></div>' +
      "</div>" +
      '<div class="table-wrap">' +
      '<table class="data-table">' +
      "<thead><tr><th>NO. UNIT</th><th>TIPE</th><th>TOWER &amp; LANTAI</th><th>TARIF / BULAN</th><th>FASILITAS</th><th>AKSI</th></tr></thead>" +
      "<tbody>" + emptyRowsHtml + "</tbody>" +
      "</table>" +
      "</div>" +
      "</section>";

    var periodInput = document.getElementById("dash-period-input");
    if (periodInput) {
      periodInput.addEventListener("change", function () {
        if (periodInput.value) {
          state.period = periodInput.value;
          render(container);
        }
      });
    }

    var btnBillings = document.getElementById("dash-goto-billings");
    if (btnBillings) {
      btnBillings.addEventListener("click", function () {
        global.MyApart.app.navigate("billings");
      });
    }

    var btnArrears = document.getElementById("dash-goto-arrears");
    if (btnArrears) {
      btnArrears.addEventListener("click", function () {
        global.MyApart.app.navigate("arrears");
      });
    }

    container.querySelectorAll("[data-assign-unit]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var unitId = btn.getAttribute("data-assign-unit");
        global.MyApart.views.residents.openResidentModal(null, unitId, function () {
          render(container);
        });
      });
    });

    container.querySelectorAll("[data-tile-unit]").forEach(function (tileEl) {
      tileEl.addEventListener("click", function () {
        global.MyApart.app.navigate("units");
      });
    });
  }

  global.MyApart = global.MyApart || {};
  global.MyApart.views = global.MyApart.views || {};
  global.MyApart.views.dashboard = {
    render: render,
  };
})(window);
