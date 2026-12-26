import { centimes, type Centimes, type DateIso } from "./types.ts";
import type { Annee, SmicAjoute } from "./modele.ts";

/** Montants fournis avec le logiciel : SMIC horaire brut, avec sa date d'effet. */
export const SMIC: readonly SmicAjoute[] = [
  { du: "2023-01-01" as DateIso, montant: centimes(1127) },
  { du: "2023-05-01" as DateIso, montant: centimes(1152) },
  { du: "2024-01-01" as DateIso, montant: centimes(1165) },
  { du: "2024-11-01" as DateIso, montant: centimes(1188) },
  { du: "2025-01-01" as DateIso, montant: centimes(1188) }, // inchangé, mais confirmé : voir smicAVerifier
  { du: "2026-01-01" as DateIso, montant: centimes(1202) },
  { du: "2026-06-01" as DateIso, montant: centimes(1231) },
  { du: "2026-12-01" as DateIso, montant: centimes(1251) }
];

/** Montants dans l'ordre des dates, une seule fois chacune. S'obtient avec `bareme`. */
export type Bareme = readonly SmicAjoute[];

/** Montants fournis, complétés par ceux saisis à la main : à date égale, la saisie remplace. */
export function bareme(ajoutes: readonly SmicAjoute[]): Bareme {
  const par = new Map<DateIso, Centimes>();
  for (const s of [...SMIC, ...ajoutes]) par.set(s.du, s.montant);
  return [...par].map(([du, montant]) => ({ du, montant })).sort((a, b) => (a.du < b.du ? -1 : 1));
}

/** null avant la première date connue : aucun montant n'est inventé. */
export function smicLe(date: DateIso, b: Bareme): Centimes | null {
  let trouve: Centimes | null = null;
  for (const s of b) if (s.du <= date) trouve = s.montant;
  return trouve;
}

/** Aucun montant daté de cette année : celui de l'année d'avant sert encore, mais il a sans doute changé en janvier. L'ajouter au 1er janvier lève le doute. */
export const smicAVerifier = (annee: Pick<Annee, "annee" | "smicImpose">, b: Bareme): boolean => annee.smicImpose === null && !b.some((s) => s.du.startsWith(`${annee.annee}-`));

export function smicPour(date: DateIso, annee: Pick<Annee, "regleSmic" | "smicImpose">, b: Bareme): Centimes | null {
  if (annee.smicImpose !== null) return annee.smicImpose;
  return smicLe(annee.regleSmic === "janvier" ? (`${date.slice(0, 4)}-01-01` as DateIso) : date, b);
}
