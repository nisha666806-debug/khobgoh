// Khobgoh Students View v3.14 (Numbering, Sorting by Name/Class/Supervisor, No Phone/ID)
import { store } from "../store.js?v=3.14";

function getRoomSupervisorName(roomId, rooms, supervisors) {
  const roomObj = rooms.find(r => String(r.id) === String(roomId));
  if (!roomObj) return "—";
  if (roomObj.supervisorId) {
    const sup = supervisors.find(s => String(s.id) === String(roomObj.supervisorId));
    if (sup && sup.name) return sup.name;
  }
  return roomObj.supervisorName || "—";
}

function parseClassOrder(courseStr) {
  const m = String(courseStr || "").match(/\d+/);
  return m ? parseInt(m[0], 10) : 99;
}

export function renderStudents() {
  const t = (k) => store.t(k);
  const rawStudents = store.state.students || [];
  const allRooms = store.state.rooms || [];
  const studentRooms = allRooms.filter(r => r.type === 'student');
  const supervisors = store.state.supervisors || [];
  const canAdd = store.canManageStudents();

  const sortBy = (typeof window !== "undefined" && window.khobgoh?.studentSortBy) || "";

  // Enrich with room supervisor name for display and sorting
  const enriched = rawStudents.map(s => ({
    ...s,
    _supName: getRoomSupervisorName(s.room, allRooms, supervisors)
  }));

  // Apply sorting
  const students = [...enriched];
  if (sortBy === "name") {
    students.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "tg"));
  } else if (sortBy === "class") {
    students.sort((a, b) => {
      const diff = parseClassOrder(a.course) - parseClassOrder(b.course);
      if (diff !== 0) return diff;
      return String(a.course || "").localeCompare(String(b.course || ""), "tg");
    });
  } else if (sortBy === "supervisor") {
    students.sort((a, b) => {
      const sa = a._supName === "—" ? "яяя" : a._supName;
      const sb = b._supName === "—" ? "яяя" : b._supName;
      const diff = sa.localeCompare(sb, "tg");
      if (diff !== 0) return diff;
      return String(a.name || "").localeCompare(String(b.name || ""), "tg");
    });
  }

  const classes = ["Синфи 7", "Синфи 8", "Синфи 9", "Синфи 10", "Синфи 11"];

  return `
    <div class="page-container">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; flex-wrap:wrap; gap:16px;">
        <div>
          <h1 style="font-size:24px; font-weight:800; margin:0 0 4px 0; color:var(--text-main);">${t('students_title')}</h1>
          <p style="margin:0; color:var(--text-muted); font-size:14px;">Ҳамагӣ: <b>${students.length}</b> талаба</p>
        </div>
        ${canAdd ? `
          <button class="btn btn-primary" onclick="window.khobgoh.openAddStudentModal()">
            ${t('students_btn_add')}
          </button>
        ` : `
          <span class="status-pill status-permission" style="font-size:12px;">Иловаи талаба: Танҳо Мудир ва Сармураббӣ</span>
        `}
      </div>

      <!-- Filters, Sort & Search Toolbar -->
      <div class="card" style="padding:14px 18px; margin-bottom:20px; display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
        <div style="flex:1; min-width:200px; position:relative;">
          <input 
            type="text" 
            id="studentSearchInput" 
            class="form-control" 
            placeholder="Ҷустуҷӯ аз рӯи ном, синф ё мураббӣ..." 
            oninput="window.khobgoh.filterStudents()">
        </div>

        <!-- Sort Control -->
        <select id="studentSortSelect" class="form-control" style="width:auto; min-width:165px; font-weight:600;" onchange="window.khobgoh.changeStudentSort(this.value)">
          <option value="" ${sortBy === '' ? 'selected' : ''}>↕️ Сортировка</option>
          <option value="name" ${sortBy === 'name' ? 'selected' : ''}>🔤 Бо ҳарф (А–Я)</option>
          <option value="class" ${sortBy === 'class' ? 'selected' : ''}>🎓 Бо синф (7–11)</option>
          <option value="supervisor" ${sortBy === 'supervisor' ? 'selected' : ''}>👔 Бо мураббӣ</option>
        </select>

        <!-- Class Filter -->
        <select id="studentClassFilter" class="form-control" style="width:auto; min-width:135px;" onchange="window.khobgoh.filterStudents()">
          <option value="">Ҳамаи синфҳо</option>
          ${classes.map(c => `<option value="${c}">${c}</option>`).join('')}
        </select>

        <!-- Room Filter -->
        <select id="studentRoomFilter" class="form-control" style="width:auto; min-width:135px;" onchange="window.khobgoh.filterStudents()">
          <option value="">${t('students_filter_room')}</option>
          ${studentRooms.map(r => `<option value="${r.id}">${r.name || ('Ҳуҷраи ' + r.id)} (№ ${r.id})</option>`).join('')}
        </select>

        <!-- Status Filter -->
        <select id="studentStatusFilter" class="form-control" style="width:auto; min-width:135px;" onchange="window.khobgoh.filterStudents()">
          <option value="">${t('students_filter_status')}</option>
          <option value="Active">${t('students_status_active')}</option>
          <option value="Absent">${t('students_status_absent')}</option>
          <option value="Transferred">${t('students_status_transferred')}</option>
        </select>
      </div>

      <!-- Students Table -->
      <div class="table-container">
        <table class="table" id="studentsTable">
          <thead>
            <tr>
              <th style="width:48px; text-align:center;">№</th>
              <th>${t('students_col_name')}</th>
              <th>${t('students_col_room')}</th>
              <th>${t('students_col_course')}</th>
              <th>Мураббии масъул</th>
              <th>${t('students_col_status')}</th>
              <th style="text-align:right;">${t('students_col_actions')}</th>
            </tr>
          </thead>
          <tbody>
            ${students.length === 0 ? `
              <tr>
                <td colspan="7" style="text-align:center; padding:36px; color:var(--text-muted);">
                  Ҳоло ягон талаба сабт нашудааст.
                </td>
              </tr>
            ` : students.map((s, idx) => {
              const name = String(s.name || 'Беном').trim();
              const room = String(s.room || '—');
              const course = String(s.course || 'Синфи 10');
              const supName = s._supName || '—';
              const isAbsent = s.status === 'Absent';
              const statusClass = s.status === 'Active' ? 'status-active' : isAbsent ? 'status-absent' : 'status-permission';

              const parts = name.split(' ');
              const initials = (parts[0] ? parts[0][0] : 'Т') + (parts[1] ? parts[1][0] : '');

              return `
                <tr 
                  data-name="${name.toLowerCase()}" 
                  data-room="${room}" 
                  data-course="${course.toLowerCase()}" 
                  data-supervisor="${supName.toLowerCase()}"
                  data-status="${s.status || 'Active'}">
                  <td class="std-row-num" style="text-align:center; font-weight:700; color:var(--text-muted); font-family:var(--font-mono);">${idx + 1}</td>
                  <td>
                    <div style="display:flex; align-items:center; gap:10px;">
                      <div style="width:34px; height:34px; border-radius:50%; background:var(--emerald-100); color:var(--emerald-800); display:flex; align-items:center; justify-content:center; font-weight:700; font-size:12px; flex-shrink:0;">
                        ${initials.toUpperCase()}
                      </div>
                      <div style="font-weight:700; font-size:14px;">${name}</div>
                    </div>
                  </td>
                  <td>
                    <span class="status-pill status-permission" style="font-weight:700;">Ҳуҷраи № ${room}</span>
                  </td>
                  <td>
                    <span class="status-pill" style="background:var(--surface-muted); color:var(--text-main); font-weight:600;">
                      ${course}
                    </span>
                  </td>
                  <td style="font-size:13px; color:var(--text-main); font-weight:600;">${supName}</td>
                  <td>
                    <span class="status-pill ${statusClass}">
                      ${isAbsent ? '🔴 Ғоиб' : '🟢 Ҳозир'}
                    </span>
                  </td>
                  <td style="text-align:right;">
                    <div style="display:inline-flex; gap:6px;">
                      ${canAdd ? `
                        <button class="btn btn-secondary btn-sm" title="Таҳрир" onclick="window.khobgoh.editStudent('${s.id}')">
                          ✏️
                        </button>
                        <button class="btn btn-danger btn-sm" title="Хориҷ кардан" onclick="window.khobgoh.deleteStudent('${s.id}')">
                          🗑️
                        </button>
                      ` : ''}
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
