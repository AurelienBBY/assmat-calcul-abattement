import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { atelier, repos } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { boite, depasse, dossier, ferme, foyer, message, parametres, petites, souffler, type Fenetre, type Partie } from "./lot8-outils.ts";
import { lireNombre } from "../src/ui/parametres/nombre.ts";
const a = atelier();
const bouton = (p: Page, n: string | RegExp) => p.getByRole("button", { name: n, exact: typeof n === "string" });
const champ = (p: Page, n: string) => boite(p).getByLabel(n, { exact: true });
const valider = async (p: Page, n = "Enregistrer") => { await souffler(p); await boite(p).getByRole("button", { name: n, exact: true }).click(); };

test("parties : la bonne s'ouvre, le clavier et l'écran y vont", async () => {
  for (const [partie, attendu] of [["smic", "SMIC"], ["absences", "Congés et absences"], ["logiciel", "Logiciel"]] as const) {
    const p = await parametres(a, partie), v = await p.evaluate(() => ({ t: document.activeElement?.textContent ?? "", y: document.activeElement?.getBoundingClientRect().top ?? -1, bas: document.querySelector("header")?.getBoundingClientRect().bottom ?? 0 }));
    assert.ok(v.t.includes(attendu), `${partie} : ${v.t}`); assert.ok(v.y >= v.bas && v.y < 800, `${partie} visible : ${v.y}`); assert.equal(await p.locator("[data-partie] > details[open]").count(), 1);
  }
});

test("identité : enregistrée champ par champ, panne annoncée", async () => {
  const p = await parametres(a, "personne"); await p.getByLabel("Employeur", { exact: true }).fill("Mairie"); await p.keyboard.press("Tab"); await message(p).getByText("Enregistré.").waitFor(); assert.equal((await dossier(p)).employeur, "Mairie");
  await p.evaluate(() => { (window as unknown as Fenetre).essai.pannes.push("ecrireIdentite"); }); await p.getByLabel("Nom", { exact: true }).fill("Durand"); await p.keyboard.press("Tab"); await p.getByRole("alert").getByText("Non enregistré").waitFor(); assert.equal((await dossier(p)).nom, "Martin"); assert.equal(await p.getByLabel("Nom", { exact: true }).inputValue(), "Martin");
});

test("RTT : reprise de l'année d'avant, demi-journées, dates hors année refusées, année déclarée figée", async () => {
  assert.deepEqual(["10", "10,5", "12 jours", "", "10,3", "61", "dix"].map((t) => { const l = lireNombre(t, 60); return l.etat === "ok" ? l.valeur : l.etat; }), [10, 10.5, 12, "vide", "incompris", "incompris", "incompris"]);
  const p = await parametres(a, "personne"); await bouton(p, "RTT, année suivante").click(); await p.getByText("Repris de l'année précédente").waitFor(); assert.equal(await p.getByLabel("Nombre de jours dans l'année", { exact: true }).inputValue(), "10");
  await p.getByLabel("Nombre de jours dans l'année", { exact: true }).fill("onze"); await bouton(p, "RTT, année précédente").click(); await p.getByText("Nombre non compris").waitFor(); await p.getByText("en 2028", { exact: false }).first().waitFor();
  await p.getByLabel("Nombre de jours dans l'année", { exact: true }).fill("8,5"); await p.keyboard.press("Tab"); await p.getByText("8,5 jours restants").waitFor();
  await p.getByLabel("Utilisables du", { exact: true }).fill("1/6/2027"); await p.keyboard.press("Tab"); await p.getByText("Les dates des RTT doivent être dans l'année.").waitFor(); assert.equal(await p.getByLabel("Utilisables du", { exact: true }).inputValue(), "01/01/2028");
  await p.getByLabel("Utilisables du", { exact: true }).fill("1/6/2028"); await p.keyboard.press("Tab"); await p.getByLabel("Au", { exact: true }).fill("1/5/2028"); await p.keyboard.press("Tab"); await p.getByText("La date de fin est avant").waitFor();
  const d = await dossier(p), an = (n: number) => d.annees.find((x) => x.annee === n)?.rtt; assert.deepEqual(an(2028), { actif: true, jours: 8.5, du: "2028-06-01", au: "2028-12-31" }); assert.equal(an(2027)?.jours, 10);
  for (let i = 0; i < 3; i++) await bouton(p, "RTT, année précédente").click(); await p.getByText("L'année 2025 est déclarée : consultation seulement.").waitFor(); assert.equal(await foyer(p), "RTT, année suivante"); assert.equal(await p.getByLabel("Nombre de jours dans l'année", { exact: true }).count(), 0);
  await bouton(p, "RTT, année suivante").click(); await p.getByRole("group", { name: /RTT en 2026/ }).getByText("Non").click(); assert.equal((await dossier(p)).annees.find((x) => x.annee === 2026)?.rtt?.actif, false);
});

