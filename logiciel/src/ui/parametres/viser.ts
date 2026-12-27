import { tick } from "svelte";
/** Ramène le clavier au champ fautif : `data-champ` sur l'élément qui l'entoure. */
export async function viser(zone: ParentNode | undefined, champ: string | null): Promise<void> {
  await tick();
  if (champ) zone?.querySelector<HTMLElement>(`[data-champ="${champ}"] :is(input, button)`)?.focus();
}
