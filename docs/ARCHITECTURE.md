# Architecture de la phase 1

## Répartition

| Module | Responsabilité |
| --- | --- |
| `src/App.tsx`, `src/navigation.ts` | Fenêtre, navigation par fragment, état de session et gestion des erreurs |
| `src/features/` | Accueil, projets, préférences et AI Workspace |
| `src/i18n.ts` | Catalogue typé commun aux deux langues |
| `src/backend.ts` | Contrats TypeScript et point d’accès à Tauri. Préférences navigateur pour l’aperçu |
| `src-tauri/src/lib.rs` | Commandes IPC et sélecteurs natifs. I/O déportées hors du thread d’interface |
| `src-tauri/core` | Logique indépendante de Tauri. SQLite, projets, accès aux fichiers, terminal |
| `src-tauri/core/src/adapters.rs` | Contrat asynchrone des futurs adaptateurs IA |

## Contrats IPC

| Commande | Entrée | Sortie |
| --- | --- | --- |
| `bootstrap` | — | Préférences et 100 projets récents au plus |
| `save_settings` | `{ settings: { language, theme } }` | Préférences validées et enregistrées |
| `create_project` | `{ name }` | Projet créé à l’emplacement choisi dans le dialogue natif, ou `null` à l’annulation |
| `open_project` | — | Projet chargé depuis le dialogue natif, ou `null` à l’annulation |
| `open_recent` | `{ projectId }` | Projet réouvert et mis en tête des récents |
| `list_files` | `{ projectId, path }` | Chemin relatif, entrées et indicateur de troncature |
| `read_file` | `{ projectId, path }` | Chemin relatif et contenu UTF-8 |
| `run_terminal` | `{ projectId, cwd, input }` | Dossier courant, sortie, indicateurs d’effacement et de troncature |

Les erreurs structurées exposent un `code` stable. L’interface choisit le message selon la langue. Les chemins affichés proviennent du registre SQLite et les chemins transmis à l’explorateur sont relatifs. La fenêtre locale reçoit uniquement les permissions IPC de cette table. Le dialogue de sélection de dossiers est utilisé depuis Rust.

## Données

- `auraia.sqlite3` réside dans le dossier local de données d’application résolu par Tauri, généralement sous `%LOCALAPPDATA%/studio.auraia.desktop/` sous Windows. SQLite est embarqué dans le binaire Rust.
- `settings` contient une ligne avec contraintes sur la langue et le thème. `projects` contient un identifiant, le chemin canonique, le nom et un horodatage de dernière ouverture en millisecondes.
- `PRAGMA user_version` suit les migrations. La migration 1 s’exécute dans une transaction. Une base créée par un schéma futur est refusée.
- Un nouveau dossier contient `auraia.project.json` avec `schemaVersion: 1` et le nom du projet. Ouvrir un dossier existant ne modifie pas son contenu. Si l’indexation SQLite échoue après création du manifeste, le projet demeure ouvrable depuis son dossier.
- Le projet actif et l’historique du terminal vivent en mémoire dans la session courante. Les projets récents et les préférences survivent à un redémarrage.

## Terminal et explorateur

Rust utilise une capacité de répertoire pour le projet actif. Il rejette les chemins absolus, les sorties par `..`, les liens symboliques, les points d’analyse Windows et les fichiers à liens physiques multiples lors de la lecture. Il refuse les fichiers spéciaux et restreint la prévisualisation à un texte UTF-8 de 128 Kio maximum. Les énumérations sont bornées à 500 entrées et signalent la troncature.

Le terminal implémente six commandes internes, sans exécuter de processus ou de shell. Les chemins avec espaces peuvent être saisis entre guillemets. `cd` sans argument revient à la racine. Le changement de projet réinitialise la vue, le dossier courant et l’historique.

## Adaptateurs IA

`AiAdapter` décrit un identifiant stable et une méthode asynchrone `complete` acceptant une conversation typée. Le résultat est une réponse textuelle ou une erreur structurée. Aucun fournisseur, agent, secret ou outil IA n’est chargé par AuraIA 0.1.0.

## Compatibilité et ressources

| Composants épinglés | Versions et vérification |
| --- | --- |
| React et React DOM | 19.3.1 des deux côtés, types React 19.3 |
| TypeScript, Vite et plugin React | 5.9.3, 7.3.8 et 5.2.0. Les contraintes déclarées par Vite et son plugin se recoupent sur Node 22.12+ et 24 |
| Tailwind et intégration Vite | 4.3.5 des deux côtés, intégration compatible Vite 7. Plancher Chromium 111 |
| Tauri API, CLI et Rust | 2.13.0. `tauri-build` 2.8.0, dialogue 2.9.0. Rust de validation 1.100.1 |
| SQLite et accès cloisonné | `rusqlite` 0.44.0 avec `bundled`, `cap-std` et `cap-fs-ext` 3.4.6 |
| Lucide et typographies | Lucide React 1.90.0, Inter Variable et Space Grotesk Variable 5.3.1, ressources servies depuis l’application |

Les métadonnées npm et l’index Cargo ont été consultés avant l’installation des dépendances. Les graphes exacts sont verrouillés par `package-lock.json` et `src-tauri/Cargo.lock`. L’exécution native repose sur WebView2 Evergreen sous Windows. Un seul WebView, un fichier SQLite et des lectures bornées réduisent le travail et la mémoire nécessaires. La consommation réelle sur Windows avec 8 Go reste à mesurer.
