import { decrire, SANS_REGLAGE } from "../contrat.ts";

export default decrire({
  id: "jour",
  nom: "Jour par jour",
  famille: "saisie",
  presentation: {
    couleur: "#a9c7ff",
    picto: '<rect x="6" y="10" width="66" height="58" rx="10" fill="#fff"/><path d="M6 27h66" stroke="#201b2e" stroke-width="6"/><circle cx="39" cy="49" r="11" fill="#ff7a5c"/>',
    resume: "Une seule journée à l'écran, en grand.",
    pour: "Une saisie quotidienne ou un texte agrandi.",
    inutile: "Un mois presque sans changement.",
    etapes: ["Choisir un jour dans le petit calendrier.", "Corriger les heures avec les boutons.", "« Suivant à compléter » mène au prochain oubli."],
    exemple: null,
    ou: ["Choix de vue de la saisie"],
    captures: [
      { nom: "jour", legende: "Une journée, avec le calendrier du mois", page: "saisie", etape: "presences", vue: "jour", cadre: ".pile > .carte" }
    ],
    sources: []
  },
  mots: ["Jour par jour"],
  reglages: SANS_REGLAGE
});
