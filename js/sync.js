// Khobgoh Firebase Real-Time Cloud Synchronization Service v2.0
class SyncManager {
  constructor() {
    this.store = null;
    this.fb = null;
    this.unsubscribers = [];
    this.currentUser = null;
    this.userProfile = null;
    this.isOnline = navigator.onLine;
    this.isReady = false;

    // Restore cached session immediately on startup (Persistent Login)
    try {
      if (typeof localStorage !== 'undefined') {
        const cached = localStorage.getItem("khobgoh_auth_session");
        if (cached) {
          const session = JSON.parse(cached);
          if (session && (session.login || session.email) && (session.uid || session.id)) {
            this.currentUser = {
              email: session.email || session.login,
              login: session.login || session.email,
              name: session.name || "",
              uid: session.uid || session.id
            };
            this.userProfile = session;
          }
        }
      }
    } catch (e) {
      console.debug("Session restore:", e);
    }

    if (typeof window !== "undefined") {
      window.addEventListener("online", () => {
        this.isOnline = true;
        if (window.khobgoh?.showToast) window.khobgoh.showToast("Пайвасти интернет барқарор шуд.", "info");
      });

      window.addEventListener("offline", () => {
        this.isOnline = false;
        if (window.khobgoh?.showToast) window.khobgoh.showToast("Реҷаи офлайн фаъол аст.", "info");
      });
    }
  }

  async init(store) {
    this.store = store;

    if (this.userProfile && this.userProfile.role) {
      this.store.state.activeRole = this.userProfile.role;
      this.store.state.currentUserEmail = this.userProfile.email;
    }

    try {
      this.fb = await import("./firebase.js");
      this.isReady = true;

      // Listen to Firebase Auth state
      this.fb.onAuthStateChanged(this.fb.auth, async (user) => {
        if (user) {
          this.currentUser = user;
          this.store.state.currentUserEmail = user.email;
          this.store.state.isFirebaseConnected = true;

          try {
            const userDoc = await this.fb.getDoc(this.fb.doc(this.fb.db, "users", user.uid));
            if (userDoc.exists()) {
              const data = userDoc.data();
              this.userProfile = { id: user.uid, uid: user.uid, ...data };
              this.store.state.profile = this.userProfile;
              if (data.role) {
                this.store.setRole(data.role);
              }
            } else {
              this.userProfile = { id: user.uid, uid: user.uid, email: user.email, role: this.store.state.activeRole || "manager" };
            }
          } catch (e) {
            console.debug("User doc fetch info:", e);
          }

          // Cache session for persistent login
          try {
            if (typeof localStorage !== 'undefined') {
              localStorage.setItem("khobgoh_auth_session", JSON.stringify(this.userProfile));
            }
          } catch (e) {}

          this.subscribeCollections();
          if (window.khobgoh?.showToast) {
            window.khobgoh.showToast(`Пайваст бо абр: ${user.email}`, "success");
          }
        } else {
          // Even without active auth, shared cloud data remains accessible with open rules
          if (!this.userProfile) {
            this.currentUser = null;
            this.store.state.currentUserEmail = null;
          }
          this.subscribeCollections();
        }
        this.store.notify();
      });

      // Start listening to cloud collections immediately
      this.subscribeCollections();
    } catch (err) {
      console.warn("Firebase background initialization deferred/offline:", err);
    }
  }

  isAuthenticated() {
    return Boolean(this.userProfile && (this.userProfile.login || this.userProfile.email));
  }

  isElevated() {
    const role = this.userProfile?.role || this.store?.state?.activeRole;
    return role === "manager" || role === "head";
  }

