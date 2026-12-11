# Règles permanentes de AuraIA

- Uniquement la phase explicitement demandée. Ne jamais passer automatiquement à la suivante.
- Conserver Tauri 2, Rust, React, TypeScript, Tailwind et SQLite. Vérifier les versions, les plateformes et les contraintes de mémoire avant les installations. Versionner les deux fichiers de verrouillage.
- Exécuter les actions natives dans Rust derrière des commandes Tauri étroites. Définir les contrats de données et erreurs entre Rust et TypeScript. Garder les préférences et l’index de projets dans SQLite.
- Le terminal de la phase 1 est en lecture seule et limité au projet choisi dans un dialogue natif. Aucun shell, processus ou accès réseau. Valider les chemins dans Rust et préserver cette frontière lors des modifications.
- Les fonctionnalités indisponibles restent explicitement identifiées en français et en anglais, sans résultats fictifs. L’aperçu web indique les limites des fonctions natives.
- Préserver les données existantes par des migrations SQLite versionnées. Tester la persistance, les erreurs, les changements de projet et la validation de chemins.
- Privilégier les dépendances légères, le chargement à la demande et les limites de mémoire. Maintenir l’accessibilité clavier et les préférences de mouvement réduit.
- Mettre à jour PROGRESS.md avec les commandes réellement exécutées et conserver les résultats Windows distincts des vérifications Linux ou navigateur.
- Agir sur les chemins choisis par l’utilisateur, ne jamais stocker de données personnelles, secrets ou bases locales dans Git.
