/** Forfait des repas fournis par les parents, saisi pour une année ; brouillon proposé à l'accueil ; avancement de l'année. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { bilanMois } from "../src/core/bilan.ts";
import { moisVide, reglagesAnnee } from "../src/core/contexte.ts";
import { reprendreAccueil } from "../src/core/horaires.ts";
import { preremplir } from "../src/core/mois.ts";
import { bareme } from "../src/core/smic.ts";
import type { DateIso, Minutes } from "../src/core/types.ts";
import { dossierExemple } from "../src/exemple/exemple.ts";
import { atelier, repos } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { bouton as dans, disque, essai, ouvrir, versAnnee, type Ici } from "./lot7.outils.ts";
import { boite, depasse, dossier, ferme, message, parametres, petites, premiere, souffler, type Fenetre } from "./lot8-outils.ts";
const a = atelier();
const DOUTEUX = { cas: "douteux", date: "2028-01-05", reduit: true } as const, SMIC = "etat.dossier = { ...etat.dossier, smicAjoutes: [{ du: '2027-01-01', montant: 1260 }, { du: '2028-01-01', montant: 1280 }] }";
const net = (t: string): string => t.replace(/\s+/g, " "), bouton = (p: Page, n: string | RegExp) => dans(p, n), ici = (p: Page) => p.getByRole("region", { name: "Forfait des repas" });
const venir = async (o: Ici = DOUTEUX): Promise<Page> => { const p = await ouvrir(a, o); await essai(p, `(${SMIC}, null)`); return p; };
const valider = async (p: Page, n = "Enregistrer") => { await souffler(p); await boite(p).getByRole("button", { name: n, exact: true }).click(); };
const saisir = async (p: Page, m: string) => { await boite(p).getByLabel("Forfait pour un repas", { exact: true }).fill(m); await valider(p); };

test("absent de l'écran quand personne n'a de repas fournis", async () => {
  const p = await parametres(a, "enfants"); assert.equal(await p.getByText("Forfait des repas").count(), 0); assert.equal(await p.getByText(/forfait/i).count(), 0);
  await p.getByRole("button", { name: "Repas : modifier pour Léa" }).click(); await boite(p).getByLabel("Du", { exact: true }).fill("1/1/2027"); await valider(p); await ferme(p);
  await ici(p).getByText("5,50 € par jour").waitFor(); assert.match(net(await ici(p).innerText()), /2027 .*À vérifier/); assert.doesNotMatch(await ici(p).innerText(), /2026/);
});

test("de l'accueil au montant saisi : effet annoncé, points disparus, retour au tarif du logiciel", async () => {
  const p = await venir(); await bouton(p, /^Forfait repas 2027 à vérifier/).click(); await ici(p).waitFor(); await repos(p);
  assert.ok(await p.evaluate(() => { const y = document.activeElement?.getBoundingClientRect().top ?? -1; return document.activeElement?.textContent === "Forfait des repas" && y > (document.querySelector("header")?.getBoundingClientRect().bottom ?? 0) - 1 && y < innerHeight; }));
  const avant = await disque<unknown>(p, "d.annees"); await bouton(p, "Indiquer le forfait repas 2027").click(); await saisir(p, "55"); await boite(p).getByText("Indiquer le forfait pour un repas").waitFor();
  await saisir(p, "5,60"); await p.getByRole("dialog", { name: "Des mois clôturés vont changer" }).getByText("12 mois clôturés : janvier à décembre 2027").waitFor(); assert.match(net(await boite(p).innerText()), /Repas à déclarer/); assert.deepEqual(await disque(p, "d.annees"), avant);
  await valider(p, "Appliquer le changement"); await ferme(p); assert.equal(await disque(p, "d.annees.find((x) => x.annee === 2027).forfaitRepas"), 560); assert.match(net(await ici(p).innerText()), /5,60 € par jour.*Saisi à la main/);
  await essai(p, "(etat.aller('accueil'), null)"); await p.getByRole("heading", { name: "Année 2027 complète" }).waitFor(); assert.equal(await p.locator("#app main").getByText(/Forfait repas/).count(), 0);
  for (const x of ["mois", "declaration"] as const) { await versAnnee(p, 2027, x); assert.deepEqual(await p.locator("#app main").getByText(/forfait repas|provisoire/i).allInnerTexts(), [], x); }
  await essai(p, "(etat.versParametres('repas'), null)"); await bouton(p, "Revenir au forfait du logiciel pour 2027").click(); await valider(p, "Appliquer le changement"); await ferme(p); assert.equal(await disque(p, "d.annees.find((x) => x.annee === 2027).forfaitRepas"), null); assert.match(net(await ici(p).innerText()), /5,50 € par jour.*À vérifier/);
  // Confirmer le montant qui servait déjà : aucun mois ne change, le doute est levé, et cela s'annule.
  await bouton(p, "Indiquer le forfait repas 2027").click(); await saisir(p, "5,50"); await ferme(p); assert.match(net(await ici(p).innerText()), /Saisi à la main/); await message(p).getByRole("button", { name: "Annuler" }).click(); assert.match(net(await ici(p).innerText()), /À vérifier/);
});

test("mois, déclaration et bilan mènent au forfait ; plus de conseil d'attendre", async () => {
  const p = await venir(); await versAnnee(p, 2027, "mois"); await bouton(p, "Vérifier le forfait repas").click(); await ici(p).waitFor();
  await versAnnee(p, 2027, "declaration"); assert.doesNotMatch(await p.locator("#app main").innerText(), /attendre|ne peut pas y être/); await bouton(p, "J'ai fait ma déclaration").click(); await boite(p).getByText("Forfait repas 2027 à vérifier").waitFor(); await bouton(p, "Vérifier le forfait repas").last().click(); await ici(p).waitFor(); await ferme(p);
  await essai(p, "(etat.versMois(2027, 3, 'bilan'), null)"); await bouton(p, "Vérifier le forfait repas").click(); await ici(p).waitFor(); await p.close();
});

test("année déclarée : lecture seule ; année connue : fourni par le logiciel, corrigeable ; panne", async () => {
  const p = await venir(); await essai(p, "(etat.dossier = { ...etat.dossier, annees: [{ ...(etat.dossier.annees.find((x) => x.annee === 2027) ?? { annee: 2027, regleSmic: 'jour', smicImpose: null, forfaitRepas: null, rtt: null, modifieLe: 'x', supprimeLe: null }), declaree: true, montantsDeclares: { recu: 1, abattement: 1, resteImposable: 0 } }] }, etat.versParametres('repas'), null)");
  await ici(p).getByText("Année déclarée").waitFor(); assert.equal(await bouton(p, /forfait repas 2027|pour 2027/).count(), 0);
  const q = await parametres(a, "enfants"); await q.getByRole("button", { name: "Repas : modifier pour Léa" }).click(); await boite(q).getByLabel("Du", { exact: true }).fill("1/12/2026"); await valider(q); await ferme(q);
  assert.match(net(await ici(q).innerText()), /2026 5,50 € par jour Fourni par le logiciel/); await q.evaluate(() => { (window as unknown as Fenetre).essai.pannes.push("ecrireEnsemble"); }); await q.getByRole("button", { name: "Corriger le forfait repas 2026" }).click(); await saisir(q, "5,45"); await q.getByRole("alert").getByText("Non enregistré").waitFor(); assert.match(net(await ici(q).innerText()), /2026 5,50 €/); assert.equal((await dossier(q)).annees.find((x) => x.annee === 2026)?.forfaitRepas, null);
});

test("vers la déclaration : même réponse que la page Années", async () => {
  const p = await venir(), carte = () => p.getByRole("region", { name: "Vers la déclaration 2028" }), lu = async () => net(await carte().innerText());
  await essai(p, "(etat.versMois(2027, 3, 'bilan'), null)"); assert.match(await lu(), /Reste imposable provisoire/); assert.match(await lu(), /forfait repas à vérifier/); assert.match(await lu(), /peut être préparée/);
  await essai(p, "(etat.dossier = { ...etat.dossier, mois: etat.dossier.mois.map((m) => m.mois === 4 ? { ...m, netImposable: null } : m) }, null)"); assert.match(await lu(), /un salaire à saisir/); assert.doesNotMatch(await lu(), /peut être préparée/);
  await essai(p, "(etat.dossier = { ...etat.dossier, mois: etat.dossier.mois.map((m) => m.mois === 4 ? { ...m, netImposable: 150000 } : m), enfants: etat.dossier.enfants.map((e) => ({ ...e, repasFournis: [] })) }, null)"); assert.match(await lu(), /Reste imposable de l'année/); assert.match(await lu(), /peut être préparée/);
});

test("repas fournis avant et après une interruption : comptés les seuls jours de présence", () => {
  const J = (t: string) => t as DateIso, d = dossierExemple(J("2027-01-05")), ines = d.enfants.find((e) => e.prenom === "Inès"); assert.ok(ines); const c = { arrivee: 540 as Minutes, depart: 960 as Minutes };
  const enfants = [{ ...reprendreAccueil(ines, J("2026-12-07"), [c, null, c, null, null], "x"), repasFournis: [{ du: J("2026-01-01"), au: null }] }], ctx = { enfants, absences: [], annees: [], aujourdhui: J("2027-01-05"), maintenant: "x" }, repas = (n: number) => bilanMois(preremplir(moisVide(2026, n, "x"), ctx), reglagesAnnee([], 2026, "x"), enfants, bareme([])).repas;
  assert.deepEqual([7, 8, 9, 10, 11, 12].map((n) => repas(n).nombre), [8, 0, 0, 0, 0, 8]); assert.equal(repas(12).montant, 8 * 550);
});

test("brouillon à l'accueil : après « Plus tard », continuer ou abandonner ; après une saisie, reprendre", async () => {
  const p = await premiere(a), b = (n: string | RegExp) => p.locator("main").getByRole("button", { name: n }), lab = (n: string) => p.locator("main").getByLabel(n, { exact: true }), clic = async (n: string | RegExp) => { await souffler(p); await b(n).click(); };
  await clic(/^Commencer/); await lab("Employeur").fill("Crèche"); await p.keyboard.press("Tab"); await clic("Retour"); await clic(/^Plus tard/); await p.getByText("La première ouverture n'a pas été terminée").waitFor(); await p.getByText("Employeur : Crèche").waitFor();
  await clic("Continuer la première ouverture"); await p.getByRole("heading", { level: 1, name: "Bienvenue dans" }).waitFor(); await clic(/^Continuer/); assert.equal(await lab("Employeur").inputValue(), "Crèche"); await clic("Retour"); await clic(/^Plus tard/);
  await p.evaluate(async () => { const { etat } = window as unknown as Fenetre; await etat.remplacer({ ...etat.dossier, prenom: "Zoé" }); etat.aller("accueil"); }); await clic("Reprendre ces informations"); await p.getByText("n'a pas été terminée").waitFor({ state: "detached" }); assert.equal((await dossier(p)).employeur, "Crèche"); assert.equal(await p.evaluate(() => document.activeElement?.tagName), "H1", "le clavier n'est pas perdu");
});

test("contrastes, débordements et cibles : forfait et fenêtre", async () => {
  for (const o of [{}, { sombre: true }, { force: true }, { largeur: 720, taille: "tres-grande" as const }]) {
    const p = await parametres(a, "enfants", o); await p.evaluate(() => { const { etat } = window as unknown as Fenetre; etat.dossier = { ...etat.dossier, enfants: etat.dossier.enfants.map((e) => ({ ...e, repasFournis: [{ du: "2025-01-01" as DateIso, au: null }] })) }; }); await ici(p).waitFor(); await repos(p);
    assert.deepEqual(await depasse(p), []); assert.deepEqual(await petites(p), []); assert.deepEqual((await contrastes(p)).l, []); await p.getByRole("button", { name: "Indiquer le forfait repas 2027" }).click(); await repos(p); assert.deepEqual(await depasse(p), []); assert.deepEqual((await contrastes(p)).l, []); await p.close();
  }
});
