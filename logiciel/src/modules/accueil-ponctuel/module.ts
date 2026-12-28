import { decrire, SANS_REGLAGE } from "../contrat.ts";
import { joursParAnnee, SOURCES } from "../usage.ts";

export default decrire({
  id: "accueil-ponctuel",
  nom: "Accueil ponctuel",
  famille: "situation",
  presentation: {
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
    captures: [{ nom: "ajout", legende: "Un prénom, des dates et des heures.", page: "saisie", etape: "presences", gestes: ["Ajouter", "Accueil relais Enfant accueilli quelques jours"], cadre: "dialog[open]" }],
    sources: SOURCES
  },
  reglages: SANS_REGLAGE,
  utilise: (d) => { const n = joursParAnnee(d, (p) => p.qui.type === "relais")[0]; return n ? `${n.jours.length} ${n.jours.length > 1 ? "jours notés" : "jour noté"} en ${n.annee}` : null; }
});
