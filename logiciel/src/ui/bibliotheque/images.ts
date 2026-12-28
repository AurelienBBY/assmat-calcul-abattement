/** Les captures livrées avec le logiciel, faites par `npm run captures`. */
const modules = import.meta.glob<string>("../../modules/*/captures/*.webp", { eager: true, import: "default", query: "?url" });
const base = import.meta.glob<string>("./captures/*.webp", { eager: true, import: "default", query: "?url" });
/** null : pas encore fabriquée ; un essai refuse de livrer un module ainsi. */
export const imageDe = (id: string, nom: string): string | null => modules[`../../modules/${id}/captures/${nom}.webp`] ?? null;
export const imageTableau: string | null = base["./captures/tableau.webp"] ?? null;