  subscribeCollections() {
    if (!this.fb) return;
    this.unsubscribeCollections();

    const db = this.fb.db;
    const uid = this.currentUser?.uid || "shared";

    // 1. Students collection listener (Full shared sync across all devices)
    try {
      const q = this.fb.collection(db, "students");
      const unsub = this.fb.onSnapshot(q, (snap) => {
        const remoteList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        this.store.state.students = remoteList;
        this.store.saveState();
        if (typeof window !== "undefined" && window.khobgoh?.renderApp) {
          window.khobgoh.renderApp();
        }
      }, err => console.debug("Students snapshot info:", err));
      this.unsubscribers.push(unsub);
    } catch (e) {
      console.debug("Students listener init error:", e);
    }

    // 2. Attendance collection listener (Shared across all staff)
    try {
      const q = this.fb.collection(db, "attendance");
      const unsub = this.fb.onSnapshot(q, (snap) => {
        if (!snap.empty) {
          snap.docs.forEach(d => {
            const data = d.data();
            if (data.date && data.studentId) {
              if (!this.store.state.attendance[data.date]) {
                this.store.state.attendance[data.date] = {};
              }
              this.store.state.attendance[data.date][data.studentId] = data.status || "present";
            } else {
              const date = d.id;
              if (!this.store.state.attendance[date]) {
                this.store.state.attendance[date] = {};
              }
              this.store.state.attendance[date] = { ...this.store.state.attendance[date], ...data };
            }
          });
          this.store.saveState();
        }
      }, err => console.debug("Attendance snapshot info:", err));
      this.unsubscribers.push(unsub);
    } catch (e) {
      console.debug("Attendance listener init error:", e);
    }

    // 3. Violations collection listener (Shared across all staff)
    try {
      const q = this.fb.collection(db, "violations");
      const unsub = this.fb.onSnapshot(q, (snap) => {
        const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        this.store.state.violations = list;
        this.store.saveState();
        if (typeof window !== "undefined" && window.khobgoh?.renderApp) {
          window.khobgoh.renderApp();
        }
      }, err => console.debug("Violations snapshot info:", err));
      this.unsubscribers.push(unsub);
    } catch (e) {
      console.debug("Violations listener init error:", e);
    }

    // 4. Cleanliness Inspections listener (Shared)
    try {
      const unsub = this.fb.onSnapshot(this.fb.collection(db, "cleanliness_inspections"), (snap) => {
        const cleanData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        this.store.state.cleanliness = cleanData.sort((a, b) => b.score - a.score);
        this.store.saveState();
        if (typeof window !== "undefined" && window.khobgoh?.renderApp) {
          window.khobgoh.renderApp();
        }
      }, err => console.debug("Cleanliness snapshot info:", err));
      this.unsubscribers.push(unsub);
    } catch (e) {
      console.debug("Cleanliness listener init error:", e);
    }

    // 5. Rooms collection listener (Shared room directory)
    try {
      const unsub = this.fb.onSnapshot(this.fb.collection(db, "rooms"), (snap) => {
        if (!snap.empty) {
          const roomList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
          this.store.state.rooms = roomList;
          this.store.saveState();
          if (typeof window !== "undefined" && window.khobgoh?.renderApp) {
            window.khobgoh.renderApp();
          }
        }
      }, err => console.debug("Rooms snapshot info:", err));
      this.unsubscribers.push(unsub);
    } catch (e) {
      console.debug("Rooms listener init error:", e);
    }

    // 6. Duty Roster listener (Shared weekly roster)
    try {
      const unsub = this.fb.onSnapshot(this.fb.doc(db, "settings", "roster"), (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data && Array.isArray(data.items)) {
            this.store.state.roster = data.items;
            this.store.saveState();
            if (typeof window !== "undefined" && window.khobgoh?.renderApp) {
              window.khobgoh.renderApp();
            }
          }
        }
      }, err => console.debug("Roster snapshot info:", err));
      this.unsubscribers.push(unsub);
    } catch (e) {
      console.debug("Roster listener init error:", e);
    }

    // 6b. Targeted Duty Notifications listener (ONLY for the appointed supervisor!)
    try {
      const unsub = this.fb.onSnapshot(this.fb.collection(db, "duty_notifications"), (snap) => {
        if (!this.userProfile || snap.empty) return;
        const myId = String(this.userProfile.id || this.userProfile.uid || "");
        const myLogin = String(this.userProfile.login || "").trim().toLowerCase();
        if (!myId || myId === "admin") return;

        let seenIds = [];
        try {
          seenIds = JSON.parse(localStorage.getItem("khobgoh_seen_duty_notifs") || "[]");
        } catch (e) { seenIds = []; }

        let changed = false;
        snap.docs.forEach(d => {
          const n = { id: d.id, ...d.data() };
          if (seenIds.includes(n.id)) return;
          const isTarget =
            (n.targetSupId && String(n.targetSupId) === myId) ||
            (n.targetLogin && myLogin && String(n.targetLogin).trim().toLowerCase() === myLogin);
          if (!isTarget) return;

          // Mark as seen so it only fires once for this supervisor
          seenIds.push(n.id);
          changed = true;

          const title = "🔔 Навбатдорӣ — Хобгоҳ";
          const msg = n.message || `Шумо барои рӯзи ${n.dayLabel || ''} навбатдор таъин шудед!`;

          if (typeof window !== "undefined" && window.khobgoh?.showToast) {
            window.khobgoh.showToast(msg, "info");
          }
          if (typeof navigator !== "undefined" && navigator.vibrate) {
            try { navigator.vibrate([200, 100, 200]); } catch (e) {}
          }
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            try {
              if (navigator.serviceWorker?.ready) {
                navigator.serviceWorker.ready.then(reg => {
                  reg.showNotification(title, {
                    body: msg,
                    icon: "./assets/icon-192.png",
                    badge: "./assets/icon-192.png",
                    tag: n.id
                  });
                }).catch(() => new Notification(title, { body: msg, icon: "./assets/icon-192.png" }));
              } else {
                new Notification(title, { body: msg, icon: "./assets/icon-192.png" });
              }
            } catch (e) {}
          }

          // Clean up delivered notification from Firestore
          this.fb.deleteDoc(this.fb.doc(db, "duty_notifications", n.id)).catch(() => {});
        });

        if (changed) {
          try {
            localStorage.setItem("khobgoh_seen_duty_notifs", JSON.stringify(seenIds.slice(-50)));
          } catch (e) {}
        }
      }, err => console.debug("Duty notifications info:", err));
      this.unsubscribers.push(unsub);
    } catch (e) {
      console.debug("Duty notifications init error:", e);
    }

    // 7. Activities Matrix listener
    try {
      const unsub = this.fb.onSnapshot(this.fb.collection(db, "activities"), (snap) => {
        if (!snap.empty) {
          this.store.state.activities = snap.docs.map(d => ({ id: d.id, ...d.data() }));
          this.store.saveState();
        }
      }, err => console.debug("Activities snapshot info:", err));
      this.unsubscribers.push(unsub);
    } catch (e) {
      console.debug("Activities listener init error:", e);
    }

    // 8. Metadata (Tea menu, Room leaders, Cleanliness Inspector)
    try {
      const unsub = this.fb.onSnapshot(this.fb.doc(db, "app_settings", "dormitory_meta"), (snap) => {
        if (snap.exists()) {
          const meta = snap.data();
          if (meta.tea) this.store.state.tea = meta.tea;
          if (meta.roomLeaders) this.store.state.roomLeaders = meta.roomLeaders;
          if (meta.cleanlinessInspectorId) this.store.state.cleanlinessInspectorId = meta.cleanlinessInspectorId;
          this.store.saveState();
          if (typeof window !== "undefined" && window.khobgoh?.renderApp) {
            window.khobgoh.renderApp();
          }
        }
      }, err => console.debug("Meta snapshot info:", err));
      this.unsubscribers.push(unsub);
    } catch (e) {
      console.debug("Meta listener init error:", e);
    }

    // 9. Supervisors list (Admin-provisioned credentials & staff roster)
    try {
      const q = this.fb.collection(db, "supervisors");
      const unsub = this.fb.onSnapshot(q, (snap) => {
        if (!snap.empty) {
          const sups = snap.docs.map(d => ({ id: d.id, ...d.data() }));
          this.store.state.supervisors = sups;
          // If current logged-in user is a supervisor, sync their latest role or revoke if deleted
          if (this.userProfile && this.userProfile.id !== "admin") {
            const fresh = sups.find(s => s.id === this.userProfile.id);
            if (fresh) {
              if (fresh.role && fresh.role !== this.userProfile.role) {
                this.userProfile.role = fresh.role;
                this.store.state.activeRole = fresh.role;
                try { localStorage.setItem("khobgoh_auth_session", JSON.stringify(this.userProfile)); } catch (e) {}
              }
            }
          }
          this.store.saveState();
          if (typeof window !== "undefined" && window.khobgoh?.renderApp) {
            window.khobgoh.renderApp();
          }
        }
      }, err => console.debug("Supervisors snapshot info:", err));
      this.unsubscribers.push(unsub);
    } catch (e) {
      console.debug("Supervisors listener init error:", e);
    }
  }

  unsubscribeCollections() {
    this.unsubscribers.forEach(unsub => {
      try { unsub(); } catch (e) {}
    });
    this.unsubscribers = [];
  }

  // --- Real-time Write Operations to Firestore ---
  async syncStudent(student, isDelete = false) {
    if (!this.fb) return;
    try {
      const ref = this.fb.doc(this.fb.db, "students", String(student.id));
      if (isDelete) {
        await this.fb.deleteDoc(ref);
      } else {
        await this.fb.setDoc(ref, {
          ...student,
          supervisorId: student.supervisorId || this.currentUser?.uid || "staff",
          updatedAt: this.fb.serverTimestamp()
        }, { merge: true });
      }
    } catch (e) {
      console.warn("syncStudent cloud write:", e);
    }
  }

  async syncAttendance(date, studentId, status) {
    if (!this.fb) return;
    try {
      const docId = `${date}_${studentId}`;
      await this.fb.setDoc(this.fb.doc(this.fb.db, "attendance", docId), {
        date,
        studentId,
        status,
        supervisorId: this.currentUser?.uid || "staff",
        updatedAt: this.fb.serverTimestamp()
      }, { merge: true });
    } catch (e) {
      console.warn("syncAttendance cloud write:", e);
    }
  }

  async syncViolation(violation, isResolve = false) {
    if (!this.fb) return;
    try {
      await this.fb.setDoc(this.fb.doc(this.fb.db, "violations", violation.id), {
        ...violation,
        supervisorId: violation.supervisorId || this.currentUser?.uid || "staff",
        status: isResolve ? "resolved" : (violation.status || "pending"),
        updatedAt: this.fb.serverTimestamp()
      }, { merge: true });
    } catch (e) {
      console.warn("syncViolation cloud write:", e);
    }
  }

  async deleteViolation(id) {
    if (!this.fb) return;
    try {
      await this.fb.deleteDoc(this.fb.doc(this.fb.db, "violations", id));
    } catch (e) {
      console.warn("deleteViolation cloud write:", e);
    }
  }

  async syncCleanliness(item) {
    if (!this.fb) return;
    try {
      const docKey = item.date ? `${item.date}_room_${item.room}` : `room_${item.room}`;
      await this.fb.setDoc(this.fb.doc(this.fb.db, "cleanliness_inspections", docKey), {
        ...item,
        supervisorId: this.currentUser?.uid || "staff",
        updatedAt: this.fb.serverTimestamp()
      }, { merge: true });
    } catch (e) {
      console.warn("syncCleanliness cloud write:", e);
    }
  }

  async syncRoom(room, isDelete = false) {
    if (!this.fb) return;
    try {
      const ref = this.fb.doc(this.fb.db, "rooms", String(room.id));
      if (isDelete) {
        await this.fb.deleteDoc(ref);
      } else {
        await this.fb.setDoc(ref, {
          ...room,
          updatedAt: this.fb.serverTimestamp()
        }, { merge: true });
      }
    } catch (e) {
      console.warn("syncRoom cloud write:", e);
    }
  }

  async syncRoster(roster) {
    if (!this.fb) return;
    try {
      await this.fb.setDoc(this.fb.doc(this.fb.db, "settings", "roster"), {
        items: roster,
        updatedAt: this.fb.serverTimestamp()
      }, { merge: true });
    } catch (e) {
      console.warn("syncRoster cloud write:", e);
    }
  }

  async sendDutyNotifications(dayKey, dayLabel, appointedSupervisors = []) {
    if (!this.fb || !Array.isArray(appointedSupervisors) || appointedSupervisors.length === 0) return;
    try {
      const now = Date.now();
      for (const sup of appointedSupervisors) {
        if (!sup || !sup.id) continue;
        const notifId = `duty_${dayKey}_${sup.id}_${now}`;
        await this.fb.setDoc(this.fb.doc(this.fb.db, "duty_notifications", notifId), {
          targetSupId: String(sup.id),
          targetLogin: String(sup.login || ""),
          targetName: sup.name || "",
          dayKey,
          dayLabel,
          message: `Шумо барои рӯзи ${dayLabel} навбатдор таъин шудед!`,
          createdAt: now
        });
      }
    } catch (e) {
      console.warn("sendDutyNotifications cloud write:", e);
    }
  }

  async syncActivity(item, isDelete = false) {
    if (!this.fb) return;
    try {
      const ref = this.fb.doc(this.fb.db, "activities", item.id);
      if (isDelete) {
        await this.fb.deleteDoc(ref);
      } else {
        await this.fb.setDoc(ref, {
          ...item,
          updatedAt: this.fb.serverTimestamp()
        }, { merge: true });
      }
    } catch (e) {
      console.warn("syncActivity cloud write:", e);
    }
  }

  async syncMeta(metaUpdates) {
    if (!this.fb) return;
    try {
      await this.fb.setDoc(this.fb.doc(this.fb.db, "app_settings", "dormitory_meta"), {
        ...metaUpdates,
        updatedAt: this.fb.serverTimestamp()
      }, { merge: true });
    } catch (e) {
      console.warn("syncMeta cloud write:", e);
    }
  }

  async syncSupervisor(sup, isDelete = false) {
    if (!this.fb) return;
    try {
      const ref = this.fb.doc(this.fb.db, "supervisors", String(sup.id));
      if (isDelete) {
        await this.fb.deleteDoc(ref);
      } else {
        await this.fb.setDoc(ref, {
          ...sup,
          updatedAt: this.fb.serverTimestamp()
        }, { merge: true });
      }
    } catch (e) {
      console.warn("syncSupervisor cloud write:", e);
    }
  }

  // --- Admin-Issued Login & Password Authentication ---
  async loginWithCredentials(loginInput, passwordInput) {
    const cleanLogin = String(loginInput || "").trim().toLowerCase();
    const cleanPass = String(passwordInput || "").trim();

    if (!cleanLogin || !cleanPass) {
      throw new Error("Лутфан логин ва паролро ворид кунед.");
    }

    // 1. Built-in Master Admin account
    if (cleanLogin === "admin" && cleanPass === "admin2026") {
      const adminProfile = {
        id: "admin",
        uid: "admin",
        name: "Мудир (Админ)",
        login: "admin",
        email: "admin@khobgoh.tj",
        role: "manager"
      };
      this._applySession(adminProfile);
      return adminProfile;
    }

    // 2. Check cloud Firestore `supervisors` collection first for freshest admin-issued credentials
    let candidates = Array.isArray(this.store?.state?.supervisors) ? [...this.store.state.supervisors] : [];
    try {
      if (!this.fb) {
        this.fb = await import("./firebase.js");
      }
      if (this.fb && this.fb.getDocs) {
        const snap = await this.fb.getDocs(this.fb.collection(this.fb.db, "supervisors"));
        if (!snap.empty) {
          const remoteSups = snap.docs.map(d => ({ id: d.id, ...d.data() }));
          candidates = remoteSups;
          if (this.store) {
            this.store.state.supervisors = remoteSups;
            this.store.saveState();
          }
        }
      }
    } catch (e) {
      console.debug("Cloud supervisors fetch fallback to local:", e);
    }

    const matched = candidates.find(s => {
      const sLogin = String(s.login || "").trim().toLowerCase();
      const sPass = String(s.password || "").trim();
      return sLogin && sPass && sLogin === cleanLogin && sPass === cleanPass;
    });

    if (!matched) {
      throw new Error("Логин ё парол нодуруст аст! Логин ва парол танҳо аз тарафи Админ дар бахши «Мураббиён» дода мешавад.");
    }

    const profile = {
      id: matched.id,
      uid: matched.id,
      name: matched.name || matched.login,
      login: matched.login,
      email: matched.email || matched.login,
      phone: matched.phone || "",
      role: matched.role || "supervisor"
    };

    this._applySession(profile);
    return profile;
  }

  _applySession(profile) {
    this.currentUser = profile;
    this.userProfile = profile;
    if (this.store) {
      this.store.state.activeRole = profile.role;
      this.store.state.profile = profile;
      this.store.state.currentUserEmail = profile.login || profile.email;
      this.store.state.isFirebaseConnected = true;
      this.store.saveState();
    }
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("khobgoh_auth_session", JSON.stringify(profile));
      }
      if (typeof Notification !== "undefined" && Notification.permission === "default") {
        Notification.requestPermission().catch(() => {});
      }
    } catch (e) {}
    this.subscribeCollections();
    if (this.store) {
      this.store.notify();
    }
  }

  // --- Auth & Supervisor Registration Operations ---
  async login(emailOrPhone, password) {
    if (!this.fb) {
      this.fb = await import("./firebase.js");
    }
    let cleanEmail = emailOrPhone.trim().toLowerCase();
    if (!cleanEmail.includes("@")) {
      const digits = cleanEmail.replace(/[^0-9]/g, "");
      cleanEmail = `${digits || 'user'}@khobgoh.tj`;
    }
    return await this.fb.signInWithEmailAndPassword(this.fb.auth, cleanEmail, password);
  }

  // Easy Supervisor Registration without invite code (Variant A)
  async registerSupervisorEasy({ name, contact, password }) {
    if (!this.fb) this.fb = await import("./firebase.js");

    const trimmedContact = contact.trim();
    let cleanEmail = trimmedContact.toLowerCase();
    let phone = "";
    if (cleanEmail.includes("@")) {
      phone = "";
    } else {
      phone = trimmedContact;
      const digits = trimmedContact.replace(/[^0-9]/g, "");
      cleanEmail = `${digits || 'murabbi'}@khobgoh.tj`;
    }

    let cred;
    try {
      cred = await this.fb.createUserWithEmailAndPassword(this.fb.registrationAuth || this.fb.auth, cleanEmail, password);
    } catch (e) {
      if (e.code === "auth/email-already-in-use") {
        cred = await this.fb.signInWithEmailAndPassword(this.fb.auth, cleanEmail, password);
      } else {
        throw e;
      }
    }

    const userDoc = {
      name: name.trim(),
      email: cleanEmail,
      phone: phone || "",
      role: "supervisor",
      status: "active",
      createdAt: new Date().toISOString()
    };

    try {
      await this.fb.setDoc(this.fb.doc(this.fb.db, "users", cred.user.uid), userDoc, { merge: true });
    } catch (e) {
      console.warn("Could not save to Firestore user doc, proceeding with local state:", e);
    }

    if (this.store) {
      const supExists = this.store.state.supervisors.some(s => s.email === cleanEmail || s.name === name.trim());
      if (!supExists) {
        this.store.state.supervisors.push({
          id: `sup-${Date.now()}`,
          name: name.trim(),
          phone: phone || "",
          email: cleanEmail,
          role: "supervisor",
          shift: "Рӯзона",
          rooms: []
        });
        this.store.saveState();
      }
      this.store.state.activeRole = "supervisor";
      this.store.state.currentUserEmail = cleanEmail;
      this.store.state.isFirebaseConnected = true;
    }

    this.currentUser = cred.user;
    this.userProfile = userDoc;

    try {
      localStorage.setItem("khobgoh_auth_session", JSON.stringify({
        uid: cred.user.uid,
        email: cleanEmail,
        name: name.trim(),
        role: "supervisor",
        phone: phone || ""
      }));
    } catch (e) {}

    if (this.store) {
      this.store.notify();
    }

    return cred;
  }

  async registerManager(email, password) {
    if (!this.fb) {
      this.fb = await import("./firebase.js");
    }
    return await this.fb.createUserWithEmailAndPassword(this.fb.auth, email.trim(), password);
  }

  async resetPassword(email) {
    if (!this.fb) {
      this.fb = await import("./firebase.js");
    }
    return await this.fb.sendPasswordResetEmail(this.fb.auth, email.trim());
  }

  async logout() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem("khobgoh_auth_session");
      }
    } catch (e) {}
    this.currentUser = null;
    this.userProfile = null;
    if (this.store) {
      this.store.state.currentUserEmail = null;
      this.store.state.isFirebaseConnected = false;
      this.store.notify();
    }
    if (this.fb) {
      return await this.fb.signOut(this.fb.auth);
    }
  }

  // Create an invitation for a supervisor (Manager / Head only)
  async createInvitation({ name, email, phone, roomIds }) {
    if (!this.fb || !this.currentUser) throw new Error("Аввал ба система ворид шавед.");
    if (!this.isElevated()) throw new Error("Танҳо роҳбар метавонад даъватнома созад.");

    // Generate random code KHG-XXXXXXXX
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = new Uint32Array(8);
    crypto.getRandomValues(bytes);
    let code = "KHG-";
    for (let i = 0; i < 8; i++) code += chars[bytes[i] % chars.length];

    await this.fb.setDoc(this.fb.doc(this.fb.db, "invitations", code), {
      name,
      email: email.trim().toLowerCase(),
      phone,
      roomIds,
      role: "supervisor",
      status: "pending",
      createdBy: this.currentUser.uid,
      createdAt: this.fb.serverTimestamp()
    });

    return code;
  }

  // Register a new supervisor with invite code
  async registerSupervisor({ email, code, password }) {
    if (!this.fb) this.fb = await import("./firebase.js");

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.trim().toUpperCase();

    // 1. Verify invitation in Firestore
    const invRef = this.fb.doc(this.fb.registrationDb, "invitations", cleanCode);
    const invSnap = await this.fb.getDoc(invRef);

    if (!invSnap.exists()) {
      throw new Error("Коди даъват ёфт нашуд ё нодуруст аст.");
    }

    const inv = invSnap.data();
    if (inv.status !== "pending") {
      throw new Error("Ин коди даъват қаблан истифода шудааст.");
    }

    if (String(inv.email).toLowerCase() !== cleanEmail) {
      throw new Error("Email ба ин коди даъват мувофиқат намекунад.");
    }

    // 2. Create user with registrationAuth
    let cred;
    try {
      cred = await this.fb.createUserWithEmailAndPassword(this.fb.registrationAuth, cleanEmail, password);
    } catch (e) {
      if (e.code === "auth/email-already-in-use") {
        cred = await this.fb.signInWithEmailAndPassword(this.fb.registrationAuth, cleanEmail, password);
      } else {
        throw e;
      }
    }

    // 3. Batch write user document and mark invitation used
    const batch = this.fb.writeBatch(this.fb.registrationDb);
    batch.set(this.fb.doc(this.fb.registrationDb, "users", cred.user.uid), {
      name: inv.name,
      email: inv.email,
      phone: inv.phone || "",
      role: inv.role || "supervisor",
      assignedRoomIds: inv.roomIds || [],
      inviteCode: cleanCode,
      createdAt: this.fb.serverTimestamp()
    });

    batch.update(invRef, {
      status: "used",
      uid: cred.user.uid,
      usedAt: this.fb.serverTimestamp()
    });

    await batch.commit();

    // 4. Sign out registration app and sign in main app
    await this.fb.signOut(this.fb.registrationAuth);
    return await this.login(cleanEmail, password);
  }
}

export const syncManager = new SyncManager();
