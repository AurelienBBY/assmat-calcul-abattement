import type { Minutes } from "../../core/types.ts";
import type { EcransModule } from "../ecrans.ts";
import Annee from "./Annee.svelte";
import Bilan from "./Bilan.svelte";
import { notes } from "./lecture.ts";
import Outils from "./Outils.svelte";
import Reglages from "./Reglages.svelte";
import { ajouterReunion, changerReunion, retirerReunion } from "./reunions.ts";
import Totaux from "./Totaux.svelte";

export default {
  outils: Outils, totaux: Totaux, bilan: Bilan, annee: Annee, reglages: Reglages,
  horaires: {
    nom: "Réunion", bornes: ["Début", "Fin"], propose: { arrivee: 1080 as Minutes, depart: 1170 as Minutes },
    phrases: { ajouter: "Ajouter une réunion", ajoute: "Réunion ajoutée", retirer: "Retirer la réunion", retire: "Réunion retirée", inverse: "La fin doit être après le début." },
    lire: (j) => j.reunions, ajouter: ajouterReunion, changer: changerReunion, retirer: retirerReunion
  },
  notes: { titre: "Heures sup.", sans: "0\u00a0h", du: notes }
} satisfies EcransModule;
