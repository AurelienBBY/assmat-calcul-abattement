/** Employeur d'une année passée, mois clôturés à compléter, jour férié travaillé, semaine de fin de mois. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "playwright";
import type { Dossier } from "../src/core/modele.ts";
import { atelier, repos } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { bouton, casesAffichees, disque, essai, ouvrir, versAnnee, type Ici } from "./lot7.outils.ts";
import { boite, depasse, dossier, ferme, foyer, message, petites, souffler } from "./lot8-outils.ts";

const a = atelier(), photos = process.env["PHOTOS"], venir = (o: Ici = {}): Promise<Page> => ouvrir(a, { reduit: true, cas: "complete", ...o });
const photo = async (p: Page, n: string): Promise<void> => { if (photos) await p.screenshot({ path: `${photos}/${n}.png`, fullPage: true }); };
const annee = (p: Page, n: number) => disque<Dossier["annees"][number]>(p, `d.annees.find((x) => x.annee === ${n})`);
const QUESTION = /^En 20\d\d, qui payait le salaire/;
/** Par la fenêtre des Paramètres, comme la personne. */
async function changer(p: Page, choix: string, reponses: readonly string[] = []): Promise<string> {
  await essai(p, "(etat.versParametres('personne'), null)"); await p.getByRole("button", { name: /^(Changer d'employeur|Choisir l'employeur)$/ }).click();
  await boite(p).getByRole("radio", { name: choix }).check(); for (const r of reponses) await boite(p).getByText(r, { exact: true }).click();
  await souffler(p); await boite(p).getByRole("button", { name: "Continuer" }).click(); await boite(p).getByText("Ce qui va changer").waitFor(); const t = (await boite(p).innerText()).replace(/\s+/g, " ");
  const revoir = boite(p).getByLabel("Les revoir juste après"); if (await revoir.count()) await revoir.uncheck();
  await photo(p, `effet-${choix.slice(0, 4)}`); await souffler(p); await boite(p).getByRole("button", { name: "Enregistrer" }).click(); await ferme(p); await message(p).getByText("Employeur enregistré.").waitFor(); return t;
}

test("employeur changé : l'année d'avant demande le sien, une fois, puis montre la bonne case ; « Annuler » défait tout", async () => {
  const p = await venir({ annee: 2026, partie: "declaration" }); assert.equal(await p.getByRole("heading", { name: QUESTION }).count(), 0); assert.match((await casesAffichees(p))[0] ?? "", /^1AJ/);
  assert.match(await changer(p, "Un ou plusieurs parents", ["À part du net imposable"]), /Années 2026 et 2027, pas encore déclarées : l'employeur de l'année sera demandé avant de déclarer/);
  await message(p).getByRole("button", { name: "Annuler" }).click(); await message(p).getByText("Annulé.").waitFor(); assert.equal((await annee(p, 2026)).employeurDeclare, null);
  await changer(p, "Un ou plusieurs parents", ["À part du net imposable"]); await versAnnee(p, 2026, "declaration"); await p.getByRole("heading", { name: "En 2026, qui payait le salaire ?" }).waitFor(); await repos(p); await photo(p, "question");
  assert.deepEqual(await casesAffichees(p), []); assert.equal(await bouton(p, "J'ai fait ma déclaration").count(), 0); assert.deepEqual((await contrastes(p)).l, []); assert.deepEqual((await depasse(p)).filter((x) => x.startsWith("page")), []); assert.deepEqual(await petites(p), []);
  await essai(p, "essai.pannes.push('ecrireAnnee')"); await bouton(p, /^Une crèche, une mairie/).click(); await p.getByText(/^Non enregistré/).waitFor(); assert.equal(await p.getByRole("heading", { name: QUESTION }).count(), 1); assert.match(await foyer(p), /^Une crèche/);
  await souffler(p); await bouton(p, /^Une crèche, une mairie/).click(); await p.getByText("Salaire de 2026 payé par un organisme").waitFor(); assert.match((await casesAffichees(p))[0] ?? "", /^1AJ/); await photo(p, "repondu");
  await souffler(p); await bouton(p, "Changer l'employeur de 2026").click(); await souffler(p); await bouton(p, "Des parents").click(); await p.getByText("Salaire de 2026 payé par des parents").waitFor(); assert.match((await casesAffichees(p))[0] ?? "", /^1AA/);
  await souffler(p); await bouton(p, "Changer l'employeur de 2026").click(); await p.getByRole("heading", { name: QUESTION }).waitFor(); await souffler(p); await bouton(p, /^Une crèche/).click(); await bouton(p, "J'ai fait ma déclaration").click(); await souffler(p); await bouton(p, "Oui, elle est envoyée").click(); await message(p).getByText(/Année 2026 déclarée/).waitFor();
  assert.deepEqual([(await annee(p, 2026)).employeurDeclare, (await disque<Dossier>(p, "d")).ficheEmployeur.type], ["collectivite", "parents"]);
});

