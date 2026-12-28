import type { Creneau, Jour, QuiEstLa } from "./modele.ts";
import type { DateIso } from "./types.ts";

export type DefautHoraire = "horaire-vide" | "arrivee-manquante" | "depart-manquant" | "depart-avant-arrivee" | "chevauchement";
/** Horaire à compléter ou à corriger. `rang` : place dans `presences` ou `reunions` ; `creneau` : place dans la présence. */
export type PointHoraire = { readonly type: "horaire"; readonly date: DateIso; readonly defaut: DefautHoraire } & (
  | { readonly ou: "presence"; readonly rang: number; readonly creneau: number; readonly qui: QuiEstLa }
  | { readonly ou: "reunion"; readonly rang: number }
);
export type Alerte = { readonly type: "trop-d-enfants"; readonly date: DateIso; readonly nombre: number } | { readonly type: "relais-sans-prenom"; readonly date: DateIso; readonly rang: number };

const complet = (c: Creneau): c is { arrivee: NonNullable<Creneau["arrivee"]>; depart: NonNullable<Creneau["depart"]> } => c.arrivee !== null && c.depart !== null && c.depart > c.arrivee;
function defautDe(c: Creneau): DefautHoraire | null {
  if (c.arrivee === null) return c.depart === null ? "horaire-vide" : "arrivee-manquante";
  if (c.depart === null) return "depart-manquant";
  return c.depart <= c.arrivee ? "depart-avant-arrivee" : null;
}

/** Premier défaut des horaires d'un enfant. Une ligne encore vide à côté d'un horaire rempli ne compte pas. */
export function defautPresence(creneaux: readonly Creneau[]): { readonly defaut: DefautHoraire; readonly creneau: number } | null {
  if (!creneaux.some((c) => c.arrivee !== null || c.depart !== null)) return { defaut: "horaire-vide", creneau: 0 };
  for (const [creneau, c] of creneaux.entries()) { const defaut = defautDe(c); if (defaut && defaut !== "horaire-vide") return { defaut, creneau }; }
  for (const [i, c] of creneaux.entries()) if (complet(c)) for (const d of creneaux.slice(0, i)) if (complet(d) && c.arrivee < d.depart && d.arrivee < c.depart) return { defaut: "chevauchement", creneau: i };
  return null;
}

/** Un point au plus par présence et par réunion. */
export function horairesARevoir(jour: Jour): PointHoraire[] {
  if (jour.sansAccueil !== null) return [];
  return [
    ...jour.presences.flatMap((p, rang): PointHoraire[] => { const d = p.absent ? null : defautPresence(p.creneaux); return d ? [{ type: "horaire", date: jour.date, ou: "presence", rang, qui: p.qui, ...d }] : []; }),
    ...jour.reunions.flatMap((c, rang): PointHoraire[] => { const defaut = defautDe(c); return defaut ? [{ type: "horaire", date: jour.date, ou: "reunion", rang, defaut }] : []; })
  ];
}

/** Un départ et une arrivée à la même minute ne se croisent pas. Un même enfant ne compte qu'une fois. */
export function presentsEnMemeTemps(jour: Jour): number {
  if (jour.sansAccueil !== null) return 0;
  const enfants = jour.presences.map((p) => (p.absent ? [] : p.creneaux.filter(complet)));
  // Le maximum est toujours atteint au moment d'une arrivée.
  return Math.max(0, ...enfants.flat().map((c) => enfants.filter((l) => l.some((x) => x.arrivee <= c.arrivee && c.arrivee < x.depart)).length));
}

/** Signalé sans rien bloquer. `enfantsMax` : enfants présents en même temps selon l'agrément, relais compris ; null : pas d'alerte. */
export function alertes(jour: Jour, enfantsMax: number | null): Alerte[] {
  const nombre = presentsEnMemeTemps(jour), out: Alerte[] = enfantsMax !== null && nombre > enfantsMax ? [{ type: "trop-d-enfants", date: jour.date, nombre }] : [];
  if (jour.sansAccueil === null) for (const [rang, p] of jour.presences.entries()) if (p.qui.type === "relais" && !p.qui.prenom.trim()) out.push({ type: "relais-sans-prenom", date: jour.date, rang });
  return out;
}
