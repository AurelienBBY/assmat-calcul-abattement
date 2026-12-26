/**
 * Valeur gardée telle quelle tant que la souris est appuyée. Quitter une case enregistre son heure, ce qui raccourcit la liste
 * des jours à compléter : sans cela, le bouton visé se déplacerait entre l'appui et le relâcher, et le clic serait perdu.
 */
export function figer<T>(lire: () => T): { readonly valeur: T } {
  let garde = $state.raw<{ readonly v: T } | null>(null);
  $effect(() => {
    const appuyer = (): void => { garde = { v: lire() }; }, lacher = (): void => { setTimeout(() => { garde = null; }, 0); };
    window.addEventListener("pointerdown", appuyer, true);
    for (const t of ["pointerup", "pointercancel"]) window.addEventListener(t, lacher, true);
    return () => { window.removeEventListener("pointerdown", appuyer, true); for (const t of ["pointerup", "pointercancel"]) window.removeEventListener(t, lacher, true); };
  });
  return { get valeur() { return garde ? garde.v : lire(); } };
}
