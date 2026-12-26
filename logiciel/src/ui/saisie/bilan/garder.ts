/** Changer le mois, puis savoir s'il est vraiment enregistré. */
import { tableau, type MessageBref } from "../../composants/messages.svelte.ts";
import type { MoisOuvert } from "../ouvert.svelte.ts";

const echecs = new Map<string, MessageBref>();
/** `quoi` : le même geste, refusé puis réussi, retire l'ancienne erreur. Rend faux si rien n'a changé ou si l'écriture a échoué. */
export async function garder(o: MoisOuvert, quoi: string, faire: () => boolean): Promise<boolean> {
  const { annee, numero, etat } = o, cle = `${o.cle} ${quoi}`;
  if (!faire()) return false;
  const ecrit = o.mois.modifieLe;
  await etat.enregistre();
  // Après un échec, le mois relu sur l'ordinateur est plus ancien que celui qui devait être écrit.
  const garde = etat.dossier.mois.find((m) => m.annee === annee && m.mois === numero), reussi = garde !== undefined && garde.modifieLe >= ecrit, ancien = echecs.get(cle);
  if (reussi) { if (ancien) { echecs.delete(cle); tableau.fermer(ancien); } } else if (etat.message?.genre === "erreur") echecs.set(cle, etat.message);
  return reussi;
}
