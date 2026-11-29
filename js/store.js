// Khobgoh Central State Store with LocalStorage persistence v3.12
import { initialData } from "./data.js?v=3.12";
import { translations } from "./translations.js?v=3.12";
import { syncManager } from "./sync.js?v=3.12";

const STORAGE_KEY = "khobgoh_state_v3_10";

class Store {
  constructor() {
    this.state = this.loadState();
    this.listeners = new Set();
  }

  loadState() {
    try {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem("khobgoh_state_v3_9") || localStorage.getItem("khobgoh_state_v3_8");
        if (saved) {
          const parsed = JSON.parse(saved);
          return {
            ...initialData,
            ...parsed,
            tea: {
              menu: Array.isArray(parsed.tea?.menu) ? parsed.tea.menu : []
            },
            activeRole: parsed.activeRole || "supervisor",
            lang: parsed.lang || "tg",
            theme: parsed.theme || "light",
            currentPage: parsed.currentPage === "chat" ? "dashboard" : (parsed.currentPage || "dashboard")
          };
        }
      }
    } catch (e) {
      console.warn("Failed to load local storage state, using seed defaults:", e);
    }

    return {
      ...initialData,
      tea: { menu: [] },
      activeRole: "supervisor",
      lang: "tg",
      theme: "light",
      currentPage: "dashboard"
    };
  }

  saveState() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      }
    } catch (e) {
      console.error("Storage save failed:", e);
    }
    this.notify();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  // --- Translation helper ---
  t(key) {
    const lang = this.state.lang || "tg";
    return translations[lang]?.[key] || translations["tg"]?.[key] || key;
  }

  // Check admin rights
  canManageStudents() {
    return true; // Any authenticated supervisor, head, or manager can manage students
  }

  canManageRooms() {
    return this.state.activeRole === "manager" || this.state.activeRole === "head";
  }

  canManageSupervisors() {
    return this.state.activeRole === "manager"; // Strict Admin (Мудир) privilege only
  }

  canManageTea() {
    return true;
  }

  isHeadSupervisor() {
    return this.state.activeRole === "head";
  }

  canManageActivities() {
    return this.state.activeRole === "manager" || this.state.activeRole === "head";
  }

  canRateCleanliness() {
    const inspectorId = this.state.cleanlinessInspectorId;
    // Condition 1: Must have an assigned cleanliness inspector (Requirement 4)
    if (!inspectorId) return false;

    // Admin / Manager can rate/assist
    if (this.state.activeRole === "manager") return true;

    // Check if logged-in supervisor is the appointed inspector
    if (syncManager.currentUser?.email) {
      const inspector = (this.state.supervisors || []).find(s => s.id === inspectorId);
      if (inspector && inspector.email && inspector.email.toLowerCase() === syncManager.currentUser.email.toLowerCase()) {
        return true;
      }
    }

    if (this.state.currentSupervisorId && this.state.currentSupervisorId === inspectorId) {
      return true;
    }

    // Other supervisors cannot grade
    return false;
  }

  // --- Theme & Lang & Role & Navigation ---
  setPage(page) {
    this.state.currentPage = page;
    this.saveState();
  }

  setLang(lang) {
    this.state.lang = lang;
    this.saveState();
  }

  setTheme(theme) {
    this.state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    this.saveState();
  }

  setRole(role) {
    this.state.activeRole = role;
    this.saveState();
  }

  resetToDemo() {
    this.state = {
      ...initialData,
      activeRole: "manager",
      lang: "tg",
      theme: "light",
      currentPage: "dashboard"
    };
    this.saveState();
  }

  exportData() {
    return JSON.stringify(this.state, null, 2);
  }

  importData(jsonString) {
    try {
      const data = JSON.parse(jsonString);
      this.state = { ...this.state, ...data };
      this.saveState();
      return true;
    } catch (e) {
      return false;
    }
  }

  // Helper: Find first free bed in a student room
  getFreeStudentBed(roomId) {
    const cleanRoom = String(roomId || "101").trim();
    const roomObj = (this.state.rooms || []).find(r => String(r.id) === cleanRoom);
    const capacity = Number(roomObj?.capacity || 8);
    const takenBeds = new Set(
      (this.state.students || [])
        .filter(s => String(s.room) === cleanRoom && s.status === "Active")
        .map(s => Number(s.bed))
    );
    for (let b = 1; b <= capacity; b++) {
      if (!takenBeds.has(b)) return b;
    }
    return takenBeds.size + 1;
  }

  // --- Students CRUD ---
  addStudent(student) {
    if (!this.canManageStudents()) {
      throw new Error("Танҳо Мудир ё Сармураббӣ метавонанд талабагонро дохил кунанд.");
    }

    const id = "std_" + Date.now();
    const roomNum = String(student.room || "101").trim();
    // Auto-create room if not exists
    if (!this.state.rooms.some(r => String(r.id) === roomNum)) {
      const createdRoom = {
        id: roomNum,
        name: `Ҳуҷраи ${roomNum}`,
        floor: parseInt(roomNum[0]) || 1,
        type: "student",
        capacity: 8,
        supervisorId: ""
      };
      this.state.rooms.push(createdRoom);
      syncManager.syncRoom(createdRoom);
    }

    const assignedBed = student.bed ? Number(student.bed) : this.getFreeStudentBed(roomNum);

    const newStudent = {
      id,
      studentId: student.studentId || `KH-${Date.now().toString().slice(-4)}`,
      name: student.name,
      room: roomNum,
      bed: assignedBed,
      course: student.course || "Синфи 10",
      phone: student.phone || "",
      admissionDate: student.admissionDate || new Date().toISOString().split("T")[0],
      status: student.status || "Active",
      guardian: student.guardian || ""
    };
    this.state.students.unshift(newStudent);
    this.saveState();
    syncManager.syncStudent(newStudent);
    return newStudent;
  }

  updateStudent(id, updates) {
    this.state.students = this.state.students.map(s => s.id === id ? { ...s, ...updates } : s);
    this.saveState();
    const updated = this.state.students.find(s => s.id === id);
    if (updated) syncManager.syncStudent(updated);
  }

  deleteStudent(id) {
    this.state.students = this.state.students.filter(s => s.id !== id);
    this.saveState();
    syncManager.syncStudent({ id }, true);
  }

  // Add or configure custom room
  addCustomRoom(id, capacity = 8, floor = 1, type = "student", supervisorId = "", name = "") {
    const roomId = String(id).trim();
    const existing = this.state.rooms.find(r => r.id === roomId);
    const roomName = name ? name.trim() : (type === "supervisor" ? `Мураббиён ${roomId}` : `Ҳуҷраи ${roomId}`);
    if (existing) {
      existing.name = roomName;
      existing.capacity = Number(capacity);
      existing.floor = Number(floor);
      existing.type = type;
      if (supervisorId) existing.supervisorId = supervisorId;
      syncManager.syncRoom(existing);
    } else {
      const newRoom = {
        id: roomId,
        name: roomName,
        floor: Number(floor) || (parseInt(roomId[0]) || 1),
        type,
        capacity: Number(capacity),
        supervisorId: supervisorId || ""
      };
      this.state.rooms.push(newRoom);
      syncManager.syncRoom(newRoom);
    }
    this.saveState();
  }

  // Update Room (name, number, capacity, floor, type, supervisorId)
  updateRoom(oldId, updates) {
    if (!this.canManageRooms()) {
      throw new Error("Танҳо Сармураббӣ ё Мудир метавонанд ҳуҷраро таҳрир кунанд.");
    }
    const cleanOldId = String(oldId).trim();
    const target = this.state.rooms.find(r => String(r.id) === cleanOldId);
    if (!target) return;

    const newId = updates.id ? String(updates.id).trim() : cleanOldId;
    if (newId !== cleanOldId) {
      syncManager.syncRoom({ id: cleanOldId }, true);
      this.state.students.forEach(s => {
        if (String(s.room) === cleanOldId) {
          s.room = newId;
          syncManager.syncStudent(s);
        }
      });
      this.state.supervisors.forEach(sup => {
        if (String(sup.room) === cleanOldId) {
          sup.room = newId;
          syncManager.syncSupervisor(sup);
        }
      });
      if (this.state.roomLeaders[cleanOldId]) {
        this.state.roomLeaders[newId] = this.state.roomLeaders[cleanOldId];
        delete this.state.roomLeaders[cleanOldId];
      }
      target.id = newId;
    }

    if (updates.name) target.name = updates.name;
    if (updates.capacity) target.capacity = Number(updates.capacity);
    if (updates.floor) target.floor = Number(updates.floor);
    if (updates.type) target.type = updates.type;
    if (updates.supervisorId !== undefined) target.supervisorId = updates.supervisorId;

    this.saveState();
    syncManager.syncRoom(target);
  }

  deleteRoom(roomId) {
    if (!this.canManageRooms()) {
      throw new Error("Танҳо Сармураббӣ ё Мудир метавонанд ҳуҷраро хориҷ кунанд.");
    }
    const cleanId = String(roomId).trim();
    this.state.rooms = this.state.rooms.filter(r => String(r.id) !== cleanId);
    delete this.state.roomLeaders[cleanId];
    this.saveState();
    syncManager.syncRoom({ id: cleanId }, true);
  }

  setRoomSupervisor(roomId, supervisorId) {
    if (!this.canManageRooms()) {
      throw new Error("Танҳо Сармураббӣ ё Мудир метавонанд масъули ҳуҷраро таъин кунанд.");
    }
    const cleanRoomId = String(roomId).trim();
    const room = this.state.rooms.find(r => String(r.id) === cleanRoomId);
    if (room) {
      const sup = (this.state.supervisors || []).find(s => String(s.id) === String(supervisorId));
      room.supervisorId = supervisorId ? String(supervisorId) : "";
      room.supervisorName = sup ? sup.name : "";
      this.saveState();
      syncManager.syncRoom(room);
    }
  }

  setSupervisorRoomLeader(roomId, supervisorId) {
    if (!this.canManageRooms()) {
      throw new Error("Танҳо Сармураббӣ ё Мудир метавонанд сардори ҳуҷраи мураббиёнро таъин кунанд.");
    }
    this.state.roomLeaders[roomId] = supervisorId;
    this.saveState();
    syncManager.syncMeta({ roomLeaders: this.state.roomLeaders });
  }

  // Helper: Find first free bed in a supervisor room
  getFreeSupervisorBed(roomId, preferredBed = 1, excludeSupId = null) {
    const cleanRoom = String(roomId || "201").trim();
    const roomObj = (this.state.rooms || []).find(r => String(r.id) === cleanRoom);
    const capacity = Number(roomObj?.capacity || 4);
    const takenBeds = new Set(
      (this.state.supervisors || [])
        .filter(s => s.id !== excludeSupId && String(s.room) === cleanRoom)
        .map(s => Number(s.bed))
    );
    const pref = Number(preferredBed);
    if (pref >= 1 && pref <= capacity && !takenBeds.has(pref)) {
      return pref;
    }
    for (let b = 1; b <= capacity; b++) {
      if (!takenBeds.has(b)) return b;
    }
    return pref || 1;
  }

  // --- Supervisors CRUD ---
  addSupervisor(sup) {
    if (!this.canManageSupervisors()) {
      throw new Error("Танҳо Мудир (Админ) метавонад мураббии навро илова кунад.");
    }
    const id = "sup_" + Date.now();
    const roomId = String(sup.room || "201").trim();
    const assignedBed = this.getFreeSupervisorBed(roomId, sup.bed || 1, null);
    const newSup = {
      id,
      name: sup.name,
      phone: sup.phone || "",
      email: sup.email || "",
      login: (sup.login || "").trim(),
      password: (sup.password || "").trim(),
      role: sup.role || "supervisor",
      room: roomId,
      bed: assignedBed
    };
    this.state.supervisors.push(newSup);
    this.saveState();
    syncManager.syncSupervisor(newSup, false);
    return newSup;
  }

  updateSupervisor(id, updates) {
    if (!this.canManageSupervisors()) {
      throw new Error("Танҳо Мудир (Админ) метавонад маълумоти мураббиро таҳрир кунад.");
    }
    const normalized = { ...updates };
    if (normalized.room !== undefined) {
      normalized.room = String(normalized.room).trim();
      normalized.bed = this.getFreeSupervisorBed(normalized.room, normalized.bed || 1, id);
    } else if (normalized.bed !== undefined) {
      normalized.bed = Number(normalized.bed);
    }
    this.state.supervisors = this.state.supervisors.map(s => s.id === id ? { ...s, ...normalized } : s);
    this.saveState();
    const updated = this.state.supervisors.find(s => s.id === id);
    if (updated) syncManager.syncSupervisor(updated, false);
  }

  deleteSupervisor(id) {
    if (!this.canManageSupervisors()) {
      throw new Error("Танҳо Мудир (Админ) метавонад мураббиро хориҷ кунад.");
    }
    this.state.supervisors = this.state.supervisors.filter(s => s.id !== id);
    // If deleted supervisor was cleanliness inspector, reset
    if (this.state.cleanlinessInspectorId === id) {
      this.state.cleanlinessInspectorId = this.state.supervisors[0]?.id || "sup_1";
    }
    this.saveState();
    syncManager.syncSupervisor({ id }, true);
  }

  // Set Room Leader
  setRoomLeader(roomId, studentId) {
    if (!this.canManageStudents()) {
      throw new Error("Танҳо Мудир метавонад сардори ҳуҷраро таъин кунад.");
    }
    this.state.roomLeaders[roomId] = studentId;
    this.saveState();
    syncManager.syncMeta({ roomLeaders: this.state.roomLeaders });
  }

  // Assign Supervisor to Quarters (Rooms 201-203, Beds 1-4)
  assignSupervisor(supervisorId, roomId, bedNum) {
    const cleanRoom = String(roomId).trim();
    const assignedBed = this.getFreeSupervisorBed(cleanRoom, bedNum, supervisorId);
    this.state.supervisors = this.state.supervisors.map(s => {
      if (s.id === supervisorId) {
        return { ...s, room: cleanRoom, bed: assignedBed };
      }
      return s;
    });
    this.saveState();
    const updated = this.state.supervisors.find(s => s.id === supervisorId);
    if (updated) syncManager.syncSupervisor(updated, false);
  }

  // Set Cleanliness Inspector
  setCleanlinessInspector(supervisorId) {
    this.state.cleanlinessInspectorId = supervisorId;
    this.saveState();
    syncManager.syncMeta({ cleanlinessInspectorId: supervisorId });
  }

  // --- Weekly Breakfast & Dinner Kitchen Menu CRUD ---
  addTeaMenuItem({ day, meal, title, note }) {
    const newItem = {
      id: "menu_" + Date.now(),
      day: day || "mon",
      meal: meal === "dinner" ? "dinner" : "breakfast",
      title: String(title || "").trim(),
      note: String(note || "").trim()
    };
    if (!this.state.tea) this.state.tea = { menu: [] };
    if (!Array.isArray(this.state.tea.menu)) this.state.tea.menu = [];
    this.state.tea.menu.push(newItem);
    this.saveState();
    syncManager.syncMeta({ tea: this.state.tea });
    return newItem;
  }

  updateTeaMenuItem(id, updates) {
    if (!this.state.tea || !Array.isArray(this.state.tea.menu)) return;
    this.state.tea.menu = this.state.tea.menu.map(item => item.id === id ? { ...item, ...updates } : item);
    this.saveState();
    syncManager.syncMeta({ tea: this.state.tea });
  }

  deleteTeaMenuItem(id) {
    if (!this.state.tea || !Array.isArray(this.state.tea.menu)) return;
    this.state.tea.menu = this.state.tea.menu.filter(item => item.id !== id);
    this.saveState();
    syncManager.syncMeta({ tea: this.state.tea });
  }

  // --- Activities CRUD ---
  addActivity(item) {
    const newAct = {
      id: "act_" + Date.now(),
      day: item.day,
      class: item.class,
      time: item.time,
      activity: item.activity,
      location: item.location || "Хобгоҳ"
    };
    this.state.activities.push(newAct);
    this.saveState();
    syncManager.syncActivity(newAct);
  }

  deleteActivity(id) {
    this.state.activities = this.state.activities.filter(a => a.id !== id);
    this.saveState();
    syncManager.syncActivity({ id }, true);
  }

  // --- Attendance (Present / Absent) ---
  setAttendance(date, studentId, status) {
    if (!this.state.attendance[date]) {
      this.state.attendance[date] = {};
    }
    this.state.attendance[date][studentId] = status;
    this.saveState();
    syncManager.syncAttendance(date, studentId, status);
  }

  // --- Duty Roster (2-3 Supervisors appointed by Head Supervisor - Requirement 6) ---
  setDayRoster(dayKey, supervisorIds) {
    const dayItem = this.state.roster.find(r => r.day === dayKey);
    if (!dayItem) return;

    const ids = Array.isArray(supervisorIds) ? supervisorIds : [supervisorIds];
    const sups = (this.state.supervisors || []).filter(s => ids.includes(s.id));
    
    dayItem.supervisors = sups.slice(0, 3).map((s, idx) => ({
      id: s.id,
      name: s.name,
      phone: s.phone || "",
      order: idx + 1,
      role: idx === 0 ? "Навбатдори асосӣ" : `Навбатдори №${idx + 1}`
    }));

    this.saveState();
    syncManager.syncRoster(this.state.roster);
  }

  markAllPresent(date) {
    if (!this.state.attendance[date]) {
      this.state.attendance[date] = {};
    }
    this.state.students.forEach(s => {
      this.state.attendance[date][s.id] = "present";
      syncManager.syncAttendance(date, s.id, "present");
    });
    this.saveState();
  }

  // --- Violations ---
  addViolation(violation) {
    const newViol = {
      id: "viol_" + Date.now(),
      studentId: violation.studentId,
      studentName: violation.studentName,
      room: violation.room,
      date: violation.date || new Date().toISOString().split("T")[0],
      reason: violation.reason,
      status: "pending",
      reporter: violation.reporter || "Мураббӣ"
    };
    this.state.violations.unshift(newViol);
    this.saveState();
    syncManager.syncViolation(newViol);
  }

  resolveViolation(id) {
    this.state.violations = this.state.violations.map(v => v.id === id ? { ...v, status: "resolved" } : v);
    this.saveState();
    syncManager.syncViolation({ id }, true);
  }

  deleteViolation(id) {
    this.state.violations = this.state.violations.filter(v => v.id !== id);
    this.saveState();
    syncManager.deleteViolation(id);
  }

  // --- Cleanliness 5 criteria (Max 50 points) with Date History (Requirement 5) ---
  rateRoom5(room, appearance, wardrobes, beds, dust, air, notes, date = null) {
    const a = Math.min(15, Math.max(0, parseFloat(appearance) || 0));
    const w = Math.min(10, Math.max(0, parseFloat(wardrobes) || 0));
    const b = Math.min(10, Math.max(0, parseFloat(beds) || 0));
    const d = Math.min(10, Math.max(0, parseFloat(dust) || 0));
    const ar = Math.min(5, Math.max(0, parseFloat(air) || 0));
    const total = parseFloat((a + w + b + d + ar).toFixed(1));
    const ratingDate = date || this.selectedCleanlinessDate || new Date().toISOString().split("T")[0];

    const inspector = (this.state.supervisors || []).find(s => s.id === this.state.cleanlinessInspectorId);
    const inspectorName = inspector ? inspector.name : "Масъули тозагӣ";

    const entry = {
      id: `clean_${room}_${ratingDate}`,
      room,
      date: ratingDate,
      score: total,
      appearance: a,
      wardrobes: w,
      beds: b,
      dust: d,
      air: ar,
      notes: notes || "Санҷиш гузаронида шуд",
      inspectorId: this.state.cleanlinessInspectorId || null,
      inspectorName
    };

    const existingIndex = this.state.cleanliness.findIndex(c => c.room === room && (c.date === ratingDate || !c.date));
    if (existingIndex >= 0) {
      this.state.cleanliness[existingIndex] = entry;
    } else {
      this.state.cleanliness.unshift(entry);
    }

    this.saveState();
    syncManager.syncCleanliness(entry);
  }

  getCleanlinessForDate(date) {
    const today = new Date().toISOString().split("T")[0];
    const targetDate = date || this.selectedCleanlinessDate || today;
    const list = this.state.cleanliness.filter(c => c.date === targetDate);
    if (list.length > 0) {
      return [...list].sort((a, b) => b.score - a.score);
    }
    // If no records for selected date yet, return all rooms with 0 or last recorded
    return [...this.state.cleanliness].filter(c => !c.date || c.date === today).sort((a, b) => b.score - a.score);
  }

  // --- Quick Stats helper (Excludes supervisor quarters from vacant bed counts) ---
  getStats() {
    const totalStudents = this.state.students.length;
    const studentRooms = this.state.rooms.filter(r => r.type === "student");
    let totalCapacity = 0;
    studentRooms.forEach(r => {
      totalCapacity += Number(r.capacity || 0);
    });
    const occupiedBeds = this.state.students.filter(s => s.status === "Active").length;
    const vacantBeds = Math.max(0, totalCapacity - occupiedBeds);
    const today = new Date().toISOString().split("T")[0];
    const todayAtt = this.state.attendance[today] || {};
    
    // Count present
    let presentCount = 0;
    let absentCount = 0;
    this.state.students.forEach(s => {
      const st = todayAtt[s.id] || "present";
      if (st === "present") presentCount++;
      else absentCount++;
    });

    const attPercentage = totalStudents > 0 ? Math.round((presentCount / totalStudents) * 100) : 100;

    return {
      totalStudents,
      totalCapacity,
      occupiedBeds,
      vacantBeds,
      presentCount,
      absentCount,
      attPercentage
    };
  }
}

export const store = new Store();
