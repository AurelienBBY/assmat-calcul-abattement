import type { DateIso } from "../../../core/types.ts";
import { dateLongue, nomMois } from "../../formats.ts";
/** Commencée mais pas finie. */
export const enCours = (s: { readonly dates: readonly DateIso[]; readonly aVenir: boolean }, aujourdhui: DateIso): boolean => s.aVenir && (s.dates[0] ?? aujourdhui) <= aujourdhui;
/** « du 7 au 11 décembre », « du jeudi 31 décembre » pour une semaine d'un seul jour. */
export function periode(dates: readonly DateIso[]): string {
  const a = dates[0], b = dates.at(-1); if (!a || !b) return "";
  if (a === b) return `du ${dateLongue(a)}`;
  const n = (d: DateIso): string => (d.endsWith("-01") ? "1er" : String(Number(d.slice(8))));
  return `du ${n(a)} au ${n(b)} ${nomMois(Number(b.slice(5, 7)))}`;
}
