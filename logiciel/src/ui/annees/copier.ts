/** Copie un texte. La seconde façon sert là où le presse-papiers moderne est refusé (fenêtre du logiciel sur Mac). */
export async function copier(texte: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(texte); return true; } catch { /* seconde façon */ }
  const avant = document.activeElement, zone = document.createElement("textarea");
  zone.value = texte; zone.readOnly = true; zone.className = "lecteur";
  document.body.append(zone); zone.select();
  try { return document.execCommand("copy"); } catch { return false; } finally {
    zone.remove();
    if (avant instanceof HTMLElement) avant.focus({ preventScroll: true });
  }
}
