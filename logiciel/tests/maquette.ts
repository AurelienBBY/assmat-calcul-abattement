/** Charge le vrai code de la maquette (calculs et écrans sans affichage), pour lui comparer le nouveau. */
import { readFileSync } from "node:fs";
import vm from "node:vm";
import type { AbsencePrevue, Annee, Creneau, Dossier, Enfant, Jour, Mois, MotifSansAccueil, Presence } from "../src/core/modele.ts";
import { dossierVide } from "../src/core/modele.ts";
import { lireDate, lireHeure, type DateIso, type Id, type Minutes, type Centimes } from "../src/core/types.ts";

const RACINE = new URL("../maquette/app/", import.meta.url), lire = (f: string) => readFileSync(new URL(f, RACINE), "utf8");
const P = (n: number) => String(n).padStart(2, "0");
const SCRIPTS = ["config.js", ...["utils", "calc", "overtime", "storage/core", "storage/month", "storage/profile", "storage/year-settings", "storage/declared", "compute/children", "compute/year-recap", "compute/prefill", "compute/month-view", "compute/balance", "compute/punch"].map((x) => `lib/${x}.js`), ...["ctx", "home", "years", "closures", "month"].map((x) => `ctrl/${x}.js`)];

/* eslint-disable @typescript-eslint/no-explicit-any */
export function maquette(): { A: any; ABMAT: any; semaine: any; vider(): void } {
  const store: Record<string, string> = {};
  const rien: any = new Proxy(function () { /* affichage neutralisé */ }, { get: (_, k) => (k === Symbol.toPrimitive ? () => "" : rien), apply: () => rien });
  const ctx: any = vm.createContext({ console, document: { addEventListener() { /* rien */ } }, localStorage: {
    getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); }, removeItem: (k: string) => { delete store[k]; }, key: (i: number) => Object.keys(store)[i] ?? null, get length() { return Object.keys(store).length; } } });
  ctx.window = ctx;
  for (const f of SCRIPTS) {
    if (f === "ctrl/ctx.js") { ctx.ABMAT.render = rien; ctx.ABMAT.storage.fiches = { photos: new Set<string>(), has(y: number, m: number, s: string) { return this.photos.has(`${y}-${m + 1}:${s}`); } }; }
    vm.runInContext(lire(f), ctx, { filename: f });
  }
  ctx.ABMAT.app.backup = { changed() { /* rien */ } };
  // evo.js ne se charge pas sans page : on en prend les règles telles quelles, entre deux repères.
  const evo = lire("ctrl/evo.js"), part = (a: string, b: string) => { const i = evo.indexOf(a), j = evo.indexOf(b, i); if (i < 0 || j < 0) throw new Error(`Repère absent de evo.js : ${a}`); return evo.slice(i, j); };
  ctx.semaine = vm.runInContext(`(() => { const A = ABMAT.app, U = ABMAT.utils, S = ABMAT.storage, Compute = ABMAT.compute, MIN = (t) => U.parseTimeToMinutes(t), ym = (y, m) => y + "-" + U.pad2(m + 1);
    ${part("const usualOf =", "const MOTIF")} ${part("const monday =", "const keys =")} ${part("const missingOf =", "const describe =")} return { dayState, weeks: A.weeks, monday }; })()`, ctx);
  return { A: ctx.ABMAT.app, ABMAT: ctx.ABMAT, semaine: ctx.semaine, vider: () => { for (const k of Object.keys(store)) delete store[k]; } };
}

const hm = (m: Minutes | null) => (m === null ? "" : `${P(Math.floor(m / 60))}:${P(m % 60)}`);
const slot = (c: Creneau) => ({ in: hm(c.arrivee), out: hm(c.depart) });
const MOTIFS: Record<string, string> = { arret: "maladie" };
export const jourAncien = (j: Jour): any => {
  let r = 0;
  return { off: j.sansAccueil !== null, meetings: j.reunions.map(slot), children: Object.fromEntries(j.presences.map((p) => { const id = p.qui.type === "enfant" ? p.qui.enfant : `r${++r}`; return [id, { absent: p.absent, motif: p.absent ? { inconnu: "", malade: "malade", conges: "conges", autre: "autre" }[p.motif] : "", slots: p.absent ? [] : p.creneaux.map(slot), punched: j.confirme, ...(p.qui.type === "relais" ? { relais: true, name: p.qui.prenom } : {}) }]; })) };
};
/** Profil au format commun à la maquette et à l'ancien outil. */
export const profilAncien = (enfants: readonly Enfant[]): any => ({ version: 2, firstName: "", lastName: "", employer: "", children: enfants.map((e) => ({ id: e.id, name: e.prenom, from: e.premierJour, to: e.dernierJour, majoFrom: e.salaireMajore[0]?.du ?? null, majoTo: e.salaireMajore[0]?.au ?? null, mealsFrom: e.repasFournis[0]?.du ?? null, mealsTo: e.repasFournis[0]?.au ?? null,
  periods: e.horaires.map((h) => ({ from: h.du, week: Object.fromEntries(h.semaine.map((c, i) => [String(i + 1), c ? slot(c) : { in: "", out: "" }])) })) })) });
