
/* =====================================================
   SMART CLASSROOM - GESTION DES ETUDIANTS

   Fichier : js/students.js

   Fonctionnalites :
   1. Afficher les etudiants
   2. Ajouter un etudiant
   3. Modifier ses informations
   4. Supprimer un etudiant
   5. Activer ou desactiver son acces general
   6. Associer une carte RFID
   ===================================================== */

(function () {
  "use strict";

  const SC = window.SmartClassroom;

  SC.pages = SC.pages || {};

  const students = {};

  let studentList = [];
  let editingStudentId = null;
  let saving = false;

  // ===================================================
  // 1. PROTECTION DES TEXTES HTML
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

  // ===================================================
  // 2. NORMALISATION DE L'UID RFID
  // ===================================================

  // Exemple : 11:22:33:44 devient 11223344
  function normalizeUID(value) {
    return String(value || "")
      .replace(/[\s:-]/g, "")
      .toUpperCase();
  }

  // ===================================================
  // 3. AFFICHAGE DES MESSAGES
  // ===================================================

  function notify(message, type = "success") {
    const element = document.getElementById(
      "notification"
    );

    if (!element) return;

    element.className = `notification ${type}`;
    element.textContent = message;
    element.classList.remove("hidden");

    // Pas de suppression automatique pendant une saisie
  }

  // ===================================================
  // 4. CHARGEMENT DES ETUDIANTS
  // ===================================================

  students.load = async function () {
    const db = SC.requireSupabase();

    const { data, error } = await db
      .from("students")
      .select(
        "id,full_name,student_number,rfid_uid,is_active,created_at"
      )
      .order("full_name", {
        ascending: true
      });

    if (error) {
      throw new Error(error.message);
    }

    studentList = data || [];

    return studentList;
  };

  // ===================================================
  // 5. CONSTRUCTION DE LA PAGE
  // ===================================================

  students.render = async function () {
    const container = document.getElementById(
      "page-content"
    );

    if (!container) return;

    editingStudentId = null;

    container.innerHTML = `
      <h2 class="page-title">Gestion des étudiants</h2>

      <p class="page-description">
        Ajouter, modifier ou supprimer des étudiants
        et leurs cartes RFID.
      </p>

      <div class="panel">

        <div class="section-header">
          <h2 id="student-form-title">
            Ajouter un étudiant
          </h2>

          <p>
            Enregistrez les informations de l'étudiant
            dans Supabase.
          </p>
        </div>

        <form id="student-form" class="form-grid">

          <div class="form-group">
            <label for="student-name">
              Nom complet
            </label>

            <input
              type="text"
              id="student-name"
              placeholder="Nom et prénom"
              maxlength="120"
              required
            >
          </div>

          <div class="form-group">
            <label for="student-number">
              Matricule
            </label>

            <input
              type="text"
              id="student-number"
              placeholder="Exemple : ST002"
              maxlength="50"
              required
            >
          </div>

          <div class="form-group">
            <label for="student-rfid">
              RFID UID
            </label>

            <input
              type="text"
              id="student-rfid"
              placeholder="Exemple : 11223344"
              maxlength="32"
              autocomplete="off"
              required
            >
          </div>

          <div class="form-group">
            <label for="student-active">
              Accès général
            </label>

            <select id="student-active">
              <option value="true">
                Actif
              </option>

              <option value="false">
                Désactivé
              </option>
            </select>
          </div>

          <div class="form-group form-action">
            <button
              type="submit"
              class="btn btn-primary"
              id="student-save-btn"
            >
              Ajouter
            </button>
          </div>

          <div class="form-group form-action">
            <button
              type="button"
              class="btn btn-secondary hidden"
              id="student-cancel-btn"
            >
              Annuler
            </button>
          </div>

        </form>

        <p class="form-help">
          Le numéro RFID doit correspondre à la carte
          utilisée dans Wokwi ou avec le lecteur réel.
          Exemple : 11:22:33:44 devient 11223344.
        </p>

      </div>

      <div class="panel">

        <div class="section-header">
          <h2>Liste des étudiants</h2>
          <p id="students-count">
            Chargement...
          </p>
        </div>

        <div id="students-table-container">
          <div class="loading">
            Chargement des étudiants...
          </div>
        </div>

      </div>
    `;

    // Gestion des evenements
    document.getElementById(
      "student-form"
    ).addEventListener("submit", students.save);

    document.getElementById(
      "student-cancel-btn"
    ).addEventListener("click", students.resetForm);

    document.getElementById(
      "students-table-container"
    ).addEventListener("click", students.handleTableClick);

    await students.refreshTable();
  };

  // ===================================================
  // 6. ACTUALISATION DU TABLEAU
  // ===================================================

  students.refreshTable = async function () {
    const container = document.getElementById(
      "students-table-container"
    );

    if (!container) return;

    try {
      await students.load();

      const count = document.getElementById(
        "students-count"
      );

      if (count) {
        count.textContent =
          `${studentList.length} étudiant(s) enregistré(s)`;
      }

      if (!studentList.length) {
        container.innerHTML = `
          <div class="empty-state">
            Aucun étudiant enregistré.
          </div>
        `;
        return;
      }

      const rows = studentList.map(student => `
        <tr>
          <td>
            <strong>
              ${escapeHTML(student.full_name)}
            </strong>
          </td>

          <td>
            ${escapeHTML(student.student_number)}
          </td>

          <td>
            <code>${escapeHTML(student.rfid_uid)}</code>
          </td>

          <td>
            <span class="badge ${
              student.is_active
                ? "badge-success"
                : "badge-danger"
            }">
              ${
                student.is_active
                  ? "Actif"
                  : "Désactivé"
              }
            </span>
          </td>

          <td>
            <div class="table-actions">

              <button
                type="button"
                class="btn btn-secondary btn-small"
                data-action="edit"
                data-id="${escapeHTML(student.id)}"
              >
                Modifier
              </button>

              <button
                type="button"
                class="btn btn-danger btn-small"
                data-action="delete"
                data-id="${escapeHTML(student.id)}"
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
                <th>Nom complet</th>
                <th>Matricule</th>
                <th>RFID UID</th>
                <th>Statut</th>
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
      console.error("Students loading error:", error);

      container.innerHTML = `
        <div class="notification error">
          ${escapeHTML(error.message)}
        </div>
      `;
    }
  };

  // ===================================================
  // 7. LECTURE DES INFORMATIONS DU FORMULAIRE
  // ===================================================

  students.getFormData = function () {
    const fullName = document.getElementById(
      "student-name"
    ).value.trim();

    const studentNumber = document.getElementById(
      "student-number"
    ).value.trim();

    const rfidUID = normalizeUID(
      document.getElementById("student-rfid").value
    );

    const isActive = document.getElementById(
      "student-active"
    ).value === "true";

    if (!fullName || !studentNumber || !rfidUID) {
      throw new Error(
        "Veuillez remplir tous les champs obligatoires."
      );
    }

    if (!/^[0-9A-F]{8,20}$/.test(rfidUID)) {
      throw new Error(
        "RFID UID invalide. Utilisez 8 à 20 caractères hexadécimaux."
      );
    }

    return {
      full_name: fullName,
      student_number: studentNumber,
      rfid_uid: rfidUID,
      is_active: isActive
    };
  };

  // ===================================================
  // 8. AJOUTER OU MODIFIER UN ETUDIANT
  // ===================================================

  students.save = async function (event) {
    event.preventDefault();

    if (saving) return;

    let studentData;

    try {
      studentData = students.getFormData();
    } catch (error) {
      notify(error.message, "error");
      return;
    }

    const db = SC.requireSupabase();

    const button = document.getElementById(
      "student-save-btn"
    );

    saving = true;
    button.disabled = true;

    const wasEditing = Boolean(editingStudentId);

    try {
      let result;

      if (editingStudentId) {
        // Modifier un etudiant existant
        result = await db
          .from("students")
          .update(studentData)
          .eq("id", editingStudentId)
          .select("id")
          .single();
      } else {
        // Ajouter un nouvel etudiant
        result = await db
          .from("students")
          .insert(studentData)
          .select("id")
          .single();
      }

      if (result.error) {
        throw new Error(result.error.message);
      }

      students.resetForm();

      await students.refreshTable();

      notify(
        wasEditing
          ? "Étudiant modifié avec succès."
          : "Étudiant ajouté avec succès.",
        "success"
      );

    } catch (error) {
      console.error("Student save error:", error);

      if (error.code === "23505") {
        notify(
          "Ce matricule ou cet UID RFID existe déjà.",
          "error"
        );
      } else {
        notify(error.message, "error");
      }

    } finally {
      saving = false;
      button.disabled = false;
    }
  };

  // ===================================================
  // 9. GESTION DES BOUTONS DU TABLEAU
  // ===================================================

  students.handleTableClick = function (event) {
    const button = event.target.closest(
      "button[data-action]"
    );

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    if (action === "edit") {
      students.edit(id);
    }

    if (action === "delete") {
      students.remove(id);
    }
  };

  // ===================================================
  // 10. MODIFIER UN ETUDIANT
  // ===================================================

  students.edit = function (id) {
    const student = studentList.find(
      item => item.id === id
    );

    if (!student) {
      notify("Étudiant introuvable.", "error");
      return;
    }

    editingStudentId = id;

    document.getElementById(
      "student-name"
    ).value = student.full_name || "";

    document.getElementById(
      "student-number"
    ).value = student.student_number || "";

    document.getElementById(
      "student-rfid"
    ).value = student.rfid_uid || "";

    document.getElementById(
      "student-active"
    ).value = String(student.is_active);

    document.getElementById(
      "student-form-title"
    ).textContent = "Modifier un étudiant";

    document.getElementById(
      "student-save-btn"
    ).textContent = "Enregistrer";

    document.getElementById(
      "student-cancel-btn"
    ).classList.remove("hidden");

    document.getElementById(
      "student-name"
    ).focus();
  };

  // ===================================================
  // 11. REINITIALISATION DU FORMULAIRE
  // ===================================================

  students.resetForm = function () {
    editingStudentId = null;

    const form = document.getElementById(
      "student-form"
    );

    if (!form) return;

    form.reset();

    document.getElementById(
      "student-active"
    ).value = "true";

    document.getElementById(
      "student-form-title"
    ).textContent = "Ajouter un étudiant";

    document.getElementById(
      "student-save-btn"
    ).textContent = "Ajouter";

    document.getElementById(
      "student-cancel-btn"
    ).classList.add("hidden");
  };

  // ===================================================
  // 12. SUPPRIMER UN ETUDIANT
  // ===================================================

  students.remove = async function (id) {
    const student = studentList.find(
      item => item.id === id
    );

    if (!student) {
      notify("Étudiant introuvable.", "error");
      return;
    }

    const confirmed = confirm(
      `Voulez-vous vraiment supprimer ${student.full_name} ?`
    );

    if (!confirmed) return;

    const db = SC.requireSupabase();

    try {
      const { data, error } = await db
        .from("students")
        .delete()
        .eq("id", id)
        .select("id");

      if (error) {
        throw new Error(error.message);
      }

      if (!data?.length) {
        throw new Error(
          "Suppression non effectuée."
        );
      }

      await students.refreshTable();

      notify(
        "Étudiant supprimé avec succès.",
        "success"
      );

    } catch (error) {
      console.error("Student delete error:", error);

      notify(
        "Suppression impossible. Cet étudiant possède peut-être des présences enregistrées. Désactivez son accès pour conserver l'historique.",
        "error"
      );
    }
  };

  // ===================================================
  // 13. ACCES AUX INFORMATIONS DES ETUDIANTS
  // ===================================================

  students.getAll = function () {
    return [...studentList];
  };

  students.getById = function (id) {
    return studentList.find(
      student => student.id === id
    ) || null;
  };

  // ===================================================
  // 14. ENREGISTREMENT DE LA PAGE
  // ===================================================

  SC.students = students;
  SC.pages.students = students.render;

})();