test("année déclarée puis rouverte : son employeur et son déclarant restent ; le changer ne touche que cette année", async () => {
  const p = await venir({ cas: "exemple" }); await changer(p, "Un ou plusieurs parents", ["À part du net imposable"]); await essai(p, "etat.enregistrer({ ...etat.dossier, reglages: { ...etat.dossier.reglages, declarant: 2 } }, (s) => s.ecrireReglages({ ...etat.dossier.reglages, declarant: 2 })).then(() => null)");
  await versAnnee(p, 2025, "declaration"); assert.deepEqual((await casesAffichees(p)).map((x) => x.slice(0, 3)), ["1AJ", "1GA"]); await bouton(p, "Rouvrir l'année 2025").click(); await souffler(p); await p.locator("dialog[open]").getByRole("button", { name: "Rouvrir l'année" }).click(); await message(p).getByText(/Année 2025 rouverte/).waitFor();
  await p.getByRole("heading", { name: "En 2025, qui payait le salaire ?" }).waitFor(); await souffler(p); await bouton(p, /^Une crèche/).click(); await p.getByText("Salaire de 2025 payé par un organisme").waitFor(); assert.deepEqual((await casesAffichees(p)).map((x) => x.slice(0, 3)), ["1AJ", "1GA"]);
  await p.getByText("Déclarant 2", { exact: true }).click(); await p.waitForFunction(() => /1HA/.test(document.querySelector("#app ol")?.textContent ?? "")); await p.getByText("Déclarant 1", { exact: true }).click(); await p.waitForFunction(() => /1GA/.test(document.querySelector("#app ol")?.textContent ?? "")); assert.equal((await dossierDe(p)).reglages.declarant, 2, "le réglage des autres années ne bouge pas");
  await bouton(p, "J'ai fait ma déclaration").click(); await souffler(p); await bouton(p, "Oui, elle est envoyée").click(); await message(p).getByText(/Année 2025 déclarée/).waitFor(); const x = await annee(p, 2025); assert.deepEqual([x.employeurDeclare, x.declarantDeclare], ["collectivite", 1]);
});
const dossierDe = (p: Page) => disque<Dossier>(p, "d");

test("de « comprises » à « à part » : les mois clôturés à reprendre sont nommés", async () => {
  const p = await venir(); await essai(p, "etat.remplacer({ ...etat.dossier, ficheEmployeur: { fiche: null, type: 'collectivite', indemnites: 'comprises' }, mois: etat.dossier.mois.map((m) => m.annee === 2026 && m.mois < 4 ? { ...m, indemnites: null } : m) }).then(() => null)");
  assert.match(await changer(p, "Autre", ["Un organisme", "À part du net imposable"]), /3 mois clôturés sans montant d'indemnités : janvier à mars 2026\. Avant de déclarer, il faudra les rouvrir/); await versAnnee(p, 2026, "declaration"); assert.match((await p.locator("#app main").innerText()).replace(/\s+/g, " "), /Janvier à mars.*n'est pas saisi/);
});

test("congé posé sur un férié travaillé : dit dans la fenêtre, et la présence reste", async () => {
  const p = await a.ouvrir({ reduit: true, chemin: "/tests-ui/lot8.html" });
  await p.evaluate(async () => {
    const e = (window as unknown as { etat: { dossier: Dossier; remplacer(d: Dossier): Promise<boolean>; versMois(a: number, m: number): void } }).etat, d = e.dossier, tom = d.enfants.find((x) => x.prenom === "Tom");
    await e.remplacer({ ...d, mois: d.mois.map((m) => (m.annee === 2027 && m.mois === 1 ? { ...m, jours: [{ date: "2027-01-01" as never, sansAccueil: null, confirme: false, reunions: [], presences: [{ qui: { type: "enfant" as const, enfant: tom?.id as never }, absent: false as const, creneaux: [{ arrivee: 540 as never, depart: 900 as never }] }] }, ...m.jours.filter((j) => j.date !== "2027-01-01")] } : m)) }); e.versMois(2027, 1);
  });
  await p.getByRole("button", { name: "Ajouter", exact: true }).first().click(); await souffler(p); await boite(p).getByRole("button", { name: /^Absence de l'assistante/ }).click(); await souffler(p);
  await boite(p).getByLabel("Jour, ou premier jour", { exact: true }).fill("01/01/2027"); await boite(p).getByLabel("Dernier jour (si plusieurs)", { exact: true }).fill("08/01/2027"); await boite(p).getByLabel("Dernier jour (si plusieurs)", { exact: true }).press("Tab"); await boite(p).getByText("Jour férié travaillé : vendredi 1er janvier.").waitFor(); await photo(p, "ferie"); assert.deepEqual(await depasse(p), []);
  await boite(p).getByRole("button", { name: "Enregistrer" }).click(); await ferme(p); const j = (await dossier(p)).mois.find((m) => m.annee === 2027 && m.mois === 1)?.jours; assert.equal(j?.find((x) => x.date === "2027-01-01")?.presences.length, 1); assert.equal(j?.find((x) => x.date === "2027-01-04")?.sansAccueil, "conges");
});

test("45 h : la fenêtre dit où compte la dernière semaine du mois", async () => {
  const p = await venir({ cas: "exemple" }); await essai(p, "etat.remplacer({ ...etat.dossier, mois: etat.dossier.mois.filter((m) => m.annee < 2027), modules: [{ id: 'heures-sup', actif: true, reglages: { regle: 'semaine-45', mienne: null } }] }).then(() => { etat.versMois(2026, 12, 'presences'); return null; })");
  await bouton(p, "Détail des heures supplémentaires").first().click(); await boite(p).getByText(/lundi 28 décembre au dimanche 3 janvier finit le mois suivant, où rien n'est encore saisi : elle est comptée ici/).waitFor(); await photo(p, "semaine-ici"); await p.keyboard.press("Escape"); await ferme(p);
  await essai(p, "(etat.versMois(2026, 9, 'presences'), null)"); await bouton(p, "Détail des heures supplémentaires").first().click(); await boite(p).getByText(/finit le mois suivant : elle y est comptée en entier/).waitFor();
});