export const moisAncien = (m: Mois): any => ({ version: 3, year: m.annee, monthIndex: m.mois - 1, netImposable: (m.netImposable ?? 0) / 100, irf: m.indemnites === null ? null : m.indemnites / 100, verified: m.presencesValidees, done: m.cloture, days: Object.fromEntries(m.jours.map((j) => [j.date, jourAncien(j)])) });
/** Écrit un dossier dans la maquette. */
export function verser(q: ReturnType<typeof maquette>, d: Dossier, aujourdhui: DateIso): void {
  const { A, ABMAT: { storage: S } } = q; q.vider(); A.todayIso = () => aujourdhui;
  S.saveProfile(profilAncien(d.enfants));
  for (const m of d.mois) S.saveMonth(S.monthKey(m.annee, m.mois - 1), moisAncien(m));
  for (const a of d.annees) { if (a.declaree) S.setYearDeclared(a.annee, true); if (a.rtt) A.absences.setRtt(String(a.annee), { on: a.rtt.actif, days: a.rtt.jours, from: a.rtt.du, to: a.rtt.au }); }
  A.absences.load({ list: d.absences.map((a) => ({ type: MOTIFS[a.motif] ?? a.motif, from: a.du, to: a.au })), days: Object.fromEntries(d.mois.flatMap((m) => m.jours.flatMap((j) => (j.sansAccueil ? [[j.date, MOTIFS[j.sansAccueil] ?? j.sansAccueil]] : [])))) });
}
export const motifNouveau = (t: string): MotifSansAccueil => (t === "maladie" ? "arret" : (t as MotifSansAccueil));

// --- Fabriquer des données inventées
export const D = (t: string): DateIso => { const d = lireDate(t); if (!d) throw new Error(`Date de test impossible : ${t}`); return d; };
export const H = (t: string): Minutes => { const h = lireHeure(t); if (h === null) throw new Error(`Heure de test impossible : ${t}`); return h; };
export const c = (a: string, b: string): Creneau => ({ arrivee: a ? H(a) : null, depart: b ? H(b) : null });
export const ID = (t: string): Id => t as Id;
const QUAND = "2026-01-01T00:00:00.000Z";
const suivi = { modifieLe: QUAND, supprimeLe: null };
export const semaine = (a: string, b: string): Enfant["horaires"][number]["semaine"] => [c(a, b), c(a, b), c(a, b), c(a, b), c(a, b), null, null];
export const enfant = (id: string, x: Partial<Enfant> = {}): Enfant => ({ id: ID(id), prenom: id, premierJour: null, dernierJour: null, horaires: [{ du: null, semaine: semaine("08:00", "17:00") }], salaireMajore: [], repasFournis: [], ancienId: null, ...suivi, ...x });
export const annee = (n: number, x: Partial<Annee> = {}): Annee => ({ annee: n, declaree: false, regleSmic: "jour", smicImpose: null, forfaitRepas: null, rtt: null, montantsDeclares: null, employeurDeclare: null, declarantDeclare: null, ...suivi, ...x });
export const absence = (id: string, du: string, au: string, motif: AbsencePrevue["motif"] = "conges"): AbsencePrevue => ({ id: ID(id), du: D(du), au: D(au), motif, ...suivi });
export const mois = (a: number, m: number, x: Partial<Mois> = {}): Mois => ({ annee: a, mois: m, netImposable: null, indemnites: null, presencesValidees: false, semainesRelues: [], cloture: false, jours: [], ...suivi, ...x });
export const present = (id: string, ...creneaux: Creneau[]): Presence => ({ qui: { type: "enfant", enfant: ID(id) }, absent: false, creneaux });
export const relais = (prenom: string, ...creneaux: Creneau[]): Presence => ({ qui: { type: "relais", prenom, ancienId: null }, absent: false, creneaux });
export const jour = (date: string, presences: Presence[] = [], x: Partial<Jour> = {}): Jour => ({ date: D(date), sansAccueil: null, confirme: false, presences, reunions: [], ...x });
export const contexte = (x: Partial<Dossier> = {}, aujourdhui = "2027-03-01") => ({ ...dossierVide(), ...x, aujourdhui: D(aujourdhui), maintenant: "2027-03-01T10:00:00.000Z" });