test("absence posée depuis les paramètres, puis retirée, sans changer le mois ouvert dans la saisie", async () => {
  const p = await parametres(a, "absences"), avant = await p.evaluate(() => { const s = (window as unknown as Fenetre).etat.saisie; return [s.annee, s.numero]; });
  await bouton(p, "Ajouter une absence").click(); await boite(p).getByRole("button", { name: /^Absence de l'assistante/ }).click(); await champ(p, "Jour, ou premier jour").fill("22/2"); await champ(p, "Dernier jour (si plusieurs)").fill("26/2"); await valider(p); await ferme(p);
  await p.getByText("Du lundi 22 février au vendredi 26 février").waitFor(); assert.equal((await dossier(p)).absences.at(-1)?.du, "2027-02-22"); assert.deepEqual(await p.evaluate(() => { const s = (window as unknown as Fenetre).etat.saisie; return [s.annee, s.numero]; }), avant);
  await bouton(p, /^Retirer : Congés, Du lundi 22/).click(); assert.notEqual((await dossier(p)).absences.at(-1)?.supprimeLe, null);
});

test("SMIC : ajout, doublon, année déclarée, mois clôturés, rétablir, annuler, règle", async () => {
  const p = await parametres(a, "smic"), avant = await dossier(p), abattement = (m: number) => p.evaluate((n) => (window as unknown as Fenetre).essai.abattement(2026, n), m), novembre = await abattement(11);
  await bouton(p, "Indiquer le SMIC de janvier 2027").click(); assert.equal(await champ(p, "À partir du").inputValue(), "01/01/2027"); await champ(p, "SMIC horaire brut").fill("125"); await valider(p); await boite(p).getByText("Indiquer le SMIC horaire brut").waitFor();
  await champ(p, "SMIC horaire brut").fill("12,65"); await valider(p); await ferme(p); await message(p).getByText("SMIC de 12,65 € enregistré à partir du 1er janvier 2027.").waitFor(); assert.deepEqual((await dossier(p)).smicAjoutes, [{ du: "2027-01-01", montant: 1265 }]); assert.equal(await p.getByText("n'est pas encore indiqué").count(), 0);
  await message(p).getByRole("button", { name: "Annuler" }).click(); await message(p).getByText("Annulé.").waitFor(); assert.deepEqual((await dossier(p)).smicAjoutes, []);
  await bouton(p, "Ajouter un montant").click(); await champ(p, "À partir du").fill("15/3/2025"); await champ(p, "SMIC horaire brut").fill("12"); await valider(p); await boite(p).getByText("toujours le 1er d'un mois").waitFor();
  await champ(p, "À partir du").fill("1/12/2026"); await valider(p); await boite(p).getByText("Un montant existe déjà à cette date").waitFor();
  await champ(p, "À partir du").fill("1/3/2025"); await valider(p); await p.getByRole("dialog", { name: "Changement impossible" }).waitFor(); await valider(p, "Compris"); await valider(p, "Annuler"); await ferme(p); assert.deepEqual(await dossier(p), avant);
  assert.equal(await bouton(p, "Corriger le montant du 1er janvier 2025").count(), 0);
  await bouton(p, "Corriger le montant du 1er juin 2026").click(); await champ(p, "SMIC horaire brut").fill("12,41"); await valider(p); await p.getByRole("dialog", { name: "Des mois clôturés vont changer" }).getByText("6 mois clôturés : juin à novembre 2026").waitFor(); assert.deepEqual(await dossier(p), avant); await valider(p, "Annuler"); assert.deepEqual(await dossier(p), avant);
  await valider(p); await valider(p, "Appliquer le changement"); await ferme(p); assert.deepEqual((await dossier(p)).smicAjoutes, [{ du: "2026-06-01", montant: 1241 }]); assert.ok(await abattement(11) > novembre);
  await bouton(p, "Rétablir le montant du logiciel au 1er juin 2026").click(); await valider(p, "Appliquer le changement"); await ferme(p); assert.match(await foyer(p), /^SMIC/, "le bouton a disparu : retour au titre"); assert.deepEqual((await dossier(p)).smicAjoutes, []); assert.equal(await abattement(11), novembre);
  const regle = p.getByRole("group", { name: "Règle du SMIC pour 2026" }); await regle.getByText("SMIC de janvier").click(); await valider(p, "Annuler"); await ferme(p); assert.equal(await regle.getByRole("radio", { name: "SMIC du jour" }).isChecked(), true); assert.deepEqual((await dossier(p)).annees, avant.annees);
  await regle.getByText("SMIC de janvier").click(); await valider(p, "Appliquer le changement"); await ferme(p); assert.equal((await dossier(p)).annees.find((x) => x.annee === 2026)?.regleSmic, "janvier"); assert.ok(await abattement(11) < novembre); assert.equal(await p.getByRole("group", { name: "Règle du SMIC pour 2025" }).count(), 0);
  await p.evaluate(() => { (window as unknown as Fenetre).essai.pannes.push("ecrireSmicAjoutes"); }); await bouton(p, "Ajouter un montant").click(); await champ(p, "À partir du").fill("1/1/2027"); await champ(p, "SMIC horaire brut").fill("12,65"); await valider(p); await p.getByRole("alert").getByText("Non enregistré").waitFor(); assert.deepEqual((await dossier(p)).smicAjoutes, []);
});

test("affichage, fenêtres des copies, tout effacer : mot exigé, photos comprises, panne sans dégât", async () => {
  const p = await parametres(a, "logiciel"); await p.getByRole("group", { name: "Taille du texte" }).getByText("Grande", { exact: true }).click(); await p.getByRole("group", { name: "Vue de la saisie" }).getByText("Tableau").click(); await message(p).getByText("Enregistré.").waitFor(); assert.deepEqual([(await dossier(p)).reglages.tailleTexte, (await dossier(p)).reglages.vueSaisie], ["grande", "tableau"]);
  await p.getByText("Version installée : 0.1.0").waitFor(); await bouton(p, "Reprendre l'ancien outil").click(); assert.equal(await p.evaluate(() => (window as unknown as Fenetre).etat.fenetre), "reprise"); await p.keyboard.press("Escape");
  await p.evaluate(async () => { const { etat } = window as unknown as Fenetre, png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]); await etat.ecrirePhoto(2026, 1, "recto", png); await etat.ecrirePhoto(2026, 1, "verso", png); });
  const photos = () => p.evaluate(async () => (await (window as unknown as Fenetre).essai.vrai.listerPhotos()).length);
  await bouton(p, "Tout effacer…").click(); assert.equal(await boite(p).getByRole("button", { name: "Tout effacer", exact: true }).isDisabled(), true); await bouton(p, "Faire une copie d'abord").click(); assert.equal(await p.evaluate(() => (window as unknown as Fenetre).etat.fenetre), "sauvegarde"); await p.keyboard.press("Escape");
  await bouton(p, "Tout effacer…").click(); await champ(p, "Pour confirmer, écrire EFFACER").fill("oui"); await p.keyboard.press("Enter"); assert.equal((await dossier(p)).enfants.length, 3);
  await p.evaluate(() => { (window as unknown as Fenetre).essai.pannes.push("remplacerDossier"); }); await champ(p, "Pour confirmer, écrire EFFACER").fill("effacer"); await valider(p, "Tout effacer"); await p.getByRole("alert").getByText("Non enregistré").waitFor(); assert.equal((await dossier(p)).enfants.length, 3);
  await bouton(p, "Tout effacer…").click(); await champ(p, "Pour confirmer, écrire EFFACER").fill("EFFACER"); await p.keyboard.press("Enter"); await p.getByRole("heading", { level: 1, name: /^Bienvenue dans/ }).waitFor(); const d = await dossier(p);
  assert.deepEqual([d.enfants.length, d.mois.length, d.annees.length, d.absences.length, d.prenom, d.reglages.tailleTexte, await photos()], [0, 0, 0, 0, "", "grande", 0]);
});

