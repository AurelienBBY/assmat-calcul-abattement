import { decrire, SANS_REGLAGE } from "../contrat.ts";

export default decrire({
  id: "fiches",
  nom: "Fiches de présence",
  famille: "justificatif",
  presentation: {
    couleur: "#c9b8f7",
    picto: '<path d="M8 24h14l6-11h22l6 11h14v44H8z" fill="#fff"/><circle cx="39" cy="45" r="13" fill="#201b2e"/><circle cx="39" cy="45" r="5" fill="#fff"/>',
    resume: "Garder la photo de la fiche papier avec le mois.",
    pour: "Celles qui remplissent une fiche papier signée.",
    inutile: "Celles qui n'ont pas de fiche papier.",
    etapes: ["Prendre la fiche en photo.", "La glisser dans le mois, recto puis verso.", "La retrouver dans les justificatifs de l'année."],
    exemple: "Décembre 2026 : recto du 1er au 15, verso du 16 au 31.",
    ou: ["Bouton dans la saisie", "Bilan du mois", "Justificatifs de l'année"],
    captures: [
      { nom: "fiche", legende: "Une photo par face", page: "saisie", etape: "presences", gestes: ["Fiche de présence"], cadre: "dialog[open]" }
    ],
    sources: []
  },
  mots: ["photo", "Photo", "Fiche de présence", "Recto", "recto"],
  reglages: SANS_REGLAGE
});
