
/* =====================================================
   SMART CLASSROOM - APPLICATION PRINCIPALE

   Fichier : js/app.js

   Fonctionnalites :
   1. Initialisation de l'application
   2. Connexion a Supabase
   3. Authentification administrateur
   4. Navigation entre les pages
   5. Gestion des notifications
   6. Deconnexion
   7. Nettoyage des actualisations automatiques

   Design : Orange & Black
   ===================================================== */

(function () {
  "use strict";

  // ===================================================
  // 1. INITIALISATION
  // ===================================================

  const SC = window.SmartClassroom;

  SC.pages = SC.pages || {};

  let currentPage = null;
  let authenticated = false;
  let processing = false;

  // Identifiants des elements HTML
  const elements = {
    configSection: document.getElementById("config-section"),
    configForm: document.getElementById("config-form"),

    loginSection: document.getElementById("login-section"),
    loginForm: document.getElementById("login-form"),

    adminSection: document.getElementById("admin-section"),

    navigation: document.getElementById("main-navigation"),
    pageContent: document.getElementById("page-content"),

    connectionStatus: document.getElementById(
      "connection-status"
    ),

    notification: document.getElementById("notification"),

    logoutButton: document.getElementById("logout-btn"),

    changeConfigButton: document.getElementById(
      "change-config-btn"
    )
  };


  // ===================================================
  // 2. AFFICHAGE DES NOTIFICATIONS
  // ===================================================

  SC.notify = function (message, type = "info") {
    if (!elements.notification) return;

    const allowedTypes = [
      "success",
      "error",
      "warning",
      "info"
    ];

    if (!allowedTypes.includes(type)) {
      type = "info";
    }

    elements.notification.className =
      `notification ${type}`;

    elements.notification.textContent = String(message);
    elements.notification.classList.remove("hidden");
  };


  // ===================================================
  // 3. MASQUER LES NOTIFICATIONS
  // ===================================================

  SC.hideNotification = function () {
    if (!elements.notification) return;

    elements.notification.textContent = "";
    elements.notification.className =
      "notification hidden";
  };


  // ===================================================
  // 4. ETAT DE CONNEXION
  // ===================================================

  function updateConnectionStatus(connected) {
    if (!elements.connectionStatus) return;

    elements.connectionStatus.textContent = connected
      ? "Connecté"
      : "Non connecté";

    elements.connectionStatus.className = connected
      ? "connection-status connected"
      : "connection-status disconnected";
  }


  // ===================================================
  // 5. AFFICHAGE DES SECTIONS
  // ===================================================

  function showSection(sectionName) {
    const sections = {
      config: elements.configSection,
      login: elements.loginSection,
      admin: elements.adminSection
    };

    Object.entries(sections).forEach(([name, element]) => {
      if (!element) return;

      element.classList.toggle(
        "hidden",
        name !== sectionName
      );
    });

    // Le bouton de deconnexion ne s'affiche
    // que dans l'espace administrateur
    if (elements.logoutButton) {
      elements.logoutButton.classList.toggle(
        "hidden",
        sectionName !== "admin"
      );
    }
  }


  // ===================================================
  // 6. NETTOYAGE DE LA PAGE COURANTE
  // ===================================================

  function cleanupCurrentPage() {
    // Arreter les mises a jour du Dashboard
    // et le compte a rebours
    if (
      SC.attendance &&
      typeof SC.attendance.cleanup === "function"
    ) {
      SC.attendance.cleanup();
    }
  }


  // ===================================================
  // 7. NAVIGATION ENTRE LES PAGES
  // ===================================================

  SC.navigate = async function (pageName) {
    if (!authenticated) {
      SC.notify(
        "Veuillez vous connecter en tant qu'administrateur.",
        "error"
      );
      return;
    }

    // Verifier si la page existe
    const renderPage = SC.pages[pageName];

    if (typeof renderPage !== "function") {
      SC.notify(
        `Page indisponible : ${pageName}`,
        "error"
      );
      return;
    }

    // Arreter les anciennes actualisations
    cleanupCurrentPage();

    currentPage = pageName;

    SC.hideNotification();

    // Mettre a jour le bouton actif
    const buttons = elements.navigation.querySelectorAll(
      ".nav-btn"
    );

    buttons.forEach(button => {
      const isActive = button.dataset.page === pageName;

      button.classList.toggle("active", isActive);

      if (isActive) {
        button.setAttribute("aria-current", "page");
      } else {
        button.removeAttribute("aria-current");
      }
    });

    // Afficher l'etat de chargement
    elements.pageContent.innerHTML = `
      <div class="loading">
        Chargement de la page...
      </div>
    `;

    try {
      // Executer le module correspondant
      await renderPage();

    } catch (error) {
      console.error(
        "Erreur de navigation :",
        error
      );

      // Ne pas afficher une erreur provenant
      // d'une page deja quittee
      if (currentPage !== pageName) return;

      elements.pageContent.innerHTML = `
        <div class="panel">
          <h2>Erreur de chargement</h2>

          <p id="page-error-message"></p>
        </div>
      `;

      document.getElementById(
        "page-error-message"
      ).textContent = error.message;

      SC.notify(error.message, "error");
    }
  };


  // ===================================================
  // 8. EVENEMENTS DE NAVIGATION
  // ===================================================

  function setupNavigation() {
    elements.navigation.addEventListener(
      "click",
      function (event) {
        const button = event.target.closest(
          "button[data-page]"
        );

        if (!button) return;

        const pageName = button.dataset.page;

        SC.navigate(pageName);
      }
    );
  }


  // ===================================================
  // 9. CONNEXION A SUPABASE
  // ===================================================

  async function handleConfigSubmit(event) {
    event.preventDefault();

    if (processing) return;

    const url = document.getElementById(
      "supabase-url"
    ).value.trim();

    const key = document.getElementById(
      "supabase-key"
    ).value.trim();

    const button = elements.configForm.querySelector(
      'button[type="submit"]'
    );

    processing = true;
    button.disabled = true;

    try {
      SC.hideNotification();

      // Valider et creer le client Supabase
      SC.initSupabase(url, key);

      // Tester la connexion au service Auth
      const { error } = await SC.db.auth.getSession();

      if (error) {
        throw error;
      }

      // Sauvegarder uniquement la configuration publique
      SC.saveConfig(url, key);

      updateConnectionStatus(true);

      SC.notify(
        "Configuration Supabase enregistrée.",
        "success"
      );

      // Verifier si une session admin existe deja
      await restoreAdminSession();

    } catch (error) {
      console.error(
        "Erreur de configuration :",
        error
      );

      updateConnectionStatus(false);

      SC.notify(error.message, "error");

    } finally {
      processing = false;
      button.disabled = false;
    }
  }


  // ===================================================
  // 10. CONNEXION ADMINISTRATEUR
  // ===================================================

  async function handleLoginSubmit(event) {
    event.preventDefault();

    if (processing) return;

    const email = document.getElementById(
      "admin-email"
    ).value.trim();

    const password = document.getElementById(
      "admin-password"
    ).value;

    const button = elements.loginForm.querySelector(
      'button[type="submit"]'
    );

    processing = true;
    button.disabled = true;

    try {
      SC.hideNotification();

      // Authentification et verification admin_users
      await SC.loginAdmin(email, password);

      authenticated = true;

      // Vider le champ contenant le mot de passe
      document.getElementById(
        "admin-password"
      ).value = "";

      showSection("admin");

      SC.notify(
        "Connexion administrateur réussie.",
        "success"
      );

      // Ouvrir le Live Dashboard
      await SC.navigate("dashboard");

    } catch (error) {
      console.error(
        "Erreur de connexion administrateur :",
        error
      );

      authenticated = false;

      SC.notify(error.message, "error");

    } finally {
      processing = false;
      button.disabled = false;
    }
  }


  // ===================================================
  // 11. RESTAURATION DE SESSION ADMIN
  // ===================================================

  async function restoreAdminSession() {
    try {
      const user = await SC.getCurrentUser();

      if (!user) {
        authenticated = false;
        showSection("login");
        return;
      }

      // Verifier l'autorisation administrateur
      const isAdmin = await SC.checkAdmin();

      if (!isAdmin) {
        authenticated = false;

        await SC.logoutAdmin();

        showSection("login");

        SC.notify(
          "Ce compte ne possède pas les droits administrateur.",
          "error"
        );

        return;
      }

      authenticated = true;

      showSection("admin");

      await SC.navigate("dashboard");

    } catch (error) {
      console.error(
        "Erreur de restauration de session :",
        error
      );

      authenticated = false;

      showSection("login");

      SC.notify(
        "Impossible de vérifier la session : " +
        error.message,
        "error"
      );
    }
  }


  // ===================================================
  // 12. DECONNEXION ADMINISTRATEUR
  // ===================================================

  async function handleLogout() {
    if (processing) return;

    processing = true;

    try {
      cleanupCurrentPage();

      await SC.logoutAdmin();

      authenticated = false;
      currentPage = null;

      elements.pageContent.innerHTML = "";

      elements.loginForm.reset();

      showSection("login");

      SC.notify(
        "Déconnexion effectuée avec succès.",
        "success"
      );

    } catch (error) {
      SC.notify(
        "Erreur de déconnexion : " + error.message,
        "error"
      );

    } finally {
      processing = false;
    }
  }


  // ===================================================
  // 13. MODIFICATION DE LA CONFIGURATION
  // ===================================================

  async function handleChangeConfig() {
    if (processing) return;

    const confirmed = confirm(
      "Voulez-vous modifier la configuration Supabase ?"
    );

    if (!confirmed) return;

    processing = true;

    try {
      cleanupCurrentPage();

      // Fermer la session et supprimer la configuration
      await SC.clearConfig();

      authenticated = false;
      currentPage = null;

      elements.pageContent.innerHTML = "";

      elements.configForm.reset();
      elements.loginForm.reset();

      updateConnectionStatus(false);

      showSection("config");

      SC.notify(
        "Saisissez les nouveaux paramètres Supabase.",
        "info"
      );

    } catch (error) {
      console.error(
        "Erreur de modification configuration :",
        error
      );

      SC.notify(error.message, "error");

    } finally {
      processing = false;
    }
  }


  // ===================================================
  // 14. INITIALISATION DES EVENEMENTS
  // ===================================================

  function setupEvents() {
    // Formulaire Supabase
    elements.configForm.addEventListener(
      "submit",
      handleConfigSubmit
    );

    // Formulaire de connexion
    elements.loginForm.addEventListener(
      "submit",
      handleLoginSubmit
    );

    // Navigation
    setupNavigation();

    // Bouton deconnexion
    elements.logoutButton.addEventListener(
      "click",
      handleLogout
    );

    // Bouton changer configuration
    elements.changeConfigButton.addEventListener(
      "click",
      handleChangeConfig
    );
  }


  // ===================================================
  // 15. DEMARRAGE DE L'APPLICATION
  // ===================================================

  async function initializeApp() {
    // Installer tous les evenements
    setupEvents();

    // Afficher la page de configuration par defaut
    showSection("config");

    updateConnectionStatus(false);

    try {
      // Restaurer la configuration precedente
      const restored = SC.restoreConnection();

      if (!restored) {
        return;
      }

      // Pre-remplir les champs publics
      const config = SC.configuration;

      document.getElementById(
        "supabase-url"
      ).value = config.url;

      document.getElementById(
        "supabase-key"
      ).value = config.key;

      updateConnectionStatus(true);

      // Restaurer la session administrateur
      await restoreAdminSession();

    } catch (error) {
      console.error(
        "Erreur d'initialisation :",
        error
      );

      showSection("config");

      SC.notify(error.message, "error");
    }
  }


  // ===================================================
  // 16. LANCEMENT
  // ===================================================

  initializeApp();

})();