const PARTIES: readonly Partie[] = ["personne", "enfants", "smic", "logiciel"];
const FENETRES: readonly (readonly [Partie, string | RegExp])[] = [["enfants", "Ajouter un enfant"], ["enfants", "Changer les horaires de Léa"], ["enfants", "Prénom et dates de Léa"], ["enfants", "Abattement : modifier pour Léa"], ["enfants", "Supprimer Léa"], ["smic", "Ajouter un montant"], ["logiciel", "Tout effacer…"]];
for (const o of [{}, { sombre: true }, { force: true }, { largeur: 720 }, { largeur: 720, taille: "grande" as const }, { largeur: 720, taille: "tres-grande" as const, sombre: true }]) test(`contrastes, débordements et cibles : ${JSON.stringify(o)}`, async () => {
  const p = await parametres(a, "personne", o); for (const x of PARTIES) await p.evaluate((y) => (window as unknown as Fenetre).etat.versParametres(y), x);
  await p.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; })); await p.waitForTimeout(400); await repos(p);
  assert.deepEqual(await depasse(p), []); assert.deepEqual(await petites(p), []); assert.deepEqual((await contrastes(p)).l, []);
  for (const [, n] of FENETRES) { await bouton(p, n).click(); if (n === "Changer les horaires de Léa") await valider(p).catch(() => undefined); await repos(p); assert.deepEqual(await depasse(p), [], String(n)); assert.deepEqual(await petites(p), [], String(n)); assert.deepEqual((await contrastes(p)).l, [], String(n)); await boite(p).getByRole("button", { name: /^(Annuler|Fermer)$/ }).last().click(); await ferme(p); assert.equal(await foyer(p), typeof n === "string" ? n : ""); }
});
