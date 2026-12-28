/** Défauts trouvés au contrôle du lot 8 : chacun a échoué avant d'être corrigé. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Dossier, Enfant, Mois } from "../src/core/modele.ts";
import { bilanMois } from "../src/core/bilan.ts";
import { reglagesAnnee } from "../src/core/contexte.ts";
import { etatJour, joursPreremplis, preremplir } from "../src/core/mois.ts";
import { bareme } from "../src/core/smic.ts";
import { interruptions, reprendreAccueil, retirerHoraires, retirerPreremplies } from "../src/core/horaires.ts";
import { dossierExemple } from "../src/exemple/exemple.ts";
import type { DateIso, Minutes } from "../src/core/types.ts";
import { atelier } from "./atelier.ts";
import { boite, depasse, dossier, ferme, message, parametres, premiere, souffler, type Fenetre } from "./lot8-outils.ts";
const a = atelier();
const J = (t: string) => t as DateIso, h = (x: number, y: number) => ({ arrivee: x as Minutes, depart: y as Minutes });
const bouton = (p: Page, n: string | RegExp) => p.locator("main, dialog[open]").getByRole("button", { name: n, exact: typeof n === "string" });
const champ = (p: Page, n: string) => boite(p).getByLabel(n, { exact: true });
const valider = async (p: Page, n = "Enregistrer") => { await souffler(p); await boite(p).getByRole("button", { name: n, exact: true }).click(); };
const trouver = (d: Dossier, n: string): Enfant => { const e = d.enfants.find((x) => x.prenom === n); assert.ok(e, n); return e; };
const mois = (d: Dossier, an: number, n: number): Mois => { const m = d.mois.find((x) => x.annee === an && x.mois === n); assert.ok(m, `${n}/${an}`); return m; };
const notes = (m: Mois, e: Enfant) => m.jours.filter((j) => j.presences.some((q) => q.qui.type === "enfant" && q.qui.enfant === e.id)).map((j) => j.date as string);
const poser = (p: Page, d: Dossier) => p.evaluate((x) => (window as unknown as Fenetre).etat.remplacer(x), d);
const dates = async (p: Page, qui: string, premier: string, quoi = "Premier jour d'accueil") => { await bouton(p, `Prénom et dates de ${qui}`).click(); await champ(p, quoi).fill(premier); await valider(p); };

/** Léa seule, depuis septembre 2026 ; janvier à août clôturés à 0 €, septembre à novembre clôturés. */
function debut(declaree = false): Dossier {
  const d = dossierExemple(J("2027-01-05")), lea = { ...trouver(d, "Léa"), premierJour: J("2026-09-01") };
  return { ...d, enfants: [lea], absences: [], annees: d.annees.filter((x) => x.annee > 2025).map((x) => (x.annee === 2026 && declaree ? { ...x, declaree: true } : x)), mois: d.mois.filter((m) => m.annee > 2025).map((m) => ({
    ...m, ...(m.annee === 2026 && m.mois < 9 ? { jours: [], semainesRelues: [], netImposable: 0 as Mois["netImposable"], indemnites: 0 as Mois["indemnites"] } : {}), ...(declaree && m.annee === 2026 ? { cloture: true, presencesValidees: true } : {}) })).map((m) => ({ ...m, jours: m.jours.map((j) => ({ ...j, presences: j.presences.filter((q) => q.qui.type === "relais" || q.qui.enfant === lea.id) })) })) };
}

test("1. premier jour avancé sur des mois clôturés à 0 € : nommés, laissés ou rouverts, salaire à revoir", async () => {
  const p = await parametres(a, "enfants"); await poser(p, debut()); const avant = await dossier(p);
  await dates(p, "Léa", "1/3/2026"); await p.getByRole("dialog", { name: "Des mois clôturés sont concernés" }).getByText("Mars à août 2026").waitFor(); assert.deepEqual(await dossier(p), avant);
  await valider(p, "Laisser ces mois clôturés"); await ferme(p); let d = await dossier(p); assert.deepEqual(d.mois, avant.mois); assert.equal(trouver(d, "Léa").premierJour, "2026-03-01");
  await message(p).getByRole("button", { name: "Annuler" }).click(); await dates(p, "Léa", "1/3/2026"); await valider(p, "Rouvrir ces mois"); await boite(p).getByText(/^Mars 2026, rouvert : \d+\sjours changent\. Présences à relire, salaire à vérifier\.$/).waitFor(); await valider(p); await ferme(p); d = await dossier(p);
  for (const n of [1, 2]) assert.equal(mois(d, 2026, n).cloture, true); for (const n of [9, 10, 11]) assert.deepEqual(mois(d, 2026, n), mois(avant, 2026, n));
  for (const n of [3, 4, 5, 6, 7, 8]) { const m = mois(d, 2026, n); assert.deepEqual([m.cloture, m.presencesValidees, m.netImposable, m.indemnites], [false, false, null, null], `${n}`); assert.deepEqual(m.jours, joursPreremplis(2026, n, d.enfants, d.absences)); }
  await message(p).getByRole("button", { name: "Annuler" }).click(); d = await dossier(p); assert.deepEqual(d.mois.map((m) => ({ ...m, modifieLe: "" })), avant.mois.map((m) => ({ ...m, modifieLe: "" })));
});

