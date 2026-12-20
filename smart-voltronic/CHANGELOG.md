# Changelog – Smart Voltronic Add-on

## 2.3.26 — Correctif ciblé du blocage QMOD (version de test)

- Serial/Gateway, sur chacun des trois onduleurs : le QMOD périodique ne peut plus s'accumuler en file ou pendant une requête en cours. Les anciens doublons en file sont éliminés sans toucher aux transactions utilisateur.
- QMOD reste prioritaire sur les lectures ordinaires, mais doit leur laisser la place après un envoi lorsqu'elles attendent. Les transactions HA, les commandes d'écriture et les alertes QPIWS restent prioritaires ; l'ordre d'arrivée des écritures est conservé.
- Le timeout et la temporisation de vidange existants sont conservés ; la file continue à progresser et reprend normalement après une perte de communication. Aucun réglage supplémentaire.
- Aucun changement des transports, de la normalisation, de MQTT, de l'apprentissage automatique, du reset apprentissage ou des options de dashboards. ESP32 reste sur son chemin dédié.
- Tests simulés : réponses à 100 ms / 2,7 s, absence de réponse pendant 120 s puis reprise, trois onduleurs et transports mixtes ; 233 vérifications d'isolation existantes et nouveau scénario de non-régression. Validation sur matériel réel encore nécessaire.

## 2.3.25 — Correctif ciblé / validation terrain

- Retour au flow 2.3.22 comme base. Polling, parsers, transport TCP/serial/ESP32, normalisation, apprentissage automatique et calculs d'origine conservés.
- Fixe l'identité des trois Queue Pump et Queue Enqueue; élimine seulement les entrées étrangères, sans bloquer toute la file.
- Reset par onduleur et numéro de série dans le stockage d'origine. Refus si série inconnue/partagée, transaction ou commandes en attente, ou commande MQTT retenue. Aucun SET physique. Efface aussi les clés propres à l'onduleur créées en 2.3.23/24.
- Choix dashboard conservés. Retour au run.sh d'origine; les avertissements de ports série en Gateway peuvent subsister et ne prouvent pas une panne TCP.
- Tests simulés ciblés, pas de validation sur matériel; conserver une sauvegarde et contrôler les valeurs avant de réactiver les automatismes critiques. Les limites de détection des profils de l'ancien apprentissage restent inchangées.


## 2.3.24 — Apprentissage automatique

- Suppression des six réglages de profils POP et PCP. Les options de tableaux de bord et les boutons de réinitialisation sont conservés.
- Détection séparée par onduleur et famille à partir des lectures QPIRI. Mémorisation par numéro de série. Les valeurs 0 et 3 distinguent les deux plages prises en charge. La réinitialisation efface aussi ces observations.
- Sans profil confirmé, les codes 1 et 2 seuls restent ambigus. Une demande de mode intermédiaire est refusée (awaiting_unambiguous_priority). Pour une demande de mode extrême, seul le code extrême correspondant est essayé. Aucun autre mode n’est commandé pour tester. Vérifier la priorité sur l’appareil avant reprise des automatismes.
- Validation par simulation uniquement.

## 2.3.23 — Test sur tapion69

- Files et routage des trois onduleurs isolés. Refus au démarrage si deux destinations réseau actives sont identiques (hôte et port). Pause de 3 secondes après une transaction terminée.
- Bouton MQTT par onduleur, sans Premium. La réinitialisation ne transmet aucune écriture physique. Si la file est occupée, réessayer après vidage. Contrôle dans voltronic/N/transactions/status (learning_reset ou reset_busy). Les choix manuels de configuration restent en place.
- Restauration par numéro de série exact. Les anciennes commandes partagées ne sont plus consultées. Les commandes connues restent soumises à vérification. Pas de sondage des priorités par écritures successives.
- POP (sortie) et PCP (charge) indépendants. Auto exploite les bornes 0 ou 3 et les profils confirmés des deux tables prises en charge. Si le code est 1 ou 2 sans profil confirmé, la commande est refusée (ambiguous_profile_configure_pop_or_pcp). Sélectionner 00_02 ou 01_03 uniquement si la table a été vérifiée sur l'appareil. Le mode de sortie forcé à deux choix est prioritaire.
- Choix existants conservés dans Dashboard : lovelace, html, both, disabled. Sélection indépendante de Global Flow et House en html/both. Doctor séparé. Conditions Premium inchangées.
- Avant test : sauvegarder la configuration et les données de l’add-on. Suspendre les automatismes critiques, contrôler les numéros de série et les priorités sur les écrans physiques puis vérifier les retours MQTT. La mise à jour remplace le flow local. Validation matérielle nécessaire.
- Tests locaux : node tests/test_isolation.cjs et node tests/test_dashboard_selection.cjs.

