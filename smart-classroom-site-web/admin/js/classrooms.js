
/* =====================================================
   SMART CLASSROOM - GESTION DES SALLES

   Fichier : js/classrooms.js

   Fonctionnalites :
   1. Afficher les salles
   2. Ajouter une salle
   3. Modifier une salle
   4. Definir la capacite de la salle
   5. Supprimer une salle
   6. Synchroniser les donnees avec Supabase
   ===================================================== */

(function () {
  "use strict";

  // ===================================================
  // 1. INITIALISATION DU MODULE
  // ===================================================

  const SC = window.SmartClassroom;

  SC.pages = SC.pages || {};

  const classrooms = {};

  let classroomList = [];
  let editingClassroomId = null;
  let saving = false;


  // ===================================================
  // 2. FONCTIONS UTILITAIRES
  // ===================================================

  // Protection des donnees affichees en HTML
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

  // Afficher un message a l'administrateur
  function notify(message, type = "success") {
    const element = document.getElementById(
      "notification"
    );

    if (!element) return;

    element.className = `notification ${type}`;
    element.textContent = message;
    element.classList.remove("hidden");
  }

  // Eviter les erreurs de comparaison entre ID
  function sameId(a, b) {
    return String(a) === String(b);
  }


  // ===================================================
  // 3. CHARGEMENT DES SALLES
  // ===================================================

  classrooms.load = async function () {
    const db = SC.requireSupabase();

    const { data, error } = await db
      .from("classrooms")
      .select("id,name,capacity")
      .order("name", {
        ascending: true
      });

    if (error) {
      throw new Error(error.message);
    }

    classroomList = data || [];

    return classroomList;
  };


  // ===================================================
  // 4. AFFICHAGE DE LA PAGE
  // ===================================================

  classrooms.render = async function () {
    editingClassroomId = null;

    const container = document.getElementById(
      "page-content"
    );

    if (!container) return;

    container.innerHTML = `
      <h2 class="page-title">
        Gestion des salles
      </h2>

      <p class="page-description">
        Ajoutez et gérez les salles utilisées
        par le système Smart Classroom.
      </p>

      <!-- Formulaire d'ajout ou de modification -->

      <div class="panel">

        <div class="section-header">
          <h2 id="classroom-form-title">
            Ajouter une salle
          </h2>

          <p>
            Enregistrez le nom et la capacité
            de chaque salle.
          </p>
        </div>

        <form
          id="classroom-form"
          class="form-grid"
        >

          <div class="form-group">

            <label for="classroom-name">
              Nom de la salle
            </label>

            <input
              type="text"
              id="classroom-name"
              placeholder="Exemple : B12"
              maxlength="50"
              required
            >

          </div>

          <div class="form-group">

            <label for="classroom-capacity">
              Capacité
            </label>

            <input
              type="number"
              id="classroom-capacity"
              placeholder="Exemple : 30"
              min="1"
              max="1000"
              required
            >

          </div>

          <div class="form-group form-action">

            <button
              type="submit"
              class="btn btn-primary"
              id="classroom-save-btn"
            >
              Ajouter
            </button>

          </div>

          <div class="form-group form-action">

            <button
              type="button"
              class="btn btn-secondary hidden"
              id="classroom-cancel-btn"
            >
              Annuler
            </button>

          </div>

        </form>

      </div>

      <!-- Liste des salles -->

      <div class="panel">

        <div class="section-header">

          <h2>Liste des salles</h2>

          <p id="classrooms-count">
            Chargement...
          </p>

        </div>

        <div id="classrooms-table-container">

          <div class="loading">
            Chargement des salles...
          </div>

        </div>

      </div>
    `;

    // Enregistrement des evenements
    document.getElementById(
      "classroom-form"
    ).addEventListener(
      "submit",
      classrooms.save
    );

    document.getElementById(
      "classroom-cancel-btn"
    ).addEventListener(
      "click",
      classrooms.resetForm
    );

    document.getElementById(
      "classrooms-table-container"
    ).addEventListener(
      "click",
      classrooms.handleTableClick
    );

    await classrooms.refreshTable();
  };


  // ===================================================
  // 5. ACTUALISATION DU TABLEAU
  // ===================================================

  classrooms.refreshTable = async function () {
    const container = document.getElementById(
      "classrooms-table-container"
    );

    if (!container) return;

    try {
      await classrooms.load();

      const count = document.getElementById(
        "classrooms-count"
      );

      if (count) {
        count.textContent =
          `${classroomList.length} salle(s) enregistrée(s)`;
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
        const isMainRoom =
          classroom.name === SC.settings.classroom;

        return `
          <tr>

            <td>
              <strong>
                ${escapeHTML(classroom.name)}
              </strong>
            </td>

            <td>
              ${escapeHTML(classroom.capacity ?? "—")}
            </td>

            <td>
              ${
                isMainRoom
                  ? '<span class="badge badge-warning">Salle principale</span>'
                  : '<span class="badge badge-neutral">Salle enregistrée</span>'
              }
            </td>

            <td>
              <div class="table-actions">

                <button
                  type="button"
                  class="btn btn-secondary btn-small"
                  data-action="edit"
                  data-id="${escapeHTML(classroom.id)}"
                >
                  Modifier
                </button>

                <button
                  type="button"
                  class="btn btn-danger btn-small"
                  data-action="delete"
                  data-id="${escapeHTML(classroom.id)}"
                  ${isMainRoom ? "disabled" : ""}
                >
                  Supprimer
                </button>

              </div>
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
                <th>Capacité</th>
                <th>Type</th>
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
        "Erreur de chargement des salles :",
        error
      );

      container.innerHTML = `
        <div class="notification error">
          ${escapeHTML(error.message)}
        </div>
      `;
    }
  };


  // ===================================================
  // 6. VALIDATION DU FORMULAIRE
  // ===================================================

  classrooms.getFormData = function () {
    const name = document.getElementById(
      "classroom-name"
    ).value.trim().toUpperCase();

    const capacityValue = document.getElementById(
      "classroom-capacity"
    ).value;

    const capacity = Number(capacityValue);

    if (!name) {
      throw new Error(
        "Veuillez saisir le nom de la salle."
      );
    }

    if (
      capacityValue === "" ||
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      capacity > 1000
    ) {
      throw new Error(
        "La capacité doit être comprise entre 1 et 1000."
      );
    }

    return {
      name: name,
      capacity: capacity
    };
  };


  // ===================================================
  // 7. AJOUTER OU MODIFIER UNE SALLE
  // ===================================================

  classrooms.save = async function (event) {
    event.preventDefault();

    if (saving) return;

    let classroomData;

    try {
      classroomData = classrooms.getFormData();
    } catch (error) {
      notify(error.message, "error");
      return;
    }

    const db = SC.requireSupabase();

    const button = document.getElementById(
      "classroom-save-btn"
    );

    saving = true;
    button.disabled = true;

    const wasEditing = editingClassroomId !== null;

    try {
      let result;

      if (wasEditing) {

        // Modifier une salle existante
        result = await db
          .from("classrooms")
          .update(classroomData)
          .eq("id", editingClassroomId)
          .select("id")
          .single();

      } else {

        // Ajouter une nouvelle salle
        result = await db
          .from("classrooms")
          .insert(classroomData)
          .select("id")
          .single();

      }

      if (result.error) {
        throw result.error;
      }

      classrooms.resetForm();

      await classrooms.refreshTable();

      notify(
        wasEditing
          ? "Salle modifiée avec succès."
          : "Salle ajoutée avec succès.",
        "success"
      );

    } catch (error) {
      console.error(
        "Erreur d'enregistrement de salle :",
        error
      );

      if (error.code === "23505") {
        notify(
          "Une salle avec ce nom existe déjà.",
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
  // 8. ACTIONS DES BOUTONS DU TABLEAU
  // ===================================================

  classrooms.handleTableClick = function (event) {
    const button = event.target.closest(
      "button[data-action]"
    );

    if (!button || button.disabled) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    if (action === "edit") {
      classrooms.edit(id);
    }

    if (action === "delete") {
      classrooms.remove(id);
    }
  };


  // ===================================================
  // 9. MODIFIER UNE SALLE
  // ===================================================

  classrooms.edit = function (id) {
    const classroom = classroomList.find(
      item => sameId(item.id, id)
    );

    if (!classroom) {
      notify("Salle introuvable.", "error");
      return;
    }

    editingClassroomId = classroom.id;

    document.getElementById(
      "classroom-name"
    ).value = classroom.name || "";

    document.getElementById(
      "classroom-capacity"
    ).value = classroom.capacity ?? "";

    document.getElementById(
      "classroom-form-title"
    ).textContent = "Modifier une salle";

    document.getElementById(
      "classroom-save-btn"
    ).textContent = "Enregistrer";

    document.getElementById(
      "classroom-cancel-btn"
    ).classList.remove("hidden");

    document.getElementById(
      "classroom-name"
    ).focus();
  };


  // ===================================================
  // 10. REINITIALISATION DU FORMULAIRE
  // ===================================================

  classrooms.resetForm = function () {
    editingClassroomId = null;

    const form = document.getElementById(
      "classroom-form"
    );

    if (!form) return;

    form.reset();

    document.getElementById(
      "classroom-form-title"
    ).textContent = "Ajouter une salle";

    document.getElementById(
      "classroom-save-btn"
    ).textContent = "Ajouter";

    document.getElementById(
      "classroom-cancel-btn"
    ).classList.add("hidden");
  };


  // ===================================================
  // 11. SUPPRIMER UNE SALLE
  // ===================================================

  classrooms.remove = async function (id) {
    const classroom = classroomList.find(
      item => sameId(item.id, id)
    );

    if (!classroom) {
      notify("Salle introuvable.", "error");
      return;
    }

    // Proteger la salle principale B12
    if (classroom.name === SC.settings.classroom) {
      notify(
        "La salle principale B12 ne peut pas être supprimée.",
        "error"
      );
      return;
    }

    const confirmed = confirm(
      `Voulez-vous vraiment supprimer la salle "${classroom.name}" ?`
    );

    if (!confirmed) return;

    const db = SC.requireSupabase();

    try {
      const { data, error } = await db
        .from("classrooms")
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

      await classrooms.refreshTable();

      notify(
        "Salle supprimée avec succès.",
        "success"
      );

    } catch (error) {
      console.error(
        "Erreur de suppression de salle :",
        error
      );

      notify(
        "Suppression impossible. Cette salle est peut-être liée à des séances ou à des autorisations RFID.",
        "error"
      );
    }
  };


  // ===================================================
  // 12. ACCES AUX INFORMATIONS DES SALLES
  // ===================================================

  classrooms.getAll = function () {
    return [...classroomList];
  };

  classrooms.getById = function (id) {
    return classroomList.find(
      classroom => sameId(classroom.id, id)
    ) || null;
  };


  // ===================================================
  // 13. ENREGISTREMENT DU MODULE
  // ===================================================

  SC.classrooms = classrooms;

  SC.pages.classrooms = classrooms.render;

})();