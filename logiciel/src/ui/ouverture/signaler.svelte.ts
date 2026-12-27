/** Une reprise ou une copie a pris la place d'une première ouverture commencée : dire où retrouver ce qui était tapé. */
import { tick } from "svelte";
import type { Id } from "../../core/types.ts";
import type { Etat } from "../etat.svelte.ts";
import { lireBrouillon } from "./brouillon.ts";
import { aReprendre } from "./terminer.ts";

let attente = false;
/** Attend que la fenêtre soit fermée et que le message précédent ait été lu : il serait effacé, ou effacerait l'autre. */
export function signalerBrouillon(etat: Etat): void {
  if (attente) return;
  attente = true;
  void tick().then(() => { guetter(etat); }); // appelé pendant un démontage, où aucun effet ne peut naître
}
function guetter(etat: Etat): void {
  const arreter = $effect.root(() => {
    $effect(() => {
      if (etat.phase !== "pret" || etat.fenetre !== null || etat.message) return;
      const b = etat.vide || etat.exemple ? null : lireBrouillon();
      attente = false; queueMicrotask(() => arreter());
      if (b && aReprendre(b, etat.dossier, etat.contexte, () => crypto.randomUUID() as Id)) etat.message = { texte: "La première ouverture commencée se retrouve dans les Paramètres." };
    });
  });
}
