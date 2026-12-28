# Plan de travail — logiciel AB'assmat

État au 26 décembre 2026. La maquette « Chapitres » est validée, les calculs de base et la reprise des anciennes données sont écrits et testés. Il reste à construire le vrai logiciel.

## 1. Règles qui ne changent pas
1. **`main` et la page en ligne ne sont jamais touchées**, jusqu'à nouvel ordre du propriétaire : ni envoi, ni fusion, ni réglage Pages.
2. Un seul endroit de travail : la branche `logiciel`, dossier `logiciel/`. Seule exception, si le propriétaire l'accepte : un fichier `.github/workflows/logiciel.yml` **sur cette branche uniquement**, en lecture seule, pour fabriquer les installateurs.
3. Dépôt public : données inventées seulement. Les essais avec les vraies données se font sur l'ordinateur du propriétaire.
4. Aucune connexion réseau, sauf la recherche de mise à jour.
5. En cas de doute sur un écran, la maquette fait foi. En cas de doute sur un montant, l'ancien outil fait foi, hors règle du SMIC.

## 2. Organisation
**Chef de chantier (session principale)** : écrit les contrats, distribue les lots, relit, assemble, lance tous les tests et fait seul les envois.

**Constructeurs** : un lot chacun, dans une copie de travail séparée, trois en même temps au plus (la machine a deux cœurs et Rust est lourd à compiler).

**Contrôleur** : n'a pas participé au lot. Il part du contrat et cherche à le mettre en défaut.

### Fiche donnée à chaque sous-agent
- le but et les écrans de la maquette concernés ;
- les fichiers qu'il peut modifier, tous les autres sont en lecture seule ;
- les contrats à respecter, sans les changer : s'il en manque un, il s'arrête et le signale ;
- les tests à écrire et le résultat attendu ;
- interdits : `git push`, `main`, changement de branche, nouvelle dépendance sans accord du chef, donnée réelle.

### Passage d'un lot
1. Le constructeur rend son travail avec ses tests.
2. Le contrôleur l'examine et liste les défauts, preuves à l'appui.
3. Le chef fait corriger, assemble et relance **tous** les tests, pas seulement ceux du lot.
4. Le chef vérifie que `main` est toujours sur `e71aaa3` et qu'aucun fichier hors périmètre n'a changé, puis envoie sur `logiciel`.

Une vague ne démarre que si la précédente est assemblée et verte.

### Coupures et reprises
Le travail peut s'arrêter à tout moment (limite du forfait). Pour ne rien perdre :
1. Chaque lot est découpé en étapes courtes, enregistrées une par une dans l'historique.
2. Un lot en cours est envoyé sur sa propre branche `logiciel-lot-N`. La branche `logiciel` ne reçoit que des lots vérifiés : elle fonctionne toujours.
3. La section 9 est mise à jour à chaque étape : fait, en cours, prochaine action, défauts connus.
4. Près de la limite, aucun nouveau sous-agent n'est lancé : on termine, on enregistre, on s'arrête.
5. À la reprise : relire la section 9, vérifier que `main` est sur `e71aaa3`, comparer avec l'historique réel, relancer tous les tests, puis continuer. Le travail non enregistré d'un sous-agent interrompu est contrôlé ou refait, jamais supposé bon.

## 3. Contrats écrits avant de répartir (lot 0)
- **Données** : tables SQLite, identifiants uniques, dates de modification, traces de suppression, numéro de version.
- **Stockage** : liste des commandes entre les écrans et le disque. Une version en mémoire permet de construire les écrans avant la vraie base.
- **Calculs** : fonctions pures ; aucun montant n'est calculé dans un écran.
- **Apparence** : couleurs claires et sombres, tailles, composants, animations.
- **Textes** : vocabulaire unique (présences, salaire, bilan, clôturer, copie).

## 4. Les lots