## 2.3.20 — flow canonique / validation terrain

- Logique ESP32 et FIFO intégrée directement dans flows.json ; routage Learning dynamique. Le démarrage ne réécrit plus les fonctions ni les connexions. Configuration physique et MQTT toujours injectée.
- Tests de simulation, validation matérielle à effectuer.

## 2.3.19 — validation terrain / field validation

- File FIFO par onduleur et priorité des écritures sur les interrogations périodiques RS232 et Gateway. Relecture de confirmation et protections contre les réponses obsolètes.
- File ESP32 prioritaire côté flow ; le firmware reste propriétaire du port UART et doit confirmer la relecture réelle. Firmware Voltronic 0.3.9 bêta recommandé comme pour 2.3.18.
- Préservation de l'apprentissage, tests mémoire vierge, profils existants, commandes successives à trois secondes, reprise après interruption, LOAD2 en liaison native et rejet des commandes MQTT retenues.
- GitHub Actions : 2 084 assertions de simulation et 64 configurations de démarrage/redémarrage validées avant promotion.
- Version installable depuis Home Assistant pour validation terrain demandée par le mainteneur. Pas de certification matérielle ni de garantie de livraison en cas de déconnexion ; sauvegarder l'add-on et contrôler les changements de paramètres avant toute automatisation critique. Les limites ESP32 existantes restent applicables.

## 2.3.18 — priorité écriture ESP32 (bêta)

- Traitement immédiat des demandes de paramètres dans la file ESP32 dès que la liaison est saine, sans attendre le cycle d'entretien de 5 secondes.
- Contrôle QPIRI adapté à la cadence native du firmware (lecture de moins de 6 minutes au lieu de moins de 2 minutes), avec relecture immédiate de la valeur réelle avant tout SET sur l'ESP32.
- Gestion du cas où la valeur est déjà appliquée : validation par relecture sans écriture supplémentaire.
- File d'attente ESP32 vérifiée toutes les secondes ; une seule modification en cours, jamais de réémission automatique si l'issue d'une écriture est incertaine.
- Serial et passerelles Ethernet inchangés ; mêmes identifiants d'entités Home Assistant.
- À utiliser avec firmware ESP32 Voltronic 0.3.9 bêta pour le meilleur comportement HTTP/SET. Essais matériels requis avant généralisation.

## 2.3.17

- Réorganisation visuelle des 63 nœuds ESP32, alignés par onduleur et par fonction : lecture, diagnostics, apprentissage, vérification QPIRI et file d’écriture.
- Les 13 groupes existants, les 385 éléments du flow, les connexions, les fonctions et les entités Home Assistant sont conservés. Seules les coordonnées des 63 nœuds ESP32 ont changé.

## 1.4.9

### Added
- Added support for **24V battery systems**
- New add-on configuration option to select **battery system voltage (24V / 48V)**

### Improved
- Home Assistant voltage parameter ranges now automatically adapt to the selected battery system
  - **24V systems**
    - Bulk: 24–30V
    - Float: 24–30V
    - Return grid voltage: 22–25.5V
    - Re-discharge voltage: 24–29V
    - Under voltage: 20–27V
  - **48V systems**
    - Existing ranges remain unchanged

### Technical
- MQTT Discovery updated to dynamically adjust voltage parameter limits based on battery system voltage
- Added internal configuration handling for battery system detection

## 🔄 v1.4.8
* Bug fixe

## 🔄 v1.4.7

### ✨ New

