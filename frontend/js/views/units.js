(function (global) {
  var api = global.MyApart.api;
  var utils = global.MyApart.utils;

  var state = {
    statusFilter: "",
    towerFilter: "",
    units: [],
  };

  function statusBadge(u) {
    if (u.status === "Occupied") {
      var occText = u.resident_name ? " (" + utils.escapeHtml(u.resident_name) + ")" : "";
      return '<span class="badge badge-green">Terisi</span> <span class="cell-sub">' + occText + "</span>";
    }
    if (u.status === "Maintenance") {
      return '<span class="badge badge-amber">Maintenance</span>';
    }
    return '<span class="badge badge-slate">Kosong</span>';
  }

  function openUnitModal(unit, onSaved) {
    var isEdit = Boolean(unit);
    var app = global.MyApart.app;
    var facilitiesStr = isEdit ? (unit.facilities || []).join(", ") : "Kasur, Lemari, WiFi";
    var initialRent = isEdit ? unit.monthly_rent : 900000;
    var initialIpl = isEdit ? unit.ipl_fee : 100000;

    var html =
      '<div class="modal-header">' +
      '<h3 class="modal-title">' + (isEdit ? "Edit Data Unit " + utils.escapeHtml(unit.unit_number) : "Tambah Unit Baru") + "</h3>" +
      '<button class="modal-close" type="button" data-close-modal>&times;</button>' +
      "</div>" +
      '<form id="unit-form">' +
      '<div class="modal-body">' +
      '<div class="form-grid">' +
      '<div class="form-group">' +
      '<label class="form-label" for="u-number">Nomor Unit *</label>' +
      '<input id="u-number" class="form-input" required placeholder="Contoh: C01" value="' + utils.escapeHtml(isEdit ? unit.unit_number : "") + '" />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="u-tower">Tower *</label>' +
      '<input id="u-tower" class="form-input" required placeholder="Tower A" value="' + utils.escapeHtml(isEdit ? unit.tower : "Tower A") + '" />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="u-type">Tipe Unit *</label>' +
      '<select id="u-type" class="form-select">' +
      '<option value="Standar"' + (isEdit && unit.unit_type === "Standar" ? " selected" : "") + ">Standar</option>" +
      '<option value="AC"' + (isEdit && unit.unit_type === "AC" ? " selected" : "") + ">AC</option>" +
      '<option value="VIP"' + (isEdit && unit.unit_type === "VIP" ? " selected" : "") + ">VIP</option>" +
      "</select>" +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="u-floor">Lantai *</label>' +
      '<input id="u-floor" class="form-input" type="number" min="1" required value="' + (isEdit ? unit.floor : 1) + '" />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="u-rent">Tarif Sewa Bulanan (Rp) *</label>' +
      '<input id="u-rent" class="form-input" type="number" min="0" required value="' + initialRent + '" />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="u-ipl">Biaya IPL Bulanan (Rp) *</label>' +
      '<input id="u-ipl" class="form-input" type="number" min="0" required value="' + initialIpl + '" />' +
      "</div>" +
      '<div class="form-group full">' +
      '<div id="u-total-preview" class="form-preview-box">Total Tarif Bulanan (Sewa + IPL): <strong>' + utils.formatRupiah(initialRent + initialIpl) + "</strong></div>" +
      "</div>" +
      '<div class="form-group full">' +
      '<label class="form-label" for="u-status">Status Unit</label>' +
      '<select id="u-status" class="form-select">' +
      '<option value="Available"' + (isEdit && unit.status === "Available" ? " selected" : "") + ">Available (Kosong)</option>" +
      '<option value="Occupied"' + (isEdit && unit.status === "Occupied" ? " selected" : "") + ">Occupied (Terisi)</option>" +
      '<option value="Maintenance"' + (isEdit && unit.status === "Maintenance" ? " selected" : "") + ">Maintenance (Perbaikan)</option>" +
      "</select>" +
      "</div>" +
      '<div class="form-group full">' +
      '<label class="form-label" for="u-facilities">Fasilitas (pisahkan dengan koma)</label>' +
      '<input id="u-facilities" class="form-input" value="' + utils.escapeHtml(facilitiesStr) + '" />' +
      "</div>" +
      "</div>" +
      "</div>" +
      '<div class="modal-footer">' +
      '<button class="btn btn-outline" type="button" data-close-modal>Batal</button>' +
      '<button class="btn btn-primary" type="submit">Simpan Unit</button>' +
      "</div>" +
      "</form>";

    app.openModal(html);

    var rentInput = document.getElementById("u-rent");
    var iplInput = document.getElementById("u-ipl");
    var previewEl = document.getElementById("u-total-preview");
    function updatePreview() {
      var total = (parseInt(rentInput.value || "0", 10) || 0) + (parseInt(iplInput.value || "0", 10) || 0);
      previewEl.innerHTML = "Total Tarif Bulanan (Sewa + IPL): <strong>" + utils.formatRupiah(total) + "</strong>";
    }
    rentInput.addEventListener("input", updatePreview);
    iplInput.addEventListener("input", updatePreview);

    document.getElementById("unit-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var payload = {
        unit_number: document.getElementById("u-number").value.trim(),
        tower: document.getElementById("u-tower").value.trim(),
        floor: parseInt(document.getElementById("u-floor").value, 10),
        unit_type: document.getElementById("u-type").value,
        monthly_rent: parseInt(rentInput.value, 10),
        ipl_fee: parseInt(iplInput.value, 10),
        status: document.getElementById("u-status").value,
        facilities: document
          .getElementById("u-facilities")
          .value.split(",")
          .map(function (s) { return s.trim(); })
          .filter(Boolean),
      };

      try {
        if (isEdit) {
          await api.updateUnit(unit.unit_id, payload);
          app.showToast("Unit " + payload.unit_number + " berhasil diperbarui.", "success");
        } else {
          await api.createUnit(payload);
          app.showToast("Unit " + payload.unit_number + " berhasil ditambahkan.", "success");
        }
        app.closeModal();
        if (onSaved) onSaved();
      } catch (err) {
        app.showToast(err.message, "error");
      }
    });
  }

  async function render(container) {
    container.innerHTML = '<div class="loading-box">Memuat data unit apartemen...</div>';

    try {
      state.units = await api.getUnits({
        status: state.statusFilter,
        tower: state.towerFilter,
      });
    } catch (err) {
      container.innerHTML = '<div class="card empty-box">' + utils.escapeHtml(err.message) + "</div>";
      return;
    }

    var rowsHtml = "";
    if (!state.units.length) {
      rowsHtml = '<tr><td colspan="7" class="empty-box">Tidak ada unit yang sesuai filter.</td></tr>';
    } else {
      rowsHtml = state.units
        .map(function (u) {
          var tags = (u.facilities || [])
            .map(function (f) {
              return '<span class="facility-tag">' + utils.escapeHtml(f) + "</span>";
            })
            .join("");
          return (
            "<tr>" +
            '<td class="cell-main">' + utils.escapeHtml(u.unit_number) + "</td>" +
            '<td><span class="badge badge-blue">' + utils.escapeHtml(u.unit_type) + '</span><div class="cell-sub">' + utils.escapeHtml(u.tower) + "</div></td>" +
            "<td>Lantai " + u.floor + "</td>" +
            '<td><div class="cell-main">' + utils.formatRupiah(u.total_monthly_rate) + '</div><div class="cell-sub">Sewa ' + utils.formatRupiah(u.monthly_rent) + " + IPL " + utils.formatRupiah(u.ipl_fee) + "</div></td>" +
            '<td><div class="tag-list">' + tags + "</div></td>" +
            "<td>" + statusBadge(u) + "</td>" +
            '<td><div class="action-group">' +
            '<button class="btn btn-outline btn-sm" data-edit-unit="' + utils.escapeHtml(u.unit_id) + '" type="button">Edit</button>' +
            '<button class="btn btn-danger btn-sm" data-delete-unit="' + utils.escapeHtml(u.unit_id) + '" type="button">Hapus</button>' +
            "</div></td>" +
            "</tr>"
          );
        })
        .join("");
    }

    container.innerHTML =
      '<div class="toolbar">' +
      '<div class="toolbar-group">' +
      '<div class="segmented-control">' +
      '<button class="seg-btn ' + (state.statusFilter === "" ? "active" : "") + '" data-unit-status="" type="button">Semua</button>' +
      '<button class="seg-btn ' + (state.statusFilter === "Occupied" ? "active" : "") + '" data-unit-status="Occupied" type="button">Terisi</button>' +
      '<button class="seg-btn ' + (state.statusFilter === "Available" ? "active" : "") + '" data-unit-status="Available" type="button">Kosong</button>' +
      '<button class="seg-btn ' + (state.statusFilter === "Maintenance" ? "active" : "") + '" data-unit-status="Maintenance" type="button">Maintenance</button>' +
      "</div>" +
      '<select id="unit-tower-filter" class="select-control">' +
      '<option value=""' + (state.towerFilter === "" ? " selected" : "") + ">Semua Tower</option>" +
      '<option value="Tower A"' + (state.towerFilter === "Tower A" ? " selected" : "") + ">Tower A</option>" +
      '<option value="Tower B"' + (state.towerFilter === "Tower B" ? " selected" : "") + ">Tower B</option>" +
      "</select>" +
      "</div>" +
      '<button id="btn-add-unit" class="btn btn-primary" type="button">+ Tambah Unit</button>' +
      "</div>" +
      '<section class="card">' +
      '<div class="table-wrap">' +
      '<table class="data-table">' +
      "<thead><tr><th>NO. UNIT</th><th>TIPE &amp; TOWER</th><th>LANTAI</th><th>TARIF / BULAN</th><th>FASILITAS</th><th>STATUS OKUPANSI</th><th>AKSI</th></tr></thead>" +
      "<tbody>" + rowsHtml + "</tbody>" +
      "</table>" +
      "</div>" +
      "</section>";

    container.querySelectorAll("[data-unit-status]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.statusFilter = btn.getAttribute("data-unit-status");
        render(container);
      });
    });

    document.getElementById("unit-tower-filter").addEventListener("change", function (e) {
      state.towerFilter = e.target.value;
      render(container);
    });

    document.getElementById("btn-add-unit").addEventListener("click", function () {
      openUnitModal(null, function () { render(container); });
    });

    container.querySelectorAll("[data-edit-unit]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var uid = btn.getAttribute("data-edit-unit");
        var target = state.units.find(function (x) { return x.unit_id === uid; });
        if (target) openUnitModal(target, function () { render(container); });
      });
    });

    container.querySelectorAll("[data-delete-unit]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var uid = btn.getAttribute("data-delete-unit");
        var target = state.units.find(function (x) { return x.unit_id === uid; });
        if (!target) return;
        global.MyApart.app.openConfirm(
          "Hapus Unit " + target.unit_number,
          "Apakah Anda yakin ingin menghapus unit " + target.unit_number + " dari penyimpanan in-memory?",
          async function () {
            await api.deleteUnit(uid);
            global.MyApart.app.showToast("Unit " + target.unit_number + " berhasil dihapus.", "success");
            render(container);
          }
        );
      });
    });
  }

  global.MyApart = global.MyApart || {};
  global.MyApart.views = global.MyApart.views || {};
  global.MyApart.views.units = {
    render: render,
    openUnitModal: openUnitModal,
  };
})(window);
