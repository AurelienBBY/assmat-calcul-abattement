import { tick } from "svelte";
/** Ramène le clavier au champ fautif : `data-champ` sur l'élément qui l'entoure. */
export async function viser(zone: ParentNode | undefined, champ: string | null): Promise<void> {
  await tick();
  const ici = champ ? zone?.querySelector(`[data-champ="${champ}"]`) : null;
  (ici?.querySelector<HTMLElement>("input") ?? ici?.querySelector<HTMLElement>("button"))?.focus(); // un champ d'heure commence par son bouton « − »
}
