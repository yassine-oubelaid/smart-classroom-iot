# Smart Classroom IoT — ESP32, Wokwi, Supabase et Dashboard Web

> **Projet universitaire IoT — Salle B12**  
> Contrôle d'accès RFID, suivi de présence, surveillance environnementale, éclairage intelligent, sécurité incendie et ventilation automatisée.

## Sommaire

1. [Présentation](#1-présentation)
2. [Fonctionnalités et répartition des modules](#2-fonctionnalités-et-répartition-des-modules)
3. [Architecture et circulation des données](#3-architecture-et-circulation-des-données)
4. [Organisation des fichiers](#4-organisation-des-fichiers)
5. [Prérequis](#5-prérequis)
6. [Préparer Supabase](#6-préparer-supabase)
7. [Configurer et démarrer le pont Python](#7-configurer-et-démarrer-le-pont-python)
8. [Compiler et démarrer Wokwi](#8-compiler-et-démarrer-wokwi)
9. [Démarrer le site web](#9-démarrer-le-site-web)
10. [Scénarios de test](#10-scénarios-de-test)
11. [Commandes utiles](#11-commandes-utiles)
12. [Dépannage](#12-dépannage)
13. [Sécurité et confidentialité](#13-sécurité-et-confidentialité)
14. [Limites du prototype et éléments non fournis](#14-limites-du-prototype-et-éléments-non-fournis)
15. [Publication sur GitHub](#15-publication-sur-github)

---

## 1. Présentation

**Smart Classroom IoT** est un prototype de salle de classe intelligente piloté par **une seule carte ESP32**, simulée avec **Wokwi pour Visual Studio Code** et compilée avec **PlatformIO**.

Le projet met en relation :

- des capteurs et actionneurs simulés dans Wokwi ;
- un programme embarqué C++ organisé en modules ;
- un pont HTTP local en Python ;
- des fonctions serveur et une base de données **Supabase** ;
- un site web de gestion et un tableau de bord de la salle **B12**.

Le projet est destiné à la démonstration, à l'apprentissage et à l'évaluation académique : **ce n'est pas un système de contrôle d'accès ou de sécurité incendie certifié pour un bâtiment réel**.

## 2. Fonctionnalités et répartition des modules

| Partie | Fonction | Composants et comportement |
|---|---|---|
| **01 — Accès & environnement** | Contrôler l'accès et relever les conditions ambiantes | Lecteur **MFRC522** (RFID), **DHT22**, servo de **porte**, deux LEDs, buzzer RFID et LCD I2C **20×4** (`0x27`) |
| **02 — Éclairage intelligent** | Adapter l'éclairage à l'occupation et à la luminosité | PIR, potentiomètre simulant la lumière ambiante, six LEDs pilotées en PWM |
| **03 — Sécurité incendie** | Détecter une situation d'urgence et donner la priorité à l'évacuation | MQ-2, bouton d'urgence, bouton de réinitialisation, relais, LED d'alarme et buzzer dédiés ; commande logique du servo de porte de la partie 01 |
| **04 — Qualité de l'air** | Simuler le taux de CO₂ et agir sur la ventilation | Potentiomètre simulant **400–2500 ppm**, servo de **fenêtre** indépendant, LED, buzzer et LCD I2C **16×2** (`0x26`) |

**Points importants :**

- Les quatre parties s'exécutent dans **un seul firmware ESP32** (`wokwi/src/main.cpp`).
- Les deux écrans LCD partagent le bus I2C (SDA **GPIO25**, SCL **GPIO26**) avec des adresses distinctes (`0x27` et `0x26`).
- Le servo de **porte** est partagé *logiquement* entre l'accès RFID et la sécurité incendie : la partie 01 est responsable de sa commande physique.
- Le taux de **CO₂ est simulé par potentiomètre** ; il ne provient pas d'un capteur CO₂ réel.
- Les mesures DHT22 sont envoyées vers le serveur à intervalles d'environ **15 secondes**, lorsque le programme peut exécuter la lecture.
- Le mode RFID **`AUTO`** laisse le serveur décider de l'action **`ENTRY`** ou **`EXIT`**.

## 3. Architecture et circulation des données

### 3.1 Contrôle d'accès RFID

```text
Carte RFID
    │  communication sans contact
    ▼
MFRC522 ── SPI ──> ESP32 (Wokwi)
                         │
                         │ Wi-Fi virtuel « Wokwi-GUEST »
                         │ HTTP POST /scan, JSON
                         ▼
               Python Bridge (PC local)
               127.0.0.1:8765
                         │
                         │ HTTPS + x-device-token
                         ▼
              Supabase Edge Function
                    rfid-scan
                         │
                         ▼
              Base de données Supabase
                         │
                         ▼
         Réponse autorisation / refus
                         │
                         ▼
             ESP32 → LCD / LEDs /
                    buzzer / servo
```

### 3.2 Mesures de température et d'humidité

```text
DHT22 → ESP32 → HTTP POST /environment → Python Bridge
                                                   │
                                                   ▼
                              Edge Function classroom-environment
                                                   │
                                                   ▼
                                  public.classroom_environment
                                                   │
                                                   ▼
                            Dashboard Web « Salle B12 »
```

### 3.3 Interface web

Le navigateur se connecte **directement à Supabase par HTTPS** au moyen de `supabase-js` : le site web **ne passe pas par le pont Python**.

> **Important :** `host.wokwi.internal` est un nom spécial utilisé par Wokwi pour accéder à l'ordinateur hôte. Ce n'est pas une adresse publique sur Internet. Un dépôt GitHub ne rend pas automatiquement le pont Python accessible depuis d'autres ordinateurs.

## 4. Organisation des fichiers

Structure constatée dans l'archive du projet :

```text
Smart-Classroom-Complet/
├── README.md                         ← ce document, à placer ici
├── .gitignore                        ← recommandé à la racine
│
├── wokwi/
│   ├── platformio.ini                ← carte, framework et dépendances
│   ├── wokwi.toml                    ← chemins du firmware compilé
│   ├── diagram.json                  ← montage électronique Wokwi
│   ├── bridge.py                     ← pont Python HTTP → Supabase
│   ├── libraries.txt                 ← information historique
│   ├── include/
│   │   ├── access_environment.h
│   │   ├── lighting.h
│   │   ├── fire_safety.h
│   │   ├── air_quality.h
│   │   └── classroom_display.h
│   ├── src/
│   │   ├── main.cpp
│   │   └── modules/
│   │       ├── access_environment.cpp
│   │       ├── lighting.cpp
│   │       ├── fire_safety.cpp
│   │       ├── air_quality.cpp
│   │       └── classroom_display.cpp
│   └── .pio/                         ← généré : NE PAS publier
│
└── smart-classroom-site-web/
    ├── index.html                    ← portail d'accueil
    ├── css/
    ├── admin/
    │   ├── index.html                ← administration
    │   ├── js/
    │   ├── css/
    │   └── README.md
    └── salle/
        ├── index.html                ← tableau de bord B12
        ├── js/
        ├── css/
        ├── README.md
        └── supabase/
            ├── 01_environment.sql
            └── 02_dashboard_viewers.sql
```

Le dossier `wokwi/.pio/` est produit par PlatformIO pendant la compilation. Il n'est **pas nécessaire de le stocker sur GitHub**.

## 5. Prérequis

### 5.1 Logiciels à installer

| Logiciel / service | Utilisation | Lien |
|---|---|---|
| **Visual Studio Code** | Éditeur principal | <https://code.visualstudio.com/> |
| **PlatformIO IDE** (extension VS Code) | Compilation du firmware ESP32 | <https://platformio.org/install/ide?install=vscode> |
| **Wokwi Simulator** (extension VS Code) | Simulation électronique | <https://marketplace.visualstudio.com/items?itemName=Wokwi.wokwi-vscode> |
| **Python 3** (3.12 convient) | Exécution de `bridge.py` et serveur web local | <https://www.python.org/downloads/> |
| **Git** (facultatif pour l'exécution) | Cloner et publier le dépôt | <https://git-scm.com/downloads/win> |
| **Compte/projet Supabase préconfiguré** | Base de données, authentification et Edge Functions | <https://supabase.com/> |

**Connexion Internet requise** pour installer les dépendances PlatformIO, utiliser Wokwi, charger `supabase-js` depuis le CDN et contacter Supabase.

Sous Windows, vérifier l'installation dans **PowerShell** :

```powershell
py --version
git --version
```

`git` est nécessaire pour `git clone`, **pas pour l'exécution** si le projet a été téléchargé en ZIP. La commande `pio` n'est pas toujours disponible dans un PowerShell ordinaire : la compilation peut se faire directement avec le bouton **Build** de PlatformIO dans VS Code.

### 5.2 Avant de commencer

Vous devez disposer de :

- l'intégralité des fichiers du dépôt ;
- l'adresse (**Project URL**) d'un projet Supabase utilisable ;
- une **Publishable Key / anon Key** Supabase destinée au navigateur ;
- un compte administrateur ou un compte de consultation autorisé, selon l'interface ;
- un **`DEVICE_TOKEN`** valide, configuré dans les Edge Functions correspondantes ;
- les deux Edge Functions **`rfid-scan`** et **`classroom-environment`** déployées sur le projet Supabase ;
- les tables et permissions SQL nécessaires (voir section suivante).

Sans le backend Supabase préparé, **la simulation locale peut démarrer**, mais la vérification RFID et l'enregistrement des données DHT22 ne fonctionneront pas de bout en bout.

---

## 6. Préparer Supabase

### 6.1 Structure de données attendue

Le code web et le système RFID s'appuient notamment sur les tables suivantes du schéma `public` :

```text
students
teachers
subjects
classrooms
class_sessions
student_classroom_access
attendance
access_logs
admin_users
classroom_environment
dashboard_viewers
```

La salle de démonstration s'appelle **B12**. Les comptes sont gérés par **Supabase Auth** ; les autorisations doivent être contrôlées par la base et/ou le serveur, pas seulement par l'affichage des boutons.

**Attention :** les fichiers inclus dans ce dépôt ne contiennent **pas** la migration complète permettant de recréer toutes ces tables, leurs données initiales, leurs contraintes et leurs politiques RLS. Le code complet des deux Edge Functions **n'est pas présent** dans cette archive. Pour reproduire totalement le système sur un nouveau projet Supabase, il faut récupérer ou développer ces éléments serveur séparément.

### 6.2 Tables DHT22 et comptes Dashboard

Deux scripts sont fournis :

```text
smart-classroom-site-web/salle/supabase/01_environment.sql
smart-classroom-site-web/salle/supabase/02_dashboard_viewers.sql
```

Dans **Supabase Dashboard → SQL Editor** :

1. Vérifier d'abord si `public.classroom_environment` et `public.dashboard_viewers` existent déjà.
2. Lire le script et vérifier les types de colonnes, les clés étrangères et les permissions **avant toute exécution**.
3. Si nécessaire, adapter le script au schéma existant, puis l'exécuter sur un projet de test.
4. Vérifier les politiques RLS existantes : `02_dashboard_viewers.sql` **ne supprime pas les autres politiques** et ses permissions SELECT sont à examiner selon la confidentialité des données.

**Précision importante :** le fichier `01_environment.sql` fourni définit `classroom_environment.id` comme un entier auto-incrémenté pour une **création neuve**. Si la table existe déjà avec une clé UUID ou un autre schéma, **ne pas recréer ni modifier aveuglément cette table**. Les captures de tests du projet utilisent une base déjà en place ; le script fourni ne constitue pas une migration universelle.

### 6.3 Edge Functions et jeton de l'appareil

Le fichier `wokwi/bridge.py` appelle ces URL relatives au projet Supabase :

```text
/functions/v1/rfid-scan
/functions/v1/classroom-environment
```

Ces fonctions doivent :

- accepter un POST JSON valide ;
- vérifier côté serveur le jeton reçu dans l'en-tête `x-device-token` ;
- valider les valeurs et les autorisations ;
- utiliser les privilèges serveur nécessaires pour lire/écrire les tables ;
- renvoyer un code HTTP et une réponse JSON appropriés.

Leur déploiement et la configuration éventuelle de la vérification JWT dépendent du code et des paramètres de **vos** fonctions Supabase. Ne jamais désactiver un mécanisme de protection sans mettre en place et tester un contrôle serveur adapté.

Pour l'utilisation avec un backend déjà configuré, demander au propriétaire du projet les **informations d'accès autorisées** et le `DEVICE_TOKEN` par un moyen privé. Ne jamais ajouter le token à GitHub.

### 6.4 Configurer l'adresse du projet dans `bridge.py`

Ouvrir `wokwi/bridge.py` et repérer :

```python
SUPABASE_URL = "https://VOTRE-PROJET.supabase.co"
```

La version source contient une URL Supabase **codée en dur**. **Si vous utilisez un autre projet Supabase, remplacer cette valeur dans votre copie locale** par la bonne Project URL. Cette modification ne suffit pas : les tables, données, permissions, jeton et Edge Functions doivent également exister dans le projet cible.

---

## 7. Configurer et démarrer le pont Python

> **Suivre ces étapes sur Windows / PowerShell.** Ouvrir un premier terminal dans VS Code, **depuis le dossier racine** `Smart-Classroom-Complet`.

### Étape 1 — Aller dans le dossier Wokwi

```powershell
cd .\wokwi
```

Le terminal doit se trouver dans le dossier qui contient `bridge.py`, `platformio.ini` et `wokwi.toml`.

### Étape 2 — Vérifier Python

```powershell
py --version
```

Si `py` n'est pas reconnu mais `python` fonctionne, utilisez les commandes équivalentes avec `python`.

**Aucune commande `pip install` n'est nécessaire pour `bridge.py` tel qu'il est fourni** : il utilise des bibliothèques de la bibliothèque standard Python (`http.server`, `urllib`, `json`, `os`, `math`).

### Étape 3 — Définir le `DEVICE_TOKEN`

Dans **le même terminal PowerShell**, saisir :

```powershell
$env:DEVICE_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host 'DEVICE_TOKEN' -AsSecureString)).Password
```

PowerShell demande la valeur du jeton **sans l'afficher pendant la saisie**. Elle doit correspondre au secret attendu par les Edge Functions. Cette variable d'environnement n'est définie que pour la session du terminal courant.

> Ne pas remplacer cet exemple par une vraie valeur de token dans le dépôt, une capture d'écran ou un `README.md` public.

### Étape 4 — Démarrer le pont

```powershell
py .\bridge.py
```

Ou, si nécessaire :

```powershell
python .\bridge.py
```

Sortie attendue :

```text
====================================
Smart Classroom Python Bridge
====================================
Port: 8765
RFID endpoint: /scan
DHT22 endpoint: /environment
Ready for ESP32 requests
```

**Laisser ce terminal ouvert** pendant toute la simulation.

Le pont écoute sur `127.0.0.1:8765` et accepte :

| Route | Méthode | Charge utile |
|---|---|---|
| `/scan` | POST | `uid`, `classroom`, `direction` |
| `/environment` | POST | `classroom`, `temperature`, `humidity` |

Exemple RFID :

```json
{"uid":"01020304","classroom":"B12","direction":"AUTO"}
```

Exemple DHT22 :

```json
{"classroom":"B12","temperature":36.1,"humidity":75.0}
```

La liaison **ESP32 → pont local** utilise HTTP. La liaison **pont Python → Supabase** utilise HTTPS et l'en-tête `x-device-token`.

### Étape 5 — Vérifier le port local (facultatif)

Dans **un deuxième terminal PowerShell** :

```powershell
Test-NetConnection 127.0.0.1 -Port 8765
```

Si `TcpTestSucceeded` vaut `True`, le port TCP est accessible depuis le PC. Cela ne prouve **pas encore** que le traitement Supabase fonctionne.

---

## 8. Compiler et démarrer Wokwi

### Étape 1 — Ouvrir le bon dossier dans VS Code

Dans VS Code : **File → Open Folder**, sélectionner :

```text
Smart-Classroom-Complet/wokwi
```

Il est important d'ouvrir **`wokwi/` comme projet PlatformIO**, car `platformio.ini` et `wokwi.toml` se trouvent dans ce dossier.

Vérifier que les extensions **PlatformIO IDE** et **Wokwi Simulator** sont installées.

### Étape 2 — Compiler le firmware ESP32

Méthode recommandée : **PlatformIO → Project Tasks → esp32dev → General → Build**, ou utiliser le bouton **Build** de PlatformIO.

Alternative, dans le terminal PlatformIO ouvert dans `wokwi/` :

```powershell
pio run -e esp32dev
```

Si PowerShell affiche **`pio is not recognized`**, **ce n'est pas forcément une erreur du projet**. Utiliser le bouton **Build** ou essayer le chemin d'installation standard :

```powershell
& "$env:USERPROFILE\.platformio\penv\Scripts\platformio.exe" run -e esp32dev
```

Le fichier `platformio.ini` utilise :

```ini
[env:esp32dev]
platform = espressif32
board = esp32dev
framework = arduino
monitor_speed = 115200
```

Les dépendances Arduino (MFRC522, ESP32Servo, ArduinoJson, DHT, etc.) sont déclarées dans `lib_deps` et sont normalement installées par PlatformIO pendant le **premier Build**.

La compilation doit produire notamment :

```text
wokwi/.pio/build/esp32dev/firmware.bin
wokwi/.pio/build/esp32dev/firmware.elf
```

Ces chemins sont déjà référencés dans `wokwi.toml`.

### Étape 3 — Démarrer le simulateur

1. Vérifier que **le pont Python est toujours en cours d'exécution** dans son terminal.
2. Dans VS Code, appuyer sur **F1** ou **Ctrl+Shift+P**.
3. Choisir **`Wokwi: Start Simulator`**.
4. Si Wokwi demande une activation/connexion, suivre la procédure de l'extension.
5. Garder l'onglet de simulation visible pour observer le montage et les messages série.

> Wokwi **ne compile pas** automatiquement le projet à la place de PlatformIO : faire le **Build avant la simulation**, puis recompiler après modification du code.

Le firmware utilise le réseau virtuel **`Wokwi-GUEST`** et le nom **`host.wokwi.internal`** pour joindre le pont local.

### Étape 4 — Vérifier les messages

Selon l'état de l'environnement, des messages de ce type doivent apparaître dans le **Serial Monitor de Wokwi** :

```text
WiFi: CONNECTED
ESP32 IP: ...
Bridge IP: ...
Bridge TCP: CONNECTED
DHT22 initialized on GPIO 4
Smart Classroom ready.
```

L'ordre exact des messages peut varier. `Bridge TCP: CONNECTED` indique seulement que le port répond ; un POST HTTP reste nécessaire pour vérifier la chaîne complète.

---

## 9. Démarrer le site web

Le dossier `smart-classroom-site-web/` est un **site statique HTML, CSS et JavaScript**. Il charge la bibliothèque Supabase depuis un CDN.

**Il n'y a pas de `package.json` à installer dans la version examinée : n'exécutez pas `npm install` ou `npm run dev` pour ce dossier.**

### Étape 1 — Ouvrir un nouveau terminal PowerShell

Depuis **la racine** du dépôt :

```powershell
cd .\smart-classroom-site-web
```

Si vous êtes dans `wokwi/`, revenir d'abord à la racine :

```powershell
cd ..
cd .\smart-classroom-site-web
```

### Étape 2 — Démarrer un serveur HTTP local

```powershell
py -m http.server 5500 --bind 127.0.0.1
```

Ou avec `python` :

```powershell
python -m http.server 5500 --bind 127.0.0.1
```

**Laisser ce terminal ouvert**. Le serveur web utilise le **port 5500**, distinct du pont Python (port **8765**).

Alternative : utiliser l'extension **Live Server** de VS Code sur le fichier `smart-classroom-site-web/index.html`.

### Étape 3 — Ouvrir les interfaces

| Page | Adresse locale |
|---|---|
| **Portail principal** | <http://127.0.0.1:5500/> |
| **Administration** | <http://127.0.0.1:5500/admin/> |
| **Dashboard salle B12** | <http://127.0.0.1:5500/salle/> |

### Étape 4 — Configurer la connexion Supabase dans le navigateur

Lorsque l'interface le demande, renseigner :

1. **Project URL** : l'URL HTTPS du projet Supabase ;
2. **Publishable Key / anon Key** : une clé prévue pour un client navigateur ;
3. les identifiants d'un **compte Supabase Auth** ayant les droits adaptés (administrateur ou lecteur autorisé).

Les deux interfaces peuvent mémoriser localement leur configuration publique dans le navigateur. **Ne pas entrer la `service_role` key ou le `DEVICE_TOKEN` dans le site.**

Le site d'administration suppose une autorisation côté base de données pour l'utilisateur concerné (notamment `admin_users`). Le Dashboard « Salle B12 » est conçu en lecture seule, mais **la sécurité réelle dépend des politiques RLS Supabase**.

### Étape 5 — Vérifier les données

Sur le Dashboard :

- vérifier la salle **B12** ;
- vérifier les informations de séance et les présences ;
- vérifier la température et l'humidité si des enregistrements existent ;
- attendre l'actualisation automatique (environ **10 secondes**) ou utiliser le contrôle d'actualisation proposé par l'interface.

Si les données sont vides, vérifier d'abord les **tables, données, comptes, permissions et séances** dans Supabase. Un site qui s'ouvre n'implique pas que son backend est prêt.

---

## 10. Scénarios de test

Les contrôles ci-dessous supposent que le montage Wokwi, le pont et, pour les fonctions connectées, Supabase sont configurés.

| Test | Manipulation dans Wokwi / le site | Résultat attendu |
|---|---|---|
| **Démarrage** | Démarrer Wokwi après Build | Écran d'accueil, messages d'initialisation dans le Serial Monitor |
| **Accès RFID autorisé** | Présenter une carte dont l'UID est autorisé dans Supabase | Réponse serveur `ok: true` ; LED verte, buzzer, servo porte vers 90° puis retour à 0° en l'absence d'alarme |
| **Accès RFID refusé** | Présenter un UID inconnu/non autorisé | LED rouge, buzzer de refus, porte non ouverte par le RFID |
| **Présence automatique** | Présenter une carte autorisée selon les règles serveur | `ENTRY` ou `EXIT` décidé côté Supabase ; vérifier `attendance` et/ou `access_logs` |
| **DHT22** | Modifier les valeurs du capteur DHT22 dans Wokwi et attendre l'intervalle de lecture | `Temperature`, `Humidity`, `DHT22 HTTP Status` puis mesures consultables dans `classroom_environment` |
| **Dashboard** | Ouvrir `/salle/` avec un compte autorisé | Présences et dernières mesures disponibles ; actualisation périodique |
| **Éclairage** | Changer le PIR et le potentiomètre de lumière | Adaptation des LEDs selon la présence et la luminosité simulée |
| **Sécurité incendie** | Simuler une alerte MQ-2 ou activer le bouton `EMERGENCY` | Signalisation incendie, relais logique et ouverture prioritaire du servo de porte |
| **Fenêtre / CO₂** | Modifier le potentiomètre CO₂ | Valeurs CO₂ simulées, réaction de la fenêtre/ventilation selon les seuils du code |

**Exemples de traces RFID :**

```text
RFID UID: 01020304
Direction: AUTO
HTTP Status: 200
Server Response: {"ok":true,"action":"ENTRY","name":"..."}
```

**Exemples de traces DHT22 :**

```text
Temperature: 36.1 C
Humidity: 75.0 %
DHT22 Request: {"classroom":"B12","temperature":36.1,"humidity":75}
DHT22 HTTP Status: 200
DHT22: Measurements sent
```

Ces sorties sont des **exemples de réussite**, pas des résultats garantis pour toute installation.

### Vérifier l'enregistrement côté Supabase

Dans **Supabase Dashboard → Table Editor → `public.classroom_environment`**, examiner les champs `classroom_id`, `temperature`, `humidity` et `measured_at`.

Pour les présences, inspecter `public.attendance` et les journaux éventuels `public.access_logs`. Les données dépendent des cartes, des séances et des règles enregistrées dans **votre** base.

---

## 11. Commandes utiles

### Windows / PowerShell — exécution locale

| Objectif | Commande / action |
|---|---|
| Vérifier Python | `py --version` |
| Vérifier Git | `git --version` |
| Démarrer le pont (depuis `wokwi/`) | `py .\bridge.py` |
| Compiler (depuis `wokwi/`) | `pio run -e esp32dev` |
| Compiler si `pio` n'est pas reconnu | `& "$env:USERPROFILE\.platformio\penv\Scripts\platformio.exe" run -e esp32dev` |
| Démarrer Wokwi | `Ctrl+Shift+P` → `Wokwi: Start Simulator` |
| Démarrer le site (depuis `smart-classroom-site-web/`) | `py -m http.server 5500 --bind 127.0.0.1` |
| Vérifier le port Bridge | `Test-NetConnection 127.0.0.1 -Port 8765` |
| Arrêter un serveur dans son terminal | `Ctrl+C` |

### Ordre de démarrage recommandé

1. Confirmer que le backend Supabase nécessaire est disponible.
2. Dans le premier terminal, définir `DEVICE_TOKEN` et lancer `bridge.py`.
3. Compiler le programme ESP32 depuis `wokwi/`.
4. Démarrer Wokwi et vérifier Wi-Fi/Bridge.
5. Dans un autre terminal, lancer le serveur HTTP depuis `smart-classroom-site-web/`.
6. Ouvrir le Dashboard, se connecter et exécuter les scénarios de test.

Le pont Python et le serveur web sont **deux processus différents** : les lancer dans **deux terminaux distincts**.

---

## 12. Dépannage

| Symptôme | Causes possibles / actions |
|---|---|
| `git is not recognized` | Installer **Git for Windows**, puis fermer/réouvrir VS Code. Git n'est pas requis pour exécuter un ZIP téléchargé. |
| `pio is not recognized` | Utiliser **PlatformIO: Build** dans VS Code ou le chemin complet de `platformio.exe` indiqué plus haut. |
| `DEVICE_TOKEN is not configured` | Définir `$env:DEVICE_TOKEN` dans **le même terminal** que celui qui lance `bridge.py`. |
| `Address already in use` sur 8765 | Un autre processus utilise le port. Arrêter l'ancienne instance du pont ou identifier le processus. |
| `WiFi: FAILED` | Vérifier la simulation Wokwi, le réseau virtuel, l'initialisation Wi-Fi et les messages série. |
| `Bridge DNS: FAILED` | Échec de résolution de `host.wokwi.internal` : vérifier le mode d'exécution Wokwi et la connectivité réseau de la simulation. |
| `Bridge TCP: FAILED` | Vérifier que `bridge.py` tourne et écoute sur le **port 8765** ; vérifier la connectivité Wokwi → PC. |
| `HTTP Status` négatif | Échec côté client réseau/HTTP ; lire la ligne `HTTP Error` dans le Serial Monitor. |
| HTTP `401` / `403` | Vérifier le jeton, la configuration des Edge Functions, l'authentification et les autorisations. |
| HTTP `404` | Vérifier le chemin `/scan` ou `/environment`, ainsi que le déploiement des Edge Functions correspondantes. |
| HTTP `5xx` | Vérifier les logs des Edge Functions, la base, les privilèges SQL et les erreurs du pont. |
| `DHT22: Sensor reading failed` | Vérifier `diagram.json`, GPIO4, la configuration du DHT22 et ses valeurs dans Wokwi. |
| Dashboard vide | Vérifier les données B12, la séance active, les permissions RLS, le compte et la configuration Supabase. |
| Le site web affiche 404 | Vérifier que `http.server` est démarré **dans `smart-classroom-site-web/`** et non dans `wokwi/`. |
| Le site ne charge pas Supabase JS | Vérifier l'accès Internet au CDN et la console du navigateur. |
| Wokwi ne démarre pas / firmware absent | Lancer d'abord **PlatformIO Build** et vérifier les chemins dans `wokwi.toml`. |

### Diagnostic réseau : distinguer les étapes

- **Wi-Fi connecté** ≠ pont Python accessible.
- **DNS réussi** ≠ port TCP accessible.
- **TCP connecté** ≠ POST HTTP réussi.
- **HTTP 200** ≠ étudiant autorisé : vérifier aussi le JSON `ok`.
- **HTTP 2xx côté DHT22** ≠ preuve définitive de stockage : vérifier `classroom_environment`.

---

## 13. Sécurité et confidentialité

Avant toute publication **publique** sur GitHub :

1. **Ne jamais publier** `DEVICE_TOKEN`, `service_role`, `sb_secret_*`, mots de passe, fichiers `.env`, dumps SQL contenant des données personnelles ou identifiants d'utilisateurs réels.
2. Une **Publishable Key / anon Key** est destinée à être utilisée côté navigateur ; cela ne dispense **jamais** d'appliquer des politiques RLS correctes.
3. Protéger l'administration et le Dashboard par **Supabase Auth** et des autorisations réellement appliquées côté base/serveur.
4. Vérifier les droits de lecture des présences et des noms d'étudiants. Utiliser des **données fictives** dans une démonstration publique.
5. Conserver le pont Python **local**, sur `127.0.0.1`. Ne pas exposer son port 8765 à Internet sans architecture de sécurité supplémentaire.
6. L'ESP32 de simulation contacte le pont en **HTTP non chiffré** ; le pont contacte Supabase en **HTTPS**. Ne pas confondre les deux liaisons.
7. L'UID RFID seul n'est pas une méthode d'identification forte contre la copie de cartes ; ce prototype ne remplace pas un système d'accès sécurisé réel.

Créer un fichier `.gitignore` **à la racine** du dépôt :

```gitignore
# PlatformIO
.pio/
.pioenvs/
.piolibdeps/

# Python
__pycache__/
*.pyc
.venv/

# Web
node_modules/
dist/
.next/

# Secrets
.env
.env.*
!.env.example
secrets.h
credentials.json

# OS
.DS_Store
Thumbs.db
```

**Attention :** `.gitignore` n'efface pas un secret déjà ajouté à l'historique Git. Si un secret a été publié, **le révoquer/le remplacer** et corriger également l'historique si nécessaire.

---

## 14. Limites du prototype et éléments non fournis

Pour éviter de laisser croire qu'un simple `git clone` suffit dans tous les cas :

- **Supabase n'est pas fourni avec le dépôt.** Il faut un projet Supabase opérationnel avec ses comptes, données, schéma, politiques RLS, secrets et Edge Functions.
- Les scripts SQL fournis concernent seulement certains ajouts (`classroom_environment`, `dashboard_viewers`) et **ne constituent pas un dump complet** de la base de données.
- Les **sources des Edge Functions `rfid-scan` et `classroom-environment` ne figurent pas dans l'archive examinée**. Leur code et leur procédure de déploiement doivent être fournis séparément si l'on souhaite une installation totalement indépendante.
- Le pont Python dépend de `host.wokwi.internal` depuis Wokwi et tourne localement sur le PC. Une URL GitHub seule ne permet **pas** à un tiers de lancer une démonstration distante entièrement fonctionnelle.
- Les mesures **CO₂** sont une **simulation au potentiomètre**, pas une mesure physique d'un capteur CO₂.
- Le contrôle de sécurité incendie est un **prototype** ; certains appels Wi-Fi/HTTP bloquants peuvent retarder la boucle de surveillance. Ne pas l'utiliser comme dispositif de protection des personnes.
- Le relais et les actionneurs sont démontrés dans un circuit simulé : une installation physique exigerait des alimentations, protections, adaptations électriques et validations supplémentaires.

Pour un projet 100 % reproductible depuis GitHub, il faudrait compléter ce dépôt par des **migrations SQL complètes**, les **sources des Edge Functions**, des **jeux de données fictifs** et des **consignes de déploiement Supabase** sans secrets.

---

## 15. Publication sur GitHub

Depuis le dossier racine **`Smart-Classroom-Complet/`**, après avoir vérifié `.gitignore` et l'absence de secrets :

```powershell
git init
git status
git add .
git status
git commit -m "Initial commit - Smart Classroom IoT"
git branch -M main
git remote add origin https://github.com/VOTRE-UTILISATEUR/smart-classroom-iot.git
git push -u origin main
```

Remplacer `VOTRE-UTILISATEUR` par le nom du compte GitHub et créer auparavant un dépôt vide `smart-classroom-iot` sur GitHub.

Pour envoyer une mise à jour ultérieure :

```powershell
git add .
git commit -m "Mise a jour Smart Classroom"
git push
```

Après publication, vérifier sur GitHub que le dépôt contient bien `README.md`, `wokwi/` et `smart-classroom-site-web/`, mais **pas** `.pio/`, les secrets ou les données personnelles.

---

## Documentation utile

- [Wokwi pour VS Code — Getting Started](https://docs.wokwi.com/vscode/getting-started)
- [Wokwi — Projets PlatformIO](https://docs.wokwi.com/vscode/platformio)
- [Wokwi — Configuration `wokwi.toml`](https://docs.wokwi.com/vscode/project-config)
- [PlatformIO IDE pour VS Code](https://docs.platformio.org/en/latest/integration/ide/vscode.html)
- [Supabase — Documentation officielle](https://supabase.com/docs)

---

**Statut :** prototype IoT intégré à quatre modules, nécessitant une configuration Supabase préexistante ou un complément de backend pour une reproduction complète sur un autre compte.
