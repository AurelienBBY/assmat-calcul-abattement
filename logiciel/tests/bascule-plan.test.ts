/** Reprise complète, sans écran : tri des fichiers, photos, plan, décisions, comparaison. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { nomAnnee, nomPhotos, trier } from "../src/bascule/fichiers.ts";
import { readFileSync } from "node:fs";
import { classerPhotos, decoderPhotos, photosManquantes, photosVues } from "../src/bascule/photos.ts";
import { anneesADemander, appliquer, comparer, planifier, sansDouteDeclaree } from "../src/bascule/plan.ts";
import { changerHoraires } from "../src/core/horaires.ts";
import { dossierVide, type Dossier } from "../src/core/modele.ts";
import type { Centimes, DateIso, Id } from "../src/core/types.ts";
import { dossierExemple } from "../src/exemple/exemple.ts";
import type { CopieFaite } from "../src/stockage/copies.ts";
import type { InfoPhoto, PhotoReprise } from "../src/stockage/contrat.ts";
import { stockageMemoire } from "../src/stockage/memoire.ts";
import { rappelCopie } from "../src/stockage/rappel.ts";
import { ancien } from "./ancien.ts";

const { ABMAT, store } = ancien(), S = ABMAT.storage, Compute = ABMAT.compute;
const LE = "2027-01-05T10:00:00.000Z", ctx = { aujourdhui: "2027-01-05" as DateIso, maintenant: LE };
const P = (n: number) => String(n).padStart(2, "0"), json = (o: unknown) => JSON.stringify(o);
let compteur = 0; const nouvelId = () => `id-${++compteur}`;
const semaine = (a: string, b: string) => Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, { in: a, out: b }]));
const profil = (enfants: string[] = ["Léa", "Tom"], b = "17:00") => S.saveProfile({ version: 2, firstName: "Sylvie", lastName: "Martin", employer: "CCAS", children: enfants.map((name, i) => ({ id: `c${i + 1}`, name, from: null, to: null, periods: [{ from: null, week: semaine("08:00", b) }] })) });
/** Mois d'un seul enfant, écrit par le vrai code de l'ancien outil. */
function mois(annee: number, m: number, net: number, x: { fin?: string; clos?: boolean; enfants?: number } = {}): void {
  const d = S.blankMonthData(annee, m - 1);
  for (let j = 1; j <= 28; j++) { const w = new Date(annee, m - 1, j).getDay(); if (w && w < 6) d.days[`${annee}-${P(m)}-${P(j)}`] = { off: false, meetings: [], children: Object.fromEntries(Array.from({ length: x.enfants ?? 1 }, (_, i) => [`c${i + 1}`, { absent: false, motif: "", slots: [{ in: "08:00", out: x.fin ?? "17:00" }] }])) }; }
  d.netImposable = net; d.irf = 100; d.verified = d.done = x.clos ?? true; S.saveMonth(S.monthKey(annee, m - 1), d);
}
const vider = () => { for (const k of Object.keys(store)) delete store[k]; };
const fichier = (a: number) => ({ nom: nomAnnee(a), texte: json(S.buildYearExport(a)) });
const plan = (ici: Dossier, base: Dossier | null, annees: number[], declarees: number[] = []) => planifier(trier(annees.map(fichier)).copies, ici, base, declarees, LE, nouvelId);
const jpeg = (n: number, taille = 60) => Uint8Array.from({ length: taille }, (_, i) => [0xff, 0xd8, 0xff][i] ?? (i * n) % 256);
const url = (o: Uint8Array, type = "image/jpeg") => `data:${type};base64,${Buffer.from(o).toString("base64")}`;

