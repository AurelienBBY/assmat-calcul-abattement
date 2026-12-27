import { test } from "node:test";
import assert from "node:assert/strict";
import { FichierNonReconnu, reprendre, type Options } from "../src/bascule/ancien-outil.ts";
import { fusionner, prendreAncien, type Ecart } from "../src/bascule/fusion.ts";
import { ModificationRefusee } from "../src/core/contexte.ts";
import type { Dossier } from "../src/core/modele.ts";
import { ancien, hasard } from "./ancien.ts";

const { ABMAT, store } = ancien(), S = ABMAT.storage, Compute = ABMAT.compute, P = (n: number) => String(n).padStart(2, "0");
let compteur = 0;
const options = (o: Partial<Options> = {}): Options => ({ maintenant: "2027-01-05T10:00:00.000Z", anneesDeclarees: [], nouvelId: () => `id-${++compteur}`, ...o });
const vider = () => { for (const k of Object.keys(store)) delete store[k]; };

/** Une année inventée, écrite par le vrai code de l'ancien outil. */
function inventer(annee: number, graine: number) {
  const r = hasard(graine), t = (m: number) => `${P(Math.floor(m / 60))}:${P(m % 60)}`;
  S.saveProfile({ version: 2, firstName: "Sylvie", lastName: "Martin", employer: "CCAS", children: [1, 2, 3].map((i) => ({ id: `c${i}`, name: ["Léa", "Tom", "Inès"][i - 1], from: `${annee}-01-02`, to: null, periods: [{ from: null, week: Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, { in: "08:00", out: "17:30" }])) }] })) });
  for (let m = 0; m < 12; m++) {
    const data = S.blankMonthData(annee, m);
    for (let d = 1; d <= new Date(annee, m + 1, 0).getDate(); d++) {
      const jour = new Date(annee, m, d).getDay(); if (jour === 0 || jour === 6) continue;
      const children: Record<string, unknown> = {};
      for (let i = 1; i <= 3; i++) { const x = r(), a = 420 + Math.floor(r() * 180); if (x < .08) children[`c${i}`] = { absent: true, motif: "malade", slots: [] }; else if (x < .93) children[`c${i}`] = { absent: false, motif: "", slots: r() < .1 ? [{ in: t(a), out: t(a + 200) }, { in: t(a + 260), out: t(a + 330 + Math.floor(r() * 200)) }] : [{ in: t(a), out: x > .92 ? "" : t(a + 200 + Math.floor(r() * 450)) }] }; }
      if (r() < .05) children["r1"] = { relais: true, name: "Nino", absent: false, motif: "", slots: [{ in: "09:00", out: "17:00" }] };
      data.days[`${annee}-${P(m + 1)}-${P(d)}`] = r() < .06 ? { off: true, children: {}, meetings: [] } : { off: false, children, meetings: r() < .05 ? [{ in: "18:30", out: "20:15" }] : [] };
    }
    data.netImposable = Math.round((1700 + r() * 300) * 100) / 100; data.irf = Math.round(r() * 25000) / 100; data.verified = true; data.done = true;
    S.saveMonth(S.monthKey(annee, m), data);
  }
}
const copie = (a: number) => ({ nom: `abattement-assmat-${a}.json`, texte: JSON.stringify(S.buildYearExport(a), null, 2) });

test("40 années inventées : chaque mois et chaque année retombent au centime près", () => {
  for (let g = 1; g <= 40; g++) {
    const annee = 2023 + (g % 4); vider(); inventer(annee, g);
    const juge = Compute.computeYearRecap(annee), { compteRendu: c } = reprendre([copie(annee)], options());
    assert.deepEqual(c.avertissements, []); assert.equal(c.mois.length, 12);
    for (const m of c.mois) assert.equal(m.abattementAncien, Math.round(juge.months[m.mois - 1].abatt * 100), `graine ${g}, ${m.mois}/${annee}`);
    assert.equal(c.annees[0]!.ancien.abattement, Math.round(juge.totals.abatt * 100)); assert.equal(c.annees[0]!.ancien.recu, Math.round(juge.totals.percu * 100)); assert.equal(c.annees[0]!.ancien.resteImposable, Math.round(juge.totals.imposable * 100));
  }
});

