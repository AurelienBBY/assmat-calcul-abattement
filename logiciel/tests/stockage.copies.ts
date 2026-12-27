/** Exigences communes à toute réalisation des copies de sauvegarde. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dossierVide, type Dossier } from "../src/core/modele.ts";
import { ErreurStockage, type CodeErreur, type Stockage } from "../src/stockage/contrat.ts";
import type { Copies } from "../src/stockage/copies.ts";
import type { GestesCopies } from "../src/stockage/copies-memoire.ts";
import { dossierInvente, photoInventee } from "./stockage.conformite.ts";

export interface Poste { readonly s: Stockage; readonly c: Copies; readonly g: GestesCopies }
const LE = "2026-12-26T08:00:00.000Z";
const refuse = (p: Promise<unknown>, code: CodeErreur) => assert.rejects(p, (e) => { assert.ok(e instanceof ErreurStockage, String(e)); assert.equal(e.code, code); assert.doesNotMatch(e.message, /[\\/]/); return true; });
const etat = async (s: Stockage) => {
  const photos = [];
  for (const i of await s.listerPhotos()) photos.push([i, [...await s.lirePhoto(i.annee, i.mois, i.face)]]);
  return { dossier: await s.lireDossier(), base: await s.lireBaseReprise(), reprises: await s.lirePhotosReprises(), photos };
};
async function remplir(s: Stockage, graine: number): Promise<void> {
  await s.enregistrerReprise(dossierInvente(graine), dossierInvente(graine + 1), [{ annee: 2025, mois: 3, face: "recto", modifieLe: LE, etat: "attendue" }]);
  for (const p of await s.listerPhotos()) await s.supprimerPhoto(p.annee, p.mois, p.face);
  await s.ecrirePhoto(2025, graine % 12 + 1, "recto", photoInventee("image/jpeg", 3000 + graine, graine), LE); await s.ecrirePhoto(2025, 1, "verso", photoInventee("image/png", 40, 7), LE);
}
const rendu = <T>(x: T | null): T => { assert.ok(x); return x; };

export const EXIGENCES_COPIES: readonly { readonly nom: string; readonly verifier: (p: Poste) => Promise<void> }[] = [
  { nom: "au départ, rien à montrer ni à annuler", verifier: async ({ c, s }) => {
    assert.deepEqual([await c.derniere(), await c.demandee(), await c.annulerRestauration()], [null, null, false]);
    await refuse(c.restaurer("jamais-vue"), "introuvable"); assert.deepEqual(await s.lireDossier(), dossierVide());
  } },
  { nom: "choix annulé : rien ne se passe", verifier: async ({ c, g }) => {
    await g.choisir(null); assert.deepEqual([await c.faire(), await c.choisir(), await c.derniere()], [null, null, null]);
  } },
  { nom: "copie, autre saisie, restauration, retour en arrière, et encore", verifier: async ({ s, c, g }) => {
    await remplir(s, 61); const a = await etat(s); await g.choisir("une copie é.abbmat");
    const f = rendu(await c.faire()); assert.equal(f.nomFichier, "une copie é.abbmat"); assert.match(f.le, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/); assert.ok(f.octets > 0); assert.deepEqual(await c.derniere(), f);
    await remplir(s, 71); const b = await etat(s), o = rendu(await c.choisir()), d: Dossier = a.dossier, vifs = d.mois.filter((m) => !m.supprimeLe);
    assert.equal(o.nomFichier, f.nomFichier); assert.deepEqual(o.resume, { faiteLe: f.le, prenom: d.prenom, nom: d.nom, annees: [...new Set(vifs.map((m) => m.annee))], moisClotures: vifs.filter((m) => m.cloture).length, enfants: d.enfants.filter((e) => !e.supprimeLe).length, photos: 2 });
    assert.deepEqual(await etat(s), b, "choisir ne change rien");
    await c.restaurer(o.ref); assert.deepEqual(await etat(s), a); assert.deepEqual(await c.derniere(), f, "la date de la dernière copie est celle de cet ordinateur");
    assert.equal(await c.annulerRestauration(), true); assert.deepEqual(await etat(s), b);
    assert.equal(await c.annulerRestauration(), true); assert.deepEqual(await etat(s), a);
    await s.remplacerDossier(dossierVide()); await c.restaurer(o.ref); assert.deepEqual(await etat(s), a, "la référence sert encore");
  } },
  { nom: "copie sans base de reprise ni photo : celles d'ici s'en vont", verifier: async ({ s, c, g }) => {
    await g.choisir("vide.abbmat"); await c.faire(); await remplir(s, 62); await c.restaurer(rendu(await c.choisir()).ref);
    assert.deepEqual(await etat(s), { dossier: dossierVide(), base: null, reprises: [], photos: [] });
  } },
  { nom: "mauvais fichiers : refusés, rien ne change", verifier: async ({ s, c, g }) => {
    await remplir(s, 63); const a = await etat(s); await g.choisir("bonne.abbmat"); await c.faire(); const f = await c.derniere();
    for (const [genre, code] of [["abime", "fichier-abime"], ["autre", "autre"], ["recente", "version-recente"]] as const) {
      await g.deposer(`${genre}.abbmat`, genre, "bonne.abbmat"); await g.choisir(`${genre}.abbmat`); await refuse(c.choisir(), code);
      await g.doubleCliquer(`${genre}.abbmat`); await refuse(c.demandee(), code); assert.equal(await c.demandee(), null, "une seule fois");
    }
    await g.choisir("absente.abbmat"); await refuse(c.choisir(), "introuvable");
    assert.deepEqual(await etat(s), a); assert.deepEqual(await c.derniere(), f); assert.equal(await c.annulerRestauration(), false);
  } },
  { nom: "double-clic : rendu une seule fois, rien n'est restauré tout seul", verifier: async ({ s, c, g }) => {
    await remplir(s, 64); await g.choisir("a.abbmat"); await c.faire(); await remplir(s, 65); const b = await etat(s);
    await g.deposer("m.abbmat", "autre", "a.abbmat"); await g.doubleCliquer("m.abbmat"); await g.doubleCliquer("a.abbmat"); await refuse(c.demandee(), "autre"); const o = rendu(await c.demandee()); assert.equal(o.nomFichier, "a.abbmat"); assert.equal(await c.demandee(), null); assert.deepEqual(await etat(s), b);
    await c.restaurer(o.ref); assert.notDeepEqual(await etat(s), b);
  } },
  { nom: "données d'avant : gardées tant qu'aucune copie ne les contient, chacune une fois", verifier: async ({ s, c, g }) => {
    const nommer = async (prenom: string) => { await s.ecrireIdentite({ prenom, nom: "", employeur: "" }); };
    const refs: string[] = []; for (const n of ["1", "2", "3", "4"]) { await nommer(n); await g.choisir(`${n}.abbmat`); await c.faire(); refs.push(rendu(await c.choisir()).ref); }
    await nommer("origine"); assert.deepEqual(await c.etats(), []); for (let i = 0; i < 3; i++) for (const r of refs) await c.restaurer(r);
    let l = await c.etats(); assert.equal(l[0]?.dernier, true); assert.ok(l.length <= 4, String(l.length)); assert.deepEqual(l.map((e) => e.resume?.prenom).filter((n) => n === "origine"), ["origine"]); assert.equal(l.find((e) => e.resume?.prenom === "origine")?.dansUneCopie, false); assert.ok(l.every((e) => e.octets > 0 && e.gardeLe && (e.resume?.prenom === "origine" || e.dansUneCopie)));
    await c.remettreEtat(l.find((e) => e.resume?.prenom === "origine")?.ref ?? ""); assert.equal((await s.lireDossier()).prenom, "origine"); await refuse(c.remettreEtat("0"), "introuvable"); await refuse(c.oublierEtat("0"), "introuvable");
    l = await c.etats(); assert.ok(!l.some((e) => e.resume?.prenom === "origine"), "ce qui est ici n'est pas gardé en double"); assert.equal(l.find((e) => e.dernier)?.resume?.prenom, "4"); await c.oublierEtat(l.find((e) => e.dernier)?.ref ?? ""); assert.equal(await c.annulerRestauration(), false);
  } },
  { nom: "tout effacer : plus rien à remettre, les copies faites ailleurs restent", verifier: async ({ s, c, g }) => {
    await remplir(s, 72); const a = await etat(s); await g.choisir("a.abbmat"); await c.faire(); const o = rendu(await c.choisir()); await remplir(s, 73); await c.restaurer(o.ref); await g.doubleCliquer("a.abbmat"); await s.toutEffacer();
    assert.deepEqual([await c.derniere(), await c.etats(), await c.annulerRestauration(), await c.demandee()], [null, [], false, null]); await refuse(c.restaurer(o.ref), "introuvable");
    await c.restaurer(rendu(await c.choisir()).ref); const d = await etat(s); assert.deepEqual(d, a);
  } },
  { nom: "nom sans extension : ajoutée, sans jamais remplacer un autre fichier ; même nom : la copie est remplacée", verifier: async ({ s, c, g }) => {
    await g.choisir("ma copie"); assert.equal((await c.faire())?.nomFichier, "ma copie.abbmat"); await remplir(s, 66);
    assert.equal((await c.faire())?.nomFichier, "ma copie (2).abbmat");
    await g.choisir("ma copie.abbmat"); assert.equal((await c.choisir())?.resume.photos, 0); await c.faire(); assert.equal((await c.choisir())?.resume.photos, 2);
  } }
];

export function conformiteCopies(nom: string, creer: () => Poste): void {
  for (const e of EXIGENCES_COPIES) test(`${nom} : ${e.nom}`, () => e.verifier(creer()));
}
