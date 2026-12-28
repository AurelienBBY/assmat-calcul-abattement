# Base, employeur et modules

Décision du propriétaire, 28 décembre 2026. Le logiciel répond d'abord à une question : **combien déclarer aux impôts ?** Le reste s'ajoute selon les besoins.

## Le tri
Si on l'enlève, la déclaration devient-elle fausse ou impossible ? Oui : base ou situation. Non : outil.

| Partie | Contenu | Où |
|---|---|---|
| **Base** | Personne, enfants, présences du lundi au vendredi en tableau, absences et motifs facultatifs, SMIC, abattement, salaire et indemnités, bilan, clôture, année, déclaration, contrôles, copies, première ouverture, exemple, aide, PDF simple | `src/core`, `src/ui` |
| **Fiche employeur** | Cases à remplir, mots de la fiche de paie, indemnités comprises ou non, modules proposés | `src/employeurs` |
| **Situations** : changent le montant | Week-end, salaire majoré, repas fournis par les parents, accueil ponctuel ; plus tard : nuit et 24 heures, plusieurs employeurs | `src/modules`, calcul dans `src/core` |
| **Outils** : jamais d'effet sur le montant | Semaine par semaine, jour par jour, heures supplémentaires (avec les réunions), fiches de présence en photo, reprise de l'ancien outil ; plus tard : IRF, fiche de paie, congés, contrats, tableur | `src/modules` |

## Règles
1. **L'employeur ne change pas la loi.** Une fiche employeur ne contient aucun calcul.
2. **Un outil ne change jamais la déclaration.** Un essai commun allume et éteint chaque module, et compare.
3. **L'interrupteur montre ou cache, il n'enlève rien.** Une situation déjà utilisée ne se désactive pas : le logiciel dit pourquoi. Un outil éteint garde ses données et ses réglages.
4. **Une vue de saisie reste toujours :** le tableau. S'il est seul, le choix de vue disparaît. Toutes les vues passent par les mêmes fonctions de `src/core`.
5. **Un module éteint disparaît partout**, sauf de la bibliothèque.
6. **Tout est livré avec le logiciel**, rien ne se télécharge : ces ordinateurs contiennent des données d'enfants.
7. **Sans explication ni capture, un module est refusé** par les essais.
8. **Une donnée d'un module inconnu est gardée**, dans la base comme dans les copies.
9. **Heures supplémentaires : un module général.** La règle vient d'une liste (« CCAS de Grenoble ») ou se règle soi-même (« Ma règle »).

## Personnes déjà équipées
Une seule personne utilise l'ancien outil et les versions 1 et 2. Elle garde tout ce qu'elle voyait : mêmes modules, mêmes réglages, mêmes montants (`src/modules/anciens.ts`, `003.sql`). Une nouvelle personne commence avec la base seule.

## Ajouter un module
1. Créer `src/modules/<identifiant>/` (minuscules, chiffres, tirets). Rien d'autre à modifier : `registre.ts` le trouve.
2. `module.ts` : `export default decrire({ … })`. Modèle le plus court : `src/modules/jour/module.ts` ; avec des réglages : `heures-sup`. `mots` : les textes que lui seul affiche.
3. `ecrans.ts` : `export default { bilan: MonEncart } satisfies EcransModule`. Les endroits possibles, et ce que chacun reçoit, sont dans `src/modules/ecrans.ts`.
4. Les calculs dans `calcul.ts`, sans écran ; leurs essais dans `essais/*.test.ts`, dont un qui refait l'exemple chiffré de la présentation.
5. Réglages : `etat.modules.reglages(id)` et `regler(id, …)`. Données : `lire(id, clé)` et `ecrire(id, clé, valeur)`. Jamais d'autre écriture, de réseau, ni d'import d'un autre module.
6. Captures : les décrire dans `presentation.captures`, puis `npm run captures -- <identifiant>`. Elles sont prises dans le vrai logiciel avec l'exemple et rangées dans `captures/`. Après un changement d'écran, les refaire toutes : `npm run captures`.
7. `npm run verifier && npm test && npm run test:ui` : les essais communs (`tests/modules.test.ts`, `tests-ui/lot14-modules.test.ts`) contrôlent le module sans rien y ajouter.

Une nouvelle règle d'heures supplémentaires n'est pas un module : un élément de plus dans `src/modules/heures-sup/regles.ts`.

Un nouvel employeur non plus : un fichier dans `src/employeurs`, sans calcul, et une ligne dans `liste.ts`.

La bibliothèque (`src/ui/bibliotheque`) se remplit seule à partir des présentations ; un « ? » mène à la page du module depuis chacun de ses encarts.

Les écrans de `semaine`, `jour` et `ancien-outil` sont encore dans `src/ui` ; leur dossier de module les importe. Un essai vérifie que la base ne s'en sert pas.
