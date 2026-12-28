import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { atelier, repos } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { depasse, dossier, foyer, message, petites, premiere, souffler, type Fenetre } from "./lot8-outils.ts";
import { brouillonVide, lireTexte } from "../src/ui/ouverture/brouillon.ts";
import { enfantNeuf } from "../src/ui/parametres/enfant.ts";
const a = atelier();
const titre = (p: Page, n: string) => p.getByRole("heading", { level: 1, name: n }).waitFor();
const clic = async (p: Page, nom: string | RegExp) => { await souffler(p); await p.getByRole("button", { name: nom, exact: typeof nom === "string" }).click(); };
const champ = (p: Page, n: string) => p.getByLabel(n, { exact: true });

test("première ouverture complète : deux enfants, depuis janvier, puis le bon mois", async () => {
  const p = await premiere(a);
  await clic(p, /^Commencer/); await titre(p, "Assistante maternelle"); assert.equal(await foyer(p), "Assistante maternelle");
  await champ(p, "Prénom").fill("Zoé"); await clic(p, "Continuer"); await titre(p, "Employeur"); await champ(p, "Nom de l'employeur").fill("CCAS"); await clic(p, "Continuer"); await titre(p, "Votre situation"); await clic(p, "Continuer"); await titre(p, "Enfants accueillis");
  await champ(p, "Prénom").fill("Léa"); await clic(p, "Continuer"); await p.getByText("Indiquer l'heure d'arrivée et l'heure de départ").waitFor(); await titre(p, "Enfants accueillis");
  await champ(p, "Premier jour d'accueil").fill("2/3/2026"); await p.getByRole("button", { name: "Mercredi", exact: true }).click();
  await champ(p, "Arrivée").fill("8h"); await champ(p, "Départ").fill("17h30"); await clic(p, "Ajouter cet enfant");
  assert.equal(await foyer(p), "Ajouter un autre enfant");
  await clic(p, "Ajouter un autre enfant"); await champ(p, "Prénom").fill("lea"); await champ(p, "Arrivée").fill("9h"); await champ(p, "Départ").fill("12h"); await clic(p, "Continuer");
  await p.getByText("« lea » est déjà dans la liste").waitFor(); await champ(p, "Prénom").fill("Tom"); await clic(p, "Continuer"); await titre(p, "Mois de départ");
  await p.getByRole("radio", { name: /^Janvier 2026/ }).check(); await clic(p, "Continuer"); await titre(p, "Affichage"); await p.getByText("Grande", { exact: true }).click(); await clic(p, "Continuer"); await titre(p, "Vérification");
  await p.getByText("Léa : lundi, mardi, jeudi et vendredi, 8h–17h30").waitFor(); await p.getByText("De janvier 2026 à janvier 2027 (13 mois)").waitFor();
  assert.equal(await p.evaluate(() => (window as unknown as Fenetre).etat.dossier.mois.length), 0, "rien d'écrit avant la fin");
  await clic(p, "Terminer"); await p.getByRole("button", { name: /^Janvier 2026/ }).waitFor(); await message(p).getByText("Tout est prêt.").waitFor();
  const d = await dossier(p);
  assert.deepEqual([d.prenom, d.nom, d.employeur, d.reglages.tailleTexte, d.mois.length], ["Zoé", "", "CCAS", "grande", 13]);
  assert.deepEqual(d.enfants.map((e) => [e.prenom, e.premierJour, e.horaires[0]?.semaine.map((c) => c && [c.arrivee, c.depart])]), [["Léa", "2026-03-02", [[480, 1050], [480, 1050], null, [480, 1050], [480, 1050], null, null]], ["Tom", null, [...Array(5).fill([540, 720]), null, null]]]);
  assert.ok(d.mois.every((m) => !m.cloture && m.jours.length)); assert.equal(d.mois[0]?.jours[0]?.presences.length, 1); assert.equal(d.mois[2]?.jours[0]?.presences.length, 2);
  assert.equal(await p.evaluate(() => localStorage.length), 0, "le brouillon est effacé");
});

test("interrompue au milieu d'un enfant : on reprend là, avec ce qui était tapé", async () => {
  const p = await premiere(a);
  await clic(p, /^Commencer/); await champ(p, "Prénom").fill("Zoé"); for (let i = 0; i < 3; i++) await clic(p, "Continuer"); await champ(p, "Prénom").fill("Léa"); await champ(p, "Arrivée").fill("8h15");
  await p.evaluate(() => (window as unknown as Fenetre).etat.terminer()); await p.reload(); await titre(p, "Enfants accueillis");
  await p.getByText("Reprise là où").waitFor(); assert.equal(await champ(p, "Prénom").inputValue(), "Léa"); assert.equal(await champ(p, "Arrivée").inputValue(), "8h15");
  for (let i = 0; i < 3; i++) await clic(p, "Retour"); assert.equal(await champ(p, "Prénom").inputValue(), "Zoé");
  for (let i = 0; i < 3; i++) await clic(p, "Continuer"); await clic(p, "Passer cette étape"); await clic(p, "Passer cette étape"); await clic(p, "Passer cette étape"); await titre(p, "Vérification"); await p.getByText("Un enfant commencé n'est pas ajouté (Léa)").waitFor();
  await clic(p, "Modifier : Enfants"); await champ(p, "Départ").fill("17h"); await clic(p, "Revenir à la vérification"); await titre(p, "Vérification"); await p.getByText("Léa : du lundi au vendredi, 8h15–17h").waitFor();
  // Panne : rien n'est perdu, on revient à la vérification.
  await p.evaluate(() => { (window as unknown as Fenetre).essai.pannes.push("remplacerDossier"); }); await clic(p, "Terminer"); await p.getByRole("alert").getByText("Non enregistré").waitFor(); await titre(p, "Vérification");
  assert.equal((await dossier(p)).enfants.length, 0); await p.getByText("Léa : du lundi au vendredi, 8h15–17h").waitFor();
  await clic(p, "Terminer"); await p.getByRole("button", { name: /^Janvier 2027/ }).waitFor(); assert.equal((await dossier(p)).enfants.length, 1);
});

