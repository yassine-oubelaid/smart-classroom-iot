
/* =====================================================
   SMART CLASSROOM - GESTION DES PROFESSEURS

   Fichier : js/teachers.js

   Fonctionnalites :
   1. Afficher la liste des professeurs
   2. Ajouter un professeur
   3. Modifier les informations
   4. Associer une carte RFID
   5. Activer ou desactiver un professeur
   6. Supprimer un professeur
   ===================================================== */

(function () {
  "use strict";

  const SC = window.SmartClassroom;

  SC.pages = SC.pages || {};

  const teachers = {};

  let teacherList = [];
  let editingTeacherId = null;
  let saving = false;

  // ===================================================
  // 1. FONCTIONS UTILITAIRES
  // ===================================================

  // Protection contre l'injection de code HTML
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

  // Normalisation de l'identifiant RFID
  // Exemple : AA:BB:CC:DD devient AABBCCDD
  function normalizeUID(value) {
    return String(value || "")
      .replace(/[\s:-]/g, "")
      .toUpperCase();
  }

  // Affichage des notifications
  function notify(message, type = "success") {
    const element = document.getElementById(
      "notification"
    );

    if (!element) return;

    element.className = `notification ${type}`;
    element.textContent = message;
  }

  // ===================================================
  // 2. CHARGEMENT DES PROFESSEURS
  // ===================================================

  teachers.load = async function () {
    const db = SC.requireSupabase();

    const { data, error } = await db
      .from("teachers")
      .select("*")
      .order("full_name", { ascending: true });

    if (error) {
      throw new Error(error.message);
    }

    teacherList = data || [];

    return teacherList;
  };

  // ===================================================
  // 3. AFFICHAGE DE LA PAGE
  // ===================================================

  teachers.render = async function () {
    editingTeacherId = null;

    const container = document.getElementById(
      "page-content"
    );

    if (!container) return;

    container.innerHTML = `
      <h2 class="page-title">Gestion des professeurs</h2>

      <p class="page-description">
        Gestion des enseignants et de leurs cartes RFID.
      </p>

      <div class="panel">

        <div class="section-header">
          <h2 id="teacher-form-title">
            Ajouter un professeur
          </h2>

          <p>
            Enregistrez les informations d'un professeur
            dans la base de données Supabase.
          </p>
        </div>

        <form id="teacher-form" class="form-grid">

          <div class="form-group">
            <label for="teacher-name">
              Nom complet
            </label>

            <input
              type="text"
              id="teacher-name"
              placeholder="Exemple : Prof. Karim"
              maxlength="120"
              required
            >
          </div>

          <div class="form-group">
            <label for="teacher-rfid">
              RFID UID
            </label>

            <input
              type="text"
              id="teacher-rfid"
              placeholder="Exemple : AABBCCDD"
              maxlength="32"
              autocomplete="off"
              required
            >
          </div>

          <div class="form-group">
            <label for="teacher-active">
              Statut
            </label>

            <select id="teacher-active">
              <option value="true">Actif</option>
              <option value="false">Désactivé</option>
            </select>
          </div>

          <div class="form-group form-action">
            <button
              type="submit"
              id="teacher-save-btn"
              class="btn btn-primary"
            >
              Ajouter
            </button>
          </div>

          <div class="form-group form-action">
            <button
              type="button"
              id="teacher-cancel-btn"
              class="btn btn-secondary hidden"
            >
              Annuler
            </button>
          </div>

        </form>

        <p class="form-help">
          L'UID RFID doit correspondre exactement
          à la carte détectée par le lecteur RC522.
        </p>
      </div>

      <div class="panel">

        <div class="section-header">
          <h2>Liste des professeurs</h2>

          <p id="teachers-count">
            Chargement...
          </p>
        </div>

        <div id="teachers-table-container">
          <div class="loading">
            Chargement des professeurs...
          </div>
        </div>

      </div>
    `;

    // Evenements du formulaire
    document.getElementById(
      "teacher-form"
    ).addEventListener("submit", teachers.save);

    document.getElementById(
      "teacher-cancel-btn"
    ).addEventListener("click", teachers.resetForm);

    // Gestion centralisee des boutons Modifier/Supprimer
    document.getElementById(
      "teachers-table-container"
    ).addEventListener("click", teachers.handleTableClick);

    await teachers.refreshTable();
  };

  // ===================================================
  // 4. ACTUALISATION DU TABLEAU
  // ===================================================

  teachers.refreshTable = async function () {
    const container = document.getElementById(
      "teachers-table-container"
    );

    if (!container) return;

    try {
      await teachers.load();

      const count = document.getElementById(
        "teachers-count"
      );

      if (count) {
        count.textContent =
          `${teacherList.length} professeur(s) enregistré(s)`;
      }

      if (!teacherList.length) {
        container.innerHTML = `
          <div class="empty-state">
            Aucun professeur enregistré.
          </div>
        `;
        return;
      }

      const rows = teacherList.map(teacher => `
        <tr>

          <td>
            <strong>
              ${escapeHTML(teacher.full_name)}
            </strong>
          </td>

          <td>
            <code>
              ${escapeHTML(teacher.rfid_uid || "—")}
            </code>
          </td>

          <td>
            <span class="badge ${
              teacher.is_active
                ? "badge-success"
                : "badge-danger"
            }">
              ${
                teacher.is_active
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
                data-id="${escapeHTML(teacher.id)}"
              >
                Modifier
              </button>

              <button
                type="button"
                class="btn btn-danger btn-small"
                data-action="delete"
                data-id="${escapeHTML(teacher.id)}"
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
      console.error("Teachers loading error:", error);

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
  // 5. LECTURE ET VALIDATION DU FORMULAIRE
  // ===================================================

  teachers.getFormData = function () {
    const fullName = document.getElementById(
      "teacher-name"
    ).value.trim();

    const rfidUID = normalizeUID(
      document.getElementById("teacher-rfid").value
    );

    const isActive = document.getElementById(
      "teacher-active"
    ).value === "true";

    if (!fullName) {
      throw new Error(
        "Veuillez saisir le nom du professeur."
      );
    }

    if (!rfidUID) {
      throw new Error(
        "Veuillez saisir l'UID RFID."
      );
    }

    if (!/^[0-9A-F]{8,20}$/.test(rfidUID)) {
      throw new Error(
        "UID RFID invalide : 8 à 20 caractères hexadécimaux."
      );
    }

    return {
      full_name: fullName,
      rfid_uid: rfidUID,
      is_active: isActive
    };
  };

  // ===================================================
  // 6. AJOUTER OU MODIFIER UN PROFESSEUR
  // ===================================================

  teachers.save = async function (event) {
    event.preventDefault();

    if (saving) return;

    let teacherData;

    try {
      teacherData = teachers.getFormData();
    } catch (error) {
      notify(error.message, "error");
      return;
    }

    const db = SC.requireSupabase();

    const button = document.getElementById(
      "teacher-save-btn"
    );

    saving = true;
    button.disabled = true;

    const wasEditing = Boolean(editingTeacherId);

    try {
      let result;

      if (editingTeacherId) {

        // Modifier un professeur
        result = await db
          .from("teachers")
          .update(teacherData)
          .eq("id", editingTeacherId)
          .select("id")
          .single();

      } else {

        // Ajouter un professeur
        result = await db
          .from("teachers")
          .insert(teacherData)
          .select("id")
          .single();

      }

      if (result.error) {
        throw new Error(result.error.message);
      }

      teachers.resetForm();

      await teachers.refreshTable();

      notify(
        wasEditing
          ? "Professeur modifié avec succès."
          : "Professeur ajouté avec succès.",
        "success"
      );

    } catch (error) {
      console.error("Teacher save error:", error);

      if (error.code === "23505") {
        notify(
          "Cet UID RFID existe déjà.",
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
  // 7. GESTION DES ACTIONS DU TABLEAU
  // ===================================================

  teachers.handleTableClick = function (event) {
    const button = event.target.closest(
      "button[data-action]"
    );

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    if (action === "edit") {
      teachers.edit(id);
    }

    if (action === "delete") {
      teachers.remove(id);
    }
  };

  // ===================================================
  // 8. MODIFICATION D'UN PROFESSEUR
  // ===================================================

  teachers.edit = function (id) {
    const teacher = teacherList.find(
      item => String(item.id) === String(id)
    );

    if (!teacher) {
      notify("Professeur introuvable.", "error");
      return;
    }

    editingTeacherId = teacher.id;

    document.getElementById(
      "teacher-name"
    ).value = teacher.full_name || "";

    document.getElementById(
      "teacher-rfid"
    ).value = teacher.rfid_uid || "";

    document.getElementById(
      "teacher-active"
    ).value = String(teacher.is_active);

    document.getElementById(
      "teacher-form-title"
    ).textContent = "Modifier un professeur";

    document.getElementById(
      "teacher-save-btn"
    ).textContent = "Enregistrer";

    document.getElementById(
      "teacher-cancel-btn"
    ).classList.remove("hidden");

    document.getElementById(
      "teacher-name"
    ).focus();
  };

  // ===================================================
  // 9. REINITIALISATION DU FORMULAIRE
  // ===================================================

  teachers.resetForm = function () {
    editingTeacherId = null;

    const form = document.getElementById(
      "teacher-form"
    );

    if (!form) return;

    form.reset();

    document.getElementById(
      "teacher-active"
    ).value = "true";

    document.getElementById(
      "teacher-form-title"
    ).textContent = "Ajouter un professeur";

    document.getElementById(
      "teacher-save-btn"
    ).textContent = "Ajouter";

    document.getElementById(
      "teacher-cancel-btn"
    ).classList.add("hidden");
  };

  // ===================================================
  // 10. SUPPRESSION D'UN PROFESSEUR
  // ===================================================

  teachers.remove = async function (id) {
    const teacher = teacherList.find(
      item => String(item.id) === String(id)
    );

    if (!teacher) {
      notify("Professeur introuvable.", "error");
      return;
    }

    const confirmed = confirm(
      `Voulez-vous vraiment supprimer ${teacher.full_name} ?`
    );

    if (!confirmed) return;

    const db = SC.requireSupabase();

    try {
      const { data, error } = await db
        .from("teachers")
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

      await teachers.refreshTable();

      notify(
        "Professeur supprimé avec succès.",
        "success"
      );

    } catch (error) {
      console.error("Teacher delete error:", error);

      notify(
        "Suppression impossible. Ce professeur est peut-être associé à des séances. Désactivez-le pour conserver l'historique.",
        "error"
      );
    }
  };

  // ===================================================
  // 11. ACCES AUX DONNEES DES PROFESSEURS
  // ===================================================

  teachers.getAll = function () {
    return [...teacherList];
  };

  teachers.getById = function (id) {
    return teacherList.find(
      teacher => String(teacher.id) === String(id)
    ) || null;
  };

  // ===================================================
  // 12. ENREGISTREMENT DE LA PAGE
  // ===================================================

  SC.teachers = teachers;

  SC.pages.teachers = teachers.render;

})();