test("année déclarée : le montant ne change pas ; année à déclarer : SMIC du jour", () => {
  vider(); inventer(2026, 3);
  const declaree = reprendre([copie(2026)], options({ anneesDeclarees: [2026] })).compteRendu.annees[0]!, ouverte = reprendre([copie(2026)], options()).compteRendu;
  assert.equal(declaree.nouveau.abattement, declaree.ancien.abattement);
  assert.ok(ouverte.annees[0]!.nouveau.abattement > ouverte.annees[0]!.ancien.abattement);
  for (const m of ouverte.mois) if (m.mois < 6) assert.equal(m.abattementNouveau, m.abattementAncien); else assert.ok(m.abattementNouveau >= m.abattementAncien);
});

test("SMIC saisi à la main dans l'ancien outil : conservé", () => {
  vider(); inventer(2025, 9); S.saveYearSettings({ year: 2025, smic: 12.34, relais: true });
  const c = reprendre([copie(2025)], options()).compteRendu;
  assert.equal(c.annees[0]!.nouveau.abattement, Math.round(Compute.computeYearRecap(2025).totals.abatt * 100)); assert.equal(c.avertissements.length, 1);
});

test("plusieurs années et photos ; le fichier d'origine n'est pas modifié", () => {
  vider(); inventer(2025, 1); const a = copie(2025); inventer(2026, 2); const b = copie(2026), avant = a.texte + b.texte;
  const f = { nom: "abattement-assmat-2026-fiches.json", texte: JSON.stringify({ format: "abmat-fiches", version: 1, year: 2026, photos: { "2026-01:recto": { updatedAt: "2026-02-01", type: "image/jpeg", data: "data:image/jpeg;base64,AAAA" }, "2026-01:verso": { updatedAt: "2026-02-02", type: "", data: null }, "2026-02:recto": { data: 3 } } }) };
  const r = reprendre([b, f, a], options());
  assert.deepEqual(r.dossier.annees.map((x) => x.annee), [2025, 2026]); assert.equal(r.dossier.mois.length, 24); assert.deepEqual(r.photos.map((p) => p.cle), ["2026-01:recto"], "une photo supprimée ne compte pas"); assert.equal(r.compteRendu.photos, 1); assert.match(r.compteRendu.avertissements.map((x) => x.message).join(), /2026-02:recto/); assert.equal(r.dossier.enfants.length, 3); assert.equal(a.texte + b.texte, avant);
});

test("rien n'est ignoré en silence", () => {
  vider(); inventer(2026, 5); const o = JSON.parse(copie(2026).texte);
  o.profile.children.pop(); o.months["0"].days["2026-02-30"] = { children: {} }; o.months["0"].days["2026-01-05"] = { off: false, children: { c1: { slots: [{ in: "8h", out: "17:00" }] }, zz: {} }, meetings: [] };
  const l = reprendre([{ nom: "x.json", texte: JSON.stringify(o) }], options()).compteRendu.avertissements.map((x) => x.message).join("\n");
  for (const m of [/c3 a des présences/, /2026-02-30/, /« 8h » non comprise/, /« zz » non reconnue/]) assert.match(l, m);
});

test("mauvais fichiers : refus clair, rien n'est repris", () => {
  for (const t of ["", "{", "[]", '{"format":"autre","year":2026}', '{"format":"abmat-year","version":9,"year":2026}', '{"format":"abmat-year","version":2}']) assert.throws(() => reprendre([{ nom: "f.json", texte: t }], options()), FichierNonReconnu, t);
  vider(); inventer(2026, 1); assert.throws(() => reprendre([copie(2026), copie(2026)], options()), /Deux copies/);
});

test("indemnités à 0 : « pas saisi » si le mois est ouvert, « zéro » s'il est terminé", () => {
  vider(); inventer(2026, 4); const o = JSON.parse(copie(2026).texte); o.months["0"].irf = 0; o.months["1"].irf = 0; o.months["1"].done = false;
  const m = reprendre([{ nom: "x", texte: JSON.stringify(o) }], options()).dossier.mois; assert.equal(m[0]!.indemnites, 0); assert.equal(m[1]!.indemnites, null);
});

