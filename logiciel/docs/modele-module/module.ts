import { decrire } from "../contrat.ts";
import { DEPART, lireReglages } from "./calcul.ts";

export default decrire({
  id: "IDENTIFIANT",
  nom: "NOM",
  // « suivi », « justificatif », « document » ou « saisie ». « situation » : seulement si le montant à déclarer change.
  famille: "suivi",
  presentation: {
    couleur: "#8bd9b0",
    // Dessin à plat de 78 × 78, en blanc et #201b2e.
    picto: '<rect x="10" y="10" width="58" height="58" rx="12" fill="#fff"/><path d="M24 40l10 10 20-22" stroke="#201b2e" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    resume: "Compter les longues journées du mois.",
    pour: "Les personnes qui veulent suivre leurs longues journées.",
    inutile: "Les horaires toujours courts.",
    etapes: ["Choisir à partir de combien d'heures une journée est longue.", "Les présences déjà saisies suffisent.", "Lire le total à l'étape Bilan."],
    exemple: "À partir de 9 heures : une journée de 8 h à 17 h 30, soit 9 h 30, compte pour une longue journée.",
    ou: ["Bilan du mois"],
    captures: [{ nom: "bilan", legende: "Le total du mois, à part de l'abattement", page: "saisie", etape: "bilan", cadre: '.carte:has([data-module="IDENTIFIANT"])' }],
    // D'où vient la règle, et quand elle a été vérifiée. Obligatoire pour une situation.
    sources: []
  },
  // Textes que lui seul affiche, nulle part ailleurs dans le logiciel : les essais vérifient qu'ils disparaissent quand il est désactivé.
  mots: ["NOM"],
  reglages: { depart: DEPART, lire: lireReglages }
});