test("1. premier jour reculé après des présences clôturées : jamais muet ; année déclarée : dite, intacte", async () => {
  const p = await parametres(a, "enfants"); await poser(p, debut()); const avant = await dossier(p);
  await dates(p, "Léa", "1/10/2026"); await p.getByRole("dialog", { name: "Des mois clôturés sont concernés" }).getByText("Septembre 2026").waitFor(); assert.equal(await bouton(p, "Laisser ces mois clôturés").count() + await bouton(p, "Laisser ce mois clôturé").count(), 0, "les dates contrediraient les présences");
  await valider(p, "Rouvrir ce mois"); await valider(p); await ferme(p); const d = await dossier(p); assert.equal(mois(d, 2026, 9).cloture, false); assert.equal(notes(mois(d, 2026, 9), trouver(d, "Léa")).filter((x) => !mois(avant, 2026, 9).jours.find((j) => j.date === x)?.presences.some((q) => q.absent)).length <= 1, true);
  const q = await parametres(a, "enfants"); await poser(q, debut(true)); const ref = await dossier(q);
  await dates(q, "Léa", "1/10/2026"); await boite(q).getByText("présences en septembre 2026").waitFor(); await boite(q).getByText("année déclarée").waitFor(); assert.deepEqual(await dossier(q), ref); await valider(q, "Annuler"); await ferme(q);
  await dates(q, "Léa", "1/3/2026"); await boite(q).getByText("2026 : année déclarée, rien n'y change.").waitFor(); await valider(q); await ferme(q); assert.deepEqual((await dossier(q)).mois, ref.mois);
});

test("1. mois ouvert, vide mais validé : prérempli et à relire ; ajout sur mois clôturés : demandé", async () => {
  const p = await parametres(a, "enfants"), d0 = debut(); await poser(p, { ...d0, mois: d0.mois.map((m) => (m.mois === 8 && m.annee === 2026 ? { ...m, cloture: false } : m)) });
  await dates(p, "Léa", "3/8/2026"); await boite(p).getByText(/^Août 2026 : \d+\sjours changent\..*à relire/).waitFor(); await valider(p); await ferme(p); const m = mois(await dossier(p), 2026, 8); assert.equal(m.presencesValidees, false); assert.ok(m.jours.length > 15);
  await bouton(p, "Ajouter un enfant").click(); await champ(p, "Prénom").fill("Nil"); await champ(p, "Premier jour d'accueil").fill("2/11/2026"); await champ(p, "Arrivée").fill("9h"); await champ(p, "Départ").fill("15h"); await valider(p); await boite(p).getByText("Novembre 2026").waitFor(); await valider(p, "Rouvrir ce mois"); await valider(p, "Ajouter à ces mois"); await ferme(p);
  const d = await dossier(p); assert.equal(mois(d, 2026, 11).cloture, false); assert.equal(notes(mois(d, 2026, 11), trouver(d, "Nil")).length, 20); assert.notEqual(mois(d, 2026, 11).netImposable, null, "un vrai salaire saisi est gardé");
});