/** Gèle tout le contenu : une modification sur place lève alors une erreur. */
export function geler<T>(x: T): T { if (typeof x === "object" && x !== null && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(geler); } return x; }

/** Dossier d'une année au hasard : arrivées et départs, horaires qui changent, absences, relais, réunions, oublis. */
export function dossierHasard(r: () => number, an: number, x: { readonly majore?: boolean; readonly repas?: boolean; readonly oublis?: boolean; readonly clos?: number } = {}): Dossier {
  const entre = (a: number, b: number) => a + Math.floor(r() * (b - a + 1)), jourDe = () => D(`${an}-${P(entre(1, 12))}-${P(entre(1, 28))}`), heure = (a: number, b: number) => entre(a, b) as Minutes;
  const sem = () => [...[0, 1, 2, 3, 4].map(() => (r() < .15 ? null : { arrivee: heure(420, 560), depart: heure(800, 1100) })), null, null] as unknown as Enfant["horaires"][number]["semaine"];
  const enfants = Array.from({ length: entre(1, 4) }, (_, i) => {
    const bornes = [jourDe(), jourDe()].sort(), change = jourDe();
    return enfant(`c${i + 1}`, { premierJour: r() < .3 ? bornes[0] ?? null : null, dernierJour: r() < .3 ? bornes[1] ?? null : null, horaires: [{ du: null, semaine: sem() }, ...(r() < .4 ? [{ du: change, semaine: sem() }] : [])],
      salaireMajore: x.majore && r() < .5 ? [{ du: jourDe(), au: null }] : [], repasFournis: x.repas && r() < .6 ? [{ du: jourDe(), au: null }] : [] });
  });
  const liste: Mois[] = [];
  for (let m = 1; m <= 12; m++) {
    const jours: Jour[] = [];
    for (let n = 1; n <= new Date(Date.UTC(an, m, 0)).getUTCDate(); n++) {
      const date = D(`${an}-${P(m)}-${P(n)}`), js = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7; if (js > 5 || (js === 5 && r() > .05)) continue;
      if (x.oublis && r() < .04) continue;
      if (r() < .08) { jours.push(jour(date, [], { sansAccueil: (["conges", "arret", "formation", "rtt", "autre"] as const)[entre(0, 4)] ?? "autre" })); continue; }
      const presences = enfants.flatMap((e): Presence[] => {
        const h = (e.premierJour && date < e.premierJour) || (e.dernierJour && date > e.dernierJour) ? null : [...e.horaires].reverse().find((p) => p.du === null || p.du <= date)?.semaine[js] ?? null, t = r();
        if (t < .07) return [{ qui: { type: "enfant", enfant: e.id }, absent: true, motif: (["malade", "conges", "autre", "inconnu"] as const)[entre(0, 3)] ?? "autre" }];
        if (t < .6) return h ? [present(e.id, h)] : [];
        const a = heure(400, 700), b = { arrivee: a, depart: (a + entre(60, 420)) as Minutes };
        if (x.oublis && t < .64) return [present(e.id, { arrivee: a, depart: null })];
        return [present(e.id, b, ...(t > .95 ? [{ arrivee: (b.depart + 10) as Minutes, depart: (b.depart + entre(20, 200)) as Minutes }] : []))];
      });
      if (r() < .04) presences.push(relais(r() < .5 ? "Nino" : "Zoé", c("09:00", "16:30")));
      const reunions = r() < .05 ? [c("18:15", "20:00")] : [];
      if (presences.length || reunions.length) jours.push(jour(date, presences, { reunions }));
    }
    liste.push(mois(an, m, { jours, netImposable: entre(90000, 250000) as Centimes, indemnites: entre(0, 40000) as Centimes, presencesValidees: true, cloture: m <= (x.clos ?? 12) }));
  }
  return { ...dossierVide(), enfants, mois: liste, annees: [annee(an)] };
}