| Vague | Lot | Contenu | Dépend de |
|---|---|---|---|
| 0 | **0. Socle** (chef) | Maquette rangée dans `maquette/`, contrats, projet Svelte + Tauri, fenêtre vide, vérifications automatiques | – |
| 1 | **1. Stockage** | SQLite en Rust, enregistrement immédiat et sûr en cas de coupure, photos, montée de version des données | 0 |
| 1 | **2. Calculs complets** | Mois prérempli, horaires qui changent, absences, relais, repas, clôture, total d'année | 0 |
| 1 | **3. Composants** | Boutons, fenêtres, champs d'heure et de montant, menu, train, clair/sombre, taille du texte, clavier | 0 |
| 2 | **4. Saisie semaine** | Barres à tirer, minute par minute, fiche du jour, relecture des semaines | 1, 2, 3 |
| 2 | **5. Tableau et jour par jour** | Les deux autres vues, choix du mois, absences sur plusieurs jours | 1, 2, 3 |
| 2 | **6. Salaire et bilan** | Deux montants, bilan, heures sup. pour information, clôture et réouverture | 1, 2, 3 |
| 3 | **7. Accueil et années** | Bonjour, points à traiter, années, déclaration, comparaison, justificatifs | 2, 6 |
| 3 | **8. Première ouverture et paramètres** | Assistante maternelle, enfants, SMIC, affichage | 1, 3 |
| 3 | **9. Bascule et copies** | Reprise de l'ancien outil avec photos, copie `.abbmat`, double-clic, restauration | 1, 2 |
| 4 | **10. PDF** | Mois, année, dossier de contrôle, économie d'encre | 7 |
| 4 | **11. Aide** | Questions fréquentes, visite guidée sur un mois d'exercice | 4 à 8 |
| 4 | **12. Installation et mises à jour** | Installateurs Windows et Mac, mises à jour signées, icônes | 0, 9 |

Les lots 4 et 5 se ressemblent : la fiche du jour appartient au lot 4, le lot 5 l'utilise sans la modifier.

## 5. Points d'arrêt avec le propriétaire
| Point d'arrêt | Après | Ce qu'il essaie |
|---|---|---|
| **A. Ça s'ouvre** | Vague 1 | Le logiciel s'ouvre sur son Mac, une saisie est retrouvée après fermeture |
| **B. Un mois complet** | Vague 2 | Saisir, relire, clôturer un mois |
| **C. Une année et la bascule** | Vague 3 | Ouvrir ses vraies copies sur son ordinateur et comparer les totaux |
| **D. Version d'essai** | Vague 4 | Installation sur le PC Windows de l'utilisatrice |

## 6. Contrôles généraux avant la version d'essai
1. **Montants** : comparaison avec l'ancien outil sur des années inventées, au centime.
2. **Pannes** : coupure pendant un enregistrement, disque plein, fichier abîmé, copie interrompue.
3. **Données** : aller-retour saisie → copie → restauration identique, photos comprises.
4. **Confidentialité et sécurité** : rien n'est envoyé, droits de la fenêtre au minimum, dépendances vérifiées.
5. **Accessibilité** : clavier seul, lecteur d'écran, texte très grand, contrastes clair et sombre.
6. **Usage** : parcours des six profils de la maquette, visite guidée jusqu'au bout.
7. **Windows et Mac** : installation, mise à jour, désinstallation sans perte de données.

## 7. Passage de l'ancien au nouveau
1. L'utilisatrice fait une copie complète de l'ancien outil, photos comprises.
2. Le logiciel la reprend et affiche les totaux des deux outils côte à côte.
3. Les deux outils servent en parallèle pendant un mois réel clôturé.
4. L'ancien lien reste en ligne tant que le propriétaire n'en décide pas autrement. Son arrêt n'est pas dans ce plan.

## 8. Risques suivis
| Risque | Parade |
|---|---|
| Montant différent de l'ancien outil en 2026 | Les deux montants affichés à la reprise, avec l'explication (SMIC du jour) |
| Affichage différent entre Windows et Mac | Essais automatiques sur les deux dès la vague 1 |
| Avertissement de Windows à l'installation | Installation accompagnée au début, signature payante à décider plus tard |
| Perte de l'ordinateur | Rappel de copie, restauration testée |
| Deux lots modifient le même fichier | Fichiers réservés par lot, contrats figés, assemblage par le chef seul |

