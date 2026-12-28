import { decrire, SANS_REGLAGE } from "../contrat.ts";
import { enfantsQuiComptent, prenoms, SOURCES } from "../usage.ts";

export default decrire({
  id: "salaire-majore",
  nom: "Salaire majoré",
  famille: "situation",
  presentation: {
    resume: "Compter 4 SMIC par jour au lieu de 3 pour un enfant dont l'accueil est payé avec une majoration.",
    pour: "L'accueil d'un enfant handicapé, malade ou inadapté, quand le salaire est majoré pour cette raison.",
    inutile: "Si le salaire n'est pas majoré, même quand l'enfant demande plus d'attention. Des heures supplémentaires majorées ne comptent pas non plus.",
    etapes: [
      "Vérifier la majoration sur le contrat ou sur la fiche de paie.",
      "Activer le module, puis ouvrir la fiche de l'enfant dans les Paramètres.",
      "Indiquer la période où le salaire est majoré. La fin est facultative.",
      "Lire l'effet annoncé sur les mois déjà clôturés, puis confirmer."
    ],
    exemple: "Pour une journée de 8 heures ou plus, avec un SMIC à 12,51 € : 50,04 € d'abattement au lieu de 37,53 €.",
    ou: ["Paramètres, fiche de chaque enfant", "Détail de l'abattement, à l'étape Bilan"],
    captures: [{ nom: "fiche", legende: "La période de salaire majoré, dans la fiche de l'enfant.", page: "parametres", gestes: ["Enfants accueillis", "Abattement : modifier pour Tom"], cadre: "dialog[open]" }],
    sources: SOURCES
  },
  reglages: SANS_REGLAGE,
  utilise: (d) => { const l = enfantsQuiComptent(d).filter((e) => e.salaireMajore.length); return l.length ? `${prenoms(l)} : période de salaire majoré` : null; }
});
