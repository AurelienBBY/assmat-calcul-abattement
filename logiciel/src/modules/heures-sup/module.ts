import { decrire } from "../contrat.ts";
import { DEPART, lireReglages, REGLES, type Reglages } from "./regles.ts";

export default decrire<Reglages>({
  id: "heures-sup",
  nom: "Heures supplémentaires",
  famille: "suivi",
  presentation: {
    couleur: "#ffc93c",
    picto: '<circle cx="37" cy="40" r="28" fill="#fff"/><path d="M37 23v17l12 8" stroke="#201b2e" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="62" cy="17" r="14" fill="#201b2e"/><path d="M62 10v14M55 17h14" stroke="#fff" stroke-width="4"/>',
    resume: "Compter les heures dues et les comparer à la fiche de paie.",
    pour: "Les journées longues, ou suivies de réunions.",
    inutile: "Les horaires toujours réguliers et courts.",
    etapes: ["Choisir la règle de l'employeur.", "Les présences déjà saisies suffisent.", "Ajouter les réunions, si elles comptent.", "Comparer le total du mois à la fiche de paie."],
    exemple: "Avec la règle du CCAS de Grenoble : accueil de 7h30 à 18h10, soit 10 h 40. Au-delà de 10 h, chaque demi-heure commencée compte : 1 h due.",
    ou: ["Sous les présences", "Bilan du mois", "Page Années"],
    captures: [
      { nom: "total", legende: "Le total du mois, sous les présences.", page: "saisie", etape: "presences", vue: "tableau", cadre: "[data-module=\"heures-sup\"]" },
      { nom: "detail", legende: "Le détail, jour par jour.", page: "saisie", etape: "bilan", gestes: ["Détail des heures supplémentaires"], cadre: "dialog[open]" }
    ],
    sources: REGLES.map((r) => r.source)
  },
  mots: ["Réunion", "réunion", "Heures sup.", "heures sup.", " sup.", "Heures supplémentaires,"],
  reglages: { depart: DEPART, lire: lireReglages }
});