// --- Copies écrites à la main
const sem = (a = "08:00", b = "17:00") => Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, { in: a, out: b }]));
const profil = (enfant: object = {}, x: object = {}) => ({ version: 2, firstName: "Sylvie", lastName: "Martin", employer: "", updatedAt: "2026-12-01T00:00:00.000Z", children: [{ id: "c1", name: "Léa", from: null, to: null, periods: [{ from: null, week: sem() }], ...enfant }], ...x });
const present = (a = "08:00", b = "17:00", x: object = {}) => ({ absent: false, motif: "", slots: [{ in: a, out: b }], punched: false, ...x });
const unMois = (m: number, x: object = {}) => ({ version: 3, year: 2026, monthIndex: m, netImposable: 1500, irf: 100, verified: true, done: false, updatedAt: "2026-12-18T00:00:00.000Z", days: { [`2026-${P(m + 1)}-05`]: { off: false, children: { c1: present() }, meetings: [] } }, ...x });
const copieDe = (months: object, x: object = {}) => ({ format: "abmat-year", version: 2, year: 2026, months, profile: profil(), settings: null, ...x });
const lire = (o: unknown, x: Partial<Options> = {}) => reprendre([{ nom: "x.json", texte: JSON.stringify(o) }], options(x)), messages = (r: ReturnType<typeof lire>) => r.compteRendu.avertissements.map((a) => `${a.ou} : ${a.message}`).join("\n");

test("copie de version 1 : convertie comme le fait l'ancien outil", () => {
  const jours = { "2025-01-06": { slots: { 1: { in: "08:00", out: "17:00" }, 2: { in: "09:00", out: "12:00" }, 3: { in: "", out: "" } } }, "2025-01-07": { slots: {} } }, brut = { format: "abmat-year", version: 1, year: 2025, months: { 0: { year: 2025, monthIndex: 0, netImposable: 1500, irf: 0, done: true, smicOverride: 12, days: jours } } };
  vider(); const juge = S.normalizeMonthData(JSON.parse(JSON.stringify(brut.months[0])), 2025, 0); S.saveMonth(S.monthKey(2025, 0), juge);
  const r = lire(brut); assert.deepEqual(r.dossier.mois[0]!.jours.map((j) => [j.date, j.presences.map((p) => (p.absent ? null : p.creneaux))]), [["2025-01-06", [[{ arrivee: 480, depart: 1020 }], [{ arrivee: 540, depart: 720 }]]]]);
  assert.deepEqual(Object.keys(juge.days), ["2025-01-06"]); assert.equal(r.compteRendu.mois[0]!.abattementAncien, Math.round(Compute.computeMonthRecap(2025, 0).abatt * 100)); assert.ok(r.compteRendu.mois[0]!.abattementAncien > 0); assert.match(messages(r), /01\/2025 : SMIC propre à ce mois/);
  assert.throws(() => lire({ ...brut, profile: { name: "Martin", children: {} } }), /très ancien format/);
});

