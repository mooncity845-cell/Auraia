# Phase 1 — Rapport de vérification

## Périmètre livré

AuraIA 0.1.0 fournit un client Tauri 2 et une interface React bilingue avec douze espaces. Le noyau Rust gère la création et l’ouverture de dossiers de projet, leur liste récente, la persistance SQLite, l’explorateur de fichiers texte et un terminal à six commandes internes. Le thème par défaut est sombre. Les thèmes clair et système sont disponibles depuis les paramètres. Les panneaux de l’AI Workspace et la barre latérale peuvent être redimensionnés.

L’espace de conversation et le panneau d’activité indiquent que les services IA sont indisponibles. Le contrat d’adaptateur est défini dans le noyau. Build Studio, Animation Studio, UI Studio, VFX Studio, Game Design, Skills, Outils MCP et Tests et optimisation affichent leur indisponibilité. Les phases 2 à 10 restent en attente.

Le dossier initial ne contenait aucun dépôt Git exploitable. Le README de LifeIA a été examiné. AuraIA a ensuite été créé séparément dans le nouveau dépôt GitHub demandé.

## Résultats

| Vérification | Résultat observé |
| --- | --- |
| `npm run build` | TypeScript et Vite ont compilé. JavaScript 267,74 ko, 84,29 ko gzip. Illustration locale 55,65 ko |
| `AURAIA_CHROMIUM=/usr/bin/chromium npm run test:ui` | 4/4. Douze routes, états indisponibles, FR/EN, persistance web, thèmes, redimensionnement à la souris et au clavier, largeur de 390 px |
| `cargo test --locked --manifest-path src-tauri/Cargo.toml --workspace` | 12/12 sous Linux. Création et ouverture, persistance, version de schéma, refus des écrasements, changements de projet, terminal et confinement des fichiers |
| `cargo clippy --locked --manifest-path src-tauri/Cargo.toml --workspace --all-targets -- -D warnings` | Réussi sous Linux |
| `npm run tauri build -- --debug --no-bundle --ci` | Binaire natif Linux créé |
| Parcours natif Linux avec WebKitGTK | Application démarrée sous Xvfb avec les bibliothèques WebKitGTK relocalisées pour le test. Le pont IPC a confirmé l’initialisation SQLite, la réouverture d’un projet, l’exploration, la lecture, le terminal et le rejet d’un chemin hors projet. Le changement de langue depuis l’interface a été vérifié dans SQLite |
| `cargo build --locked --manifest-path src-tauri/Cargo.toml --target x86_64-pc-windows-gnu --features tauri/custom-protocol` | Compilation croisée réussie. `auraia.exe` identifié comme PE32+ x86-64 et `WebView2Loader.dll` produit |
| `npm run tauri build -- --ci --debug --target x86_64-pc-windows-gnu --bundles nsis` | Installateur NSIS de débogage généré par compilation croisée. Charge utile x64, 7,54 Mio. Installation et signature Windows à valider |
| `cargo fmt --manifest-path src-tauri/Cargo.toml --all -- --check` | Réussi |
| `npm audit --omit=dev --audit-level=high` | Aucune vulnérabilité signalée par npm sur les dépendances d’exécution au moment du test |

## Vérifications restantes

- Exécuter l’installateur et tester les dialogues graphiques de création et d’ouverture, puis redémarrer l’application sous Windows 10 et Windows 11 avec WebView2 Evergreen.
- Mesurer la mémoire et le temps de démarrage sur un poste Windows de 8 Go.
- Générer et tester la version de production MSVC sur Windows. Les instructions figurent dans le [README](README.md).
