/** Lecture d'une date tapée en français. Un doute = incompris, comme pour les montants et les heures. */
import { dateDe } from "../../../core/calendrier.ts";
import type { DateIso } from "../../../core/types.ts";
import { BORNES } from "../../../stockage/contrat.ts";
import { MOIS, type Lecture } from "../../formats.ts";

const nu = (t: string): string => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** « juil », « fév. », « décembre » ; « jui » est refusé : juin ou juillet ? */
function numeroMois(t: string): number | null {
  const debut = nu(t).replace(/\.$/, ""), trouves = MOIS.flatMap((m, i) => (nu(m) === debut || (debut.length >= 3 && nu(m).startsWith(debut)) ? [i + 1] : []));
  return trouves.length === 1 ? trouves[0] ?? null : null;
}
function construire(a: number, m: number, j: number): DateIso | null {
  if (a < BORNES.annee[0] || a > BORNES.annee[1]) return null;
  try { return dateDe(a, m, j); } catch (e) { if (e instanceof RangeError) return null; throw e; } // 31 février
}
/**
 * « 3/2/2027 », « 03-02-27 », « 3/2 », « 030227 », « 3 février », « mercredi 3 fév. 2027 », « 1er mars ».
 * Sans année : celle qui place la date au plus près de `repere` (le mois affiché).
 */
export function lireDateSaisie(texte: string, repere: DateIso): Lecture<DateIso> {
  const t = nu(texte).trim().replace(/^(lun|mar|mercre|jeu|vendre|same)di\s+|^dimanche\s+/, "").replace(/^1er\b/, "1");
  if (!t) return { etat: "vide" };
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t), chiffres = /^(\d{1,2})\s*[/.\-\s]\s*(\d{1,2})(?:\s*[/.\-\s]\s*(\d{4}|\d{2}))?$/.exec(t) ?? /^(\d{2})(\d{2})(\d{4}|\d{2})?$/.exec(t), mots = /^(\d{1,2})\s*([a-z]+\.?)(?:\s*(\d{4}|\d{2}))?$/.exec(t);
  const [j, m, a] = iso ? [Number(iso[3]), Number(iso[2]), iso[1]] : chiffres ? [Number(chiffres[1]), Number(chiffres[2]), chiffres[3]] : mots ? [Number(mots[1]), numeroMois(mots[2] ?? ""), mots[3]] : [0, null, undefined];
  if (!m) return { etat: "incompris" };
  if (a) { const d = construire(Number(a) + (a.length === 2 ? 2000 : 0), m, j); return d ? { etat: "ok", valeur: d } : { etat: "incompris" }; }
  const ici = Number(repere.slice(0, 4)), ecart = (d: DateIso): number => Math.abs(Date.parse(d) - Date.parse(repere));
  const proche = [ici - 1, ici, ici + 1].map((x) => construire(x, m, j)).filter((d) => d !== null).sort((x, y) => ecart(x) - ecart(y))[0];
  return proche ? { etat: "ok", valeur: proche } : { etat: "incompris" };
}
/** « 03/02/2027 » */
export const ecrireDate = (d: DateIso): string => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
