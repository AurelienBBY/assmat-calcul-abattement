/** Ce qu'un changement d'enfant fait aux mois déjà remplis, dit avant d'enregistrer. Les mois changés viennent de `reporterEnfant`. */
import { bornesMois, joursOuvres } from "../../core/calendrier.ts";
import { identique, jourDu, verrou, vivants, type Contexte, type Verrou } from "../../core/contexte.ts";
import { estAccueilli, horaireHabituel, memesCreneaux, reporterEnfant } from "../../core/horaires.ts";
import { preremplir } from "../../core/mois.ts";
import type { Enfant, Mois, Presence } from "../../core/modele.ts";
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
  readonly rouvert: boolean;
}
/** Mois clôturé, ou d'une année déclarée, dont le contenu ne correspond plus. */
export interface MoisFaux extends CeMois { readonly verrou: Verrou; /** L'enfant y est noté présent en dehors de ses nouvelles dates. */ readonly horsSejour: boolean }
export interface Effets { readonly mois: readonly Mois[]; readonly ouverts: readonly EffetMois[]; readonly verrouilles: readonly MoisFaux[] }

/**
 * `ctx.enfants` contient l'enfant après le changement ; `avant` : comme pour `reporterEnfant`. `rouvrir` : les mois clôturés qui ne
 * correspondent plus sont rouverts et suivent le changement ; une année déclarée ne bouge jamais.
 */
export function effetsEnfant(mois: readonly Mois[], ctx: Contexte, avant: Enfant, rouvrir = false): Effets {
  const apres = ctx.enfants.find((e) => e.id === avant.id) ?? avant, change: Mois[] = [], ouverts: EffetMois[] = [], verrouilles: MoisFaux[] = [];
  const horaire = (e: Enfant, d: DateIso) => { const c = horaireHabituel(e, d); return c ? [c] : []; }, lui = (p: Presence): boolean => p.qui.type === "enfant" && p.qui.enfant === avant.id;
  for (const m of vivants(mois)) {
    const v = verrou(m, ctx.annees), b = bornesMois(m.annee, m.mois), touches = joursOuvres(b.premier, b.dernier).filter((d) => !memesCreneaux(horaire(avant, d), horaire(apres, d)));
    const hors = m.jours.filter((j) => estAccueilli(avant, j.date) && !estAccueilli(apres, j.date) && j.presences.some((p) => lui(p) && !p.absent)).map((j) => j.date);
    if (!touches.length && !hors.length) continue;
    // Un mois vide ni clôturé ni validé sera prérempli plus tard, avec les nouveaux horaires.
    if (!v && !m.jours.length && !m.presencesValidees) continue;
    // Ce que serait ce mois s'il était ouvert : un mois clôturé n'est nommé que s'il en deviendrait différent.
    const libre: Contexte = { ...ctx, annees: ctx.annees.filter((a) => a.annee !== m.annee) }, ouvert: Mois = { ...m, cloture: false }, neuf = m.jours.length ? reporterEnfant([ouvert], libre, avant)[0] ?? ouvert : preremplir(ouvert, libre);
    const bouge = (d: DateIso): boolean => !identique(jourDu(m, d), jourDu(neuf, d)), changes = touches.filter(bouge);
    if (v && !changes.length && !hors.length) continue;
    if (v && (v === "annee-declaree" || !rouvrir)) { verrouilles.push({ annee: m.annee, mois: m.mois, verrou: v, horsSejour: hors.length > 0 }); continue; }
    const gardes = [...new Set([...touches.filter((d) => jourDu(m, d)?.presences.some(lui)), ...hors])].filter((d) => !bouge(d)).sort(), relire = v !== null || (neuf !== ouvert && (m.presencesValidees || neuf.semainesRelues.length < m.semainesRelues.length));
    if (!changes.length && !gardes.length) continue;
    // Clôturé à 0 € parce que personne n'était attendu : ce zéro n'est pas un salaire.
    const zero = v !== null && !m.jours.length && !m.netImposable && !m.indemnites;
    if (v !== null || neuf !== ouvert) change.push({ ...neuf, ...(v ? { presencesValidees: false, modifieLe: ctx.maintenant } : {}), ...(zero ? { netImposable: null, indemnites: null } : {}) });
    ouverts.push({ annee: m.annee, mois: m.mois, changes, gardes, aRelire: relire, rouvert: v !== null });
  }
  return { mois: change, ouverts, verrouilles };
}

/** « janvier à novembre 2026 », « mars 2026 » : les mois qui se suivent sont réunis. */
export function plages(l: readonly CeMois[]): string[] {
  const suites: CeMois[][] = [];
  for (const m of [...l].sort((a, b) => a.annee - b.annee || a.mois - b.mois)) { const s = suites[suites.length - 1], d = s?.[s.length - 1]; if (s && d && d.annee === m.annee && d.mois + 1 === m.mois) s.push(m); else suites.push([m]); }
  return suites.map((s) => { const a = s[0] as CeMois, b = s[s.length - 1] as CeMois; return a === b ? moisAnnee(a.annee, a.mois) : `${nomMois(a.mois)}${b.mois === a.mois + 1 ? " et" : " à"} ${moisAnnee(b.annee, b.mois)}`; });
}
const numeros = (l: readonly DateIso[]): string => enumerer(l.map((d) => { const n = Number(d.slice(8)); return n === 1 ? "1er" : String(n); }));

/** Une phrase par mois qui change, puis ceux qui ne changent pas. */
export function phrases(e: Effets, quoi: (n: number) => string): string[] {
  const clos = plages(e.verrouilles.filter((v) => v.verrou === "mois-cloture")), annees = [...new Set(e.verrouilles.filter((v) => v.verrou === "annee-declaree").map((v) => v.annee))];
  return [
    ...e.ouverts.map((o) => [
      `${majuscule(moisAnnee(o.annee, o.mois))}${o.rouvert ? ", rouvert" : ""} : ${o.changes.length ? `${pluriel(o.changes.length, "jour")} ${quoi(o.changes.length)}.` : "aucun jour ne change."}`,
      o.gardes.length ? ` ${pluriel(o.gardes.length, "jour")} ${o.gardes.length > 1 ? "notés à la main ne changent pas" : "noté à la main ne change pas"} (le ${numeros(o.gardes)}).` : "",
      o.rouvert ? " Présences à relire, salaire à vérifier." : o.aRelire ? " Les présences de ce mois seront à relire." : ""
    ].join("")),
    ...clos.map((p) => `${majuscule(p)} : ${/ (à|et) /.test(p) ? "mois laissés clôturés" : "mois laissé clôturé"}, rien n'y change.`),
    ...(annees.length ? [`${enumerer(annees.map(String))} : ${annees.length > 1 ? "années déclarées" : "année déclarée"}, rien n'y change. Si la déclaration est à corriger, rouvrir d'abord l'année dans « Années ».`] : [])
  ];
}
