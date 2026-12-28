import { decrire } from "../contrat.ts";
import { DEPART, lireReglages, REGLES, type Reglages } from "./regles.ts";

export default decrire<Reglages>({
  id: "heures-sup",
  nom: "Heures supplémentaires",
  famille: "suivi",
  presentation: {
    resume: "Compter les heures au-delà d'un seuil, selon la règle de l'employeur.",
    pour: "Pour vérifier les heures supplémentaires de la fiche de paie.",
    inutile: "Inutile si l'employeur n'en paie pas, ou si le décompte est déjà fait ailleurs. Ces heures ne changent pas l'abattement.",
    etapes: ["Choisir la règle de l'employeur, ou régler la sienne.", "Saisir les présences comme d'habitude ; ajouter les réunions si elles comptent.", "Lire le total sous les présences, puis le comparer avec la fiche de paie."],
    exemple: "Avec la règle du CCAS de Grenoble : première arrivée à 7h15, dernier départ à 18h, puis une réunion de 19h à 20h30. La journée fait 12 h 15, soit 2 h 15 au-delà de 10 h. Toute demi-heure commencée compte : 2 h 30.",
    ou: ["Dans les présences : réunions, heures de chaque jour et total du mois", "À l'étape Bilan, dans un encart à part de l'abattement", "Dans la page Années, sous les mois"],
    captures: [
      { nom: "total", legende: "Le total du mois, sous les présences.", page: "saisie", etape: "presences", vue: "tableau", cadre: "[data-module=\"heures-sup\"]" },
      { nom: "detail", legende: "Le détail, jour par jour.", page: "saisie", etape: "bilan", gestes: ["Détail des heures supplémentaires"], cadre: "dialog[open]" }
    ],
    sources: REGLES.map((r) => r.source)
  },
  mots: ["Réunion", "réunion", "Heures sup.", "heures sup.", " sup.", "Heures supplémentaires,"],
  reglages: { depart: DEPART, lire: lireReglages }
});
