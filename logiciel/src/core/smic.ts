import { centimes, type Centimes, type DateIso } from "./types.ts";
import type { Annee } from "./modele.ts";

/** SMIC horaire brut, avec sa date d'effet. Une seule source pour tout le logiciel. */
export const SMIC: readonly { readonly du: string; readonly montant: Centimes }[] = [
  { du: "2023-01-01", montant: centimes(1127) },
  { du: "2023-05-01", montant: centimes(1152) },
  { du: "2024-01-01", montant: centimes(1165) },
  { du: "2024-11-01", montant: centimes(1188) },
  { du: "2026-01-01", montant: centimes(1202) },
  { du: "2026-06-01", montant: centimes(1231) },
  { du: "2026-12-01", montant: centimes(1251) }
];

/** null avant la première date connue : aucun montant n'est inventé. */
export function smicLe(date: DateIso): Centimes | null {
  let trouve: Centimes | null = null;
  for (const s of SMIC) if (s.du <= date) trouve = s.montant;
  return trouve;
}

export function smicPour(date: DateIso, annee: Pick<Annee, "regleSmic" | "smicImpose">): Centimes | null {
  if (annee.smicImpose !== null) return annee.smicImpose;
  return smicLe(annee.regleSmic === "janvier" ? (`${date.slice(0, 4)}-01-01` as DateIso) : date);
}