test("trois entrées : ancien outil, copie ; prénom seul : l'accueil rappelle ce qui manque", async () => {
  const p = await premiere(a), f = () => p.evaluate(() => (window as unknown as Fenetre).etat.fenetre);
  await clic(p, /^Reprendre/); assert.equal(await f(), "module:ancien-outil"); await p.keyboard.press("Escape"); await clic(p, /^Ouvrir une copie/); assert.equal(await f(), "sauvegarde"); await p.keyboard.press("Escape");
  await clic(p, /^Commencer/); await champ(p, "Prénom").fill("Zoé"); await p.keyboard.press("Enter"); for (let i = 0; i < 5; i++) await clic(p, "Passer cette étape");
  await clic(p, "Terminer"); await titre(p, "Bienvenue"); await p.getByRole("button", { name: "Ajouter les enfants" }).waitFor(); assert.deepEqual([(await dossier(p)).prenom, (await dossier(p)).mois.length], ["Zoé", 0]);
});

test("brouillon abîmé : ignoré, le logiciel s'ouvre", async () => {
  const bon = { ...brouillonVide(), etape: "enfants", enCours: { enfant: enfantNeuf(), rang: 7 } }; assert.equal(lireTexte(JSON.stringify(bon))?.enCours?.rang, null);
  for (const t of ["", "{", "null", "[]", "{}", JSON.stringify({ ...bon, etape: "autre" }), JSON.stringify({ ...bon, enfants: [{ prenom: "x" }] }), JSON.stringify({ ...bon, depart: "2026-13" })]) assert.equal(lireTexte(t), null, t);
  const p = await premiere(a); await p.evaluate(() => { localStorage.setItem("abassmat:premiere-ouverture", '{"etape":"enfants","enfants":[3]}'); }); await p.reload(); await p.getByRole("button", { name: /^Commencer/ }).waitFor();
});

test("clavier seul, double clic, contrastes, tailles et 720 px", async () => {
  const p = await premiere(a); await p.getByRole("button", { name: /^Commencer/ }).focus(); await p.keyboard.press("Enter"); await titre(p, "Assistante maternelle");
  await p.keyboard.press("Tab"); await p.keyboard.type("Zoé"); await p.keyboard.press("Enter"); await titre(p, "Employeur"); assert.equal(await foyer(p), "Employeur"); await clic(p, "Continuer"); await clic(p, "Continuer"); await titre(p, "Enfants accueillis"); assert.equal(await foyer(p), "Enfants accueillis");
  await p.keyboard.press("Tab"); await p.keyboard.type("Léa"); await p.keyboard.press("Enter"); await p.getByText("Indiquer l'heure d'arrivée").waitFor(); assert.equal(await p.evaluate(() => (document.activeElement as HTMLInputElement).labels?.[0]?.textContent), "Arrivée");
  await p.keyboard.type("8"); await p.keyboard.press("Tab"); await p.keyboard.type("17"); await p.keyboard.press("Enter"); assert.equal(await foyer(p), "Ajouter un autre enfant");
  await p.getByRole("button", { name: "Continuer" }).dblclick(); await titre(p, "Mois de départ"); await souffler(p); await titre(p, "Mois de départ");
  for (const o of [{ sombre: true }, { force: true }, { largeur: 720, taille: "tres-grande" as const }, { largeur: 720, taille: "grande" as const }, { largeur: 720 }, {}]) {
    const q = await premiere(a, o); await clic(q, /^Commencer/); 
    for (const n of ["Assistante maternelle", "Employeur", "Votre situation", "Enfants accueillis", "Mois de départ", "Affichage", "Vérification"]) {
      await titre(q, n); if (n === "Assistante maternelle") await champ(q, "Prénom").fill("Zoé"); if (n === "Enfants accueillis") { await champ(q, "Prénom").fill("Maximilienne-Alexandrine"); await champ(q, "Arrivée").fill("8h15"); await champ(q, "Départ").fill("17h45"); await q.getByText("Horaires différents selon les jours").click(); }
      if (n === "Employeur") await q.getByRole("radio", { name: /^CCAS de Grenoble/ }).check();
      if (n === "Mois de départ") await q.getByRole("radio", { name: /^Un autre mois/ }).check();
      await repos(q); assert.deepEqual(await depasse(q), [], `${n} ${JSON.stringify(o)}`); assert.deepEqual(await petites(q), []); assert.deepEqual((await contrastes(q)).l, [], `${n} ${JSON.stringify(o)}`);
      if (n !== "Vérification") await clic(q, "Continuer");
    }
  }
});
