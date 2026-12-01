
/* =====================================================
   SMART CLASSROOM - AUTORISATIONS RFID

   Fichier : js/permissions.js

   Fonctionnalites :
   1. Afficher les etudiants
   2. Afficher les salles
   3. Consulter les autorisations
   4. Autoriser un etudiant dans une salle
   5. Retirer une autorisation
   6. Synchroniser avec Supabase

   Table utilisee :
   student_classroom_access

   Colonnes :
   student_id
   classroom_id
   ===================================================== */

(function () {
  "use strict";

  // ===================================================
  // 1. INITIALISATION DU MODULE
  // ===================================================

  const SC = window.SmartClassroom;

  SC.pages = SC.pages || {};

  const permissions = {};

  let studentList = [];
  let classroomList = [];
  let accessList = [];

  let selectedStudentId = "";
  let saving = false;

  // ===================================================
  // 2. FONCTIONS UTILITAIRES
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

  // Afficher une notification
  function notify(message, type = "success") {
    const element = document.getElementById(
      "notification"
    );

    if (!element) return;

    element.className = `notification ${type}`;
    element.textContent = message;
    element.classList.remove("hidden");
  }

  // ===================================================
  // 3. CHARGEMENT DES DONNEES
  // ===================================================

  permissions.load = async function () {
    const db = SC.requireSupabase();

    const [
      studentsResult,
      classroomsResult,
      accessResult
    ] = await Promise.all([

      db
        .from("students")
        .select("id,full_name,student_number,is_active")
        .order("full_name"),

      db
        .from("classrooms")
        .select("id,name")
        .order("name"),

      db
        .from("student_classroom_access")
        .select("student_id,classroom_id")

    ]);

    const results = [
      studentsResult,
      classroomsResult,
      accessResult
    ];

    const failed = results.find(
      result => result.error
    );

    if (failed) {
      throw new Error(failed.error.message);
    }

    studentList = studentsResult.data || [];
    classroomList = classroomsResult.data || [];
    accessList = accessResult.data || [];
  };

  // ===================================================
  // 4. VERIFIER UNE AUTORISATION
  // ===================================================

  permissions.hasAccess = function (
    studentId,
    classroomId
  ) {
    return accessList.some(access =>
      sameId(access.student_id, studentId) &&
      sameId(access.classroom_id, classroomId)
    );
  };

  // ===================================================
  // 5. AFFICHAGE DE LA PAGE
  // ===================================================

  permissions.render = async function () {
    const container = document.getElementById(
      "page-content"
    );

    if (!container) return;

    selectedStudentId = "";

    container.innerHTML = `
      <h2 class="page-title">
        Gestion des autorisations RFID
      </h2>

      <p class="page-description">
        Configurez les salles accessibles
        à chaque étudiant.
      </p>

      <div class="panel">

        <div class="section-header">
          <h2>Sélectionner un étudiant</h2>

          <p>
            Choisissez l'étudiant dont vous
            souhaitez gérer les autorisations.
          </p>
        </div>

        <div class="form-grid">

          <div class="form-group">
            <label for="permission-student">
              Étudiant
            </label>

            <select
              id="permission-student"
            >
              <option value="">
                Chargement...
              </option>
            </select>
          </div>

        </div>

      </div>

      <div class="panel">

        <div class="section-header">
          <h2>Autorisations par salle</h2>

          <p id="permission-description">
            Sélectionnez un étudiant.
          </p>
        </div>

        <div id="permissions-table-container">

          <div class="empty-state">
            Aucun étudiant sélectionné.
          </div>

        </div>

      </div>

    `;

    document.getElementById(
      "permission-student"
    ).addEventListener("change", event => {
      selectedStudentId = event.target.value;
      permissions.refreshTable();
    });

    document.getElementById(
      "permissions-table-container"
    ).addEventListener("click", permissions.handleClick);

    await permissions.refresh();
  };

  // ===================================================
  // 6. ACTUALISATION DES DONNEES
  // ===================================================

  permissions.refresh = async function () {
    try {
      await permissions.load();

      const select = document.getElementById(
        "permission-student"
      );

      if (!select) return;

      const previousSelection = selectedStudentId;

      select.innerHTML = `
        <option value="">
          Choisir un étudiant
        </option>

        ${studentList.map(student => `
          <option value="${escapeHTML(student.id)}">
            ${escapeHTML(student.full_name)}
            ${student.is_active ? "" : "(Désactivé)"}
          </option>
        `).join("")}
      `;

      if (
        studentList.some(student =>
          sameId(student.id, previousSelection)
        )
      ) {
        select.value = previousSelection;
      } else {
        selectedStudentId = "";
        select.value = "";
      }

      permissions.refreshTable();

    } catch (error) {
      console.error(
        "Erreur de chargement des autorisations :",
        error
      );

      notify(error.message, "error");

      const container = document.getElementById(
        "permissions-table-container"
      );

      if (container) {
        container.innerHTML = `
          <div class="notification error">
            ${escapeHTML(error.message)}
          </div>
        `;
      }
    }
  };

  // ===================================================
  // 7. TABLEAU DES AUTORISATIONS
  // ===================================================

  permissions.refreshTable = function () {
    const container = document.getElementById(
      "permissions-table-container"
    );

    const description = document.getElementById(
      "permission-description"
    );

    if (!container) return;

    if (!selectedStudentId) {
      if (description) {
        description.textContent =
          "Sélectionnez un étudiant.";
      }

      container.innerHTML = `
        <div class="empty-state">
          Aucun étudiant sélectionné.
        </div>
      `;

      return;
    }

    const student = studentList.find(
      item => sameId(item.id, selectedStudentId)
    );

    if (!student) return;

    if (description) {
      description.textContent =
        `Autorisations de ${student.full_name}`;
    }

    if (!classroomList.length) {
      container.innerHTML = `
        <div class="empty-state">
          Aucune salle enregistrée.
        </div>
      `;
      return;
    }

    const rows = classroomList.map(classroom => {
      const allowed = permissions.hasAccess(
        selectedStudentId,
        classroom.id
      );

      return `
        <tr class="permission-row">

          <td>
            <strong>
              ${escapeHTML(classroom.name)}
            </strong>
          </td>

          <td>
            <span class="badge ${
              allowed
                ? "badge-success"
                : "badge-danger"
            }">
              ${
                allowed
                  ? "Autorisé"
                  : "Non autorisé"
              }
            </span>
          </td>

          <td>
            <button
              type="button"
              class="btn ${
                allowed
                  ? "btn-danger"
                  : "btn-primary"
              } btn-small"
              data-action="${
                allowed
                  ? "revoke"
                  : "grant"
              }"
              data-classroom="${escapeHTML(classroom.id)}"
              ${saving ? "disabled" : ""}
            >
              ${
                allowed
                  ? "Retirer l'autorisation"
                  : "Autoriser"
              }
            </button>
          </td>

        </tr>
      `;
    }).join("");

    container.innerHTML = `
      <div class="table-container">

        <table>

          <thead>
            <tr>
              <th>Salle</th>
              <th>Statut</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            ${rows}
          </tbody>

        </table>

      </div>
    `;
  };

  // ===================================================
  // 8. GESTION DES BOUTONS
  // ===================================================

  permissions.handleClick = async function (event) {
    const button = event.target.closest(
      "button[data-action]"
    );

    if (!button || saving) return;

    const action = button.dataset.action;
    const classroomId = button.dataset.classroom;

    if (action === "grant") {
      await permissions.grant(classroomId);
    }

    if (action === "revoke") {
      await permissions.revoke(classroomId);
    }
  };

  // ===================================================
  // 9. AJOUTER UNE AUTORISATION
  // ===================================================

  permissions.grant = async function (classroomId) {
    if (!selectedStudentId || saving) return;

    const studentId = selectedStudentId;

    const student = studentList.find(
      item => sameId(item.id, studentId)
    );

    if (!student) {
      notify("Étudiant introuvable.", "error");
      return;
    }

    if (!student.is_active) {
      notify(
        "Cet étudiant est désactivé. Activez-le d'abord.",
        "error"
      );
      return;
    }

    saving = true;
    permissions.refreshTable();

    try {
      const db = SC.requireSupabase();

      const { error } = await db
        .from("student_classroom_access")
        .insert({
          student_id: studentId,
          classroom_id: classroomId
        });

      if (error) {
        throw error;
      }

      await permissions.load();

      notify(
        "Autorisation RFID ajoutée avec succès.",
        "success"
      );

    } catch (error) {
      console.error(
        "Erreur d'ajout d'autorisation :",
        error
      );

      notify(error.message, "error");

    } finally {
      saving = false;
      permissions.refreshTable();
    }
  };

  // ===================================================
  // 10. RETIRER UNE AUTORISATION
  // ===================================================

  permissions.revoke = async function (classroomId) {
    if (!selectedStudentId || saving) return;

    const studentId = selectedStudentId;

    const classroom = classroomList.find(
      item => sameId(item.id, classroomId)
    );

    if (!classroom) {
      notify("Salle introuvable.", "error");
      return;
    }

    const confirmed = confirm(
      `Retirer l'autorisation d'accès à la salle ${classroom.name} ?`
    );

    if (!confirmed) return;

    saving = true;
    permissions.refreshTable();

    try {
      const db = SC.requireSupabase();

      const { data, error } = await db
        .from("student_classroom_access")
        .delete()
        .eq("student_id", studentId)
        .eq("classroom_id", classroomId)
        .select("student_id");

      if (error) {
        throw error;
      }

      if (!data?.length) {
        throw new Error(
          "Aucune autorisation supprimée."
        );
      }

      await permissions.load();

      notify(
        "Autorisation RFID retirée avec succès.",
        "success"
      );

    } catch (error) {
      console.error(
        "Erreur de suppression d'autorisation :",
        error
      );

      notify(error.message, "error");

    } finally {
      saving = false;
      permissions.refreshTable();
    }
  };

  // ===================================================
  // 11. ACCES AUX DONNEES
  // ===================================================

  permissions.getAll = function () {
    return [...accessList];
  };

  // ===================================================
  // 12. ENREGISTREMENT DU MODULE
  // ===================================================

  SC.permissions = permissions;

  SC.pages.permissions = permissions.render;

})();