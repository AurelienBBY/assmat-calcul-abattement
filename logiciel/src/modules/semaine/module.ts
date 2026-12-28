import { decrire, SANS_REGLAGE } from "../contrat.ts";

export default decrire({
  id: "semaine",
  nom: "Semaine par semaine",
  famille: "saisie",
  presentation: {
    couleur: "#7dbcff",
    picto: '<rect x="6" y="14" width="16" height="54" rx="5" fill="#fff"/><rect x="31" y="26" width="16" height="42" rx="5" fill="#201b2e"/><rect x="56" y="14" width="16" height="38" rx="5" fill="#fff"/>',
    resume: "Voir les journées comme un agenda et tirer les barres.",
    pour: "Relire tranquillement, une semaine après l'autre.",
    inutile: "Une saisie rapide au clavier : le tableau convient mieux.",
    etapes: ["Chaque enfant est une barre de couleur.", "Tirer le haut ou le bas change l'heure.", "« Conforme, semaine suivante » passe à la suite."],
    exemple: null,
    ou: ["Choix de vue de la saisie"],
    captures: [
      { nom: "semaine", legende: "La semaine, et la fiche du jour à droite", page: "saisie", etape: "presences", vue: "semaine", cadre: ".pile > .carte" }
    ],
    sources: []
  },
  mots: ["Semaine par semaine", "semaine par semaine", "semaine relue", "semaines relues", "Relecture"],
  reglages: SANS_REGLAGE
});
