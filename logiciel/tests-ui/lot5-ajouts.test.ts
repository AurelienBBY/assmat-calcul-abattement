import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { atelier, repos } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { etat, foyer, message, resume, saisie } from "./lot5-outils.ts";
import { lireDateSaisie } from "../src/ui/saisie/absences/dates.ts";
import type { DateIso } from "../src/core/types.ts";
const a = atelier();
const boite = (p: Page) => p.getByRole("dialog"), DU = "Jour, ou premier jour", AU = "Dernier jour (si plusieurs)";
const champ = (p: Page, n: string) => boite(p).getByLabel(n, { exact: true });
/** Les réunions s'ajoutent depuis leur module, les absences et les relais depuis « Ajouter ». */
async function ajouter(p: Page, quoi: RegExp): Promise<void> { if (/Réunion/.test(quoi.source)) { await p.getByRole("button", { name: "Noter une réunion" }).click(); return; } await p.getByRole("button", { name: "Ajouter", exact: true }).click(); await boite(p).getByRole("button", { name: quoi }).click(); }
const enregistrer = (p: Page) => boite(p).getByRole("button", { name: /^(E|Effacer et e)nregistrer/ }).click();
const ferme = (p: Page) => p.locator("dialog[open]").waitFor({ state: "detached" });
const dossier = (p: Page) => etat(p, (e) => JSON.stringify([e.dossier.mois, e.dossier.absences]));

test("lecture d'une date : formes acceptées, doutes refusés, année la plus proche", () => {
  const lu = (t: string, r = "2026-12-01") => { const x = lireDateSaisie(t, r as DateIso); return x.etat === "ok" ? x.valeur : x.etat; };
  for (const t of ["3/2/2027", "03-02-27", "3.2.2027", "03 02 2027", "030227", "03022027", "3/2", "0302", "3 février", "mercredi 3 fév. 2027", "3fev", "2027-02-03", " 3 / 2 "]) assert.equal(lu(t), "2027-02-03", t);
  assert.equal(lu("1er mars"), "2027-03-01"); assert.equal(lu("28/12"), "2026-12-28"); assert.equal(lu("28/12", "2027-01-01"), "2026-12-28"); assert.equal(lu("15/8"), "2026-08-15"); assert.equal(lu("29/2/2028"), "2028-02-29");
  for (const t of ["31/2", "31/02/2027", "29/2/2027", "3", "32/1", "3/13", "3 jui", "3 ma", "demain", "3/2/207", "3/2/1927", "312"]) assert.equal(lu(t), "incompris", t);
  assert.equal(lu("  "), "vide");
});

