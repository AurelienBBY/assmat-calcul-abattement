/** Ce qu'un changement d'enfant fait aux mois déjà remplis, dit avant d'enregistrer. Les mois changés viennent de `reporterEnfant`. */
import { bornesMois, joursOuvres } from "../../core/calendrier.ts";
import { identique, jourDu, verrou, vivants, type Contexte, type Verrou } from "../../core/contexte.ts";
import { horaireHabituel, memesCreneaux, reporterEnfant } from "../../core/horaires.ts";
import type { Enfant, Mois } from "../../core/modele.ts";
import type { DateIso } from "../../core/types.ts";
import { majuscule, moisAnnee, nomMois, pluriel } from "../formats.ts";
import { enumerer } from "./enfant.ts";

interface CeMois { readonly annee: number; readonly mois: number }
export interface EffetMois extends CeMois {
  readonly changes: readonly DateIso[];
  /** Jours où l'enfant est noté autrement que d'habitude : ils ne bougent pas. */
  readonly gardes: readonly DateIso[];
  /** Les présences étaient validées, ou des semaines relues : à relire. */
  readonly aRelire: boolean;
}
export interface Effets { readonly mois: readonly Mois[]; readonly ouverts: readonly EffetMois[]; readonly verrouilles: readonly (CeMois & { readonly verrou: Verrou })[] }

/** `ctx.enfants` contient l'enfant après le changement ; `avant` : comme pour `reporterEnfant`. */
export function effetsEnfant(mois: readonly Mois[], ctx: Contexte, avant: Enfant): Effets {
  const change = reporterEnfant(mois, ctx, avant), apres = ctx.enfants.find((e) => e.id === avant.id) ?? avant, ouverts: EffetMois[] = [], verrouilles: (CeMois & { verrou: Verrou })[] = [];
  const horaire = (e: Enfant, d: DateIso) => { const c = horaireHabituel(e, d); return c ? [c] : []; };
  for (const m of vivants(mois)) {
    if (!m.jours.length) continue;
    const b = bornesMois(m.annee, m.mois), touches = joursOuvres(b.premier, b.dernier).filter((d) => !memesCreneaux(horaire(avant, d), horaire(apres, d))); if (!touches.length) continue;
    const v = verrou(m, ctx.annees); if (v) { verrouilles.push({ annee: m.annee, mois: m.mois, verrou: v }); continue; }
    const neuf = change.find((x) => x.annee === m.annee && x.mois === m.mois) ?? m, bouge = (d: DateIso) => !identique(jourDu(m, d), jourDu(neuf, d));
    ouverts.push({ annee: m.annee, mois: m.mois, changes: touches.filter(bouge), aRelire: neuf !== m && (m.presencesValidees || neuf.semainesRelues.length < m.semainesRelues.length),
      gardes: touches.filter((d) => !bouge(d) && (jourDu(m, d)?.presences.some((p) => p.qui.type === "enfant" && p.qui.enfant === avant.id) ?? false)) });
  }
  return { mois: change, ouverts: ouverts.filter((o) => o.changes.length || o.gardes.length), verrouilles };
}

/** « janvier à novembre 2026 », « mars 2026 » : les mois qui se suivent sont réunis. */
export function plages(l: readonly CeMois[]): string[] {
  const suites: CeMois[][] = [];
  for (const m of [...l].sort((a, b) => a.annee - b.annee || a.mois - b.mois)) { const s = suites[suites.length - 1], d = s?.[s.length - 1]; if (s && d && d.annee === m.annee && d.mois + 1 === m.mois) s.push(m); else suites.push([m]); }
  return suites.map((s) => { const a = s[0] as CeMois, b = s[s.length - 1] as CeMois; return a === b ? moisAnnee(a.annee, a.mois) : `${nomMois(a.mois)}${b.mois === a.mois + 1 ? " et" : " à"} ${moisAnnee(b.annee, b.mois)}`; });
}
const numeros = (l: readonly DateIso[]): string => enumerer(l.map((d) => { const n = Number(d.slice(8)); return n === 1 ? "1er" : String(n); }));

/** Une phrase par mois ouvert, puis les mois qui ne changent pas. */
export function phrases(e: Effets, quoi: (n: number) => string): string[] {
  const clos = plages(e.verrouilles.filter((v) => v.verrou === "mois-cloture")), annees = [...new Set(e.verrouilles.filter((v) => v.verrou === "annee-declaree").map((v) => v.annee))];
  return [
    ...e.ouverts.map((o) => [
      `${majuscule(moisAnnee(o.annee, o.mois))} : ${o.changes.length ? `${pluriel(o.changes.length, "jour")} ${quoi(o.changes.length)}.` : "aucun jour ne change."}`,
      o.gardes.length ? ` ${pluriel(o.gardes.length, "jour")} ${o.gardes.length > 1 ? "notés à la main ne changent pas" : "noté à la main ne change pas"} (le ${numeros(o.gardes)}).` : "",
      o.aRelire ? " Les présences de ce mois seront à relire." : ""
    ].join("")),
    ...clos.map((p) => `${majuscule(p)} : ${/ (à|et) /.test(p) ? "mois clôturés, rien n'y change" : "mois clôturé, rien n'y change"}.`),
    ...(annees.length ? [`${enumerer(annees.map(String))} : ${annees.length > 1 ? "années déclarées" : "année déclarée"}, rien n'y change.`] : [])
  ];
}
