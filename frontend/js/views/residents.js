(function (global) {
  var api = global.MyApart.api;
  var utils = global.MyApart.utils;

  var state = {
    statusFilter: "",
    search: "",
    residents: [],
  };

  async function openResidentModal(resident, prefillUnitId, onSaved) {
    var isEdit = Boolean(resident);
    var app = global.MyApart.app;

    var allUnits = [];
    try {
      allUnits = await api.getUnits({});
    } catch (err) {
      app.showToast(err.message, "error");
      return;
    }

    var currentUnitId = isEdit ? resident.unit_id : prefillUnitId || "";
    var unitOptions = '<option value="">— Tanpa unit —</option>';
    allUnits.forEach(function (u) {
      if (u.status === "Available" || u.unit_id === currentUnitId) {
        var selected = u.unit_id === currentUnitId ? " selected" : "";
        var label = u.unit_number + " — " + u.tower + " (" + utils.formatRupiah(u.total_monthly_rate) + "/bln)";
        unitOptions += '<option value="' + utils.escapeHtml(u.unit_id) + '"' + selected + ">" + utils.escapeHtml(label) + "</option>";
      }
    });

    var todayDefault = "2026-11-25";
    var html =
      '<div class="modal-header">' +
      '<h3 class="modal-title">' + (isEdit ? "Edit Penghuni — " + utils.escapeHtml(resident.full_name) : "Tambah Penghuni Baru") + "</h3>" +
      '<button class="modal-close" type="button" data-close-modal>&times;</button>' +
      "</div>" +
      '<form id="resident-form">' +
      '<div class="modal-body">' +
      '<div class="form-grid">' +
      '<div class="form-group">' +
      '<label class="form-label" for="r-name">Nama Lengkap *</label>' +
      '<input id="r-name" class="form-input" required placeholder="Nama penghuni" value="' + utils.escapeHtml(isEdit ? resident.full_name : "") + '" />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="r-phone">No. Telepon / WA *</label>' +
      '<input id="r-phone" class="form-input" required placeholder="0812xxxxxxxx" value="' + utils.escapeHtml(isEdit ? resident.phone : "") + '" />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="r-email">Email *</label>' +
      '<input id="r-email" class="form-input" type="email" required placeholder="email@contoh.com" value="' + utils.escapeHtml(isEdit ? resident.email : "") + '" />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="r-nik">NIK (No. KTP)</label>' +
      '<input id="r-nik" class="form-input" placeholder="16 digit NIK" value="' + utils.escapeHtml(isEdit ? resident.nik : "") + '" />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="r-unit">Unit Ditempati</label>' +
      '<select id="r-unit" class="form-select">' + unitOptions + "</select>" +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="r-date">Tanggal Masuk *</label>' +
      '<input id="r-date" class="form-input" type="date" required value="' + utils.escapeHtml(isEdit ? resident.move_in_date : todayDefault) + '" />' +
      "</div>" +
      '<div class="form-group full">' +
      '<label class="form-label" for="r-status">Status</label>' +
      '<select id="r-status" class="form-select">' +
      '<option value="Active"' + (!isEdit || resident.status === "Active" ? " selected" : "") + ">Aktif</option>" +
      '<option value="Inactive"' + (isEdit && resident.status === "Inactive" ? " selected" : "") + ">Nonaktif</option>" +
      "</select>" +
      "</div>" +
      "</div>" +
      "</div>" +
      '<div class="modal-footer">' +
      '<button class="btn btn-outline" type="button" data-close-modal>Batal</button>' +
      '<button class="btn btn-primary" type="submit">Simpan Penghuni</button>' +
      "</div>" +
      "</form>";

    app.openModal(html);

    document.getElementById("resident-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var unitVal = document.getElementById("r-unit").value;
      var payload = {
        full_name: document.getElementById("r-name").value.trim(),
        phone: document.getElementById("r-phone").value.trim(),
        email: document.getElementById("r-email").value.trim(),
        nik: document.getElementById("r-nik").value.trim(),
        unit_id: unitVal || null,
        move_in_date: document.getElementById("r-date").value,
        status: document.getElementById("r-status").value,
      };

      try {
        if (isEdit) {
          await api.updateResident(resident.resident_id, payload);
          app.showToast("Data penghuni " + payload.full_name + " berhasil diperbarui.", "success");
        } else {
          await api.createResident(payload);
          app.showToast("Penghuni " + payload.full_name + " berhasil ditambahkan (Check-In).", "success");
        }
        app.closeModal();
        if (onSaved) onSaved();
      } catch (err) {
        app.showToast(err.message, "error");
      }
    });
  }

  async function render(container) {
    container.innerHTML = '<div class="loading-box">Memuat data penghuni...</div>';

    try {
      state.residents = await api.getResidents({
        status: state.statusFilter,
        search: state.search,
      });
    } catch (err) {
      container.innerHTML = '<div class="card empty-box">' + utils.escapeHtml(err.message) + "</div>";
      return;
    }

    var rowsHtml = "";
    if (!state.residents.length) {
      rowsHtml = '<tr><td colspan="7" class="empty-box">Tidak ada data penghuni yang sesuai filter.</td></tr>';
    } else {
      rowsHtml = state.residents
        .map(function (r) {
          var unitCell = r.unit_number
            ? '<span class="badge badge-blue">' + utils.escapeHtml(r.unit_number) + '</span> <span class="cell-sub">(' + utils.formatRupiah(r.unit_monthly_rate) + ")</span>"
            : '<span class="cell-sub">Tanpa unit</span>';
          var statusBadge =
            r.status === "Active"
              ? '<span class="badge badge-green">Aktif</span>'
              : '<span class="badge badge-slate">Nonaktif</span>';

          return (
            "<tr>" +
            '<td><div class="cell-main">' + utils.escapeHtml(r.full_name) + '</div><div class="cell-sub">' + utils.escapeHtml(r.email) + "</div></td>" +
            "<td>" + utils.escapeHtml(r.phone) + "</td>" +
            "<td>" + utils.escapeHtml(r.nik || "-") + "</td>" +
            "<td>" + unitCell + "</td>" +
            "<td>" + utils.formatDateId(r.move_in_date) + "</td>" +
            "<td>" + statusBadge + "</td>" +
            '<td><div class="action-group">' +
            '<button class="btn btn-outline btn-sm" data-edit-resident="' + utils.escapeHtml(r.resident_id) + '" type="button">Edit</button>' +
            '<button class="btn btn-danger btn-sm" data-delete-resident="' + utils.escapeHtml(r.resident_id) + '" type="button">Hapus</button>' +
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
      '<button class="seg-btn ' + (state.statusFilter === "" ? "active" : "") + '" data-res-status="" type="button">Semua</button>' +
      '<button class="seg-btn ' + (state.statusFilter === "Active" ? "active" : "") + '" data-res-status="Active" type="button">Aktif</button>' +
      '<button class="seg-btn ' + (state.statusFilter === "Inactive" ? "active" : "") + '" data-res-status="Inactive" type="button">Nonaktif</button>' +
      "</div>" +
      '<input id="res-search-input" class="input-control" type="search" placeholder="Cari nama, NIK, atau unit..." value="' + utils.escapeHtml(state.search) + '" />' +
      "</div>" +
      '<button id="btn-add-resident" class="btn btn-primary" type="button">+ Tambah Penghuni</button>' +
      "</div>" +
      '<section class="card">' +
      '<div class="table-wrap">' +
      '<table class="data-table">' +
      "<thead><tr><th>NAMA PENGHUNI</th><th>NO. TELEPON</th><th>NIK</th><th>UNIT</th><th>TANGGAL MASUK</th><th>STATUS</th><th>AKSI</th></tr></thead>" +
      "<tbody>" + rowsHtml + "</tbody>" +
      "</table>" +
      "</div>" +
      "</section>";

    container.querySelectorAll("[data-res-status]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.statusFilter = btn.getAttribute("data-res-status");
        render(container);
      });
    });

    var searchInput = document.getElementById("res-search-input");
    searchInput.addEventListener(
      "input",
      utils.debounce(function () {
        state.search = searchInput.value;
        render(container);
      }, 280)
    );

    document.getElementById("btn-add-resident").addEventListener("click", function () {
      openResidentModal(null, null, function () { render(container); });
    });

    container.querySelectorAll("[data-edit-resident]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var rid = btn.getAttribute("data-edit-resident");
        var target = state.residents.find(function (x) { return x.resident_id === rid; });
        if (target) openResidentModal(target, null, function () { render(container); });
      });
    });

    container.querySelectorAll("[data-delete-resident]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var rid = btn.getAttribute("data-delete-resident");
        var target = state.residents.find(function (x) { return x.resident_id === rid; });
        if (!target) return;
        var extraNote = target.unit_number
          ? " Unit " + target.unit_number + " akan otomatis kembali berstatus Kosong (Available)."
          : "";
        global.MyApart.app.openConfirm(
          "Check-Out & Hapus Penghuni",
          "Hapus penghuni " + target.full_name + "?" + extraNote,
          async function () {
            await api.deleteResident(rid);
            global.MyApart.app.showToast("Penghuni " + target.full_name + " berhasil dihapus (Check-Out).", "success");
            render(container);
          }
        );
      });
    });
  }

  global.MyApart = global.MyApart || {};
  global.MyApart.views = global.MyApart.views || {};
  global.MyApart.views.residents = {
    render: render,
    openResidentModal: openResidentModal,
  };
})(window);
