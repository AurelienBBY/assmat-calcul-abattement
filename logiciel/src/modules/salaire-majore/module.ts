import { decrire, SANS_REGLAGE } from "../contrat.ts";
import { enfantsQuiComptent, prenoms, SOURCES } from "../usage.ts";

export default decrire({
  id: "salaire-majore",
  nom: "Salaire majoré",
  famille: "situation",
  presentation: {
    couleur: "#f7a9c6",
    picto: '<path d="M39 68S8 49 8 28a15 15 0 0 1 31-6 15 15 0 0 1 31 6c0 21-31 40-31 40z" fill="#fff"/><path d="M39 30v20M29 40h20" stroke="#201b2e" stroke-width="7" stroke-linecap="round"/>',
    resume: "Appliquer l'abattement plus élevé d'un enfant handicapé, malade ou inadapté.",
    pour: "Les contrats où l'employeur verse, pour cette raison, un salaire majoré.",
    inutile: "Les accueils sans majoration. Des heures supplémentaires majorées ne comptent pas.",
    etapes: [
      "Ouvrir la fiche de l'enfant, dans les Paramètres.",
      "Indiquer la période du salaire majoré.",
      "L'abattement passe de 3 à 4 fois le SMIC horaire, pour chaque jour de cette période."
    ],
    exemple: "Une journée de 8 heures en décembre 2026 donne 50,04 € au lieu de 37,53 €.",
    ou: ["Fiche d'un enfant", "Détail de l'abattement"],
    captures: [{ nom: "fiche", legende: "La période de salaire majoré, dans la fiche de l'enfant.", page: "parametres", gestes: ["Enfants accueillis", "Abattement : modifier pour Tom"], cadre: "dialog[open]" }],
    sources: SOURCES
  },
  mots: ["(3 SMIC)", "(4 SMIC)", "alaire majoré"],
  reglages: SANS_REGLAGE,
  utilise: (d) => { const l = enfantsQuiComptent(d).filter((e) => e.salaireMajore.length); return l.length ? `période de salaire majoré pour ${prenoms(l)}` : null; }
});