* Added support for **Elfin Ethernet/WiFi gateways**
* Inverters can now be connected using either **Serial (USB/RS232)** or **Gateway (TCP/IP)**
* New configuration options for each inverter:

  * `serial` connection
  * `gateway` connection (IP + port)

### ⚙️ Improvements

* Automatic TCP configuration for Elfin gateways
* Dynamic transport selection (Serial or TCP) directly from add-on configuration
* Improved startup script to apply network settings automatically
* Better connection handling when switching between Serial and Gateway modes

### 🛠 Internal

* Refactored startup script to dynamically patch TCP nodes
* Improved connection logic to prevent conflicts between Serial and TCP transports


## 🔄 Version 1.4.6
* Bug fixe

## 🔄 Version 1.4.5

### 🌍 Added Timezone Support

* New configurable timezone option in add-on settings
* Dropdown selection for common timezones
* Custom timezone support (IANA format, e.g. `Europe/Athens`)
* Used for accurate daily energy reset calculations
* Fully handled inside the add-on (no Home Assistant configuration required)

### ⚡ New Sensor: Grid Energy Today

* Added `grid_today` energy sensor
* Automatically calculated from `grid_power`
* Daily reset based on configured timezone
* Exposed via MQTT discovery
* Works on all supported inverter models

### 🌐 Translations

* Added English and French translations
* Improved configuration UI labels

### 🛠 Improvements

* Safe timezone handling in run.sh
* Robust daily energy reset logic
* No breaking changes

---

## v1.4.3

### ✨ New features
- MQTT Discovery is now **dynamic based on configured inverters**.
- Entities are created **only for configured serial ports**.
- Prevents Home Assistant from creating unused inverter devices.

### ⚙️ Improvements
- Refactored MQTT Discovery code to a **generic multi-inverter architecture**.
- Removed duplicated discovery logic for inverter 1/2/3.
- Easier maintenance and future feature additions.

### 🚀 Reliability
- Prevents ghost devices and unused entities when only one inverter is connected.
- Ensures Home Assistant device list always matches the real hardware configuration.

## v1.4.2

### ✨ New features
- Added new **Inverter Output Current** sensor (A).
- This sensor estimates the AC output current using inverter power and voltage.

### ℹ️ Notes
- The inverter does **not provide this value directly**.
- The current is **calculated by the add-on** using real-time measurements (Power ÷ Voltage).

## v1.4.1

### 🐞 Fixes
- Fixed sensors resetting to `0` or `unknown` after Home Assistant or add-on restart.
- MQTT state topic is now published with **retain enabled**.

### 🚀 Improvements
- Home Assistant now restores the **last known inverter values instantly** after restart.
- Improved overall reliability and startup behavior.

## v1.4.0

### ✨ New features
- Added new **Global Battery Current** sensor (A).
- The sensor provides a **signed current value**:
  - Positive → battery charging  
  - Negative → battery discharging
- Automatically created via MQTT Discovery (no Home Assistant setup required).

### ⚙️ Improvements
- Improved battery monitoring with clearer charge/discharge visibility.

## v1.3.9

### ✨ New features
- Added **daily battery energy sensors**:
  - Battery charge today (kWh)
  - Battery discharge today (kWh)
- These sensors are now **automatically created** by the add-on (no Home Assistant configuration required).

### ℹ️ Notes
- Daily battery energy values are **calculated by the add-on** from real-time power measurements.
- These values are **not provided directly by the inverter**.
- Automatic reset at midnight (local time).

## v1.3.8

### 🐞 Fixes
- Fixed incorrect handling of **Max Discharging Current** parameter.

### ⚙️ Improvements
- Added **better error handling and logging** to reduce Home Assistant log spam.
- Improved MQTT payload sanitization and command normalization.
- Ensured **inverter parameters (QPIRI / QDOP / diagnostics)** are fetched immediately at startup.

### 🚀 Reliability
- More robust startup sequence to guarantee parameters and diagnostics are available right after boot.

## v1.3.7 – Initial release

🎉 First functional release of the add-on.

### Added

* Add-on is now **operational**
* Serial communication with Voltronic inverters
* MQTT data publishing
* Home Assistant integration (auto-discovery)
* Foundation for multi-inverter support

