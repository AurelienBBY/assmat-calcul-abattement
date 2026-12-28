# AB'assmat

**Un logiciel pour Windows et Mac qui aide les assistantes maternelles à suivre leurs présences et à calculer leur abattement fiscal.**

Il fonctionne sans internet, sans compte et sans abonnement. Tout reste sur l'ordinateur.

> **Version d'essai.** Le logiciel n'est pas encore terminé : voir [Où en est le logiciel](#où-en-est-le-logiciel). Il ne remplace pas la notice officielle ni les conseils des impôts.

![Accueil du logiciel](docs/accueil.png)

## À quoi il sert

Une assistante maternelle bénéficie d'un abattement sur ses revenus (article 80 sexies du code général des impôts). Pour le calculer, il faut reprendre chaque journée, pour chaque enfant, avec le SMIC en vigueur ce jour-là. À la main, c'est long et les erreurs passent facilement inaperçues.

Le logiciel fait ce calcul à partir des horaires réels, explique chaque montant et indique quoi reporter dans la déclaration.

Il convient aux assistantes maternelles employées par une **crèche, une mairie, un CCAS ou une association**, et à celles employées par des **parents**. Le calcul est le même ; le logiciel adapte les cases de la déclaration. Les deux types d'employeur dans la même année ne sont pas encore gérés.

## Comment il s'utilise

Une à deux fois par mois suffisent.

1. **Présences.** Le mois est déjà rempli avec les horaires habituels des enfants. Il reste à corriger ce qui a changé : une arrivée plus tard, un enfant malade, des congés. La saisie se fait en tableau ; deux autres vues, semaine par semaine et jour par jour, s'activent dans la bibliothèque.
2. **Salaire.** Saisir le net imposable et les indemnités, lus sur la fiche de paie.
3. **Bilan.** Vérifier l'abattement et ce qui reste imposable, puis clôturer le mois. Un mois clôturé peut être rouvert.

Un mois peut être validé avant sa fin, dès qu'il ne reste plus d'accueil prévu : pendant des congés, par exemple.

Quand les douze mois sont clôturés, la page **Années** donne les montants à reporter, case par case, en ligne ou sur papier.

![Saisie d'une semaine](docs/saisie.png)

### Une base simple, et des modules
Au départ, le logiciel ne montre que ce qui sert à la déclaration. Le reste s'active selon les besoins, dans **Paramètres, Bibliothèque**. Chaque module a sa page, avec des captures et un exemple.

| Famille | Modules | Effet sur la déclaration |
|---|---|---|
| Situations | Week-end, salaire majoré, repas fournis par les parents, accueil ponctuel | Oui |
| Façons de saisir | Semaine par semaine, jour par jour | Aucun |
| Suivis | Heures supplémentaires, avec la règle de l'employeur ou la sienne | Aucun |
| Justificatifs | Fiches de présence en photo | Aucun |

Désactiver un module n'efface rien. Un employeur, une règle ou un module peut être ajouté par chacun : voir [Contribuer](docs/contribuer.md).

### Les pages

| Page | Ce qu'on y fait |
|---|---|
| Accueil | Voir ce qu'il reste à faire |
| Saisie | Remplir un mois : présences, salaire, bilan |
| Années | Suivre l'année, préparer la déclaration, retrouver les fiches de présence |
| Paramètres | Employeur, enfants et horaires habituels, absences prévues, SMIC, bibliothèque de modules, données |

À la première ouverture, le logiciel pose quelques questions. Seul le prénom est obligatoire. Un exemple avec des données inventées permet de l'essayer sans rien saisir.

## Comment l'abattement est calculé

Pour chaque enfant et chaque jour :

| Durée d'accueil | Abattement |
|---|---|
| 8 heures ou plus | 3 fois le SMIC horaire |
| Moins de 8 heures | La même somme, en proportion de la durée |
| Salaire majoré (enfant handicapé, malade ou inadapté) | 4 fois le SMIC au lieu de 3 |

Exemple avec un SMIC horaire de 12,00 € : une journée de 9 heures donne 36,00 €, une journée de 6 heures donne 27,00 €.

- Le SMIC utilisé est **celui du jour de garde**, même s'il change en cours d'année.
- Chaque journée est arrondie au centime.
- L'abattement ne peut pas dépasser les sommes reçues.
- Quand les parents fournissent les repas, leur valeur s'ajoute au revenu.

**Sources** : [BOFiP, BOI-RSA-CHAMP-10-20-10](https://bofip.impots.gouv.fr/bofip/6377-PGP.html/identifiant=BOI-RSA-CHAMP-10-20-10-20170224) et [dépliant de la DGFiP](https://www.impots.gouv.fr/sites/default/files/media/3_Documentation/depliants/nid_4010_gp_176.pdf). Les règles et les cases peuvent changer : les vérifier chaque année sur impots.gouv.fr.

## Où sont les données

- **Sur l'ordinateur, et nulle part ailleurs.** Aucun compte, aucun serveur, aucune mesure d'usage. Le logiciel n'a pas accès à internet.
- **Une par session.** Chaque session Windows ou Mac a ses propres données.
- **Enregistrées au fur et à mesure.** Rien à enregistrer en quittant. Seules quelques fenêtres de réglage ont un bouton « Enregistrer ».
- **Non chiffrées.** Une personne qui ouvre la même session peut les lire. Un mot de passe de session protège l'ordinateur.

### Copies de sauvegarde

Le bouton en forme de disquette crée un fichier `.abbmat` qui contient tout : présences, montants et photos. Le garder ailleurs que sur l'ordinateur, sur une clé USB par exemple.

Un double-clic sur ce fichier l'ouvre dans le logiciel, sur Windows comme sur Mac. Ouvrir une copie remplace les données présentes, et il reste possible de revenir à celles d'avant.

## Installer

Il faut Windows 10 ou 11, ou macOS 13 ou plus récent.

Les versions d'essai se trouvent dans l'onglet **Actions** du dépôt, au bas de la dernière fabrication réussie. Il faut être connecté à GitHub, et chaque version n'y reste que 14 jours.

- **Windows** : extraire le `.zip`, puis ouvrir le `.exe`. Si Windows affiche un avertissement, cliquer sur « Informations complémentaires », puis « Exécuter quand même ».
- **Mac** : ouvrir le `.dmg` et glisser le logiciel dans Applications. Au premier lancement, l'autoriser dans Réglages Système, « Confidentialité et sécurité ».

Ces avertissements apparaissent parce que le logiciel n'est pas encore signé.

## Reprendre les données de l'ancien outil

Dans l'ancien outil en ligne, enregistrer une copie de chaque année. Dans le logiciel, choisir « Reprendre les données de l'ancien outil », puis ces fichiers. Les photos des fiches de présence sont dans des fichiers à part (« -fiches ») : les choisir aussi s'il y en a. Rien n'est ajouté avant la vérification, et l'ancien outil n'est jamais modifié.

L'abattement d'une année à déclarer peut être un peu plus élevé qu'avant : l'ancien outil gardait le SMIC de janvier toute l'année. Une année déjà déclarée garde ses montants.

## Où en est le logiciel

| Partie | État |
|---|---|
| Saisie, salaire, bilan, clôture | Fait |
| Accueil, années, déclaration, paramètres | Fait |
| Reprise de l'ancien outil, copies de sauvegarde | Fait |
| Modules, bibliothèque, fiches employeur | Fait |
| PDF et tableurs | À faire |
| Aide et visite guidée | À faire |
| Signature et mises à jour | À faire |

Le détail est dans [PLAN.md](PLAN.md).

## Pour les développeurs

Le logiciel est fait avec [Tauri 2](https://tauri.app), TypeScript et Svelte 5. Le Rust ne sert qu'à la fenêtre, aux fichiers et à la base SQLite : aucun calcul n'y est fait.

| Dossier | Contenu |
|---|---|
| `src/core` | Règles et calculs, sans écran ni fichier. Montants en centimes entiers |
| `src/ui` | Écrans |
| `src/stockage` | Contrat d'enregistrement, en mémoire et sur le disque |
| `src/modules` | Un dossier par module |
| `src/employeurs` | Une fiche par employeur, sans calcul |
| `src/bascule` | Reprise de l'ancien outil |
| `src-tauri` | Partie Rust |
| `maquette` | Modèle visuel |
| `reference` | Copie figée de l'ancien outil, qui sert de juge dans les essais. Ne pas la modifier |
| `tests`, `tests-ui`, `tests-fenetre` | Essais des règles, des écrans et de la vraie fenêtre |

Il faut Node 22, Rust et les [outils demandés par Tauri](https://tauri.app/start/prerequisites/).

```sh
cd logiciel
npm install
npx tauri dev      # ouvrir le logiciel
npm run dev        # les écrans seuls, dans un navigateur : /?date=2027-01-05 charge un exemple
npm run tout       # toutes les vérifications, avant chaque envoi
npx tauri build    # fabriquer l'installateur
```

### Règles du dépôt

1. **`main` alimente l'outil en ligne, encore utilisé.** Le logiciel vit sur la branche `logiciel` et n'est jamais fusionné dans `main`.
2. **Le dépôt est public** : aucune donnée réelle, aucune copie, aucune photo. Les essais utilisent des données inventées.
3. **La structure de la base ne change plus** : `001.sql`, `002.sql` et `003.sql` sont figés. Tout ajout passe par un nouveau fichier.
4. Version en ligne de référence : `e71aaa3648ed3fa8f7d2d335734c874ff9df59f4`.

## Licence

AB'assmat, © 2026 Aurélien BBY, est un logiciel libre distribué sous [licence publique générale GNU Affero, version 3](LICENSE) (AGPL-3.0-only).

- Chacun peut l'utiliser, l'étudier, le modifier et le partager.
- Une version modifiée, distribuée ou proposée en ligne, doit donner son code sous la même licence.
- Le logiciel est fourni sans garantie.

**Nom et logo.** La licence porte sur le code. Elle ne donne pas le droit d'utiliser le nom « AB'assmat » ni son logo pour une version modifiée : elle doit porter un autre nom et un autre logo, et ne pas laisser croire qu'elle vient de l'auteur.

Les polices et les bibliothèques utilisées gardent leurs propres licences.
