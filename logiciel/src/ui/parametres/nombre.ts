import type { Lecture } from "../formats.ts";
export const ecrireNombre = (n: number): string => String(n).replace(".", ",");
/** « 10 », « 10,5 », « 10 jours ». Au-delà de `max` : incompris, plutôt qu'enregistré de travers. */
export function lireNombre(texte: string, max: number): Lecture<number> {
  const t = texte.trim().replace(/\s*(jours?|j)$/i, ""); if (texte.trim() === "") return { etat: "vide" };
  const n = /^\d{1,3}(?:[.,][05]0?)?$/.test(t) ? Number(t.replace(",", ".")) : NaN;
  return n <= max ? { etat: "ok", valeur: n } : { etat: "incompris" };
}
/** « 1 jour », « 2,5 jours » */
export const jours = (n: number): string => `${ecrireNombre(n)}\u00a0jour${Math.abs(n) >= 2 ? "s" : ""}`;
