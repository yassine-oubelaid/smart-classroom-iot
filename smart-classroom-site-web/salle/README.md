# Smart Classroom Display — Dashboard en lecture seule

> Projet ESP32 / RFID / Supabase, salle **B12**. Interface **Orange & Black**, sans menus de gestion.

## Structure

```text
smart-classroom-display/
├── index.html
├── css/style.css
├── js/config.js
├── js/api.js
├── js/dashboard.js
├── js/app.js
├── supabase/01_environment.sql
├── supabase/02_dashboard_viewers.sql
└── README.md
```

## Fonctions

- Séance en cours (matière, professeur, début, fin, compte à rebours).
- Étudiants présents à la séance en cours ; noms et matricules.
- Comptage des étudiants actifs, présents, absents, capacité de B12.
- Dernière température (°C) et humidité (%) reçues d'un DHT22.
- Mise à jour automatique toutes les **10 secondes** ; actualisation manuelle.
- **Lecture seule** : aucun bouton d'ajout, de modification, de suppression ou d'autorisation RFID.

## Mise en service

1. **Sauvegarder l'ancien site Admin** ; ce nouveau dossier est indépendant. Il n'altère ni `main.cpp` ni `bridge.py` ni l'Edge Function `rfid-scan`.
2. Dans Supabase SQL Editor, vérifier que `classrooms.id` est un **UUID** et exécuter `supabase/01_environment.sql` pour ajouter la table DHT22. Adapter le type si nécessaire.
3. Examiner les RLS existantes, puis exécuter **après validation** `supabase/02_dashboard_viewers.sql`. Ce script ajoute une liste de comptes *viewer* et des politiques SELECT. **Il ne retire pas les permissions déjà accordées**. Le contrôle des droits réels dépend de toutes les politiques RLS en vigueur.
4. Dans Supabase **Authentication → Users**, créer un compte de consultation distinct de l'Admin. Copier son UUID (`user_id`) et l'ajouter dans `dashboard_viewers` via :
   ```sql
   insert into public.dashboard_viewers(user_id)
   values ('UUID_DU_COMPTE_VIEWER');
   ```
5. Dans VS Code, ouvrir le dossier `smart-classroom-display`. Démarrer **Live Server** sur `index.html` (ou un serveur HTTP local). Saisir **Project URL** et **Publishable/anon Key**. Ne jamais utiliser `service_role`, `sb_secret_*`, `DEVICE_TOKEN` ou un mot de passe Admin dans les fichiers JS.
6. Se connecter avec le compte de consultation. Les données de séance et de présence existantes s'afficheront si le schéma et les permissions correspondent.
7. **Étape à réaliser séparément :** connecter physiquement le DHT22 à Wokwi/ESP32, étendre `main.cpp`, `bridge.py` et créer une Edge Function sécurisée pour écrire dans `classroom_environment`. Tant que cela n'est pas fait, les champs température et humidité afficheront « — ». Il n'y a **pas de valeurs simulées** dans le dashboard.

## Important — état du projet

Ce dossier est une **nouvelle implémentation non encore testée** sur votre Supabase réel. Elle suppose les champs suivants :

- `classrooms(id, name, capacity)` ; la salle s'appelle `B12`.
- `students(id, full_name, student_number, is_active)`.
- `teachers(id, full_name)` ; `subjects(id, name)`.
- `class_sessions(id, classroom_id, subject_id, teacher_id, day_of_week, start_time, end_time)` avec dimanche=0.
- `attendance(student_id, session_id, session_date, entry_time, exit_time)`.
- `classroom_environment(classroom_id, temperature, humidity, measured_at)` (nouvelle table).

**Limites actuelles :** le calcul de présence suit la séance courante, comme la nouvelle version Admin. Les élèves non associés à cette séance n'apparaissent pas. Si plusieurs séances se superposent, un avertissement est affiché. Les absents = étudiants actifs − présents (estimation, pas inscription individualisée par cours).

**Sécurité :** masquer les boutons ne suffit pas. Utiliser un compte viewer séparé et vérifier les droits `SELECT` / `INSERT` / `UPDATE` / `DELETE` ainsi que toutes les politiques RLS ; ne pas rendre publiquement visibles les noms d'étudiants sans autorisation. Les requêtes sont effectuées par HTTPS directement depuis le navigateur vers Supabase : le Python Bridge n'est utilisé que pour ESP32.

**Données personnelles :** protéger le compte de consultation, les noms et horaires d'entrée. Pour un écran accessible à toute la classe, prévoir une version ne montrant que le nombre de présents si nécessaire.
