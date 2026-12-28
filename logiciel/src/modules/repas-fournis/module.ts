import { decrire, SANS_REGLAGE } from "../contrat.ts";
import { enfantsQuiComptent, prenoms, SOURCES } from "../usage.ts";

export default decrire({
  id: "repas-fournis",
  nom: "Repas fournis par les parents",
  famille: "situation",
  presentation: {
    resume: "Ajouter au revenu la valeur des repas apportés par les parents, comme le demande l'administration.",
    pour: "Les enfants dont les parents apportent les repas.",
    inutile: "Si l'assistante maternelle prépare les repas, avec ou sans indemnité de repas. C'est le cas le plus courant.",
    etapes: [
      "Activer le module, puis ouvrir la fiche de l'enfant dans les Paramètres.",
      "Indiquer la période où les parents fournissent les repas.",
      "Le logiciel compte un forfait par jour de présence et l'ajoute au montant reçu.",
      "Chaque année, vérifier le forfait : le logiciel prévient s'il ne le connaît pas encore."
    ],
    exemple: "En 2025, le forfait est de 5,45 € par jour. Pour 100 jours de présence, 545 € s'ajoutent au montant reçu, avant l'abattement.",
    ou: ["Paramètres, fiche de chaque enfant", "Paramètres, forfait des repas", "Bilan du mois et déclaration"],
    captures: [{ nom: "fiche", legende: "La période où les parents fournissent les repas.", page: "parametres", gestes: ["Enfants accueillis", "Repas : modifier pour Tom"], cadre: "dialog[open]" }],
    sources: SOURCES
  },
  reglages: SANS_REGLAGE,
  utilise: (d) => { const l = enfantsQuiComptent(d).filter((e) => e.repasFournis.length); return l.length ? `${prenoms(l)} : repas fournis par les parents` : null; }
});
