import { decrire, SANS_REGLAGE } from "../contrat.ts";
import { enfantsQuiComptent, prenoms, SOURCES } from "../usage.ts";

export default decrire({
  id: "repas-fournis",
  nom: "Repas fournis par les parents",
  famille: "situation",
  presentation: {
    couleur: "#ffd76b",
    picto: '<circle cx="39" cy="40" r="25" fill="#fff"/><circle cx="39" cy="40" r="13" fill="#ff7a5c"/><path d="M6 16v48M72 16v48" stroke="#201b2e" stroke-width="6" stroke-linecap="round"/>',
    resume: "Ajouter au revenu la valeur des repas apportés.",
    pour: "Les accueils où les parents apportent le repas.",
    inutile: "Les repas préparés par l'assistante maternelle.",
    etapes: [
      "Ouvrir la fiche de l'enfant, dans les Paramètres.",
      "Indiquer la période où le repas est fourni par les parents.",
      "La valeur s'ajoute au revenu : un forfait par enfant et par jour de présence."
    ],
    exemple: "18 jours avec repas en 2026 ajoutent 99,00 € (18 × 5,50 €).",
    ou: ["Fiche d'un enfant", "Paramètres, forfait des repas", "Bilan du mois"],
    captures: [{ nom: "fiche", legende: "La période où les parents fournissent les repas.", page: "parametres", gestes: ["Enfants accueillis", "Repas : modifier pour Tom"], cadre: "dialog[open]" }],
    sources: SOURCES
  },
  mots: ["Forfait des repas", "fournis par l'assistante maternelle", "ournis par les parents"],
  reglages: SANS_REGLAGE,
  utilise: (d) => { const l = enfantsQuiComptent(d).filter((e) => e.repasFournis.length); return l.length ? `repas fournis par les parents pour ${prenoms(l)}` : null; }
});