test("2. tout effacer : photo en préparation, base de reprise, brouillon, panne", async () => {
  const p = await parametres(a, "logiciel");
  await p.evaluate(async () => { const { etat, essai } = window as unknown as Fenetre, png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]), v = essai.vrai as unknown as { enregistrerReprise(d: Dossier, b: Dossier, photos: readonly unknown[]): Promise<void> }; await v.enregistrerReprise(etat.dossier, etat.dossier, []); await etat.ecrirePhoto(2026, 1, "recto", png);
    localStorage.setItem("abassmat:premiere-ouverture", "{}");
    void (etat as unknown as { gestePhoto(a: number, m: number, f: string, g: () => Promise<void>): Promise<void> }).gestePhoto(2026, 3, "recto", async () => { await new Promise((r) => { setTimeout(r, 1800); }); await etat.ecrirePhoto(2026, 3, "recto", png); }); essai.pannes.push("toutEffacer"); });
  const ouvrir = async () => { await bouton(p, "Tout effacer…").click(); await champ(p, "Pour confirmer, écrire EFFACER").fill("effacer"); await valider(p, "Tout effacer"); };
  await bouton(p, "Tout effacer…").click(); await boite(p).getByText("Les copies faites ailleurs, sur une clé USB par exemple, ne sont pas touchées").waitFor(); await boite(p).getByText("avant une restauration").waitFor(); await valider(p, "Annuler"); await ferme(p);
  await ouvrir(); await p.getByRole("alert").getByText("Non enregistré").waitFor(); assert.equal((await dossier(p)).enfants.length, 3); assert.equal(await p.evaluate(() => (window as unknown as Fenetre).etat.photos.length), 2);
  await ouvrir(); await p.getByRole("heading", { level: 1, name: /^Bienvenue dans/ }).waitFor(); assert.equal((await dossier(p)).enfants.length, 0);
  assert.deepEqual(await p.evaluate(async () => { const { etat, essai } = window as unknown as Fenetre, v = essai.vrai as unknown as { lireBaseReprise(): Promise<unknown> }; return [etat.photos.length, (await essai.vrai.listerPhotos()).length, await v.lireBaseReprise(), localStorage.length, sessionStorage.length]; }), [0, 0, null, 0, 0]);
});

test("3. enfant revenu après une interruption : src/core n'attend personne dans l'intervalle", () => {
  const d = dossierExemple(J("2027-01-05")), ines = trouver(d, "Inès"), s = [h(540, 960), null, h(540, 960), null, null, null, null] as const, r = reprendreAccueil(ines, J("2026-12-07"), s, "x"), avec = [r];
  assert.equal(r.dernierJour, null); assert.deepEqual(interruptions(r), [{ du: "2026-07-11", au: "2026-12-06" }]);
  for (const n of [8, 9, 10, 11]) assert.deepEqual(joursPreremplis(2026, n, avec, []), []);
  assert.equal(joursPreremplis(2026, 7, avec, []).at(-1)?.date, "2026-07-10"); assert.deepEqual(joursPreremplis(2026, 12, avec, []).map((j) => j.date), ["2026-12-07", "2026-12-09", "2026-12-14", "2026-12-16", "2026-12-21", "2026-12-23", "2026-12-28", "2026-12-30"]);
  const vide = { ...mois(d, 2026, 10), jours: [] }; assert.deepEqual(etatJour(vide, J("2026-10-06"), { enfants: avec, aujourdhui: J("2027-01-05") }), { etat: "rien-note", attendu: false, aVenir: false });
  assert.deepEqual(interruptions(reprendreAccueil(ines, J("2026-07-11"), s, "x")), []); assert.throws(() => reprendreAccueil(ines, J("2026-07-10"), s, "x"));
  const annule = retirerHoraires(r, J("2026-12-07"), "x"); assert.equal(annule.dernierJour, "2026-07-10"); assert.deepEqual(annule.horaires, ines.horaires, "retirer le retour remet le départ");
  // Le salaire majoré ouvert avant le départ vaut encore au retour, et ne compte rien dans l'intervalle.
  const ctx = { ...d, enfants: [{ ...r, salaireMajore: [{ du: J("2026-01-01"), au: null }] }], absences: [], aujourdhui: J("2027-01-05"), maintenant: "x" }, total = (n: number, enfants: readonly Enfant[]) => { const m = preremplir({ ...mois(d, 2026, n), jours: [], cloture: false }, ctx); return bilanMois(m, reglagesAnnee([], 2026, "x"), enfants, bareme([])).abattement; };
  assert.equal(total(10, ctx.enfants), 0); assert.ok(total(12, avec) > 0); assert.ok(Math.abs(total(12, ctx.enfants) * 3 - total(12, avec) * 4) <= 30);
  // Deux départs, deux retours.
  assert.equal(interruptions(reprendreAccueil({ ...r, dernierJour: J("2026-12-31") }, J("2027-02-01"), s, "x")).length, 2);
});