test("noms des fichiers : ceux de l'ancien outil", () => {
  const code = readFileSync(new URL("../reference/app/lib/autosave.js", import.meta.url), "utf8");
  assert.ok(code.includes("`abattement-assmat-${Number(year)}.json`") && code.includes("`abattement-assmat-${Number(year)}-fiches.json`"));
  assert.deepEqual([nomAnnee(2026), nomPhotos(2026)], ["abattement-assmat-2026.json", "abattement-assmat-2026-fiches.json"]);
});
test("tri : reconnus, doubles, refusés, ce qui manque", () => {
  vider(); profil(); mois(2024, 1, 1500); mois(2026, 1, 1600); mois(2026, 2, 1600);
  const a = fichier(2024), b = fichier(2026), vieux = { nom: "vieux.json", texte: json({ ...S.buildYearExport(2026), exportedAt: "2020-01-01T00:00:00.000Z" }) };
  const photos = { nom: nomPhotos(2026), texte: json({ format: "abmat-fiches", version: 1, year: 2026, photos: { "2026-01:recto": { updatedAt: LE, type: "image/jpeg", data: url(jpeg(1)) }, "2026-02:recto": { updatedAt: LE, type: "", data: null } } }) };
  const t = trier([vieux, { nom: "rien.txt", texte: "bonjour" }, { ...b, texte: `\uFEFF${b.texte}` }, photos, a, { nom: "coupe.json", texte: b.texte.slice(0, 900) }, { nom: "mois.json", texte: json({ year: 2026, monthIndex: 3 }) }, { nom: "futur.json", texte: json({ format: "abmat-year", version: 3, year: 2026 }) }, { nom: "l.json", texte: "[]" }]);
  assert.deepEqual(t.fichiers.map((f) => f.genre), ["annee", "refuse", "annee", "photos", "annee", "refuse", "refuse", "refuse", "refuse"]);
  assert.deepEqual(t.fichiers.flatMap((f) => (f.genre === "refuse" ? [f.raison.slice(0, 22)] : [])), ["Ce n'est pas une copie", "Fichier incomplet : le", "Copie d'un seul mois :", "Copie d'une version pl", "Ce n'est pas une copie"]);
  assert.deepEqual(t.annees, [{ annee: 2024, mois: 1, photos: null }, { annee: 2026, mois: 2, photos: 1 }]); assert.deepEqual(t.manquantes, [2025]); assert.equal(t.photos.length, 1); assert.equal(t.copies.length, 2);
  assert.equal(t.ecartes.filter((e) => /^Fichier non repris/.test(e.message)).length, 5, "les refus sont redits à la vérification"); assert.deepEqual(t.sansPhotos, [2024]);
  assert.deepEqual(trier([]), { fichiers: [], copies: [], photos: [], supprimees: [], annees: [], manquantes: [], enAttente: [], sansPhotos: [], ecartes: [] });
});
test("photos : décodées à l'octet près, les mauvaises sont signalées une à une", () => {
  const o = jpeg(7, 5_000_000), p = (annee: number, cle: string, data: unknown, updatedAt: unknown = "2026-02-01T00:00:00.000Z") => ({ annee, cle, contenu: { data, updatedAt } });
  const r = decoderPhotos([p(2026, "2026-12:verso", url(o)), p(2026, "2026-01:recto", url(jpeg(3), "application/octet-stream"), 12), p(2026, "2026-01:dos", url(o)), p(2026, "2025-01:recto", url(o)), p(2026, "2026-13:recto", url(o)), p(2026, "2026-03:recto", "data:image/jpeg;base64,é"), p(2026, "2026-04:recto", "http://x"), p(2026, "2026-05:recto", 3), p(2026, "2026-06:recto", "data:image/jpeg;base64,")], LE);
  assert.deepEqual(r.photos.map((x) => [x.mois, x.face, x.modifieLe]), [[1, "recto", LE], [12, "verso", "2026-02-01T00:00:00.000Z"]]); assert.ok(Buffer.from(r.photos[1]!.contenu).equals(o));
  assert.deepEqual(r.avertissements.map((x) => x.ou), ["Photos 2026", "Photos 2026", "Photos 2026", "Photo 03/2026, recto", "Photo 04/2026, recto", "Photo 05/2026, recto", "Photo 06/2026, recto"]);
});
test("photos : ce qui a changé ici, là-bas, ou sur une année déclarée ; chaque réponse est retenue", async () => {
  const p = (mois: number, modifieLe: string, n = 1, annee = 2026) => ({ annee, mois, face: "recto" as const, contenu: jpeg(n), modifieLe }), info = (mois: number, modifieLe: string, annee = 2026): InfoPhoto => ({ annee, mois, face: "recto", type: "image/jpeg", octets: 60, modifieLe }), vue = (mois: number, modifieLe: string, etat: PhotoReprise["etat"] = "reprise"): PhotoReprise => ({ annee: 2026, mois, face: "recto", modifieLe, etat });
  const anciennes = [p(1, "2026-02"), p(2, "2026-03"), p(3, "2026-04", 5), p(4, "2026-05", 5), p(5, "2026-05"), p(6, "2026-06"), p(7, "2026-07"), p(1, "2026-05", 5, 2025)], supprimees = [{ annee: 2026, cle: "2026-08:recto", modifieLe: "2026-10" }, { annee: 2026, cle: "2026-09:recto", modifieLe: "2026-10" }];
  const ici = [info(2, "2026-03"), info(3, "2026-09"), info(4, "2026-01"), info(5, "2026-01"), info(8, "2026-08"), info(9, "2026-12"), info(1, "2025-02", 2025)], vues = [vue(6, "2026-06"), vue(7, "2026-07", "attendue")];
  const classer = (v: readonly PhotoReprise[]) => classerPhotos(anciennes, supprimees, ici, v, (a) => a === 2025, async () => jpeg(1)), t = await classer(vues);
  assert.deepEqual([t.aAjouter.map((x) => x.mois), t.dejaIci.map((x) => x.mois), t.plusRecentesIci, t.dejaDecidees], [[1, 7], [2, 5], 1, 0]); assert.deepEqual(t.aDecider.map((x) => [x.mois, x.raison]), [[4, "differente"], [6, "effacee-ici"], [8, "supprimee-la-bas"]]); assert.deepEqual(t.figees.map((x) => [x.annee, x.raison]), [[2025, "differente"]]);
  const apres = photosVues(vues, t, new Set([t.aDecider[1]])); assert.deepEqual(apres.map((v) => [v.mois, v.etat]).sort(), [[1, "attendue"], [2, "reprise"], [4, "ecartee"], [5, "reprise"], [6, "attendue"], [7, "attendue"], [8, "ecartee"]]); assert.equal(photosManquantes(apres).length, 3);
  const encore = await classer(apres); assert.deepEqual([encore.aDecider.length, encore.dejaDecidees, encore.figees.length, encore.aAjouter.map((x) => x.mois)], [0, 2, 1, [1, 6, 7]], "l'année déclarée reste dite à chaque fois");
});
test("deux fichiers de la même année : réunis mois par mois et photo par photo, l'écarté est dit", () => {
  vider(); profil(["Léa"]); mois(2026, 1, 1000); mois(2026, 3, 1300); const tel = JSON.parse(fichier(2026).texte), photo = (n: number, updatedAt: string) => ({ updatedAt, type: "image/jpeg", data: url(jpeg(n)) });
  vider(); profil(["Léa"]); mois(2026, 1, 1001); mois(2026, 2, 1200); const pc = JSON.parse(fichier(2026).texte);
  tel.exportedAt = "2026-12-01"; tel.months[0].updatedAt = "2026-06-01T00:00:00.000Z"; pc.exportedAt = "2026-12-30"; pc.months[0].updatedAt = "2026-05-01T00:00:00.000Z"; tel.profile = { ...tel.profile, firstName: "Récente", updatedAt: "2027-01-01T00:00:00.000Z" };
  const ph = (exportedAt: string, photos: object) => ({ nom: exportedAt, texte: json({ format: "abmat-fiches", version: 1, year: 2026, exportedAt, photos }) });
  for (const ordre of [1, -1]) {
    const l = [{ nom: "pc", texte: json(pc) }, { nom: "tel", texte: json(tel) }, ph("2026-12-01", { "2026-01:recto": photo(1, "2026-02"), "2026-02:recto": photo(2, "2026-03"), "2026-03:recto": photo(3, "2026-03") }), ph("2026-12-30", { "2026-01:recto": photo(9, "2026-04"), "2026-04:recto": photo(4, "2026-03"), "2026-03:recto": { updatedAt: "2026-05", type: "", data: null } })];
    const t = trier(ordre > 0 ? l : l.reverse()), p = planifier(t.copies, dossierVide(), null, [], LE, nouvelId);
    assert.deepEqual(p.dossier.mois.map((m) => [m.mois, m.netImposable]), [[1, 100000], [2, 120000], [3, 130000]]); assert.equal(p.dossier.prenom, "Récente"); assert.deepEqual(t.annees, [{ annee: 2026, mois: 3, photos: 3 }]); assert.ok(t.fichiers.every((f) => "reuni" in f && f.reuni));
    assert.deepEqual(t.photos.map((x) => x.cle).sort(), ["2026-01:recto", "2026-02:recto", "2026-04:recto"]); assert.equal(t.photos.find((x) => x.cle === "2026-01:recto")?.contenu["updatedAt"], "2026-04"); assert.deepEqual(t.supprimees.map((x) => x.cle), ["2026-03:recto"]);
    assert.deepEqual(t.ecartes.map((e) => e.ou).sort(), ["01/2026", "Photo 01/2026, recto", "Photo 03/2026, recto"]); assert.match(t.ecartes.find((e) => e.ou === "01/2026")!.message, /celle du 01\/06\/2026 est reprise, celle du 01\/05\/2026 ne l'est pas/); assert.deepEqual(p.avertissements, []);
  }
});
test("dossier préparé : une année pas encore écrite bloque ; des photos absentes sont toujours demandées", () => {
  vider(); profil(["Léa"]); mois(2025, 1, 1000); mois(2026, 1, 1000); const d = (a: number, f: string, x: object) => ({ nom: `${a}-${f}`, texte: json({ format: f, version: 1, year: a, demande: true, ...x }) }), ph25 = d(2025, "abmat-fiches", { photos: {} }), an24 = d(2024, "abmat-year", { months: {} });
  const attente = trier([an24, ph25]); assert.deepEqual([attente.fichiers.map((f) => f.genre), attente.copies.length, attente.annees, attente.enAttente], [["attente", "attente"], 0, [], [2024]]);
  // Étape sautée, puis usage normal : 2025 et 2026 ont été réécrites, avec les photos de 2026. Rien ne dit que 2025 n'a pas de photos.
  const plein = { nom: "p", texte: json({ format: "abmat-fiches", version: 1, year: 2026, exportedAt: "2026-12-30T00:00:00.000Z", photos: { "2026-01:recto": { updatedAt: "2026-02", type: "", data: url(jpeg(1)) } } }) };
  const t = trier([an24, fichier(2025), fichier(2026), ph25, plein]); assert.deepEqual([t.enAttente, t.sansPhotos], [[2024], [2025]]);
  const rust = readFileSync(new URL("../src-tauri/src/copies.rs", import.meta.url), "utf8"); for (const m of ['"format":"abmat-year","version":2,"year":{a},"months":{{}},"demande":true}}', '"format":"abmat-fiches","version":1,"year":{a},"photos":{{}},"demande":true}}']) assert.ok(rust.includes(m));
});
test("photos : une suppression interrompue est redemandée ; une photo que l'ancien outil n'a plus n'est plus attendue", async () => {
  const info: InfoPhoto = { annee: 2026, mois: 1, face: "recto", type: "image/jpeg", octets: 60, modifieLe: "2026-01" }, vues: PhotoReprise[] = [{ annee: 2026, mois: 1, face: "recto", modifieLe: "2026-01", etat: "reprise" }, { annee: 2026, mois: 2, face: "recto", modifieLe: "2026-01", etat: "attendue" }], sup = [{ annee: 2026, cle: "2026-01:recto", modifieLe: "2026-05" }, { annee: 2026, cle: "2026-02:recto", modifieLe: "2026-05" }];
  const classer = (v: readonly PhotoReprise[], ici: InfoPhoto[]) => classerPhotos([], sup, ici, v, () => false, async () => null), t = await classer(vues, [info]), choisies = new Set(t.aDecider); assert.equal(choisies.size, 1);
  const notees = photosVues(vues, t, choisies, (p) => p.mois === 2); assert.equal(photosManquantes(notees).length, 0);
  assert.equal((await classer(notees, [info])).aDecider.length, 1, "coupure avant l'effacement : redemandée"); assert.equal((await classer(notees, [])).aDecider.length, 0, "effacée : plus rien à dire");
});

test("première reprise dans un logiciel vide : tout vient, les réglages d'ici restent", () => {
  vider(); profil(); mois(2025, 1, 1500); mois(2026, 7, 1600);
  const ici: Dossier = { ...dossierVide(), nom: "Durand", reglages: { ...dossierVide().reglages, tailleTexte: "grande" }, annees: [{ annee: 2025, declaree: false, regleSmic: "jour", smicImpose: null, forfaitRepas: null, rtt: { actif: true, jours: 9, du: "2025-01-01" as DateIso, au: "2025-12-31" as DateIso }, montantsDeclares: null, modifieLe: LE, supprimeLe: null }] };
  const t = trier([fichier(2025), fichier(2026)]); assert.deepEqual(anneesADemander(t.annees, ici), [2025, 2026]);
  const p = plan(ici, null, [2025, 2026], [2025]), d = appliquer(p, [], ctx);
  assert.deepEqual(p.ecarts.map((e) => (e.type === "identite" ? [e.champ, e.ici, e.ancien] : e)), [["nom", "Durand", "Martin"]]); assert.equal(d.prenom, "Sylvie"); assert.equal(d.reglages.tailleTexte, "grande");
  assert.equal(d.mois.length, 2); const a = d.annees[0]!; assert.deepEqual([a.declaree, a.regleSmic, a.rtt?.jours, a.montantsDeclares?.recu], [true, "janvier", 9, 160000]);
  const c = comparer(p, d, LE); assert.deepEqual(c.map((x) => [x.annee, x.declaree, x.lignes.length, x.nouveau === x.ancien]), [[2025, true, 1, true], [2026, false, 1, false]]); assert.ok(c[1]!.nouveau > c[1]!.ancien);
  assert.equal(c[1]!.ancien, Math.round(Compute.computeYearRecap(2026).totals.abatt * 100)); assert.equal(c[0]!.ancien, Math.round(Compute.computeYearRecap(2025).totals.abatt * 100));
});
test("l'exemple des versions d'essai laisse toute la place", () => {
  vider(); profil(["Léa"]); mois(2026, 12, 1600); const p = plan(dossierExemple("2027-01-05" as DateIso), null, [2026]);
  assert.ok(p.remplaceExemple); assert.deepEqual([p.dossier.mois.length, p.dossier.enfants.map((e) => e.prenom), p.dossier.absences.length, p.ecarts.length], [1, ["Léa"], 0, 0]);
});
test("enfant déjà saisi ici à la main : le même, pas un double", () => {
  vider(); profil(["Léa", "Tom", "tom"]); mois(2026, 1, 1600, { enfants: 3 });
  const e = (id: string, prenom: string) => ({ id: id as Id, prenom, premierJour: null, dernierJour: null, horaires: [], salaireMajore: [], repasFournis: [], ancienId: null, modifieLe: LE, supprimeLe: null });
  const p = plan({ ...dossierVide(), enfants: [e("ici-1", " LÉA "), e("ici-2", "Tom")] }, null, [2026]);
  assert.equal(p.dossier.enfants.length, 4, "deux Tom là-bas : on ne devine pas"); assert.match(p.avertissements[1]!.message, /Plusieurs enfants s'appellent « Tom »/); assert.equal(p.dossier.enfants[0]!.ancienId, "c1"); assert.match(p.avertissements[0]!.message, /LÉA.*même enfant/);
  const q = p.dossier.mois[0]!.jours[0]!.presences[0]!.qui; assert.ok(q.type === "enfant"); assert.equal(q.enfant, "ici-1"); assert.deepEqual(p.ecarts.map((x) => (x.type === "enfant" ? x.champ : x.type)), ["prenom", "horaires"]);
});

test("deuxième reprise, des changements des deux côtés : rien n'est perdu, rien n'est redemandé", async () => {
  vider(); profil(); mois(2025, 12, 1400); for (const m of [1, 2, 3, 4]) mois(2026, m, 1600, { clos: false });
  const s = stockageMemoire(), un = plan(await s.lireDossier(), await s.lireBaseReprise(), [2025, 2026]); await s.enregistrerReprise(appliquer(un, [], ctx), un.base, []);
  // Refaire la même reprise tout de suite ne change rien.
  const deja = await s.lireDossier(), memes = plan(deja, await s.lireBaseReprise(), [2025, 2026]); assert.deepEqual([memes.repris, memes.ecarts, memes.dossier], [[], [], deja]);
  // Ici : février et mars corrigés. Là-bas : janvier et mars corrigés, mai ajouté, avril effacé.
  const changer = async (m: number, net: number) => { const d = await s.lireDossier(), x = d.mois.find((y) => y.annee === 2026 && y.mois === m)!; await s.ecrireMois({ ...x, netImposable: net as Centimes, modifieLe: LE }); };
  await changer(2, 111100); await changer(3, 222200); mois(2026, 1, 1999, { clos: false }); mois(2026, 3, 1888, { clos: false }); mois(2026, 5, 1777); delete store[S.monthKey(2026, 3)];
  const deux = plan(await s.lireDossier(), await s.lireBaseReprise(), [2026]); assert.deepEqual(deux.repris, ["2026-01", "2026-05"]);
  assert.deepEqual(deux.ecarts.map((e) => (e.type === "mois" ? [e.mois, e.raison] : e.type)), [[3, "modifie-des-deux-cotes"], [4, "absent-de-l-ancien"]]);
  const nets = (d: Dossier) => d.mois.filter((m) => !m.supprimeLe).map((m) => m.netImposable);
  assert.deepEqual(nets(appliquer(deux, [], ctx)), [140000, 199900, 111100, 222200, 160000, 177700]); assert.deepEqual(nets(appliquer(deux, deux.ecarts, ctx)), [140000, 199900, 111100, 188800, 177700]);
  assert.deepEqual(comparer(deux, appliquer(deux, deux.ecarts, ctx), LE)[0]!.lignes.map((l) => l.mois), [1, 2, 3, 5]);
  // Garder ici est une réponse : elle n'est pas redemandée, et 2025, absent des fichiers, reste connu.
  await s.enregistrerReprise(appliquer(deux, [], ctx), deux.base, []); const trois = plan(await s.lireDossier(), await s.lireBaseReprise(), [2025, 2026]); assert.deepEqual([trois.repris, trois.ecarts], [[], []]);
  // Tout effacé ici depuis : tout revient.
  await s.remplacerDossier(dossierVide()); assert.equal(plan(await s.lireDossier(), await s.lireBaseReprise(), [2025, 2026]).repris.length, 5);
});
test("année déclarée ici : montrée, jamais changée", () => {
  vider(); profil(); mois(2026, 1, 1600); const un = plan(dossierVide(), null, [2026], [2026]), d = appliquer(un, [], ctx); mois(2026, 1, 1999); S.saveYearSettings({ year: 2026, smic: 13, relais: false });
  assert.deepEqual(anneesADemander(trier([fichier(2026)]).annees, d), []); const p = plan(d, un.base, [2026]); assert.deepEqual(p.ecarts.map((e) => (e.type === "mois" ? e.raison : e.type)), ["annee-declaree"]); assert.deepEqual(appliquer(p, [], ctx), d);
  const c = comparer(p, d, LE)[0]!; assert.ok(c.declaree); assert.deepEqual(anneesADemander([{ annee: 2027, mois: null, photos: 3 }], d), [], "photos seules : rien à demander");
});
test("horaires pris de l'ancien outil : les mois tenus ici suivent, pas ceux qui en viennent", () => {
  vider(); profil(["Léa"], "17:00"); mois(2026, 1, 1600, { clos: false }); mois(2026, 2, 1600, { clos: false }); const un = plan(dossierVide(), null, [2026]);
  let d = appliquer(un, [], ctx); const lea = d.enfants[0]!; d = { ...d, mois: d.mois.map((m) => (m.mois === 2 ? { ...m, netImposable: 5 as Centimes } : m)) };
  profil(["Léa"], "16:00"); mois(2026, 1, 1700, { clos: false }); const p = plan(d, un.base, [2026]); assert.deepEqual(p.repris, ["2026-01"]); assert.deepEqual(p.ecarts.map((e) => (e.type === "enfant" ? e.champ : e.type)), ["horaires"]);
  const f = appliquer(p, p.ecarts, ctx), fin = (n: number) => { const q = f.mois[n]!.jours[0]!.presences[0]!; return q.absent ? null : q.creneaux[0]!.depart; }; assert.deepEqual([fin(0), fin(1)], [1020, 960]);
  assert.deepEqual(f.enfants[0]!.horaires, changerHoraires({ ...lea, horaires: [] }, null, p.reprise.dossier.enfants[0]!.horaires[0]!.semaine, LE).horaires);
});
test("année sans doute déjà déclarée : après l'été suivant", () => {
  assert.deepEqual([[2024, "2027-01-05"], [2025, "2027-01-05"], [2026, "2027-01-05"], [2026, "2027-06-30"], [2026, "2027-07-01"]].map(([a, j]) => sansDouteDeclaree(Number(a), String(j))), [true, true, false, false, true]);
});

test("rappel de copie : discret, et seulement s'il y a quelque chose à perdre", () => {
  const d = (modifieLe: string): Dossier => ({ ...dossierVide(), mois: [{ annee: 2026, mois: 1, netImposable: null, indemnites: null, presencesValidees: false, semainesRelues: [], cloture: false, jours: [], modifieLe, supprimeLe: null }] }), copie = (le: string): CopieFaite => ({ nomFichier: "x", octets: 1, le });
  const photo: InfoPhoto = { annee: 2026, mois: 1, face: "recto", type: "image/jpeg", octets: 3, modifieLe: "2027-01-04T10:00:00.000Z" };
  assert.equal(rappelCopie(dossierVide(), [], null, LE), null); assert.equal(rappelCopie(d("2027-01-01T10:00:00.000Z"), [], null, LE), null, "commencé depuis quatre jours"); assert.deepEqual(rappelCopie(d("2026-12-29T10:00:00.000Z"), [], null, LE), { genre: "jamais" });
  assert.equal(rappelCopie(d("2027-01-04T10:00:00.000Z"), [], copie("2026-12-10T10:00:00.000Z"), LE), null, "26 jours"); assert.deepEqual(rappelCopie(d("2027-01-04T10:00:00.000Z"), [], copie("2026-11-30T09:00:00.000Z"), LE), { genre: "ancienne", jours: 36 });
  assert.equal(rappelCopie(d("2026-11-01T10:00:00.000Z"), [], copie("2026-11-30T09:00:00.000Z"), LE), null, "rien n'a changé depuis"); assert.deepEqual(rappelCopie(d("2026-11-01T10:00:00.000Z"), [photo], copie("2026-11-30T09:00:00.000Z"), LE), { genre: "ancienne", jours: 36 });
  assert.equal(rappelCopie({ ...d(LE), mois: d("2026-01-01T10:00:00.000Z").mois.map((m) => ({ ...m, supprimeLe: LE })) }, [], null, LE), null, "tout est supprimé");
});
