/**
 * Avant les modules, tout était toujours visible : l'ancien outil et les versions 1 et 2 du logiciel, utilisés par une seule personne,
 * employée par le CCAS de Grenoble. Ses données gardent exactement ce qu'elle avait. Même liste dans src-tauri/src/base/003.sql.
 */
import type { Employeur, ModuleRegle } from "../core/modele.ts";

export const FICHE_ANCIENNE: Employeur = { fiche: "ccas-grenoble", type: "collectivite", indemnites: "a-part" };
export const MODULES_ANCIENS: readonly ModuleRegle[] = [
  { id: "semaine", actif: true, reglages: null },
  { id: "jour", actif: true, reglages: null },
  { id: "heures-sup", actif: true, reglages: { regle: "ccas-grenoble" } },
  { id: "fiches", actif: true, reglages: null },
  { id: "accueil-ponctuel", actif: true, reglages: null },
  { id: "ancien-outil", actif: true, reglages: null }
];