test("absence : confirmation avec la liste, retour, annuler, puis enregistrer et annuler après coup", async () => {
  const p = await saisie(a), avant = await dossier(p);
  await ajouter(p, /^Absence de l'assistante/); await champ(p, DU).fill("11/12"); await champ(p, AU).fill("15/12"); await p.keyboard.press("Tab"); await boite(p).getByText("3 jours sans accueil").waitFor();
  await enregistrer(p); await p.getByRole("dialog", { name: "Effacer ces présences ?" }).waitFor(); assert.equal(await dossier(p), avant, "rien d'écrit avant la confirmation");
  assert.deepEqual(await boite(p).getByRole("listitem").allInnerTexts(), ["Vendredi 11 décembre : Léa 7h15–18h, Tom 8h30–16h30", "Lundi 14 décembre : Léa 8h–17h30, Tom 8h30–16h30, Nino 9h–17h", "Mardi 15 décembre : Léa 8h–17h30, Tom 8h30–16h30, Nino 9h–17h, réunion 19h–20h30"]);
  await boite(p).getByRole("button", { name: "Retour" }).click(); assert.equal(await champ(p, DU).inputValue(), "11/12/2026", "le brouillon reste");
  await boite(p).getByRole("button", { name: "Annuler", exact: true }).click(); await ferme(p); assert.equal(await dossier(p), avant); assert.equal(await foyer(p), "Ajouter");
  await ajouter(p, /^Absence de l'assistante/); assert.equal(await champ(p, DU).inputValue(), "", "un brouillon abandonné ne revient pas");
  await boite(p).getByText("Arrêt maladie", { exact: true }).click(); await champ(p, DU).fill("11/12"); await champ(p, AU).fill("15/12"); await p.keyboard.press("Enter"); await boite(p).getByText(/présences notées à la main/).waitFor(); await enregistrer(p); await ferme(p);
  assert.equal(await resume(p, "2026-12-14"), "sans accueil arret"); await message(p).getByText("Arrêt maladie : 3 jours enregistrés.").waitFor();
  await message(p).getByRole("button", { name: "Annuler" }).click(); assert.match(await resume(p, "2026-12-15"), /\(Nino\) 540-1020 \| réunion/); assert.equal(await etat(p, (e) => e.dossier.absences.filter((x) => !x.supprimeLe && x.motif === "arret" && x.du.startsWith("2026-12")).length), 0); await p.close();
});

test("absence : chaque refus est expliqué, au bon endroit, sans rien écrire", async () => {
  const p = await saisie(a), avant = await dossier(p); await ajouter(p, /^Absence de l'assistante/);
  const essai = async (du: string, au: string, phrase: RegExp, ou: string | null) => { await champ(p, DU).fill(du); await champ(p, AU).fill(au); await enregistrer(p); await boite(p).getByText(phrase).waitFor(); if (ou) assert.ok(await champ(p, ou).evaluate((e) => e === document.activeElement), `foyer, ${phrase}`); assert.equal(await dossier(p), avant); };
  await essai("", "", /Indiquer la date/, DU);
  await essai("31/2", "", /Date non comprise/, DU);
  await essai("10/12", "8/12", /dernier jour est avant/, AU);
  await essai("25/12", "27/12", /aucun jour de travail/, DU);
  await essai("24/12", "30/12", /déjà notée/, DU);
  await essai("27/11", "2/12", /^Novembre 2026 est clôturé/, null);
  await essai("22/12/2025", "24/12/2025", /2025, une année déclarée/, null);
  // RTT : un motif simple, toujours proposé, sans compteur.
  assert.deepEqual(await boite(p).getByRole("group", { name: "Motif" }).getByRole("radio").evaluateAll((l) => l.map((e) => (e as HTMLInputElement).value)), ["conges", "arret", "formation", "rtt", "autre"]);
  await boite(p).getByText("RTT", { exact: true }).click(); assert.equal(await boite(p).getByText(/il reste|déjà posé/).count(), 0); await champ(p, DU).fill("9/2/2027"); await champ(p, AU).fill("10/2/2027"); await enregistrer(p); await ferme(p); assert.equal(await etat(p, (e) => e.dossier.absences.at(-1)?.motif), "rtt");
  await p.close();
});

test("absence à cheval sur deux mois, puis retrait depuis la liste de l'année", async () => {
  const p = await saisie(a, { mois: [2027, 1] }); await ajouter(p, /^Absence de l'assistante/); await boite(p).getByText("Formation", { exact: true }).click(); await champ(p, DU).fill("28/1"); await champ(p, AU).fill("2/2"); await enregistrer(p); await ferme(p);
  await message(p).getByText(/4\sjours enregistrés\. Les mois à venir/).waitFor(); assert.equal(await resume(p, "2027-01-29"), "sans accueil formation"); assert.equal(await resume(p, "2027-02-01"), "rien");
  await p.getByRole("button", { name: "Mois suivant" }).click(); assert.equal(await resume(p, "2027-02-02"), "sans accueil formation", "appliquée quand février s'ouvre"); assert.match(await resume(p, "2027-02-03"), /Tom/);
  await ajouter(p, /^Absences de l'année/); await boite(p).getByText("Du jeudi 28 janvier au mardi 2 février").waitFor(); await boite(p).getByRole("button", { name: /^Retirer : Formation/ }).click();
  await boite(p).getByText("Aucune absence notée en 2027.").waitFor(); assert.match(await resume(p, "2027-02-02"), /Tom/); assert.match(await resume(p, "2027-01-28"), /Tom/); assert.notEqual(await foyer(p), "");
  await boite(p).getByRole("button", { name: "Annuler" }).click(); await boite(p).getByText("Du jeudi 28 janvier au mardi 2 février").waitFor(); assert.equal(await resume(p, "2027-01-28"), "sans accueil formation");
  await boite(p).getByRole("button", { name: "Année précédente" }).click(); await boite(p).getByText("Congés : 19 jours · Arrêt maladie : 3 jours").waitFor(); assert.equal(await boite(p).getByRole("button", { name: /^Retirer/ }).count(), 1, "seul décembre peut changer"); await p.close();
});

test("absence d'un enfant : période, enfant pas attendu, annulation", async () => {
  const p = await saisie(a), avant = await resume(p, "2026-12-08"); await ajouter(p, /^Absence d'un enfant/); assert.equal(await boite(p).getByText("Inès").count(), 0, "partie en juillet");
  await champ(p, DU).fill("9/12"); await enregistrer(p); await boite(p).getByText(/Aucun jour à noter : Léa/).waitFor();
  await champ(p, DU).fill("8/12"); await champ(p, AU).fill("10/12"); await enregistrer(p); await ferme(p); await message(p).getByText("Léa, malade : 2 jours enregistrés.").waitFor();
  assert.match(await resume(p, "2026-12-08"), /^Léa malade \| Tom 510-990/); assert.match(await resume(p, "2026-12-09"), /^Tom/); await message(p).getByRole("button", { name: "Annuler" }).click(); assert.equal(await resume(p, "2026-12-08"), avant); await p.close();
});

test("relais : refus, puis période à cheval sur décembre et janvier, jours exclus et déjà notés", async () => {
  const p = await saisie(a); await ajouter(p, /^Accueil relais/); await champ(p, DU).fill("17/12"); await enregistrer(p); await boite(p).getByText("Indiquer le prénom.").waitFor(); assert.equal(await champ(p, "Prénom").evaluate((e) => e === document.activeElement), true);
  await champ(p, "Prénom").fill("nino "); await enregistrer(p); await boite(p).getByText(/déjà en relais/).waitFor();
  await champ(p, "Départ").fill("8h"); await enregistrer(p); await boite(p).getByText(/départ doit être après/).waitFor(); await champ(p, "Départ").fill(""); await enregistrer(p); await boite(p).getByText(/Indiquer l'heure d'arrivée et/).waitFor();
  await champ(p, "Départ").fill("16h"); await champ(p, AU).fill("4/9/2027"); await enregistrer(p); await boite(p).getByText(/Période trop longue/).waitFor();
  await champ(p, AU).fill("5/1"); await enregistrer(p); await ferme(p);
  await message(p).getByText("nino ajouté sur 7 jours. 4 jours sans accueil exclus. 1 jour déjà noté, inchangé.").waitFor();
  assert.match(await resume(p, "2027-01-04"), /\(nino\) 540-960/); assert.equal(await resume(p, "2026-12-30"), "sans accueil conges"); assert.match(await resume(p, "2026-12-17"), /\(Nino\) 540-1020$/);
  await message(p).getByRole("button", { name: "Annuler" }).click(); assert.doesNotMatch(await resume(p, "2027-01-04"), /nino/); assert.doesNotMatch(await resume(p, "2026-12-21"), /nino/); await p.close();
});

test("réunion : un samedi, refus, jour non saisi", async () => {
  const p = await saisie(a), h = async (du: string, x: string, y: string) => { await champ(p, "Jour").fill(du); await champ(p, "Début").fill(x); await champ(p, "Fin").fill(y); await enregistrer(p); };
  await ajouter(p, /^Réunion/); await h("12/12", "", ""); await boite(p).getByText(/Indiquer l'heure de début/).waitFor(); await h("12/12", "10h", "9h"); await boite(p).getByText(/fin doit être après/).waitFor();
  await h("29/12", "10h", "12h"); await boite(p).getByText(/notée absente/).waitFor(); await h("18/12", "10h", "12h"); await boite(p).getByText(/pas encore saisies/).waitFor(); await h("3/11", "10h", "12h"); await boite(p).getByText(/^Novembre 2026 est clôturé/).waitFor();
  await h("12/12", "10h", "12h"); await ferme(p); assert.equal(await resume(p, "2026-12-12"), "réunion 600-720"); await p.getByRole("button", { name: /^Réunion, samedi 12 décembre : 10h–12h/ }).waitFor(); await p.getByRole("cell", { name: "+2h" }).waitFor(); await p.close();
});

test("calendrier d'une date : flèches, page suivante, Échap ne ferme que lui, choix", async () => {
  const p = await saisie(a); await ajouter(p, /^Absence de l'assistante/); await champ(p, DU).fill("31/1/2027"); await p.keyboard.press("Tab"); assert.equal(await foyer(p), `${DU} : ouvrir le calendrier`); await p.keyboard.press("Enter");
  assert.equal(await foyer(p), "dimanche 31 janvier 2027"); await p.keyboard.press("PageDown"); assert.equal(await foyer(p), "dimanche 28 février 2027"); await p.keyboard.press("ArrowRight"); assert.equal(await foyer(p), "lundi 1er mars 2027"); await p.keyboard.press("ArrowUp"); assert.equal(await foyer(p), "lundi 22 février 2027");
  await p.keyboard.press("Escape"); assert.equal(await boite(p).count(), 1); assert.equal(await champ(p, DU).inputValue(), "31/01/2027"); await p.keyboard.press("Enter"); await p.keyboard.press("ArrowLeft"); await p.keyboard.press("Enter"); assert.equal(await champ(p, DU).inputValue(), "30/01/2027"); await boite(p).getByText("Samedi 30 janvier").waitFor(); await p.close();
});

test("choix du mois : états, années, flèches, mois à finir", async () => {
  const p = await saisie(a, { mois: [2027, 1] }), titre = p.getByRole("button", { name: "Janvier 2027", exact: true }); await titre.click(); await repos(p);
  assert.match(await p.evaluate(() => document.activeElement?.textContent ?? ""), /Janvier\s*En cours/); assert.equal(await boite(p).getByRole("button", { name: /À venir/ }).count(), 11);
  await boite(p).getByRole("button", { name: "Année précédente" }).click(); assert.equal(await boite(p).getByRole("button", { name: /Clôturé/ }).count(), 11); await boite(p).getByRole("button", { name: /Décembre\s*À finir/ }).waitFor();
  await boite(p).getByRole("button", { name: /^Novembre/ }).focus(); await p.keyboard.press("ArrowUp"); await p.keyboard.press("ArrowLeft"); await p.keyboard.press("Enter"); await ferme(p); assert.deepEqual(await etat(p, (e) => [e.saisie.annee, e.saisie.numero]), [2026, 7]);
  await p.getByRole("button", { name: "Juillet 2026", exact: true }).click(); await boite(p).getByRole("button", { name: "Mois à finir : décembre 2026" }).click(); assert.deepEqual(await etat(p, (e) => [e.saisie.annee, e.saisie.numero]), [2026, 12]); assert.equal(await foyer(p), "Décembre 2026");
  await p.getByRole("button", { name: "Décembre 2026", exact: true }).click(); const s = boite(p).getByRole("button", { name: "Année suivante" }); await s.click(); await s.click(); assert.ok(await s.isDisabled()); assert.equal(await foyer(p), "Année précédente", "le clavier ne se perd pas au bout"); await p.close();
});

test("jour par jour : flèches, jours à compléter, bout du mois, samedi saisi", async () => {
  const p = await saisie(a, { vue: "jour" }), g = p.getByRole("group", { name: "Choisir un jour" }), choisi = () => g.locator("[aria-pressed=true]").getAttribute("aria-label");
  assert.equal(await choisi(), "mercredi 9 décembre, à compléter"); assert.equal(await etat(p, (e) => e.saisie.jour), "2026-12-09"); await g.locator("[aria-pressed=true]").focus();
  await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight"); assert.match(await foyer(p), /^lundi 14/); await p.keyboard.press("ArrowDown"); assert.match(await foyer(p), /^lundi 21/); await p.keyboard.press("End"); assert.equal(await foyer(p), "jeudi 31 décembre, congés"); await p.keyboard.press("ArrowRight"); assert.match(await foyer(p), /^jeudi 31/); assert.ok(await p.getByRole("button", { name: "Jour suivant" }).isDisabled());
  await p.getByRole("button", { name: /^Suivant à compléter : mercredi 9/ }).click(); assert.equal(await foyer(p), "Journée du mercredi 9 décembre"); await p.getByText(/2026-12-09 true|./).first().waitFor();
  await p.getByRole("button", { name: "vendredi 18 décembre", exact: true }).click(); assert.equal(await etat(p, (e) => e.saisie.jour), "2026-12-18");
  await ajouter(p, /^Réunion/); assert.equal(await champ(p, "Jour").inputValue(), "18/12/2026", "le jour affiché est proposé"); await champ(p, "Jour").fill("19/12"); await champ(p, "Début").fill("9"); await champ(p, "Fin").fill("10"); await enregistrer(p); await ferme(p); assert.equal(await choisi(), "samedi 19 décembre, modifié"); await p.close();
});

for (const [nom, o] of [["clair", {}], ["sombre", { sombre: true }], ["forcé", { force: true, sombre: true }], ["720 px, très grand", { largeur: 720, taille: "tres-grande" }], ["1024 px, très grand", { largeur: 1024, hauteur: 700, taille: "tres-grande" }]] as const) test(`fenêtres et calendrier : contrastes et débordements, ${nom}`, async () => {
  const p = await saisie(a, { ...o, vue: "jour" }); let n = 0;
  const voir = async (quoi: string) => { await repos(p); const r = await contrastes(p); n += r.n; assert.deepEqual(r.l, [], quoi); assert.deepEqual(await p.evaluate(() => [document.documentElement, ...document.querySelectorAll("dialog[open], dialog[open] .corps")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.tagName)), [], `${quoi}, débordement`); };
  await voir("jour"); await p.getByRole("button", { name: "Décembre 2026", exact: true }).click(); await voir("mois"); await p.keyboard.press("Escape");
  for (const q of [/^Absence de l'assistante/, /^Absence d'un enfant/, /^Accueil relais/, /^Réunion/, /^Absences de l'année/]) {
    await ajouter(p, q); if (!/année/.test(q.source)) { await boite(p).getByRole("button", { name: /ouvrir le calendrier/ }).first().click(); await voir(q.source); await p.keyboard.press("Escape"); await boite(p).locator("[data-champ=du] input, [data-champ=date] input").fill("31/2"); await p.keyboard.press("Tab"); }
    await voir(q.source); if (!/année/.test(q.source)) await boite(p).getByRole("button", { name: "Annuler", exact: true }).click(); else await p.keyboard.press("Escape"); await ferme(p);
  }
  assert.ok(n > 300, `${n}`); await p.close();
});
