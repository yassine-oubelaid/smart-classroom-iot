
# Smart Classroom IoT

## 1. Présentation du projet

Smart Classroom IoT est un système intelligent de gestion
des salles de classe et de contrôle d'accès utilisant
la technologie RFID et l'Internet des Objets (IoT).

Le système permet de contrôler les accès, de gérer les
étudiants et les professeurs, et de suivre les présences
à travers une interface web d'administration.

## 2. Objectifs du projet

- Automatiser le contrôle d'accès aux salles.
- Identifier les étudiants grâce aux cartes RFID.
- Autoriser ou refuser les accès selon les permissions.
- Enregistrer les heures d'entrée et de sortie.
- Afficher les présences sur un tableau de bord.
- Gérer les emplois du temps des salles.
- Centraliser les données dans Supabase.

## 3. Technologies utilisées

### Matériel IoT

- ESP32
- Lecteur RFID RC522
- Cartes RFID
- Écran LCD 16x2
- Servomoteur
- LED verte et LED rouge
- Buzzer

### Logiciels

- Visual Studio Code
- PlatformIO
- Wokwi Simulator
- HTML5
- CSS3
- JavaScript
- Python
- Supabase

## 4. Architecture du système

Le système repose sur trois parties principales.

### Partie IoT

Le lecteur RFID identifie la carte présentée.

L'ESP32 envoie l'identifiant RFID à un serveur
intermédiaire pour vérifier les droits d'accès.

### Partie serveur

Un pont Python reçoit les requêtes HTTP provenant
de l'ESP32 simulé.

Il transmet ensuite les informations à une
Supabase Edge Function via HTTPS.

La fonction vérifie les autorisations et enregistre
les événements dans la base de données.

### Partie web

L'interface d'administration permet de consulter
les informations et de gérer les données stockées
dans Supabase.

## 5. Structure du site web

smart-classroom/
    index.html
    README.md

    css/
        style.css

    js/
        config.js
        app.js
        attendance.js
        students.js
        teachers.js
        subjects.js
        classrooms.js
        schedule.js
        permissions.js

## 6. Description des fichiers

### index.html

Contient la structure principale de l'interface web.

### css/style.css

Définit le thème Orange & Black, les formulaires,
les tableaux et l'adaptation aux écrans mobiles.

### js/config.js

Gère la configuration Supabase et
l'authentification administrateur.

### js/app.js

Initialise le site et organise la navigation
entre les différentes pages.

### js/attendance.js

Gère le tableau de bord, le compte à rebours,
les étudiants présents et l'historique.

### js/students.js

Gère les étudiants et leurs identifiants RFID.

### js/teachers.js

Gère les professeurs et leurs informations.

### js/subjects.js

Gère les matières enseignées.

### js/classrooms.js

Gère les salles de classe et leurs capacités.

### js/schedule.js

Gère les séances et les emplois du temps.

### js/permissions.js

Gère les autorisations d'accès des étudiants
aux différentes salles.

## 7. Base de données Supabase

Le projet utilise les tables suivantes :

- students
- teachers
- subjects
- classrooms
- class_sessions
- student_classroom_access
- attendance
- access_logs
- admin_users

La table attendance contient les informations
d'entrée et de sortie des étudiants.

Les autorisations sont associées aux étudiants
et aux salles dans student_classroom_access.

## 8. Fonctionnement du système RFID

1. L'étudiant présente sa carte RFID.
2. Le lecteur RC522 lit l'identifiant UID.
3. L'ESP32 transmet l'UID au pont Python.
4. Le pont Python interroge Supabase.
5. Le serveur vérifie les autorisations.
6. Si l'accès est accordé, la porte s'ouvre.
7. Un message apparaît sur l'écran LCD.
8. L'événement est enregistré dans Supabase.
9. Le tableau de bord récupère les présences.

### Mode automatique ENTRY / EXIT

Le système utilise le mode AUTO.

Pour une carte autorisée :

- Premier passage : ENTRY
- Passage suivant : EXIT

L'entrée et la sortie sont enregistrées
dans la base de données.

Ce fonctionnement concerne les étudiants.
Le mode AUTO des professeurs nécessite
une configuration serveur supplémentaire.

## 9. Fonctionnalités du site

### Live Dashboard

- Affichage de la salle B12.
- Affichage de la séance actuelle.
- Nom de la matière et du professeur.
- Heure de début et heure de fin.
- Compte à rebours de la séance.
- Liste des étudiants présents.
- Actualisation automatique.

### Administration

- Gestion des étudiants.
- Gestion des professeurs.
- Gestion des matières.
- Gestion des salles.
- Gestion des emplois du temps.
- Gestion des autorisations RFID.

### Historique

- Consultation des entrées.
- Consultation des sorties.
- Filtrage par date.
- Exportation au format CSV.

## 10. Installation du site web

### Étape 1 : ouvrir le projet

Ouvrir le dossier smart-classroom dans VS Code.

### Étape 2 : démarrer un serveur local

Utiliser l'extension Live Server dans VS Code
ou un autre serveur HTTP local.

### Étape 3 : configurer Supabase

Dans l'interface web, saisir :

- Supabase Project URL
- Supabase Publishable Key

Ne jamais utiliser la Service Role Key
dans le navigateur.

### Étape 4 : connexion administrateur

Se connecter avec un compte Supabase Auth
autorisé dans la table admin_users.

### Étape 5 : vérifier les fonctionnalités

Tester les différentes pages, les formulaires,
les permissions et le tableau de bord.

## 11. Sécurité

- Ne jamais exposer la Service Role Key.
- Ne jamais publier le DEVICE_TOKEN.
- Protéger les tables avec Supabase RLS.
- Réserver les modifications aux administrateurs.
- Vérifier les autorisations côté serveur.
- Conserver les secrets dans un environnement sécurisé.

## 12. Tests nécessaires

Avant la validation finale, vérifier :

- La connexion administrateur.
- La lecture des données Supabase.
- L'ajout et la modification des étudiants.
- La gestion des professeurs.
- La création des séances.
- L'absence de conflits d'horaires.
- Les autorisations RFID par salle.
- L'ouverture et la fermeture de la porte.
- Les entrées et sorties automatiques.
- L'affichage des présences.
- L'historique et l'exportation CSV.

## 13. Conclusion

Smart Classroom IoT combine un système embarqué
ESP32, la technologie RFID, une base de données
cloud et une interface d'administration web.

Le projet vise à automatiser le contrôle d'accès
et à améliorer la gestion des présences
dans les salles de classe.