test("3. à l'écran : date demandée, mois passés intacts, liste claire, retour annulé", async () => {
  const p = await parametres(a, "enfants"), avant = await dossier(p); await p.getByText("1 enfant parti").click(); await bouton(p, "Reprendre l'accueil de Inès").click(); await valider(p, "Reprendre l'accueil"); await boite(p).getByText("Indiquer la date de reprise.").waitFor();
  await champ(p, "À partir du").fill("10/7/2026"); await valider(p, "Reprendre l'accueil"); await boite(p).getByText("La reprise doit être après le 10 juillet 2026").waitFor();
  await champ(p, "À partir du").fill("11/1/2027"); await valider(p, "Reprendre l'accueil"); assert.deepEqual((await boite(p).getByRole("listitem").allInnerTexts()).map((t) => t.replace(/\s/g, " ")), ["Janvier 2027 : 15 jours d'accueil à ajouter."]); await valider(p); await ferme(p);
  const d = await dossier(p), ines = trouver(d, "Inès"); assert.deepEqual(d.mois.filter((m) => m.annee < 2027), avant.mois.filter((m) => m.annee < 2027)); assert.ok(notes(mois(d, 2027, 1), ines).every((x) => x >= "2027-01-11"));
  const carte = p.getByRole("region", { name: "Inès" }); await carte.getByText("Accueil interrompu du 11 juillet 2026 au 10 janvier 2027").waitFor(); assert.equal(await carte.getByText("sans horaires réguliers").count(), 0);
  await bouton(p, "Annuler le retour d'Inès, 11 janvier 2027").click(); await valider(p, "Retirer"); await valider(p); await ferme(p); assert.deepEqual((await dossier(p)).mois.map((m) => m.jours), avant.mois.map((m) => m.jours)); assert.equal(trouver(await dossier(p), "Inès").dernierJour, "2026-07-10");
});

test("4. enfant ajouté par erreur : supprimé avec ses jours préremplis ; sinon la vraie sortie", async () => {
  const d = dossierExemple(J("2027-01-05")), ctx = { ...d, aujourdhui: J("2027-01-05"), maintenant: "x" }; assert.equal(retirerPreremplies(trouver(d, "Tom"), d.mois, ctx), null, "des mois clôturés");
  const p = await parametres(a, "enfants"), avant = await dossier(p); await bouton(p, "Ajouter un enfant").click(); await champ(p, "Prénom").fill("Erreur"); await champ(p, "Premier jour d'accueil").fill("1/12/2026"); await champ(p, "Arrivée").fill("8h"); await champ(p, "Départ").fill("17h"); await valider(p); await valider(p, "Ajouter à ces mois"); await ferme(p);
  await bouton(p, "Supprimer Erreur").click(); await boite(p).getByText(/\d+\sjours préremplis, en décembre 2026 et janvier 2027/).waitFor(); await valider(p, "Supprimer"); await ferme(p); let x = await dossier(p); assert.notEqual(trouver(x, "Erreur").supprimeLe, null); assert.deepEqual(x.mois.map((m) => m.jours), avant.mois.map((m) => m.jours));
  await message(p).getByRole("button", { name: "Annuler" }).click(); x = await dossier(p); assert.ok(notes(mois(x, 2026, 12), trouver(x, "Erreur")).length > 10);
  // Un jour confirmé, une semaine relue, un mois validé : plus rien d'automatique.
  const id = trouver(x, "Erreur").id, change = (f: (m: Mois) => Mois) => retirerPreremplies(trouver(x, "Erreur"), x.mois.map((m) => (m.annee === 2027 ? f(m) : m)), { ...ctx, ...x, aujourdhui: ctx.aujourdhui }); assert.equal(retirerPreremplies(trouver(x, "Erreur"), x.mois, { ...ctx, ...x })?.length, 2);
  assert.equal(change((m) => ({ ...m, presencesValidees: true })), null); assert.equal(change((m) => ({ ...m, jours: m.jours.map((j, i) => (i ? j : { ...j, confirme: true })) })), null); assert.equal(change((m) => ({ ...m, semainesRelues: [J("2027-01-04")] })), null); assert.equal(change((m) => ({ ...m, jours: m.jours.map((j, i) => (i ? j : { ...j, presences: j.presences.map((q) => (q.qui.type === "enfant" && q.qui.enfant === id ? { qui: q.qui, absent: true as const, motif: "malade" as const } : q)) })) })), null);
  await bouton(p, "Supprimer Tom").click(); await p.getByRole("dialog", { name: "Suppression impossible" }).getByText("Ajouté par erreur ?").waitFor(); await p.keyboard.press("Escape"); await ferme(p);
});

