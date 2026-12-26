import { test } from "node:test";
import assert from "node:assert/strict";
import { FichierNonReconnu, fusionner, reprendre, type Options } from "../src/bascule/ancien-outil.ts";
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
  const f = { nom: "abattement-assmat-2026-fiches.json", texte: JSON.stringify({ format: "abmat-fiches", version: 1, year: 2026, photos: { "2026-01": { updatedAt: "2026-02-01", recto: "data:image/jpeg;base64,AAAA" } } }) };
  const r = reprendre([b, f, a], options());
  assert.deepEqual(r.dossier.annees.map((x) => x.annee), [2025, 2026]); assert.equal(r.dossier.mois.length, 24); assert.equal(r.photos.length, 1); assert.equal(r.dossier.enfants.length, 3); assert.equal(a.texte + b.texte, avant);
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

test("deux outils en parallèle : pas de doublon, pas d'écrasement", () => {
  vider(); inventer(2026, 6); const o = JSON.parse(copie(2026).texte); for (const m of Object.values(o.months) as { updatedAt: string }[]) m.updatedAt = "2026-12-20T00:00:00.000Z";
  const f = (x: unknown) => [{ nom: "x", texte: JSON.stringify(x) }], un = reprendre(f(o), options()).dossier, limite = "2026-12-26T00:00:00.000Z";
  const local = { ...un, mois: un.mois.map((m) => (m.mois === 2 ? { ...m, modifieLe: "2026-12-28T00:00:00.000Z" } : m)) };
  for (const k of ["1", "2"]) { o.months[k].updatedAt = "2026-12-29T00:00:00.000Z"; o.months[k].netImposable = 1111.11; }
  const deux = reprendre(f(o), options({ dejaConnus: un.enfants })).dossier, r = fusionner(local, deux, limite);
  assert.deepEqual(r.aDecider, ["2026-02"]); assert.deepEqual(r.remplaces, ["2026-03"]); assert.equal(r.dossier.enfants.length, 3); assert.equal(r.dossier.mois.length, 12);
  assert.equal(r.dossier.mois[2]!.netImposable, 111111); assert.notEqual(r.dossier.mois[1]!.netImposable, 111111);
});
