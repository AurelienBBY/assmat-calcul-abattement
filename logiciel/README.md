# AB'assmat, logiciel

Cœur du futur logiciel (Tauri + TypeScript). Aucun écran pour l'instant.

- `src/core` : types, modèle de données, SMIC, abattement, heures supplémentaires. Montants en centimes entiers.
- `src/bascule` : reprise des copies de l'ancien outil en ligne.
- `reference` : copie figée du code de l'ancien outil. Elle sert de juge dans les tests, ne pas la modifier.
- `tests` : `npm install`, puis `npm run tout`.

## Ne pas casser l'outil en ligne
1. `main` alimente la page en ligne : ce travail reste sur la branche `logiciel` et n'est jamais fusionné dans `main`.
2. Jusqu'à nouvel ordre, rien n'est envoyé sur `main` et rien ne change dans les réglages GitHub Pages. À faire dans GitHub : protéger `main`.
3. Version en ligne au 26 décembre 2026 : `e71aaa3648ed3fa8f7d2d335734c874ff9df59f4`. C'est elle qu'il faut remettre en cas de problème. Étiquette `en-ligne-stable` à poser dessus depuis GitHub.
4. Le dépôt est public : aucune donnée réelle, aucune copie, aucune photo.

## Bascule des données
1. Dans l'ancien outil, faire une copie de chaque année, photos comprises.
2. Dans le logiciel, choisir ces fichiers et indiquer les années déjà déclarées : la copie ne le dit pas.
3. Comparer les totaux affichés avec ceux de l'ancien outil. Aucune donnée n'est enregistrée avant accord.
4. Garder les deux outils un mois. L'ancien reste consultable, ses fichiers ne sont jamais modifiés.

| Cas | Traitement |
|---|---|
| Année déclarée | Ancienne règle (SMIC de janvier) : le montant ne change pas |
| Année à déclarer | SMIC du jour : le montant peut augmenter, les deux sont affichés |
| Jour sans accueil | Repris sans motif : l'ancien outil ne le note pas |
| Indemnités à 0 | « Pas saisi » si le mois est ouvert, « zéro » s'il est terminé |
| Mois modifié dans les deux outils | Jamais écrasé : la question est posée |

Reste à faire : contrôle des photos à la lecture, enregistrement sur l'ordinateur (SQLite), fenêtre Tauri.