test("5. première ouverture commencée, puis données arrivées par une copie : proposée, reprise ou refusée", async () => {
  const commencer = async (): Promise<Page> => {
    const p = await premiere(a), lab = (n: string) => p.locator("main").getByLabel(n, { exact: true }), clic = async (n: string | RegExp) => { await souffler(p); await bouton(p, n).click(); };
    await clic(/^Commencer/); await lab("Prénom").fill("Zoé"); await clic("Continuer"); await lab("Nom de l'employeur").fill("Crèche"); await clic("Continuer"); await clic("Continuer"); await lab("Prénom").fill("Ana"); await lab("Arrivée").fill("8h"); await lab("Départ").fill("17h"); await clic("Ajouter cet enfant"); await clic("Ajouter un autre enfant"); await lab("Prénom").fill("Bob"); await p.keyboard.press("Tab");
    await p.evaluate(async () => { const { etat } = window as unknown as Fenetre; await etat.remplacer({ ...etat.dossier, prenom: "Sylvie" }); }); await p.getByText("La première ouverture commencée se retrouve dans les Paramètres.").waitFor(); assert.equal(await p.getByText("n'a pas été terminée").count(), 0, "pas à l'accueil"); await p.evaluate(() => (window as unknown as Fenetre).etat.versParametres("personne")); await p.getByText("La première ouverture n'a pas été terminée").waitFor(); await souffler(p); return p;
  };
  let p = await commencer(); await p.getByText("Employeur : Crèche").waitFor(); await p.getByText("Ana, du lundi au vendredi, 8h–17h").waitFor(); await p.getByText("Bob n'était pas terminé").waitFor(); assert.deepEqual(await depasse(p), []);
  await p.evaluate(() => { (window as unknown as Fenetre).essai.pannes.push("ecrireEnsemble"); }); await bouton(p, "Reprendre ces informations").click(); await p.getByRole("alert").getByText("Non enregistré").waitFor(); assert.equal((await dossier(p)).enfants.length, 0); await souffler(p);
  await bouton(p, "Reprendre ces informations").click(); await p.getByText("La première ouverture n'a pas été terminée").waitFor({ state: "detached" }); const d = await dossier(p); assert.deepEqual([d.prenom, d.employeur, d.enfants.map((e) => e.prenom), d.mois.length], ["Sylvie", "Crèche", ["Ana"], 1]); assert.ok(notes(mois(d, 2027, 1), trouver(d, "Ana")).length > 15); assert.equal(await p.evaluate(() => localStorage.length), 0); assert.equal(await p.evaluate(() => document.activeElement?.tagName), "H1", "le clavier n'est pas perdu");
  p = await commencer(); await bouton(p, "Ne pas les garder").click(); await p.getByText("n'a pas été terminée").waitFor({ state: "detached" }); assert.equal(await p.evaluate(() => localStorage.length), 0); assert.equal((await dossier(p)).employeur, "");
  // Une autre page, puis un autre démarrage : toujours là.
  p = await commencer(); await p.evaluate(() => { const e = (window as unknown as Fenetre).etat; e.aller("accueil"); e.versParametres("smic"); }); await p.getByText("n'a pas été terminée").waitFor();
});

test("brouillon et reprise : le message attend la fermeture de la fenêtre et celui de la reprise", async () => {
  const p = await premiere(a), dit = p.getByText("La première ouverture commencée se retrouve dans les Paramètres."); await souffler(p); await bouton(p, /^Commencer/).click(); await p.locator("main").getByLabel("Nom", { exact: true }).fill("Martin"); await p.keyboard.press("Tab");
  await p.evaluate(async () => { const { etat } = window as unknown as Fenetre; etat.fenetre = "module:ancien-outil"; await etat.remplacer({ ...etat.dossier, prenom: "Sylvie" }); }); await p.waitForTimeout(200); assert.equal(await dit.count(), 0, "la fenêtre est encore là");
  await p.evaluate(() => { const { etat } = window as unknown as { etat: { fenetre: string | null; message: unknown } }; etat.message = { texte: "Reprise terminée : 2 mois." }; etat.fenetre = null; }); await p.waitForTimeout(200); assert.equal(await dit.count(), 0); await p.getByText("Reprise terminée : 2 mois.").waitFor(); await dit.waitFor();
});

test("mineur : l'en-tête ne couvre pas le titre visé, aux trois tailles, à 720 px", async () => {
  for (const taille of ["normale", "grande", "tres-grande"] as const) for (const partie of ["absences", "enfants", "smic", "logiciel"] as const) {
    const p = await parametres(a, partie, { largeur: 720, taille }), y = await p.evaluate(() => [document.activeElement?.getBoundingClientRect().top ?? 0, document.querySelector("header")?.getBoundingClientRect().bottom ?? 0]); assert.ok((y[0] ?? 0) >= (y[1] ?? 0), `${taille} ${partie} : ${y.join(" < ")}`); await p.close();
  }
});
