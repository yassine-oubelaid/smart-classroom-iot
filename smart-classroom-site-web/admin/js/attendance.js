
/* =====================================================
   SMART CLASSROOM - PRESENCES ET DASHBOARD
   Fichier : js/attendance.js

   Fonctions :
   1. Live Dashboard
   2. Seance actuelle
   3. Compte a rebours
   4. Etudiants presents
   5. Historique
   6. Export CSV
   7. Actualisation automatique
   ===================================================== */

(function () {
  "use strict";

  const SC = window.SmartClassroom;
  SC.pages = SC.pages || {};

  const attendance = {};

  let refreshTimer = null;
  let countdownTimer = null;
  let activePage = null;
  let currentSessionEnd = null;
  let refreshing = false;

  // ============================================
  // 1. FONCTIONS UTILITAIRES
  // ============================================

  function escapeHTML(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      })[char]
    );
  }

  function moroccoNow() {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: SC.settings.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }).formatToParts(new Date());

    const get = type =>
      parts.find(p => p.type === type)?.value || "";

    const weekdays = [
      "Sun", "Mon", "Tue", "Wed",
      "Thu", "Fri", "Sat"
    ];

    return {
      date: `${get("year")}-${get("month")}-${get("day")}`,
      weekday: weekdays.indexOf(get("weekday")),
      time: `${get("hour")}:${get("minute")}:${get("second")}`
    };
  }

  function secondsFromTime(value) {
    const [h, m, s] = String(value || "00:00:00")
      .split(":")
      .map(Number);

    return h * 3600 + m * 60 + (s || 0);
  }

  function formatDuration(seconds) {
    seconds = Math.max(0, Math.floor(seconds));

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    return [hours, minutes, secs]
      .map(n => String(n).padStart(2, "0"))
      .join(":");
  }

  function formatDateTime(value) {
    if (!value) return "—";

    const date = new Date(value);
    if (isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat("fr-FR", {
      timeZone: SC.settings.timezone,
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(date);
  }

  function formatHour(value) {
    return value ? String(value).slice(0, 5) : "—";
  }

  function errorMessage(error) {
    return escapeHTML(
      error?.message || "Erreur de chargement des données."
    );
  }

  function getPageContainer() {
    return document.getElementById("page-content");
  }

  // ============================================
  // 2. DONNEES SUPABASE
  // ============================================

  async function loadReferenceData() {
    const db = SC.requireSupabase();

    const [
      classroomsResult,
      sessionsResult,
      teachersResult,
      subjectsResult,
      studentsResult
    ] = await Promise.all([
      db.from("classrooms").select("id,name,capacity"),
      db.from("class_sessions").select("*"),
      db.from("teachers").select("id,full_name"),
      db.from("subjects").select("id,name"),
      db.from("students").select("id,full_name")
    ]);

    const results = [
      classroomsResult,
      sessionsResult,
      teachersResult,
      subjectsResult,
      studentsResult
    ];

    const failed = results.find(r => r.error);

    if (failed) {
      throw new Error(failed.error.message);
    }

    return {
      classrooms: classroomsResult.data || [],
      sessions: sessionsResult.data || [],
      teachers: teachersResult.data || [],
      subjects: subjectsResult.data || [],
      students: studentsResult.data || []
    };
  }

  function findClassroom(data) {
    return data.classrooms.find(
      c => c.name === SC.settings.classroom
    );
  }

  function getSessionDetails(session, data) {
    if (!session) return null;

    const teacher = data.teachers.find(
      t => t.id === session.teacher_id
    );

    const subject = data.subjects.find(
      s => s.id === session.subject_id
    );

    return {
      ...session,
      teacherName: teacher?.full_name || "Non défini",
      subjectName: subject?.name || "Non définie"
    };
  }

  // ============================================
  // 3. SEANCE ACTUELLE
  // ============================================

  function getCurrentSession(data, classroom) {
    if (!classroom) return null;

    const now = moroccoNow();
    const currentSeconds = secondsFromTime(now.time);

    const sessions = data.sessions.filter(session =>
      session.classroom_id === classroom.id &&
      Number(session.day_of_week) === now.weekday &&
      secondsFromTime(session.start_time) <= currentSeconds &&
      currentSeconds < secondsFromTime(session.end_time)
    );

    if (sessions.length > 1) {
      return { conflict: true };
    }

    return getSessionDetails(sessions[0], data);
  }

  // ============================================
  // 4. PROCHAINE SEANCE
  // ============================================

  function getNextSession(data, classroom) {
    if (!classroom) return null;

    const now = moroccoNow();
    const currentSeconds = secondsFromTime(now.time);

    const candidates = data.sessions
      .filter(s => s.classroom_id === classroom.id)
      .map(session => {
        let days = (
          Number(session.day_of_week) - now.weekday + 7
        ) % 7;

        if (
          days === 0 &&
          secondsFromTime(session.start_time) <= currentSeconds
        ) {
          days = 7;
        }

        return {
          session,
          delay:
            days * 86400 +
            secondsFromTime(session.start_time) -
            currentSeconds
        };
      })
      .sort((a, b) => a.delay - b.delay);

    return candidates.length
      ? getSessionDetails(candidates[0].session, data)
      : null;
  }

  // ============================================
  // 5. COMPTE A REBOURS
  // ============================================

  function stopCountdown() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  function updateCountdown() {
    const element = document.getElementById(
      "session-countdown"
    );

    if (!element || !currentSessionEnd) return;

    const now = moroccoNow();

    const remaining =
      secondsFromTime(currentSessionEnd) -
      secondsFromTime(now.time);

    element.textContent = formatDuration(remaining);

    if (remaining <= 0) {
      currentSessionEnd = null;
      stopCountdown();
      refreshDashboard();
    }
  }

  function startCountdown(endTime) {
    stopCountdown();
    currentSessionEnd = endTime;
    updateCountdown();
    countdownTimer = setInterval(updateCountdown, 1000);
  }

  // ============================================
  // 6. PRESENCES DANS LA SALLE
  // CORRECTION PRINCIPALE
  // ============================================

  async function getPresentStudents(classroom, data) {
    if (!classroom) return [];

    // Toutes les seances appartenant a cette salle.
    // On ne filtre plus sur la seance active.

    const sessionIds = data.sessions
      .filter(s =>
        String(s.classroom_id) === String(classroom.id)
      )
      .map(s => s.id);

    if (!sessionIds.length) return [];

    const db = SC.requireSupabase();

    // Les entrees ouvertes restent visibles,
    // meme apres la fin de la seance.

    const { data: records, error } = await db
      .from("attendance")
      .select("id,student_id,entry_time,exit_time")
      .in("session_id", sessionIds)
      .is("exit_time", null)
      .order("entry_time", { ascending: true });

    if (error) {
      throw new Error(error.message);
    }

    return (records || []).map(record => {
      const student = data.students.find(
        s => s.id === record.student_id
      );

      return {
        ...record,
        studentName:
          student?.full_name || "Étudiant inconnu"
      };
    });
  }

  // ============================================
  // 7. LIVE DASHBOARD
  // ============================================

  attendance.renderDashboard = async function () {
    activePage = "dashboard";

    const container = getPageContainer();
    if (!container) return;

    stopCountdown();

    container.innerHTML = `
      <div class="loading">
        Chargement du Live Dashboard...
      </div>
    `;

    await refreshDashboard();
    attendance.startRefresh();
  };

  async function refreshDashboard() {
    if (activePage !== "dashboard" || refreshing) return;

    refreshing = true;

    try {
      const data = await loadReferenceData();

      const classroom = findClassroom(data);
      const session = getCurrentSession(data, classroom);

      if (session?.conflict) {
        stopCountdown();

        getPageContainer().innerHTML = `
          <div class="panel">
            <h2>Conflit d'emploi du temps</h2>
            <p class="page-description">
              Plusieurs séances sont programmées
              au même moment dans cette salle.
            </p>
          </div>
        `;
        return;
      }

      // CORRECTION :
      // Utilisation de la salle et non de la seance.
      const present = await getPresentStudents(
        classroom,
        data
      );

      const next = getNextSession(data, classroom);

      if (activePage !== "dashboard") return;

      const total = data.students.length;
      const capacity = classroom?.capacity ?? "—";

      const presentRows = present.length
        ? present.map(student => `
            <div class="presence-card">
              <div class="presence-name">
                ${escapeHTML(student.studentName)}
              </div>
              <div class="presence-time">
                Entrée : ${formatDateTime(student.entry_time)}
              </div>
            </div>
          `).join("")
        : `
            <div class="empty-state">
              Aucun étudiant actuellement présent dans la salle.
            </div>
          `;

      const sessionHTML = session
        ? `
          <div class="session-card">
            <h3 class="session-title">
              ${escapeHTML(session.subjectName)}
            </h3>

            <div class="session-info">
              <span>
                Professeur :
                <strong>
                  ${escapeHTML(session.teacherName)}
                </strong>
              </span>

              <span>
                Début :
                <strong>
                  ${formatHour(session.start_time)}
                </strong>
              </span>

              <span>
                Fin :
                <strong>
                  ${formatHour(session.end_time)}
                </strong>
              </span>
            </div>

            <p class="page-description">
              Temps restant de la séance
            </p>

            <div
              class="countdown"
              id="session-countdown"
            >
              00:00:00
            </div>
          </div>
        `
        : `
          <div class="session-card">
            <h3 class="session-title">
              Aucune séance en cours
            </h3>

            <p class="page-description">
              ${
                next
                  ? `Prochaine séance : ${escapeHTML(next.subjectName)}
                     avec ${escapeHTML(next.teacherName)}
                     à ${formatHour(next.start_time)}`
                  : "Aucune séance programmée."
              }
            </p>
          </div>
        `;

      const container = getPageContainer();
      if (!container) return;

      container.innerHTML = `
        <h2 class="page-title">Live Dashboard</h2>

        <p class="page-description">
          Salle ${escapeHTML(SC.settings.classroom)}
          - Présences et informations en temps réel
        </p>

        <div class="stats-grid">
          <div class="stat-card">
            <span class="stat-label">
              Étudiants inscrits
            </span>
            <strong class="stat-value">
              ${total}
            </strong>
          </div>

          <div class="stat-card">
            <span class="stat-label">
              Présents
            </span>
            <strong class="stat-value">
              ${present.length}
            </strong>
          </div>

          <div class="stat-card">
            <span class="stat-label">
              Capacité de la salle
            </span>
            <strong class="stat-value">
              ${escapeHTML(capacity)}
            </strong>
          </div>
        </div>

        ${sessionHTML}

        <div class="panel">
          <div class="section-header">
            <h2>Étudiants présents</h2>
            <p>
              Liste actualisée automatiquement toutes
              les 10 secondes.
            </p>
          </div>

          <div class="presence-list">
            ${presentRows}
          </div>
        </div>
      `;

      if (session) {
        startCountdown(session.end_time);
      } else {
        stopCountdown();
      }

    } catch (error) {
      console.error("Dashboard error:", error);

      if (activePage === "dashboard") {
        getPageContainer().innerHTML = `
          <div class="notification error">
            ${errorMessage(error)}
          </div>
        `;
      }
    } finally {
      refreshing = false;
    }
  }

  // ============================================
  // 8. ACTUALISATION AUTOMATIQUE
  // ============================================

  attendance.startRefresh = function () {
    attendance.stopRefresh();

    refreshTimer = setInterval(() => {
      if (activePage === "dashboard") {
        refreshDashboard();
      }
    }, SC.settings.refreshInterval);
  };

  attendance.stopRefresh = function () {
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
  };

  // ============================================
  // 9. HISTORIQUE DES PRESENCES
  // ============================================

  attendance.renderHistory = async function () {
    activePage = "history";

    attendance.stopRefresh();
    stopCountdown();

    const container = getPageContainer();
    if (!container) return;

    const selectedDate = moroccoNow().date;

    container.innerHTML = `
      <div class="panel">
        <div class="section-header">
          <h2>Historique des présences</h2>
          <p>
            Consultez les heures d'entrée et de sortie
            des étudiants.
          </p>
        </div>

        <form
          id="history-filter-form"
          class="history-filters"
        >
          <div class="form-group">
            <label for="history-date">Date</label>
            <input
              type="date"
              id="history-date"
              value="${selectedDate}"
              required
            >
          </div>

          <button
            type="submit"
            class="btn btn-primary"
          >
            Rechercher
          </button>

          <button
            type="button"
            id="history-export"
            class="btn btn-secondary"
          >
            Exporter CSV
          </button>
        </form>

        <div id="history-results">
          <div class="loading">
            Chargement...
          </div>
        </div>
      </div>
    `;

    const form = document.getElementById(
      "history-filter-form"
    );

    form.addEventListener("submit", event => {
      event.preventDefault();

      const date = document.getElementById(
        "history-date"
      ).value;

      loadHistory(date);
    });

    document.getElementById(
      "history-export"
    ).addEventListener("click", exportHistory);

    await loadHistory(selectedDate);
  };

  // ============================================
  // 10. RECHERCHE HISTORIQUE
  // ============================================

  let historyRecords = [];

  async function loadHistory(date) {
    const resultsElement = document.getElementById(
      "history-results"
    );

    if (!resultsElement) return;

    resultsElement.innerHTML = `
      <div class="loading">
        Chargement de l'historique...
      </div>
    `;

    try {
      const db = SC.requireSupabase();
      const data = await loadReferenceData();
      const classroom = findClassroom(data);

      if (!classroom) {
        throw new Error("Salle introuvable.");
      }

      const sessionIds = data.sessions
        .filter(s => s.classroom_id === classroom.id)
        .map(s => s.id);

      let records = [];

      if (sessionIds.length > 0) {
        const { data: rows, error } = await db
          .from("attendance")
          .select(
            "id,student_id,session_id,session_date,entry_time,exit_time"
          )
          .eq("session_date", date)
          .in("session_id", sessionIds)
          .order("entry_time", { ascending: true })
          .limit(1000);

        if (error) {
          throw new Error(error.message);
        }

        records = rows || [];
      }

      historyRecords = records.map(record => {
        const student = data.students.find(
          s => s.id === record.student_id
        );

        return {
          ...record,
          studentName:
            student?.full_name || "Étudiant inconnu"
        };
      });

      const target = document.getElementById(
        "history-results"
      );

      if (!target) return;

      if (!historyRecords.length) {
        target.innerHTML = `
          <div class="empty-state">
            Aucun enregistrement pour cette date.
          </div>
        `;
        return;
      }

      const rows = historyRecords.map(record => `
        <tr>
          <td>
            ${escapeHTML(record.studentName)}
          </td>
          <td>
            ${formatDateTime(record.entry_time)}
          </td>
          <td>
            ${
              record.exit_time
                ? formatDateTime(record.exit_time)
                : '<span class="history-pending">Dans la salle</span>'
            }
          </td>
          <td>
            ${
              record.exit_time
                ? '<span class="badge badge-neutral">Sorti</span>'
                : '<span class="badge badge-success">Présent</span>'
            }
          </td>
        </tr>
      `).join("");

      target.innerHTML = `
        <div class="table-container">
          <table>
            <thead>
              <tr>
                <th>Étudiant</th>
                <th>Heure d'entrée</th>
                <th>Heure de sortie</th>
                <th>Statut</th>
              </tr>
            </thead>

            <tbody>
              ${rows}
            </tbody>
          </table>
        </div>

        <p class="form-help">
          ${historyRecords.length} enregistrement(s).
        </p>
      `;

    } catch (error) {
      console.error("History error:", error);

      const target = document.getElementById(
        "history-results"
      );

      if (target) {
        target.innerHTML = `
          <div class="notification error">
            ${errorMessage(error)}
          </div>
        `;
      }
    }
  }

  // ============================================
  // 11. EXPORT CSV
  // ============================================

  function exportHistory() {
    if (!historyRecords.length) {
      alert("Aucune donnée à exporter.");
      return;
    }

    const csvValue = value =>
      '"' + String(value ?? "")
        .replace(/"/g, '""') + '"';

    const lines = [
      ["Étudiant", "Entrée", "Sortie", "Statut"],
      ...historyRecords.map(record => [
        record.studentName,
        formatDateTime(record.entry_time),
        formatDateTime(record.exit_time),
        record.exit_time ? "Sorti" : "Présent"
      ])
    ];

    const csv = lines
      .map(line => line.map(csvValue).join(";"))
      .join("\r\n");

    const blob = new Blob(
      ["\uFEFF" + csv],
      { type: "text/csv;charset=utf-8" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    const date = document.getElementById(
      "history-date"
    )?.value || moroccoNow().date;

    link.href = url;
    link.download = `historique_B12_${date}.csv`;
    link.click();

    URL.revokeObjectURL(url);
  }

  // ============================================
  // 12. NETTOYAGE
  // ============================================

  attendance.cleanup = function () {
    activePage = null;
    attendance.stopRefresh();
    stopCountdown();
  };

  // ============================================
  // 13. ENREGISTREMENT DES PAGES
  // ============================================

  SC.attendance = attendance;

  SC.renderDashboard = attendance.renderDashboard;
  SC.renderHistory = attendance.renderHistory;

  SC.pages.dashboard = attendance.renderDashboard;
  SC.pages.history = attendance.renderHistory;

})();
