# AuraIA

Atelier desktop local pour les projets de jeux Roblox. La version 0.1.0 livre la phase 1 du projet, consacrée aux fondations, aux données locales et à l’interface.

## Ce qui est disponible

- Création d’un dossier de projet, ouverture d’un dossier existant et réouverture depuis les projets récents.
- Navigation entre 12 espaces. Interface en français et en anglais, thèmes sombre, clair et système.
- Préférences et liste des projets récents enregistrées dans SQLite.
- Explorateur et prévisualisation des fichiers texte du projet actif. Les séparateurs de l’AI Workspace et de la barre latérale sont utilisables à la souris ou au clavier selon la largeur de la fenêtre.
- Terminal local intégré en lecture seule. Commandes disponibles `help`, `pwd`, `ls [chemin]`, `cd [chemin]`, `cat <chemin>` et `clear`.

L’interface affiche explicitement l’indisponibilité des fonctions IA et des studios à venir. Les projets existants peuvent être ouverts directement depuis leur dossier. Les fonctions locales sont accessibles gratuitement et sans compte.

## Démarrer sur Windows 10 ou 11 x64

1. Installer Node.js 22.12+ ou 24 LTS, Rust stable avec l’outil de compilation MSVC et [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) avec la charge **Développement Desktop en C++** et un SDK Windows. Installer ou mettre à jour le [runtime WebView2 Evergreen](https://developer.microsoft.com/microsoft-edge/webview2/) si nécessaire.
2. Ouvrir PowerShell à la racine du dépôt puis lancer les commandes suivantes.

   ```powershell
   rustup target add x86_64-pc-windows-msvc
   npm ci
   npm run tauri dev
   ```

3. Dans AuraIA, sélectionner **Nouveau projet** ou **Ouvrir un dossier**. Le terminal est accessible dans **AI Workspace** après l’ouverture du projet.

Pour générer un installateur Windows NSIS sur Windows, lancer cette commande.

```powershell
npm run tauri build -- --target x86_64-pc-windows-msvc
```

Tauri place l’installateur dans `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/`. L’installateur utilise un bootstrapper WebView2 qui peut demander une connexion réseau à l’installation. Voir [PROGRESS.md](PROGRESS.md) pour les plateformes vérifiées.

## Aperçu navigateur

```sh
npm ci
npm run dev
```

Ouvrir l’URL affichée par Vite, normalement `http://127.0.0.1:1420/`. Les actions sur le système de fichiers et le terminal sont désactivés dans cet aperçu. Les préférences y sont stockées dans le navigateur.

## Vérification

```sh
npm run build
npx playwright-core install chromium
npm run test:ui
cargo test --locked --manifest-path src-tauri/Cargo.toml -p auraia-core
cargo fmt --manifest-path src-tauri/Cargo.toml --all -- --check
```

Pour utiliser un Chromium déjà installé, définir `AURAIA_CHROMIUM` sur son exécutable. Pour compiler le client natif sous Linux, installer aussi les [prérequis Tauri Linux](https://v2.tauri.app/start/prerequisites/#linux), puis lancer `npm run tauri build -- --debug --no-bundle --ci`.

## Documentation

- [Architecture et contrats des modules](docs/ARCHITECTURE.md)
- [Feuille de route](ROADMAP.md)
- [Rapport de vérification](PROGRESS.md)
- [Règles permanentes du dépôt](AGENTS.md)
