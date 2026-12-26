# CLAUDE.md — logiciel

Consigne du propriétaire (2026-12-26), valable jusqu'à nouvel ordre : **ne jamais toucher à `main` ni à ce qui affecte le lien de l'outil en ligne**.

- Travailler uniquement sur la branche `logiciel`, dans le dossier `logiciel/`. Aucun fichier modifié à la racine, sauf `.github/workflows/logiciel.yml` (accord du propriétaire, 26 décembre 2026) : branche `logiciel` seulement, lecture seule.
- Pas de fusion ni de demande de fusion vers `main`, pas d'autre workflow, pas de changement des réglages Pages.
- Version en ligne de référence : `e71aaa3`. Si l'étiquette `en-ligne-stable` existe, ne pas la déplacer ni la supprimer.
- Dépôt public : aucune donnée réelle, seulement des données inventées.
- Les règles du CLAUDE.md racine (aucune dépendance, SMIC unique par année) décrivent l'ancien outil, pas ce dossier. Voir `README.md`.

## Repères
- `src/core` calculs purs · `src/stockage` contrat et réalisations · `src/bascule` reprise · `src/ui` écrans (Svelte 5) · `src-tauri` Rust · `maquette/` modèle à suivre (`maquette-complete.html` s'ouvre seule) · `reference/` juge.
- Aucun calcul de montant dans un écran, aucun calcul du tout en Rust.
- `npm run tout` avant chaque envoi. Code et commentaires en français, simples.
- Textes affichés : français neutre et professionnel, sans jargon, « copie » et non « cloud ».
