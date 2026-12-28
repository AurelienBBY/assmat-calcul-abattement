/** Lot 7 : défauts trouvés au contrôle. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { atelier, repos } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { auFoyer, defauts, euros, net } from "./lot6.outils.ts";
import { bouton, casesAffichees, disque, essai, ouvrir, partie, versAnnee, type Ici } from "./lot7.outils.ts";

const a = atelier(), venir = (o?: Ici) => ouvrir(a, o);
const bandeau = async (p: Page) => net(await p.locator("#app .bandeau").innerText());
const texte = async (p: Page, nom: string) => net(await partie(p, nom).innerText());
const page = async (p: Page) => net(await p.locator("#app main").innerText());
const dialogue = async (p: Page) => net(await p.locator("dialog[open]").innerText());
const DOUTEUX = { cas: "douteux", date: "2028-01-05" } as const, SMIC27 = "etat.dossier = { ...etat.dossier, smicAjoutes: [{ du: '2027-01-01', montant: 1260 }, { du: '2028-01-01', montant: 1280 }] }";

test("mois oublié : tâche principale, ligne des mois, ce qui manque", async () => {
  const p = await venir({ cas: "oubli", date: "2027-04-05" });
  assert.equal(await bandeau(p), "Bonjour Sylvie Il reste un seul mois à terminer. Mars 2027 Présences rien n'est noté Salaire deux montants à saisir Bilan mois à clôturer Saisir mars");
  await bouton(p, "Saisir mars").click(); assert.equal(await essai(p, "etat.saisie.cle"), "2027-03"); await bouton(p, /Préremplir le mois/).waitFor();
  await versAnnee(p, 2027, "mois"); assert.match(net(await p.locator("#app tbody tr").nth(2).innerText()), /^Mars À remplir/); await versAnnee(p, 2027, "declaration"); assert.match(await texte(p, "Ce qui manque"), /Mars Rien n'est noté/);
  await p.close();
});
test("sans abattement : la fenêtre, la page et ce qui est gardé disent la même chose", async () => {
  const p = await venir({ cas: "sans", annee: 2026, partie: "declaration" }), cases = await casesAffichees(p); assert.deepEqual(cases, ["1AJ : 12 000", "1GA : laisser vide"]);
  const avant = await texte(p, "Avec ou sans l'abattement");
  await bouton(p, "J'ai fait ma déclaration").click(); let t = await dialogue(p); assert.match(t, /Case 1AJ 12 000 €/); assert.match(t, /Case 1GA laissée vide/); assert.doesNotMatch(t, /19 200|18 623/);
  await bouton(p, "Oui, elle est envoyée").click(); await p.getByText(/Année 2026 déclarée/).waitFor();
  assert.deepEqual(await disque(p, "d.annees.find((a) => a.annee === 2026).montantsDeclares"), { recu: 1200000, abattement: 0, resteImposable: 1200000 });
  assert.deepEqual(await casesAffichees(p), cases); assert.equal(await texte(p, "Avec ou sans l'abattement"), avant); assert.equal(await p.getByText("Écart avec le calcul").count(), 0);
  assert.match(net(await p.getByRole("group", { name: "Choix de l'année" }).innerText()), /Sans abattement/);
  await versAnnee(p, 2026, "mois"); assert.equal(net(await p.locator("#app tfoot").innerText()), `Montants déclarés, sans abattement ${euros(1200000)} – ${euros(1200000)}`);
  await versAnnee(p, 2026, "justificatifs"); await p.locator("summary").click(); await repos(p); assert.ok(net(await p.locator("#app details tfoot").innerText()).endsWith(euros(await essai<number>(p, "essai.annee(2026).calcul.abattement"))));
  await versAnnee(p, 2026, "declaration"); await bouton(p, "Rouvrir l'année 2026").click(); t = await dialogue(p); assert.match(t, /Case 1AJ 12 000 € Case 1GA laissée vide/); await p.close();
});
test("SMIC non confirmé : provisoire partout, et rien à préparer", async () => {
  const p = await venir(DOUTEUX); let t = await bandeau(p); assert.match(t, /Les 12 mois sont clôturés\. Année 2027 à vérifier/); assert.doesNotMatch(t, /complète|peuvent être préparés/);
  assert.match(await page(p), /Abattement provisoire/); assert.match(await page(p), /SMIC 2027 à vérifier/); await bouton(p, "Voir ce qui manque").click(); assert.match(await texte(p, "Ce qui manque"), /SMIC 2027 À vérifier/);
  const cartes = p.getByRole("group", { name: "Choix de l'année" }); t = net(await cartes.innerText()); assert.match(t, /2027 À vérifier 12 mois clôturés sur 12 Abattement provisoire : /); assert.doesNotMatch(t, /À déclarer/);
  await versAnnee(p, 2027, "mois"); t = await texte(p, "Les mois de 2027"); assert.match(t, /Abattement provisoire Reste provisoire/); assert.match(t, /Total provisoire, 12 mois clôturés/); assert.match(t, /SMIC 2027 est à vérifier/);
  await versAnnee(p, 2027, "justificatifs"); await p.locator("summary").click(); await repos(p); assert.match(net(await p.locator("#app details").innerText()), /Provisoire/);
  await essai(p, `(${SMIC27}, etat.dossier = { ...etat.dossier, enfants: etat.dossier.enfants.map((e) => ({ ...e, repasFournis: [] })) }, etat.aller('accueil'), null)`); await p.getByRole("heading", { name: "Année 2027 complète" }).waitFor(); assert.doesNotMatch(await page(p), /provisoire/);
  // Un horaire incomplet dans un mois clôturé : même réponse.
  await essai(p, "(etat.dossier = { ...etat.dossier, mois: etat.dossier.mois.map((m) => m.mois === 4 ? { ...m, jours: m.jours.map((j, i) => i ? j : { ...j, presences: j.presences.map((q) => ({ ...q, creneaux: [{ arrivee: 480, depart: null }] })) }) } : m) }, null)");
  await p.getByRole("heading", { name: "Année 2027 à vérifier" }).waitFor(); assert.match(await page(p), /Abattement provisoire/); await versAnnee(p, 2027, "mois"); assert.match(net(await p.locator("#app tbody tr").nth(3).innerText()), /provisoire/); assert.match(net(await p.locator("#app tfoot").innerText()), /^Total provisoire/);
  await p.close();
});
test("forfait repas inconnu : dit à l'accueil, dans les mois et avant de déclarer, sans bloquer", async () => {
  const p = await venir(DOUTEUX); await essai(p, `(${SMIC27}, null)`);
  await p.getByRole("heading", { name: "Année 2027 complète" }).waitFor(); assert.match(await page(p), /Abattement [\d ,]+ €/); await bouton(p, /^Forfait repas 2027 à vérifier/).click(); await p.getByRole("button", { name: "Indiquer le forfait repas 2027" }).waitFor();
  await versAnnee(p, 2027, "declaration"); let t = await texte(p, "Déclaration 2028, revenus de 2027"); assert.match(t, /Forfait repas 2027 à vérifier\. .*5,50 €/); assert.match(t, /Reçu, provisoire/); assert.match(t, /Imposable, provisoire/);
  await bouton(p, "J'ai fait ma déclaration").click(); assert.match(await dialogue(p), /Forfait repas 2027 à vérifier/); await bouton(p, "Pas encore").click();
  await versAnnee(p, 2027, "mois"); t = await texte(p, "Les mois de 2027"); assert.match(t, /Reçu provisoire/); assert.match(t, /Total provisoire/);
  await versAnnee(p, 2027, "declaration"); await p.getByText("Sur papier", { exact: true }).click(); assert.match(await texte(p, "Déclaration 2028, revenus de 2027"), /Il comprend [\d ,]+ € de repas fournis par les parents/); await p.close();
});
test("SMIC de l'année : la liste utilisée se vérifie avant de déclarer, sans alarme", async () => {
  const p = await venir({ cas: "complete" }); assert.doesNotMatch(await page(p), /SMIC 2026/); await versAnnee(p, 2026, "declaration");
  const attendu = /12,02 € à partir du 1er janvier 2026 12,31 € à partir du 1er juin 2026 12,51 € à partir du 1er décembre 2026/; assert.match(await texte(p, "Déclaration 2027, revenus de 2026"), attendu);
  await bouton(p, "J'ai fait ma déclaration").click(); assert.match(await dialogue(p), attendu); await p.keyboard.press("Escape"); await bouton(p, "Ajouter un SMIC").click(); assert.equal(await essai(p, "etat.page"), "parametres"); await p.getByRole("button", { name: "Ajouter un montant" }).waitFor();
  await versAnnee(p, 2025, "declaration"); assert.equal(await bouton(p, "Ajouter un SMIC").count(), 0); await p.close();
});
test("panne puis réussite : le clavier reste sur le bouton, l'ancienne erreur disparaît", async () => {
  let p = await venir({ cas: "complete", annee: 2026, partie: "declaration" }); await essai(p, "essai.pannes.push('ecrireAnnee')"); await bouton(p, "J'ai fait ma déclaration").click(); await bouton(p, "Oui, elle est envoyée").click(); await p.getByText(/Non enregistré/).waitFor(); await p.waitForFunction(() => document.activeElement !== document.body);
  assert.equal(await auFoyer(p), "J'ai fait ma déclaration"); await bouton(p, "J'ai fait ma déclaration").click(); await bouton(p, "Oui, elle est envoyée").click(); await p.getByText(/Année 2026 déclarée/).waitFor(); assert.equal(await p.getByText(/Non enregistré/).count(), 0); await p.close();
  p = await venir({ cas: "debut", annee: 2026, partie: "declaration" }); await essai(p, "essai.pannes.push('ecrireEnsemble')"); await bouton(p, "Clôturer ces 8 mois").click(); await bouton(p, "Clôturer à 0 €").click(); await p.getByText(/Non enregistré/).waitFor(); await p.waitForFunction(() => document.activeElement !== document.body);
  assert.equal(await auFoyer(p), "Clôturer ces 8 mois"); await bouton(p, "Clôturer ces 8 mois").click(); await bouton(p, "Clôturer à 0 €").click(); await p.getByText(/8 mois clôturés à 0 €/).waitFor(); assert.equal(await p.getByText(/Non enregistré/).count(), 0); await p.close();
});
test("textes : rien à faire seulement s'il n'y a rien ; cases d'un particulier employeur", async () => {
  let p = await venir({ cas: "enfants" }); assert.match(await page(p), /SMIC 2027 à vérifier/); assert.match(await bandeau(p), /Aucun mois à terminer\./); assert.doesNotMatch(await bandeau(p), /Rien à faire/);
  await essai(p, "(etat.dossier = { ...etat.dossier, smicAjoutes: [{ du: '2027-01-01', montant: 1260 }] }, null)"); await p.getByText("Rien à faire pour le moment.").waitFor(); await p.close();
  p = await venir({ cas: "complete", annee: 2026, partie: "declaration" }); assert.match(await page(p), /crèche, une mairie, un CCAS ou une association.*versé par des parents.*1AA/); await p.getByText("Déclarant 2").click(); assert.match(await page(p), /versé par des parents.*1BA/); await versAnnee(p, 2027, "declaration"); assert.doesNotMatch(await page(p), /1BA/); await p.close();
});
for (const o of [{}, { sombre: true }, { force: true }, { largeur: 720, hauteur: 640, taille: "tres-grande" }] as const) test(`nouveaux avis : lisibles et sans débordement, ${JSON.stringify(o)}`, async () => {
  const p = await venir({ ...DOUTEUX, ...o }), juger = async (quoi: string) => { await repos(p); assert.deepEqual((await contrastes(p, (await p.locator("dialog[open]").count()) ? "dialog[open]" : "#app main")).l, [], quoi); assert.deepEqual(await defauts(p), [], quoi); };
  await juger("accueil"); await versAnnee(p, 2027, "mois"); await juger("mois"); await essai(p, `(${SMIC27}, null)`); await versAnnee(p, 2027, "declaration"); await juger("déclaration"); await bouton(p, "J'ai fait ma déclaration").click(); await juger("confirmation"); await p.close();
});
