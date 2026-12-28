import { decrire, SANS_REGLAGE } from "../contrat.ts";
import { joursParAnnee, SOURCES } from "../usage.ts";

export default decrire({
  id: "accueil-ponctuel",
  nom: "Accueil ponctuel",
  famille: "situation",
  presentation: {
    couleur: "#8bd9b0",
    picto: '<circle cx="28" cy="26" r="14" fill="#fff"/><path d="M6 68c0-26 44-26 44 0z" fill="#fff"/><path d="M61 22v24M49 34h24" stroke="#201b2e" stroke-width="7" stroke-linecap="round"/>',
    resume: "Noter un enfant accueilli quelques jours seulement.",
    pour: "Les remplacements, dépannages et accueils relais.",
    inutile: "Les enfants accueillis toute l'année : ils vont dans la liste des enfants.",
    etapes: [
      "Choisir « Ajouter » dans la saisie.",
      "Écrire le prénom, les dates et les heures.",
      "L'enfant compte dans l'abattement ces jours-là."
    ],
    exemple: "Un accueil de 9 h à 17 h compte pour une journée entière.",
    ou: ["Fiche du jour", "Bouton « Ajouter »", "Détail de l'abattement"],
    captures: [{ nom: "ajout", legende: "Un prénom, des dates et des heures.", page: "saisie", etape: "presences", gestes: ["Ajouter", "Accueil ponctuel Enfant accueilli quelques jours"], cadre: "dialog[open]" }],
    sources: SOURCES
  },
  mots: ["Relais", "relais", "ccueil ponctuel"],
  reglages: SANS_REGLAGE,
  utilise: (d) => { const n = joursParAnnee(d, (p) => p.qui.type === "relais")[0]; return n ? `${n.jours.length} ${n.jours.length > 1 ? "jours notés" : "jour noté"} en ${n.annee}` : null; }
});
