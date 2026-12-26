import { flushSync } from "svelte";

/**
 * À demander avant de changer de page, de mois, ou de fermer une fenêtre : `if (peutQuitter()) …`.
 * Un montant ou une heure incompris n'est enregistré nulle part : partir le ferait disparaître. Dans ce cas, rend faux
 * et ramène au champ, où « Annuler la frappe » (ou Échap) rend la valeur enregistrée.
 */
export function peutQuitter(zone: ParentNode = document): boolean {
  const ici = document.activeElement;
  if (ici instanceof HTMLInputElement && zone.contains(ici)) flushSync(() => ici.blur()); // le champ en cours est lu
  const champ = zone.querySelector<HTMLElement>("[data-incompris]");
  if (!champ) {
    if (ici instanceof HTMLElement && ici.isConnected) ici.focus({ preventScroll: true });
    return true;
  }
  for (let d = champ.closest("details"); d; d = d.parentElement?.closest("details") ?? null) d.open = true;
  champ.focus();
  return false;
}
