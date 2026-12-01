
/* =====================================================
   SMART CLASSROOM - CONFIGURATION SUPABASE

   Fichier : js/config.js

   Responsabilites :
   1. Configuration de Supabase
   2. Creation du client Supabase
   3. Sauvegarde de la configuration publique
   4. Authentification administrateur
   5. Verification des droits administrateur
   ===================================================== */


// =====================================================
// 1. ESPACE GLOBAL DE L'APPLICATION
// =====================================================

// Objet partage entre tous les fichiers JavaScript

window.SmartClassroom = window.SmartClassroom || {};

const SC = window.SmartClassroom;


// =====================================================
// 2. PARAMETRES DE L'APPLICATION
// =====================================================

SC.settings = {

  // Salle principale
  classroom: "B12",

  // Fuseau horaire du Maroc
  timezone: "Africa/Casablanca",

  // Actualisation des presences (10 secondes)
  refreshInterval: 10000,

  // Nom utilise pour stocker la configuration
  storageKey: "smart_classroom_config"

};


// =====================================================
// 3. CLIENT SUPABASE
// =====================================================

// Client utilise pour communiquer avec la base
SC.db = null;

// Configuration publique actuelle
SC.configuration = null;


// =====================================================
// 4. VALIDATION DE LA CONFIGURATION
// =====================================================

SC.validateConfig = function (url, key) {

  if (!url || !key) {
    throw new Error(
      "Project URL et Publishable Key sont obligatoires."
    );
  }

  // Supprimer les espaces inutiles
  url = url.trim().replace(/\/+$/, "");
  key = key.trim();

  // Verifier le format du Project URL
  if (
    !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)
  ) {
    throw new Error(
      "Project URL invalide. Exemple : https://xxxxx.supabase.co"
    );
  }

  // Accepter les cles publiques modernes et legacy
  const isPublishable = key.startsWith("sb_publishable_");

  const isLegacyAnon =
    key.startsWith("eyJ") &&
    key.split(".").length === 3;

  if (!isPublishable && !isLegacyAnon) {
    throw new Error(
      "Utilisez uniquement une cle publique Supabase."
    );
  }

  return {
    url: url,
    key: key
  };

};


// =====================================================
// 5. INITIALISATION DE SUPABASE
// =====================================================

SC.initSupabase = function (url, key) {

  // Verifier la bibliotheque Supabase
  if (!window.supabase) {
    throw new Error(
      "Bibliotheque Supabase non chargee. Verifiez Internet."
    );
  }

  // Verifier les informations
  const config = SC.validateConfig(url, key);

  // Creer le client
  SC.db = window.supabase.createClient(
    config.url,
    config.key,
    {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false
      }
    }
  );

  SC.configuration = config;

  return SC.db;

};


// =====================================================
// 6. SAUVEGARDE DE LA CONFIGURATION
// =====================================================

// Stocke uniquement les informations publiques.
// Aucun mot de passe ni service_role n'est stocke.

SC.saveConfig = function (url, key) {

  const config = SC.validateConfig(url, key);

  localStorage.setItem(
    SC.settings.storageKey,
    JSON.stringify(config)
  );

  // Partager uniquement la configuration PUBLIQUE avec la salle.
  localStorage.setItem(
    "sc_display_public_config_v1",
    JSON.stringify(config)
  );

  SC.configuration = config;

};


// =====================================================
// 7. CHARGEMENT DE LA CONFIGURATION
// =====================================================

SC.loadConfig = function () {

  try {

    const saved = localStorage.getItem(
      SC.settings.storageKey
    ) || localStorage.getItem("sc_display_public_config_v1");

    if (!saved) {
      return null;
    }

    const config = JSON.parse(saved);

    return SC.validateConfig(
      config.url,
      config.key
    );

  } catch (error) {

    console.error(
      "Erreur de chargement de configuration:",
      error
    );

    return null;
  }

};


// =====================================================
// 8. RESTAURATION DE LA CONNEXION
// =====================================================

SC.restoreConnection = function () {

  const config = SC.loadConfig();

  if (!config) {
    return false;
  }

  try {

    SC.initSupabase(
      config.url,
      config.key
    );

    return true;

  } catch (error) {

    console.error(
      "Erreur de restauration Supabase:",
      error
    );

    return false;
  }

};


// =====================================================
// 9. VERIFICATION DU CLIENT
// =====================================================

SC.requireSupabase = function () {

  if (!SC.db) {
    throw new Error(
      "Supabase non configure. Connectez votre projet."
    );
  }

  return SC.db;

};


// =====================================================
// 10. AUTHENTIFICATION ADMINISTRATEUR
// =====================================================

SC.loginAdmin = async function (email, password) {

  const db = SC.requireSupabase();

  if (!email || !password) {
    throw new Error(
      "Email et mot de passe obligatoires."
    );
  }

  // Connexion avec Supabase Authentication
  const { data, error } =
    await db.auth.signInWithPassword({
      email: email.trim(),
      password: password
    });

  if (error) {
    throw new Error(error.message);
  }

  // Verifier si l'utilisateur est administrateur
  let isAdmin = false;

  try {

    isAdmin = await SC.checkAdmin();

  } catch (error) {

    await db.auth.signOut();
    throw error;
  }

  if (!isAdmin) {

    await db.auth.signOut();

    throw new Error(
      "Acces refuse : compte non administrateur."
    );
  }

  return data.user;

};


// =====================================================
// 11. VERIFICATION DU ROLE ADMIN
// =====================================================

SC.checkAdmin = async function () {

  const db = SC.requireSupabase();

  // Recuperer l'utilisateur authentifie
  const { data, error: authError } =
    await db.auth.getUser();

  if (authError || !data.user) {
    return false;
  }

  // Verifier sa presence dans admin_users
  const { data: admin, error } = await db
    .from("admin_users")
    .select("user_id")
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (error) {
    console.error(
      "Erreur verification administrateur:",
      error
    );

    throw new Error(
      "Verification administrateur impossible : " +
      error.message
    );
  }

  return admin !== null;

};


// =====================================================
// 12. RECUPERATION DE LA SESSION
// =====================================================

SC.getCurrentUser = async function () {

  const db = SC.requireSupabase();

  const { data, error } =
    await db.auth.getUser();

  if (error || !data.user) {
    return null;
  }

  return data.user;

};


// =====================================================
// 13. DECONNEXION
// =====================================================

SC.logoutAdmin = async function () {

  if (!SC.db) {
    return;
  }

  const { error } =
    await SC.db.auth.signOut();

  if (error) {
    throw new Error(error.message);
  }

};


// =====================================================
// 14. MODIFICATION DE LA CONFIGURATION
// =====================================================

SC.clearConfig = async function () {

  // Fermer la session actuelle
  if (SC.db) {
    await SC.logoutAdmin();
  }

  // Supprimer la configuration locale
  localStorage.removeItem(
    SC.settings.storageKey
  );
  localStorage.removeItem("sc_display_public_config_v1");

  SC.configuration = null;
  SC.db = null;

};


// =====================================================
// 15. INFORMATIONS DE CONNEXION
// =====================================================

SC.isConnected = function () {

  return SC.db !== null;

};


// =====================================================
// FIN DU FICHIER CONFIG.JS
// =====================================================