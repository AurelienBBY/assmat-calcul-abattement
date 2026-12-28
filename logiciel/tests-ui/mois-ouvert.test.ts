/** Le mois ouvert : seul passage des écrans vers les données. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { atelier } from "./atelier.ts";
const a = atelier();
const PREPARER = `
  const [{ Etat }, { stockageMemoire }, { dossierExemple }, J, { ajouterReunion }] = await Promise.all(["/src/ui/etat.svelte.ts","/src/stockage/memoire.ts","/src/exemple/exemple.ts","/src/core/jour.ts","/src/modules/heures-sup/reunions.ts"].map((f) => import(f)));
  const vrai = stockageMemoire(dossierExemple("2027-01-05")), etat = new Etat(vrai, () => new Date("2027-01-05T10:12:00")); await etat.ouvrir(); etat.aller("saisie");
  const o = etat.saisie, fini = async () => { await etat.terminer(); }, sur = async (c) => (await vrai.lireDossier()).mois.find((m) => m.annee + "-" + String(m.mois).padStart(2, "0") === c);
  const libre = o.mois.jours.find((j) => j.presences.length && j.sansAccueil === null).date;
`;
const jouer = async (code: string): Promise<unknown> => { const p = await a.ouvrir(); return p.evaluate(`(async () => {${PREPARER}${code}})()`); };

test("ouvre le mois à finir, puis « Annuler » remet exactement le mois d'avant, sur le disque aussi", async () => {
  const r = await jouer(`const cle = o.cle, avant = JSON.stringify((await sur(cle)).jours);
    const ok = o.changer((m, c) => J.noterSansAccueil(m, c, libre, "conges"), "Noté."); await fini(); const pendant = JSON.stringify((await sur(cle)).jours);
    etat.message.action.faire(); await fini(); return [cle, ok, pendant === avant, JSON.stringify((await sur(cle)).jours) === avant, etat.message.texte];`);
  assert.deepEqual(r, ["2026-12", true, false, true, "Annulé."]);
});
test("« Annuler » ne détruit pas une saisie faite entre-temps", async () => {
  const r = await jouer(`o.changer((m, c) => J.noterSansAccueil(m, c, libre, "conges"), "Noté."); const annuler = etat.message.action.faire;
    o.changer((m, c) => ajouterReunion(m, c, "2026-12-08", { arrivee: 1140, depart: 1200 })); annuler(); await fini();
    const m = await sur("2026-12"); return [m.jours.find((j) => j.date === "2026-12-08").reunions.length, m.jours.find((j) => j.date === libre).sansAccueil, etat.message.texte];`);
  assert.deepEqual(r, [1, "conges", "Une autre saisie a été faite depuis : à corriger à la main."]);
});
test("mois clôturé : refusé avec une phrase, rien ne change", async () => {
  const r = await jouer(`o.ouvrir(2026, 11); const avant = JSON.stringify(o.mois); const ok = o.changer((m, c) => J.noterSansAccueil(m, c, "2026-11-03", "conges")); await fini(); return [ok, JSON.stringify(await sur("2026-11")) === avant, etat.message.texte, o.verrou];`);
  assert.deepEqual(r, [false, true, "Ce mois est clôturé. Le rouvrir pour le modifier.", "mois-cloture"]);
});
test("mois vide : le suivant est prérempli à l'ouverture, un mois lointain ne l'est pas", async () => {
  const r = await jouer(`o.ouvrir(2027, 2); await fini(); const f = (await sur("2027-02"))?.jours.length > 15; o.ouvrir(2027, 6); await fini(); return [f, (await sur("2027-06")) ?? null];`);
  assert.deepEqual(r, [true, null]);
});
test("feuilleter les mois passés ne crée rien ; un ancien « Annuler » disparaît à la saisie suivante", async () => {
  const r = await jouer(`const n = etat.dossier.mois.length; o.ouvrir(2024, 11); o.ouvrir(2024, 10); await fini(); const m = etat.dossier.mois.length - n;
    o.ouvrir(2026, 12); o.changer((x, c) => J.noterSansAccueil(x, c, libre, "conges"), "Noté."); const avant = Boolean(etat.message?.action); o.changer((x, c) => ajouterReunion(x, c, "2026-12-08", { arrivee: 1140, depart: 1200 })); return [m, avant, etat.message];`);
  assert.deepEqual(r, [0, true, null]);
});
