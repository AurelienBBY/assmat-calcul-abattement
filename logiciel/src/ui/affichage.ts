/** Page affichée, taille du texte et mouvement : posés sur <html>, lus par les feuilles de style. */
import type { Reglages } from "../core/modele.ts";

export const PAGES = ["accueil", "saisie", "annees", "parametres"] as const;
export type Page = (typeof PAGES)[number];

export function appliquerPage(page: Page): void {
  document.documentElement.dataset["page"] = page;
}

export function appliquerAffichage(r: Pick<Reglages, "tailleTexte" | "animations">): void {
  const d = document.documentElement.dataset;
  d["taille"] = r.tailleTexte;
  d["animations"] = r.animations ? "oui" : "non";
}

/** À demander avant toute animation lancée par du code. */
export const mouvementPermis = (): boolean =>
  document.documentElement.dataset["animations"] !== "non" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Joue une animation courte, sauf si le mouvement est coupé. */
export function animer(el: Element | null | undefined, images: Keyframe[], options: KeyframeAnimationOptions): Animation | null {
  return el && mouvementPermis() ? el.animate(images, options) : null;
}

/** Bandeau vivant : le dessin suit un peu le défilement (--sc, 0 à 1) et la souris (--mx, -1 à 1). */
export function vivant(el: HTMLElement): () => void {
  let demande = 0, mx = 0;
  const poser = (): void => {
    demande = 0;
    const permis = mouvementPermis();
    el.style.setProperty("--sc", permis ? Math.min(1, window.scrollY / 320).toFixed(3) : "0");
    el.style.setProperty("--mx", permis ? mx.toFixed(2) : "0");
  };
  const demander = (): void => { demande ||= requestAnimationFrame(poser); };
  const souris = (e: PointerEvent): void => {
    if (e.pointerType === "touch") return;
    mx = (e.clientX / window.innerWidth - 0.5) * 2;
    demander();
  };
  window.addEventListener("scroll", demander, { passive: true });
  el.addEventListener("pointermove", souris, { passive: true });
  return () => {
    cancelAnimationFrame(demande);
    window.removeEventListener("scroll", demander);
    el.removeEventListener("pointermove", souris);
  };
}

/** Le fond de l'élément choisi glisse depuis l'ancien choix. L'élément doit avoir un ::before en place (voir Segment). */
export function glisser(de: Element | null | undefined, vers: HTMLElement | null | undefined): void {
  if (!de || !vers || de === vers || !mouvementPermis()) return;
  const a = de.getBoundingClientRect(), b = vers.getBoundingClientRect();
  if (!a.width || !b.width) return;
  vers.classList.add("glisse");
  const anim = vers.animate(
    [{ left: `${a.left - b.left}px`, right: `${b.right - a.right}px`, top: `${a.top - b.top}px`, bottom: `${b.bottom - a.bottom}px` }, { left: "0px", right: "0px", top: "0px", bottom: "0px" }],
    { duration: 300, easing: "cubic-bezier(.3,.9,.3,1)", pseudoElement: "::before" },
  );
  const fin = (): void => vers.classList.remove("glisse");
  anim.onfinish = fin;
  anim.oncancel = fin;
}
