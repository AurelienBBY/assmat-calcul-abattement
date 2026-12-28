import type { FicheEmployeur } from "./contrat.ts";

export const ccasGrenoble: FicheEmployeur = {
  id: "ccas-grenoble",
  nom: "CCAS de Grenoble",
  type: "collectivite",
  indemnites: null,
  lignes: {
    netImposable: { nom: "Net imposable", aide: "En bas de la fiche de paie, colonne du mois et non de l'année." },
    indemnites: { nom: "IRF", aide: "Indemnités représentatives de frais, par journée ou demi-journée. Saisir le total du mois.", surLaFiche: ["IRF"] }
  },
  motPonctuel: "relais",
  modules: [{ id: "heures-sup", reglages: { regle: "ccas-grenoble" } }, { id: "fiches" }, { id: "accueil-ponctuel" }],
  source: { texte: "Pratique d'une assistante maternelle du CCAS, à confirmer avec le règlement", adresse: null },
  verifieLe: null
};
