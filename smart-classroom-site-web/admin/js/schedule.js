
/* =====================================================
   SMART CLASSROOM - GESTION DE L'EMPLOI DU TEMPS

   Fichier : js/schedule.js

   Fonctionnalites :
   1. Afficher les seances programmees
   2. Ajouter une seance
   3. Modifier une seance
   4. Supprimer une seance
   5. Verifier les conflits d'horaires
   6. Synchroniser les donnees avec Supabase

   Convention :
   day_of_week = 0 : Dimanche
   day_of_week = 1 : Lundi
   ...
   day_of_week = 6 : Samedi
   ===================================================== */

(function () {
  "use strict";

  // ===================================================
  // 1. INITIALISATION DU MODULE
  // ===================================================

  const SC = window.SmartClassroom;

  SC.pages = SC.pages || {};

  const schedule = {};

  let sessionList = [];
  let classroomList = [];
  let teacherList = [];
  let subjectList = [];

  let editingSessionId = null;
  let saving = false;


  // ===================================================
  // 2. JOURS DE LA SEMAINE
  // ===================================================

  const DAYS = [
    "Dimanche",
    "Lundi",
    "Mardi",
    "Mercredi",
    "Jeudi",
    "Vendredi",
    "Samedi"
  ];


  // ===================================================
  // 3. FONCTIONS UTILITAIRES
  // ===================================================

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

  function sameId(a, b) {
    return String(a) === String(b);
  }

  function notify(message, type = "success") {
    const element = document.getElementById(
      "notification"
    );

    if (!element) return;

    element.className = `notification ${type}`;
    element.textContent = message;
    element.classList.remove("hidden");
  }

  function formatTime(value) {
    return String(value || "").slice(0, 5);
  }

  function minutesFromTime(value) {
    const parts = String(value || "").split(":");

    const hours = Number(parts[0]);
    const minutes = Number(parts[1]);

    return hours * 60 + minutes;
  }

  function getName(list, id, field = "name") {
    const item = list.find(
      row => sameId(row.id, id)
    );

    return item ? item[field] : "Non défini";
  }


  // ===================================================
  // 4. CHARGEMENT DES DONNEES SUPABASE
  // ===================================================

  schedule.load = async function () {
    const db = SC.requireSupabase();

    const [
      sessionsResult,
      classroomsResult,
      teachersResult,
      subjectsResult
    ] = await Promise.all([

      db
        .from("class_sessions")
        .select("*")
        .order("day_of_week", { ascending: true })
        .order("start_time", { ascending: true }),

      db
        .from("classrooms")
        .select("id,name")
        .order("name"),

      db
        .from("teachers")
        .select("id,full_name")
        .order("full_name"),

      db
        .from("subjects")
        .select("id,name")
        .order("name")

    ]);

    const results = [
      sessionsResult,
      classroomsResult,
      teachersResult,
      subjectsResult
    ];

    const failed = results.find(
      result => result.error
    );

    if (failed) {
      throw new Error(failed.error.message);
    }

    sessionList = sessionsResult.data || [];
    classroomList = classroomsResult.data || [];
    teacherList = teachersResult.data || [];
    subjectList = subjectsResult.data || [];

    return sessionList;
  };


  // ===================================================
  // 5. CREATION DES OPTIONS DES LISTES
  // ===================================================

  function createOptions(items, labelField) {
    return items.map(item => `
      <option value="${escapeHTML(item.id)}">
        ${escapeHTML(item[labelField])}
      </option>
    `).join("");
  }


  // ===================================================
  // 6. AFFICHAGE DE LA PAGE
  // ===================================================

  schedule.render = async function () {
    editingSessionId = null;

    const container = document.getElementById(
      "page-content"
    );

    if (!container) return;

    container.innerHTML = `
      <h2 class="page-title">
        Gestion de l'emploi du temps
      </h2>

      <p class="page-description">
        Planification des séances, des professeurs,
        des matières et des salles.
      </p>

      <div class="panel">

        <div class="section-header">
          <h2 id="schedule-form-title">
            Ajouter une séance
          </h2>

          <p>
            Configurez une nouvelle séance
            dans l'emploi du temps.
          </p>
        </div>

        <form
          id="schedule-form"
          class="form-grid"
        >

          <div class="form-group">
            <label for="schedule-day">
              Jour
            </label>

            <select id="schedule-day" required>
              <option value="1">Lundi</option>
              <option value="2">Mardi</option>
              <option value="3">Mercredi</option>
              <option value="4">Jeudi</option>
              <option value="5">Vendredi</option>
              <option value="6">Samedi</option>
              <option value="0">Dimanche</option>
            </select>
          </div>

          <div class="form-group">
            <label for="schedule-classroom">
              Salle
            </label>

            <select
              id="schedule-classroom"
              required
            >
              <option value="">
                Chargement...
              </option>
            </select>
          </div>

          <div class="form-group">
            <label for="schedule-subject">
              Matière
            </label>

            <select
              id="schedule-subject"
              required
            >
              <option value="">
                Chargement...
              </option>
            </select>
          </div>

          <div class="form-group">
            <label for="schedule-teacher">
              Professeur
            </label>

            <select
              id="schedule-teacher"
              required
            >
              <option value="">
                Chargement...
              </option>
            </select>
          </div>

          <div class="form-group">
            <label for="schedule-start">
              Heure de début
            </label>

            <input
              type="time"
              id="schedule-start"
              required
            >
          </div>

          <div class="form-group">
            <label for="schedule-end">
              Heure de fin
            </label>

            <input
              type="time"
              id="schedule-end"
              required
            >
          </div>

          <div class="form-group form-action">
            <button
              type="submit"
              id="schedule-save-btn"
              class="btn btn-primary"
            >
              Ajouter
            </button>
          </div>

          <div class="form-group form-action">
            <button
              type="button"
              id="schedule-cancel-btn"
              class="btn btn-secondary hidden"
            >
              Annuler
            </button>
          </div>

        </form>

        <p class="form-help">
          Deux séances ne peuvent pas occuper
          la même salle au même moment.
        </p>

      </div>

      <div class="panel">

        <div class="section-header">
          <h2>Liste des séances</h2>

          <p id="schedule-count">
            Chargement...
          </p>
        </div>

        <div id="schedule-table-container">
          <div class="loading">
            Chargement de l'emploi du temps...
          </div>
        </div>

      </div>
    `;

    // Enregistrer les evenements
    document.getElementById(
      "schedule-form"
    ).addEventListener("submit", schedule.save);

    document.getElementById(
      "schedule-cancel-btn"
    ).addEventListener("click", schedule.resetForm);

    document.getElementById(
      "schedule-table-container"
    ).addEventListener("click", schedule.handleTableClick);

    await schedule.refreshTable();
  };


  // ===================================================
  // 7. MISE A JOUR DES LISTES DEROULANTES
  // ===================================================

  function updateSelectOptions() {
    const classroomSelect = document.getElementById(
      "schedule-classroom"
    );

    const subjectSelect = document.getElementById(
      "schedule-subject"
    );

    const teacherSelect = document.getElementById(
      "schedule-teacher"
    );

    if (!classroomSelect || !subjectSelect || !teacherSelect) {
      return;
    }

    classroomSelect.innerHTML = `
      <option value="">Choisir une salle</option>
      ${createOptions(classroomList, "name")}
    `;

    subjectSelect.innerHTML = `
      <option value="">Choisir une matière</option>
      ${createOptions(subjectList, "name")}
    `;

    teacherSelect.innerHTML = `
      <option value="">Choisir un professeur</option>
      ${createOptions(teacherList, "full_name")}
    `;
  }


  // ===================================================
  // 8. AFFICHAGE DU TABLEAU
  // ===================================================

  schedule.refreshTable = async function () {
    const container = document.getElementById(
      "schedule-table-container"
    );

    if (!container) return;

    try {
      await schedule.load();

      // Sauvegarder les valeurs actuelles du formulaire
      // pour eviter de perdre une saisie en cours
      const currentValues = {};

      [
        "schedule-classroom",
        "schedule-subject",
        "schedule-teacher"
      ].forEach(id => {
        const element = document.getElementById(id);

        if (element) {
          currentValues[id] = element.value;
        }
      });

      updateSelectOptions();

      Object.entries(currentValues).forEach(([id, value]) => {
        const element = document.getElementById(id);

        if (
          element &&
          [...element.options].some(option => option.value === value)
        ) {
          element.value = value;
        }
      });

      const count = document.getElementById(
        "schedule-count"
      );

      if (count) {
        count.textContent =
          `${sessionList.length} séance(s) programmée(s)`;
      }

      if (!sessionList.length) {
        container.innerHTML = `
          <div class="empty-state">
            Aucune séance programmée.
          </div>
        `;
        return;
      }

      const rows = sessionList.map(session => `
        <tr>

          <td>
            ${escapeHTML(DAYS[Number(session.day_of_week)] || "—")}
          </td>

          <td>
            <strong>
              ${escapeHTML(
                getName(classroomList, session.classroom_id)
              )}
            </strong>
          </td>

          <td>
            ${escapeHTML(
              getName(subjectList, session.subject_id)
            )}
          </td>

          <td>
            ${escapeHTML(
              getName(teacherList, session.teacher_id, "full_name")
            )}
          </td>

          <td>
            ${escapeHTML(formatTime(session.start_time))}
          </td>

          <td>
            ${escapeHTML(formatTime(session.end_time))}
          </td>

          <td>
            <div class="table-actions">

              <button
                type="button"
                class="btn btn-secondary btn-small"
                data-action="edit"
                data-id="${escapeHTML(session.id)}"
              >
                Modifier
              </button>

              <button
                type="button"
                class="btn btn-danger btn-small"
                data-action="delete"
                data-id="${escapeHTML(session.id)}"
              >
                Supprimer
              </button>

            </div>
          </td>

        </tr>
      `).join("");

      container.innerHTML = `
        <div class="table-container">
          <table>
            <thead>
              <tr>
                <th>Jour</th>
                <th>Salle</th>
                <th>Matière</th>
                <th>Professeur</th>
                <th>Début</th>
                <th>Fin</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              ${rows}
            </tbody>
          </table>
        </div>
      `;

    } catch (error) {
      console.error("Schedule loading error:", error);

      container.innerHTML = `
        <div class="notification error">
          ${escapeHTML(error.message)}
        </div>
      `;
    }
  };


  // ===================================================
  // 9. LECTURE ET VALIDATION DU FORMULAIRE
  // ===================================================

  schedule.getFormData = function () {
    const day = Number(
      document.getElementById("schedule-day").value
    );

    const classroomId = document.getElementById(
      "schedule-classroom"
    ).value;

    const subjectId = document.getElementById(
      "schedule-subject"
    ).value;

    const teacherId = document.getElementById(
      "schedule-teacher"
    ).value;

    const startTime = document.getElementById(
      "schedule-start"
    ).value;

    const endTime = document.getElementById(
      "schedule-end"
    ).value;

    if (
      !Number.isInteger(day) ||
      day < 0 ||
      day > 6 ||
      !classroomId ||
      !subjectId ||
      !teacherId ||
      !startTime ||
      !endTime
    ) {
      throw new Error(
        "Veuillez remplir tous les champs."
      );
    }

    if (
      minutesFromTime(endTime) <=
      minutesFromTime(startTime)
    ) {
      throw new Error(
        "L'heure de fin doit être après l'heure de début."
      );
    }

    return {
      day_of_week: day,
      classroom_id: classroomId,
      subject_id: subjectId,
      teacher_id: teacherId,
      start_time: startTime,
      end_time: endTime
    };
  };


  // ===================================================
  // 10. VERIFICATION DES CONFLITS D'HORAIRES
  // ===================================================

  schedule.hasConflict = function (newSession) {
    const newStart = minutesFromTime(
      newSession.start_time
    );

    const newEnd = minutesFromTime(
      newSession.end_time
    );

    return sessionList.some(existing => {

      // Ignorer la seance actuellement modifiee
      if (
        editingSessionId !== null &&
        sameId(existing.id, editingSessionId)
      ) {
        return false;
      }

      // Verifier la meme journee
      if (
        Number(existing.day_of_week) !==
        Number(newSession.day_of_week)
      ) {
        return false;
      }

      const sameClassroom = sameId(
        existing.classroom_id,
        newSession.classroom_id
      );

      const sameTeacher = sameId(
        existing.teacher_id,
        newSession.teacher_id
      );

      // Un professeur ne peut pas etre dans deux salles
      if (!sameClassroom && !sameTeacher) {
        return false;
      }

      const existingStart = minutesFromTime(
        existing.start_time
      );

      const existingEnd = minutesFromTime(
        existing.end_time
      );

      // Chevauchement : debut A < fin B et fin A > debut B
      return (
        newStart < existingEnd &&
        newEnd > existingStart
      );
    });
  };


  // ===================================================
  // 11. AJOUTER OU MODIFIER UNE SEANCE
  // ===================================================

  schedule.save = async function (event) {
    event.preventDefault();

    if (saving) return;

    let sessionData;

    try {
      sessionData = schedule.getFormData();
    } catch (error) {
      notify(error.message, "error");
      return;
    }

    const db = SC.requireSupabase();

    const button = document.getElementById(
      "schedule-save-btn"
    );

    saving = true;
    button.disabled = true;

    const wasEditing = editingSessionId !== null;

    try {
      // Recharger les seances pour limiter les conflits
      await schedule.load();

      if (schedule.hasConflict(sessionData)) {
        throw new Error(
          "Conflit d'horaire : la salle ou le professeur est déjà occupé pendant cette période."
        );
      }

      let result;

      if (wasEditing) {

        result = await db
          .from("class_sessions")
          .update(sessionData)
          .eq("id", editingSessionId)
          .select("id")
          .single();

      } else {

        result = await db
          .from("class_sessions")
          .insert(sessionData)
          .select("id")
          .single();

      }

      if (result.error) {
        throw result.error;
      }

      schedule.resetForm();

      await schedule.refreshTable();

      notify(
        wasEditing
          ? "Séance modifiée avec succès."
          : "Séance ajoutée avec succès.",
        "success"
      );

    } catch (error) {
      console.error("Schedule save error:", error);
      notify(error.message, "error");

    } finally {
      saving = false;
      button.disabled = false;
    }
  };


  // ===================================================
  // 12. GESTION DES BOUTONS DU TABLEAU
  // ===================================================

  schedule.handleTableClick = function (event) {
    const button = event.target.closest(
      "button[data-action]"
    );

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    if (action === "edit") {
      schedule.edit(id);
    }

    if (action === "delete") {
      schedule.remove(id);
    }
  };


  // ===================================================
  // 13. MODIFIER UNE SEANCE
  // ===================================================

  schedule.edit = function (id) {
    const session = sessionList.find(
      item => sameId(item.id, id)
    );

    if (!session) {
      notify("Séance introuvable.", "error");
      return;
    }

    editingSessionId = session.id;

    document.getElementById(
      "schedule-day"
    ).value = String(session.day_of_week);

    document.getElementById(
      "schedule-classroom"
    ).value = String(session.classroom_id);

    document.getElementById(
      "schedule-subject"
    ).value = String(session.subject_id);

    document.getElementById(
      "schedule-teacher"
    ).value = String(session.teacher_id);

    document.getElementById(
      "schedule-start"
    ).value = formatTime(session.start_time);

    document.getElementById(
      "schedule-end"
    ).value = formatTime(session.end_time);

    document.getElementById(
      "schedule-form-title"
    ).textContent = "Modifier une séance";

    document.getElementById(
      "schedule-save-btn"
    ).textContent = "Enregistrer";

    document.getElementById(
      "schedule-cancel-btn"
    ).classList.remove("hidden");

    document.getElementById(
      "schedule-day"
    ).focus();
  };


  // ===================================================
  // 14. REINITIALISATION DU FORMULAIRE
  // ===================================================

  schedule.resetForm = function () {
    editingSessionId = null;

    const form = document.getElementById(
      "schedule-form"
    );

    if (!form) return;

    form.reset();

    document.getElementById(
      "schedule-form-title"
    ).textContent = "Ajouter une séance";

    document.getElementById(
      "schedule-save-btn"
    ).textContent = "Ajouter";

    document.getElementById(
      "schedule-cancel-btn"
    ).classList.add("hidden");
  };


  // ===================================================
  // 15. SUPPRIMER UNE SEANCE
  // ===================================================

  schedule.remove = async function (id) {
    const session = sessionList.find(
      item => sameId(item.id, id)
    );

    if (!session) {
      notify("Séance introuvable.", "error");
      return;
    }

    const subjectName = getName(
      subjectList,
      session.subject_id
    );

    const confirmed = confirm(
      `Voulez-vous vraiment supprimer la séance "${subjectName}" du ${DAYS[Number(session.day_of_week)]} ?`
    );

    if (!confirmed) return;

    const db = SC.requireSupabase();

    try {
      const { data, error } = await db
        .from("class_sessions")
        .delete()
        .eq("id", id)
        .select("id");

      if (error) {
        throw error;
      }

      if (!data?.length) {
        throw new Error(
          "Suppression non effectuée."
        );
      }

      await schedule.refreshTable();

      notify(
        "Séance supprimée avec succès.",
        "success"
      );

    } catch (error) {
      console.error("Schedule delete error:", error);

      notify(
        "Suppression impossible. Cette séance possède peut-être des présences enregistrées.",
        "error"
      );
    }
  };


  // ===================================================
  // 16. ACCES AUX SEANCES
  // ===================================================

  schedule.getAll = function () {
    return [...sessionList];
  };

  schedule.getById = function (id) {
    return sessionList.find(
      session => sameId(session.id, id)
    ) || null;
  };


  // ===================================================
  // 17. ENREGISTREMENT DU MODULE
  // ===================================================

  SC.schedule = schedule;

  SC.pages.schedule = schedule.render;

})();