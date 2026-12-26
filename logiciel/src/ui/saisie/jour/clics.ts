/**
 * Double clic par habitude : le second clic ne doit pas agir sur ce qui vient de prendre la place du bouton pressé.
 * Une action qui déplace ou remplace des commandes appelle `bouleverser()` ; le clic suivant au même endroit est alors ignoré
 * s'il suit de près. Les boutons que l'on presse plusieurs fois (−, +, jour suivant) ne l'appellent pas. Au clavier et avec un
 * lecteur d'écran (`detail` = 0), rien n'est ignoré, sauf la répétition d'une touche restée enfoncée.
 */
const DELAI = 500, PRES = 12;
interface Lieu { readonly t: number; readonly x: number; readonly y: number }
let clic: Lieu | null = null, bouleverse: Lieu | null = null;

export const bouleverser = (): void => { bouleverse = clic; };

const deTrop = (e: MouseEvent): boolean =>
  bouleverse !== null && Math.hypot(e.clientX - bouleverse.x, e.clientY - bouleverse.y) <= PRES && (e.detail > 1 || e.timeStamp - bouleverse.t < DELAI);

if (typeof window !== "undefined") {
  // Dès l'appui : sinon le second clic retirerait aussi le foyer du clavier, ou prendrait une poignée.
  for (const type of ["pointerdown", "mousedown"] as const) window.addEventListener(type, (e) => { if (deTrop(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
  window.addEventListener("click", (e) => {
    if (e.detail > 0 && deTrop(e)) { e.preventDefault(); e.stopPropagation(); return; }
    clic = e.detail > 0 ? { t: e.timeStamp, x: e.clientX, y: e.clientY } : null; bouleverse = null;
  }, true);
  window.addEventListener("keydown", (e) => {
    if (e.repeat && (e.key === "Enter" || e.key === " ") && e.target instanceof HTMLButtonElement && e.target.closest(".vue, .fiche") && !e.target.closest(".place")) e.preventDefault();
  }, true);
}
