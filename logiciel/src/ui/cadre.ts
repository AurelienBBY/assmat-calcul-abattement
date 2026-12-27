/**
 * La barre du système est remplacée par l'en-tête du logiciel.
 * « mac » : le système garde ses trois pastilles, posées sur l'en-tête. « boutons » : le logiciel dessine réduire, agrandir et fermer.
 * Rien dans un navigateur : il a déjà son cadre.
 */
export type Cadre = "mac" | "boutons";
export function cadreDe(userAgent: string, dansLeLogiciel: boolean): Cadre | null {
  return !dansLeLogiciel ? null : /Macintosh|Mac OS X/.test(userAgent) ? "mac" : "boutons";
}
export function poserCadre(cadre: Cadre | null): void {
  if (cadre) document.documentElement.dataset["cadre"] = cadre; else delete document.documentElement.dataset["cadre"];
}
export const cadrePose = (): Cadre | null => { const c = document.documentElement.dataset["cadre"]; return c === "mac" || c === "boutons" ? c : null; };