test("contenu du jour : pointé, absent, sans accueil, réunion, doublons, contenu inconnu", () => {
  const r = lire(copieDe({ 0: unMois(0, { done: true, verified: false, days: {
    "2026-01-05": { off: false, children: { c1: present("08:00", "17:00", { punched: true }), r1: present("09:00", "10:00", { relais: true, name: " Nino " }) }, meetings: [{ in: "18:00", out: "19:00" }] },
    "2026-01-06": { off: false, children: { c1: { absent: true, motif: "malade", slots: [] } }, meetings: [] }, "2026-01-07": { off: true, children: {}, meetings: [] }, "2026-01-08": { off: false, children: { 1: present("06:00", "07:00"), c1: present() }, meetings: [] }, "2026-01-09": { heures: 8 }, "2026-01-12": { off: false, children: { c1: { slots: [] } }, meetings: [] }, "2026-01-13": { off: false, children: { c1: present("8h", "17h") }, meetings: [] }
  } }), "00": unMois(0, { netImposable: 9 }), "08": unMois(8), x: unMois(1), "": unMois(1) })), e = r.dossier.enfants[0]!.id, qui = { type: "enfant", enfant: e }, plein = { qui, absent: false, creneaux: [{ arrivee: 480, depart: 1020 }] };
  assert.deepEqual(r.dossier.mois[0]!.jours, [
    { date: "2026-01-05", sansAccueil: null, confirme: true, presences: [plein, { qui: { type: "relais", prenom: "Nino", ancienId: "r1" }, absent: false, creneaux: [{ arrivee: 540, depart: 600 }] }], reunions: [{ arrivee: 1080, depart: 1140 }] },
    { date: "2026-01-06", sansAccueil: null, confirme: false, presences: [{ qui, absent: true, motif: "malade" }], reunions: [] }, { date: "2026-01-07", sansAccueil: "inconnu", confirme: false, presences: [], reunions: [] },
    { date: "2026-01-08", sansAccueil: null, confirme: false, presences: [plein], reunions: [] }, { date: "2026-01-13", sansAccueil: null, confirme: false, presences: [{ qui, absent: false, creneaux: [{ arrivee: null, depart: null }] }], reunions: [] }]);
  assert.deepEqual(r.dossier.mois.map((m) => [m.mois, m.netImposable, m.cloture, m.presencesValidees]), [[1, 150000, true, false], [9, 150000, false, true]]);
  for (const t of [/2026-01-08 : L'enfant c1 est noté deux fois/, /2026-01-09 : Contenu non reconnu/, /01\/2026 : Mois présent deux fois/, /Mois « x »/, /Mois «  »/, /2026-01-13 : Heure « 8h »/]) assert.match(messages(r), t);
});

test("valeurs illisibles ou hors limites : laissées vides, avec l'endroit, sans refuser le reste", () => {
  const long = "x".repeat(1001), r = lire(copieDe({ 0: unMois(0, { netImposable: -3, irf: 2e6, done: true }), 1: unMois(1, { netImposable: "abc", irf: null }) }, { settings: { smic: 1e9 }, monthsCount: 3, profile: { ...profil({ from: "05/01/2026", to: "2026-02-30", periods: [{ from: "2026-13-01", week: sem() }] }), employer: long } }));
  assert.deepEqual(r.dossier.mois.map((m) => [m.netImposable, m.indemnites]), [[null, null], [null, null]]); const e = r.dossier.enfants[0]!; assert.deepEqual([e.premierJour, e.dernierJour, e.horaires[0]!.du, r.dossier.employeur, r.dossier.annees[0]!.smicImpose], [null, null, null, "", null]);
  for (const t of [/01\/2026 : Net imposable « -3 »/, /01\/2026 : Indemnités « 2000000 »/, /02\/2026 : Net imposable « abc »/, /Année 2026 : SMIC saisi/, /annonce 3 mois et en contient 2/, /Profil, Léa : Premier jour « 05\/01\/2026 »/, /Dernier jour « 2026-02-30 »/, /Début des horaires « 2026-13-01 »/, /Profil : Employeur/]) assert.match(messages(r), t);
  assert.equal(r.compteRendu.avertissements.length, 9);
  assert.match(messages(lire(copieDe({}, { year: 2022 }))), /Année 2022 : Aucun SMIC connu/); assert.match(messages(lire(copieDe({}, { year: 2031 }))), /Année 2031 : SMIC de cette année à vérifier/); assert.equal(messages(lire(copieDe({ 0: unMois(0) }))), "");
  assert.match(messages(lire(copieDe({}, { profile: { ...profil(), children: [...profil().children, ...profil({ name: "Autre" }).children] } }))), /c1 figure deux fois/);
});

test("profil : dates, horaires successifs, options déjà réglées ici ; le plus récent fait foi", () => {
  const p = profil({ from: "2026-01-05", to: "2026-11-30", periods: [{ from: null, week: sem() }, { from: "2026-06-01", week: sem("09:00", "12:00") }] }), un = lire(copieDe({}, { profile: p })).dossier.enfants[0]!;
  assert.deepEqual([un.premierJour, un.dernierJour, un.horaires.map((h) => [h.du, h.semaine[4]])], ["2026-01-05", "2026-11-30", [[null, { arrivee: 480, depart: 1020 }], ["2026-06-01", { arrivee: 540, depart: 720 }]]]);
  const regle = { ...un, salaireMajore: [{ du: "2026-01-05" as never, au: null }], repasFournis: [{ du: "2026-02-01" as never, au: null }] }, deux = lire(copieDe({}, { profile: p }), { dejaConnus: [regle] }).dossier.enfants[0]!; assert.deepEqual([deux.id, deux.salaireMajore, deux.repasFournis], [un.id, regle.salaireMajore, regle.repasFournis]);
  const f = (annee: number, name: string, u: string) => ({ nom: `${annee}`, texte: JSON.stringify(copieDe({}, { year: annee, profile: profil({ name }, { updatedAt: u }) })) }), vieux = f(2025, "Ancien", "2026-01-01T00:00:00.000Z"), neuf = f(2026, "Neuf", "2026-06-01T00:00:00.000Z");
  for (const l of [[vieux, neuf], [neuf, vieux]]) assert.equal(reprendre(l, options()).dossier.enfants[0]!.prenom, "Neuf");
});

test("année déclarée reprise : montants de l'ancienne règle, sans salaire majoré, enregistrés", () => {
  const o = copieDe({ 6: unMois(6, { done: true, days: { "2026-07-06": { off: false, children: { c1: present() }, meetings: [] } } }) }), id = lire(o).dossier.enfants[0]!, connu = { ...id, salaireMajore: [{ du: "2026-01-01" as never, au: null }] };
  const r = lire(o, { anneesDeclarees: [2026], dejaConnus: [connu] }); assert.deepEqual(r.dossier.annees[0]!.montantsDeclares, { recu: 160000, abattement: 3606, resteImposable: 156394 }); assert.equal(r.dossier.annees[0]!.regleSmic, "janvier"); assert.equal(lire(o).dossier.annees[0]!.montantsDeclares, null);
  const sans = lire({ ...copieDe({ 0: { ...unMois(0), days: { "2022-01-05": { children: { c1: present() } } } } }), year: 2022 }, { anneesDeclarees: [2022] }); assert.equal(sans.dossier.annees[0]!.montantsDeclares, null); assert.match(messages(sans), /Montants déclarés inconnus/);
});

// --- Deux outils en parallèle
const depart = () => lire(copieDe({ 0: unMois(0), 1: unMois(1) })).dossier;
const suite = (d: Dossier, months: object, x: object = {}) => lire(copieDe(months, x), { dejaConnus: d.enfants }).dossier;
const ici = (d: Dossier, m: number, x: object): Dossier => ({ ...d, mois: d.mois.map((y) => (y.mois === m ? { ...y, ...x } : y)) });
const raisons = (l: readonly Ecart[]) => l.map((e) => (e.type === "mois" ? [e.mois, e.raison] : [e.type, e.champ]));

test("reprise suivante : une correction de l'ancien outil n'est jamais perdue, quelle que soit sa date", () => {
  const base = depart();
  // Corrigé le 22, entre la copie du 20 et la reprise du 26, puis même avec une date plus ancienne (autre appareil).
  for (const updatedAt of ["2026-12-22T00:00:00.000Z", "2026-12-01T00:00:00.000Z", "2027-02-01T00:00:00.000Z"]) {
    const n = suite(base, { 0: unMois(0, { netImposable: 1999, updatedAt }), 1: unMois(1), 2: unMois(2) }), r = fusionner(base, n, base); assert.deepEqual(r.repris, ["2026-01", "2026-03"]); assert.deepEqual(r.aDecider, []); assert.deepEqual(r.dossier.mois.map((m) => m.netImposable), [199900, 150000, 150000]); assert.equal(r.dossier.enfants.length, 1);
    const sans = fusionner(base, n, null); assert.deepEqual(raisons(sans.aDecider), [[1, "sans-reference"]]); assert.equal(sans.dossier.mois[0]!.netImposable, 150000);
  }
  const memes = fusionner(base, suite(base, { 0: unMois(0, { updatedAt: "2027-01-01T00:00:00.000Z" }), 1: unMois(1) }), null); assert.deepEqual([memes.repris, memes.aDecider, memes.dossier], [[], [], base], "même contenu, date différente : rien à faire");
});
test("reprise suivante : modifié ici, clôturé ici, déclaré, supprimé là-bas", () => {
  const base = depart(), change = { 0: unMois(0, { netImposable: 1999 }), 1: unMois(1) }, n = suite(base, change), modifie = ici(base, 1, { indemnites: 5, modifieLe: "2020" });
  const a = fusionner(modifie, n, base); assert.deepEqual(raisons(a.aDecider), [[1, "modifie-des-deux-cotes"]]); assert.deepEqual(a.dossier, modifie); assert.deepEqual(a.repris, []);
  const e = a.aDecider[0]!; assert.ok(e.type === "mois"); assert.equal(e.ici?.indemnites, 5); assert.equal(e.ancien?.netImposable, 199900);
  assert.deepEqual(fusionner(modifie, suite(base, { 0: unMois(0), 1: unMois(1) }), base).aDecider, [], "changé seulement ici : rien à demander");
  const clos = fusionner(ici(base, 1, { cloture: true }), n, base); assert.deepEqual(raisons(clos.aDecider), [[1, "mois-cloture"]]); assert.equal(clos.dossier.mois[0]!.netImposable, 150000);
  const declare = { ...base, annees: base.annees.map((x) => ({ ...x, declaree: true })) }, d = fusionner(declare, suite(base, { ...change, 4: unMois(4) }), base); assert.deepEqual(raisons(d.aDecider), [[1, "annee-declaree"], [5, "annee-declaree"]]); assert.deepEqual(d.dossier, declare);
  const perdu = fusionner(base, suite(base, { 0: unMois(0) }), base); assert.deepEqual(raisons(perdu.aDecider), [[2, "absent-de-l-ancien"]]); assert.equal(perdu.dossier.mois.length, 2);
  // Une copie d'une autre année ne dit rien de 2026.
  assert.deepEqual(fusionner(base, suite(base, {}, { year: 2025 }), base).aDecider, []);
});
test("reprise suivante : profil et SMIC changés là-bas, listés avec les deux valeurs", () => {
  const base = depart(), neuf = profil({ name: "Léa-Rose", from: "2026-01-02", to: "2026-12-28", periods: [{ from: null, week: sem() }, { from: "2026-12-28", week: sem("09:00", "12:00") }] }, { lastName: "Durand" }), n = suite(base, { 0: unMois(0), 1: unMois(1) }, { profile: neuf, settings: { smic: 12.5 } }), r = fusionner(base, n, base);
  assert.deepEqual(raisons(r.aDecider), [["enfant", "prenom"], ["enfant", "premierJour"], ["enfant", "dernierJour"], ["enfant", "horaires"], ["annee", "smicImpose"], ["identite", "nom"]]); assert.deepEqual(r.dossier, base, "rien n'est changé d'office");
  assert.deepEqual(r.aDecider[0], { type: "enfant", enfant: base.enfants[0]!.id, champ: "prenom", ici: "Léa", ancien: "Léa-Rose" });
  const tout = r.aDecider.reduce((d, e) => prendreAncien(d, e, "t"), r.dossier); assert.deepEqual(fusionner(tout, n, base).aDecider, []); assert.equal(tout.nom, "Durand"); assert.equal(tout.annees[0]!.smicImpose, 1250); assert.equal(tout.enfants[0]!.horaires.length, 2);
  // Prénom corrigé ici, inchangé là-bas : pas de question.
  assert.deepEqual(fusionner({ ...base, enfants: base.enfants.map((e) => ({ ...e, prenom: "Lea" })) }, suite(base, { 0: unMois(0), 1: unMois(1) }), base).aDecider, []);
  // Copie sans profil : ni prénom effacé, ni fausse question.
  assert.deepEqual(fusionner(base, suite(base, { 0: unMois(0), 1: unMois(1) }, { profile: null }), base).aDecider, []);
  const plus = fusionner(base, suite(base, { 0: unMois(0), 1: unMois(1) }, { profile: { ...profil(), children: [...profil().children, { ...profil().children[0], id: "c2", name: "Tom" }] } }), base); assert.deepEqual(plus.dossier.enfants.map((e) => e.prenom), ["Léa", "Tom"]);
});
test("deuxième reprise : le forfait repas saisi ici n'est jamais effacé", () => {
  const base = depart(); assert.ok(base.annees.length && base.annees.every((a) => a.forfaitRepas === null), "l'ancien outil n'en a pas");
  const saisi = { ...base, annees: base.annees.map((a) => ({ ...a, forfaitRepas: 560 as NonNullable<typeof a.forfaitRepas> })) }, n = suite(base, { 0: unMois(0, { netImposable: 1999 }), 1: unMois(1) }, { settings: { smic: 12.5 } });
  for (const avant of [base, null]) { const r = fusionner(saisi, n, avant), tout = r.aDecider.reduce((d, e) => prendreAncien(d, e, "t"), r.dossier); assert.ok(r.aDecider.some((e) => e.type === "annee")); assert.deepEqual([r.dossier.annees[0]!.forfaitRepas, tout.annees[0]!.forfaitRepas], [560, 560]); }
});
test("prendre la valeur de l'ancien outil : même un mois clôturé, jamais une année déclarée", () => {
  const base = depart(), clos = ici(base, 1, { cloture: true }), r = fusionner(clos, suite(base, { 0: unMois(0, { netImposable: 1999 }) }), base); assert.deepEqual(raisons(r.aDecider), [[1, "mois-cloture"], [2, "absent-de-l-ancien"]]);
  const d = r.aDecider.reduce((x, e) => prendreAncien(x, e, "t"), r.dossier); assert.equal(d.mois[0]!.netImposable, 199900); assert.equal(d.mois[0]!.modifieLe, "t"); assert.equal(d.mois[1]!.supprimeLe, "t"); assert.equal(d.mois.length, 2);
  const declare = { ...clos, annees: clos.annees.map((x) => ({ ...x, declaree: true })) }; for (const e of r.aDecider) assert.throws(() => prendreAncien(declare, e, "t"), (x) => x instanceof ModificationRefusee && x.code === "annee-declaree");
});
