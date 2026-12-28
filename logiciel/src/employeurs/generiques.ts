import type { FicheEmployeur } from "./contrat.ts";

/** Aussi les mots employés tant qu'aucun employeur n'est choisi, ou réglé à la main. */
export const lignes: FicheEmployeur["lignes"] = {
  netImposable: { nom: "Net imposable", aide: "Montant du mois, écrit sur la fiche de paie." },
  indemnites: { nom: "Indemnités", aide: "Entretien et repas versés par l'employeur. Saisir le total du mois.", surLaFiche: ["Indemnités d'entretien", "Indemnités de repas"] }
};
const source = { texte: "Dépliant de la DGFiP pour les assistants maternels (GP 176)", adresse: "https://www.impots.gouv.fr/sites/default/files/media/3_Documentation/depliants/nid_4010_gp_176.pdf" };

/** Toujours proposées, après les employeurs nommés. */
export const collectivite: FicheEmployeur = { id: "collectivite", nom: "Crèche, mairie, CCAS ou association", type: "collectivite", indemnites: null, lignes, modules: [], source, verifieLe: "2026-12-27" };
export const parents: FicheEmployeur = { id: "parents", nom: "Un ou plusieurs parents", type: "parents", indemnites: null, lignes, modules: [], source, verifieLe: "2026-12-27" };