## 9. Suivi
| Lot | État |
|---|---|
| 0. Socle | Fait. GitHub fabrique les versions Windows et Mac à chaque envoi sur `logiciel` |
| 1. Stockage | Fait, contrôlé, corrigé |
| 2. Calculs complets | Fait, contrôlé, corrigé |
| 3. Composants | Fait, contrôlé, corrigé |
| 4. Saisie semaine | Fait, contrôlé, corrigé |
| 5. Tableau, jour par jour, absences | Fait, contrôlé, corrigé |
| 6. Salaire, bilan, photos | Fait, contrôlé, corrigé |
| 7. Accueil, années, déclaration | Fait, contrôlé, corrigé |
| 8. Première ouverture, paramètres | Fait, contrôlé, corrigé |
| 9. Reprise de l'ancien outil, copies | Fait, contrôlé, corrigé |
| 10. PDF et tableur | En cours, branche `logiciel-lot-10` |
| 11. Aide et visite guidée | En cours, branche `logiciel-lot-11` |
| 12. Installation et mises à jour | En cours, branche `logiciel-lot-12` |

**Vague 3 bis, base et modules** (accord du propriétaire, 28 décembre 2026 ; règles dans `docs/modules.md`) :
| Lot | Contenu | État |
|---|---|---|
| 13. Données | 003.sql, Rust, conformité, week-end et cases « parents » dans `src/core`, déclarant, agrément | Fait, contrôlé, corrigé |
| 14. Extraction | Registre, heures supplémentaires, fiches en photo, vues et reprise deviennent des modules | Fait, contrôlé, corrigé |
| 15. Bibliothèque | Maquette à valider, pages des modules, fiche employeur, première ouverture, captures automatiques | Fait, contrôlé, corrigé |
| 16. Contribuer | Module modèle, guide, essai par quelqu'un qui ne connaît pas le projet, contrôle | Fait, contrôlé, corrigé |

**Prochaine action** : vague 4 lancée le 28 décembre 2026 (accord du propriétaire). Au retour des lots 10, 11 et 12 : contrôle indépendant, corrections, assemblage, puis version d'essai (point d'arrêt D). Aucune publication ni étiquette sans son accord. Ses retours sur la version à modules (construction 52305666713) passent en premier.

### À ne pas oublier
- **Structure de la base gelée** : 001.sql et 002.sql ne changent plus jamais ; 003.sql est figé aussi, livré le 28 décembre 2026. Tout ajout passe par 004.sql.
- **Règle absolue de la reprise** : aucune consigne, aucun fichier posé ne doit pouvoir supprimer ou remplacer par plus ancien quoi que ce soit dans l'ancien outil.
- **iPhone** : une photo qui n'est que sur le téléphone ne peut pas être reprise sans risque ; elle s'ajoute à la main.
- **Déclarant 1 ou 2** : le choix n'est gardé que pour la séance.
- **SMIC du jour : confirmé** (BOFiP BOI-RSA-CHAMP-10-20-10, remarque après le § 490). L'ancien outil garde celui de janvier : abattement trop bas quand le SMIC monte en cours d'année.
- **Repas fournis par les parents : imposables**, compris dans le « reçu » (même texte, § 460). 5,45 € par jour en 2025 (dépliant DGFiP GP 176). 2026 : 5,50 €. Se saisit par année dans les Paramètres.
- **Au printemps** : revérifier les cases de la déclaration (1AJ/1BJ, 1GA/1HA) et la marche à suivre en ligne et sur papier, dans la brochure de l'année.
- **Heures supplémentaires exonérées** (1GH/1HH) : vérifier sur une vraie fiche si le net imposable les exclut déjà.
- **Lot 12** : essayer sur de vraies machines le double-clic sur une copie, les fenêtres de choix de fichier, l'antivirus et une clé USB.
- Aucun essai n'a encore été fait avec un vrai lecteur d'écran, ni dans WebView2 autrement que par la fabrication.
