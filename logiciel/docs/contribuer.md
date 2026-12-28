# Contribuer à AB'assmat

Trois façons d'adapter le logiciel, de la plus simple à la plus complète. Les règles de fond sont dans [modules.md](modules.md).

| Besoin | Quoi faire | Programmer ? |
|---|---|---|
| Mon employeur n'est pas dans la liste | [Ajouter un employeur](#ajouter-un-employeur) | Non, remplir une fiche |
| Mon employeur compte autrement les heures supplémentaires | [Ajouter une règle](#ajouter-une-règle-dheures-supplémentaires) | Non, remplir quelques lignes |
| Le logiciel ne répond pas à ma question | [Ajouter un module](#ajouter-un-module) | Oui, un peu |

Sans rien modifier, une idée ou une erreur peut aussi être décrite dans l'onglet **Issues** du dépôt.

**Le dépôt est public.** Aucune donnée réelle, aucune fiche de paie, aucun document interne d'un employeur, aucun prénom d'enfant.

## Préparer son ordinateur
Il faut [Node 22](https://nodejs.org) et Git. Rust n'est utile que pour fabriquer l'installateur.

```sh
git clone -b logiciel https://github.com/AurelienBBY/assmat-calcul-abattement
cd assmat-calcul-abattement/logiciel
npm install
npx playwright install chromium
npm run dev
```

Ouvrir ensuite `http://localhost:5173/?date=2027-01-05` : le logiciel s'affiche dans le navigateur avec un exemple inventé. Rien n'est enregistré.

## Ajouter un employeur
1. Copier `src/employeurs/ccas-grenoble.ts` sous un nouveau nom, en minuscules et sans accent : `ccas-lyon.ts`.
2. Remplir la fiche. Chaque ligne est expliquée dans `src/employeurs/contrat.ts`. Une réponse inconnue s'écrit `null` : le logiciel posera la question.
3. L'ajouter dans `src/employeurs/liste.ts`.
4. Indiquer la source et la date de vérification. Sans date, l'écran affiche « à vérifier ».

Une fiche ne contient aucun calcul : la loi est la même pour tous.

## Ajouter une règle d'heures supplémentaires
Ajouter un élément dans `src/modules/heures-sup/regles.ts`, sur le modèle des autres : seuil par jour ou par semaine, arrondi, réunions comptées ou non, source. Pour un usage personnel, « Ma règle » suffit, directement dans le logiciel.

## Ajouter un module
Un module tient dans un seul dossier. Le logiciel le trouve tout seul.

### 1. Vérifier que c'en est un
Si on l'enlève, la déclaration devient-elle fausse ? Si oui, c'est une **situation** : en parler d'abord dans une issue, car le calcul est dans la base. Sinon, c'est un module.

### 2. Créer le dossier
```sh
npm run nouveau-module -- mon-module "Nom du module"
```
Il contient déjà un petit module complet, qui marche. Il reste à le transformer.

### 3. Le transformer
| Fichier | Contenu |
|---|---|
| `module.ts` | Sa page dans la bibliothèque : à quoi il sert, pour qui, étapes, exemple, captures |
| `calcul.ts` | Ses calculs et la lecture de ses réglages |
| `Bilan.svelte`, `Reglages.svelte` | Ses écrans. Les noms sont libres |
| `ecrans.ts` | Où ses écrans apparaissent. Tous les endroits possibles : `src/modules/ecrans.ts` |
| `essais/` | Ses essais, dont un qui refait l'exemple écrit dans `module.ts` |

- **Lire les présences** : `ouvert.mois.jours`. Le modèle de données est `src/core/modele.ts`. Les heures sont en minutes depuis minuit, les montants en centimes entiers.
- **Réglages** : `etat.modules.reglages("mon-module")` et `etat.modules.regler("mon-module", { … })`.
- **Données propres au module** : `etat.modules.lire("mon-module", "clé")` et `etat.modules.ecrire("mon-module", "clé", valeur)`.
- **Composants prêts** (boutons, champs, fenêtres) : `src/ui/composants/index.ts`. Heures, montants et dates en français : `src/ui/formats.ts`. Couleurs : `src/ui/styles/jetons.css`.
- **Interdits** : modifier les présences, utiliser internet, importer un autre module, ajouter une bibliothèque.

### 4. L'essayer
Relancer `npm run dev`, ouvrir l'exemple, puis Paramètres, Bibliothèque, et activer le module.

### 5. Faire les captures
```sh
npm run captures -- mon-module
```
Elles sont prises dans le logiciel avec l'exemple. Jamais de capture faite à la main.

### 6. Tout vérifier
```sh
npm run verifier
npm test
npm run test:ui
```
Des essais communs contrôlent chaque module, sans rien écrire de plus : la page est complète, la déclaration ne change pas quand on l'active, il disparaît des écrans quand on le désactive. `npm run test:ui` dure une vingtaine de minutes.

### 7. Le proposer
Envoyer une demande de fusion vers la branche **`logiciel`**, jamais vers `main`. Dire à quelle question le module répond, et d'où vient la règle. S'il est accepté, il arrive avec la version suivante.

Le code proposé est placé sous la licence du logiciel, l'[AGPL v3](../LICENSE).

## Écrire pour les utilisatrices
Phrases courtes, mots simples, vouvoiement évité dans les boutons. Dire ce que la personne voit, pas comment c'est fait. Un doute se dit : « à vérifier ».
