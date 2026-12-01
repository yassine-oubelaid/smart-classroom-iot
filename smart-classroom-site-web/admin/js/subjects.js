
/* =====================================================
   SMART CLASSROOM - GESTION DES MATIERES

   Fichier : js/subjects.js

   Fonctionnalites :
   1. Afficher les matieres
   2. Ajouter une matiere
   3. Modifier une matiere
   4. Supprimer une matiere
   5. Synchroniser les informations avec Supabase
   ===================================================== */

(function () {
  "use strict";

  // ===================================================
  // 1. INITIALISATION DU MODULE
  // ===================================================

  const SC = window.SmartClassroom;

  SC.pages = SC.pages || {};

  const subjects = {};

  let subjectList = [];
  let editingSubjectId = null;
  let saving = false;


  // ===================================================
  // 2. PROTECTION DES DONNEES HTML
  // ===================================================

  // Eviter l'injection de code HTML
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
  // 3. AFFICHAGE DES NOTIFICATIONS
  // ===================================================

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
  // 4. CHARGEMENT DES MATIERES
  // ===================================================

  subjects.load = async function () {
    const db = SC.requireSupabase();

    const { data, error } = await db
      .from("subjects")
      .select("id,name")
      .order("name", {
        ascending: true
      });

    if (error) {
      throw new Error(error.message);
    }

    subjectList = data || [];

    return subjectList;
  };


  // ===================================================
  // 5. AFFICHAGE DE LA PAGE
  // ===================================================

  subjects.render = async function () {
    editingSubjectId = null;

    const container = document.getElementById(
      "page-content"
    );

    if (!container) return;

    container.innerHTML = `
      <h2 class="page-title">
        Gestion des matières
      </h2>

      <p class="page-description">
        Ajoutez et gérez les matières enseignées
        dans votre établissement.
      </p>

      <!-- Formulaire d'ajout ou de modification -->

      <div class="panel">

        <div class="section-header">
          <h2 id="subject-form-title">
            Ajouter une matière
          </h2>

          <p>
            Enregistrez une matière dans la base
            de données Supabase.
          </p>
        </div>

        <form
          id="subject-form"
          class="form-grid"
        >

          <div class="form-group">

            <label for="subject-name">
              Nom de la matière
            </label>

            <input
              type="text"
              id="subject-name"
              placeholder="Exemple : Réseaux IoT"
              maxlength="150"
              required
            >

          </div>

          <div class="form-group form-action">

            <button
              type="submit"
              class="btn btn-primary"
              id="subject-save-btn"
            >
              Ajouter
            </button>

          </div>

          <div class="form-group form-action">

            <button
              type="button"
              class="btn btn-secondary hidden"
              id="subject-cancel-btn"
            >
              Annuler
            </button>

          </div>

        </form>

      </div>

      <!-- Tableau des matieres -->

      <div class="panel">

        <div class="section-header">

          <h2>Liste des matières</h2>

          <p id="subjects-count">
            Chargement...
          </p>

        </div>

        <div id="subjects-table-container">

          <div class="loading">
            Chargement des matières...
          </div>

        </div>

      </div>
    `;

    // Enregistrer le formulaire
    document.getElementById(
      "subject-form"
    ).addEventListener("submit", subjects.save);

    // Bouton Annuler
    document.getElementById(
      "subject-cancel-btn"
    ).addEventListener("click", subjects.resetForm);

    // Boutons Modifier et Supprimer
    document.getElementById(
      "subjects-table-container"
    ).addEventListener(
      "click",
      subjects.handleTableClick
    );

    await subjects.refreshTable();
  };


  // ===================================================
  // 6. ACTUALISATION DU TABLEAU
  // ===================================================

  subjects.refreshTable = async function () {
    const container = document.getElementById(
      "subjects-table-container"
    );

    if (!container) return;

    try {
      await subjects.load();

      const count = document.getElementById(
        "subjects-count"
      );

      if (count) {
        count.textContent =
          `${subjectList.length} matière(s) enregistrée(s)`;
      }

      if (!subjectList.length) {
        container.innerHTML = `
          <div class="empty-state">
            Aucune matière enregistrée.
          </div>
        `;
        return;
      }

      const rows = subjectList.map(subject => `
        <tr>

          <td>
            <strong>
              ${escapeHTML(subject.name)}
            </strong>
          </td>

          <td>
            <div class="table-actions">

              <button
                type="button"
                class="btn btn-secondary btn-small"
                data-action="edit"
                data-id="${escapeHTML(subject.id)}"
              >
                Modifier
              </button>

              <button
                type="button"
                class="btn btn-danger btn-small"
                data-action="delete"
                data-id="${escapeHTML(subject.id)}"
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
                <th>Nom de la matière</th>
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
      console.error(
        "Erreur de chargement des matières :",
        error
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
  // 7. LECTURE DU FORMULAIRE
  // ===================================================

  subjects.getFormData = function () {
    const name = document.getElementById(
      "subject-name"
    ).value.trim();

    if (!name) {
      throw new Error(
        "Veuillez saisir le nom de la matière."
      );
    }

    return {
      name: name
    };
  };


  // ===================================================
  // 8. AJOUT OU MODIFICATION D'UNE MATIERE
  // ===================================================

  subjects.save = async function (event) {
    event.preventDefault();

    if (saving) return;

    let subjectData;

    try {
      subjectData = subjects.getFormData();
    } catch (error) {
      notify(error.message, "error");
      return;
    }

    const db = SC.requireSupabase();

    const button = document.getElementById(
      "subject-save-btn"
    );

    saving = true;
    button.disabled = true;

    const wasEditing = editingSubjectId !== null;

    try {
      let result;

      if (wasEditing) {

        // Modifier une matiere existante
        result = await db
          .from("subjects")
          .update(subjectData)
          .eq("id", editingSubjectId)
          .select("id")
          .single();

      } else {

        // Ajouter une nouvelle matiere
        result = await db
          .from("subjects")
          .insert(subjectData)
          .select("id")
          .single();

      }

      if (result.error) {
        throw result.error;
      }

      subjects.resetForm();

      await subjects.refreshTable();

      notify(
        wasEditing
          ? "Matière modifiée avec succès."
          : "Matière ajoutée avec succès.",
        "success"
      );

    } catch (error) {
      console.error(
        "Erreur d'enregistrement :",
        error
      );

      if (error.code === "23505") {
        notify(
          "Cette matière existe déjà.",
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

  subjects.handleTableClick = function (event) {
    const button = event.target.closest(
      "button[data-action]"
    );

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    if (action === "edit") {
      subjects.edit(id);
    }

    if (action === "delete") {
      subjects.remove(id);
    }
  };


  // ===================================================
  // 10. MODIFIER UNE MATIERE
  // ===================================================

  subjects.edit = function (id) {
    const subject = subjectList.find(
      item => String(item.id) === String(id)
    );

    if (!subject) {
      notify(
        "Matière introuvable.",
        "error"
      );
      return;
    }

    editingSubjectId = subject.id;

    document.getElementById(
      "subject-name"
    ).value = subject.name || "";

    document.getElementById(
      "subject-form-title"
    ).textContent = "Modifier une matière";

    document.getElementById(
      "subject-save-btn"
    ).textContent = "Enregistrer";

    document.getElementById(
      "subject-cancel-btn"
    ).classList.remove("hidden");

    document.getElementById(
      "subject-name"
    ).focus();
  };


  // ===================================================
  // 11. REINITIALISATION DU FORMULAIRE
  // ===================================================

  subjects.resetForm = function () {
    editingSubjectId = null;

    const form = document.getElementById(
      "subject-form"
    );

    if (!form) return;

    form.reset();

    document.getElementById(
      "subject-form-title"
    ).textContent = "Ajouter une matière";

    document.getElementById(
      "subject-save-btn"
    ).textContent = "Ajouter";

    document.getElementById(
      "subject-cancel-btn"
    ).classList.add("hidden");
  };


  // ===================================================
  // 12. SUPPRIMER UNE MATIERE
  // ===================================================

  subjects.remove = async function (id) {
    const subject = subjectList.find(
      item => String(item.id) === String(id)
    );

    if (!subject) {
      notify(
        "Matière introuvable.",
        "error"
      );
      return;
    }

    const confirmed = confirm(
      `Voulez-vous vraiment supprimer la matière "${subject.name}" ?`
    );

    if (!confirmed) return;

    const db = SC.requireSupabase();

    try {
      const { data, error } = await db
        .from("subjects")
        .delete()
        .eq("id", id)
        .select("id");

      if (error) {
        throw error;
      }

      if (!data || !data.length) {
        throw new Error(
          "La suppression n'a pas été effectuée."
        );
      }

      await subjects.refreshTable();

      notify(
        "Matière supprimée avec succès.",
        "success"
      );

    } catch (error) {
      console.error(
        "Erreur de suppression :",
        error
      );

      notify(
        "Suppression impossible. Cette matière est peut-être associée à des séances. Modifiez d'abord l'emploi du temps.",
        "error"
      );
    }
  };


  // ===================================================
  // 13. ACCES AUX MATIERES
  // ===================================================

  subjects.getAll = function () {
    return [...subjectList];
  };

  subjects.getById = function (id) {
    return subjectList.find(
      subject => String(subject.id) === String(id)
    ) || null;
  };


  // ===================================================
  // 14. ENREGISTREMENT DU MODULE
  // ===================================================

  SC.subjects = subjects;

  SC.pages.subjects = subjects.render;

})();
