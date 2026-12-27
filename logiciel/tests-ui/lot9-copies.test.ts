/** Lot 9 : fenêtre « Sauvegarde ». */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { atelier, repos } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { defauts } from "./lot6.outils.ts";
import { auFoyer, bientot, bouton, capture, essai, fenetre, montrer, net, ouvrir } from "./lot9.outils.ts";

const a = atelier();
const dit = (p: Page, t: string | RegExp) => fenetre(p).getByText(t).first().waitFor();
const prenom = (p: Page) => essai<string>(p, "(await essai.vrai.lireDossier()).prenom");
const changerPrenom = (p: Page, n: string) => essai(p, `await etat.enregistrer({ ...etat.dossier, prenom: "${n}" }, (s) => s.ecrireIdentite({ prenom: "${n}", nom: "Martin", employeur: "" }))`);

test("faire une copie, changer, ouvrir la copie, revenir en arrière", async () => {
  const p = await ouvrir(a); await p.getByRole("button", { name: /Sauvegarde/ }).click(); await dit(p, "Tout est enregistré sur cet ordinateur."); await dit(p, "Aucune copie pour l'instant."); await capture(p, "sauvegarde");
  assert.doesNotMatch(await fenetre(p).innerText(), /cloud|nuage|serveur/i);
  await bouton(p, "Faire une copie").click(); await dit(p, "Copie faite et vérifiée."); await dit(p, /Dernière copie : .* à \d+h/); await dit(p, "Copie.abbmat"); await capture(p, "sauvegarde-faite");
  await p.keyboard.press("Escape"); await changerPrenom(p, "Autre");
  await montrer(p, "sauvegarde"); assert.equal(await fenetre(p).getByText("Copie faite et vérifiée.").count(), 0); await bouton(p, "Ouvrir une copie").click(); await fenetre(p).getByRole("heading", { name: "Ouvrir cette copie ?" }).waitFor();
  const copie = net(await fenetre(p).getByRole("region", { name: "Dans la copie" }).innerText()), ici = net(await fenetre(p).getByRole("region", { name: /Remplacé/ }).innerText());
  assert.equal(copie, "Dans la copie Sylvie Martin 2025 à 2027 3 enfants 23 mois clôturés 0 photo"); assert.equal(ici, "Remplacé ici Autre Martin 2025 à 2027 3 enfants 23 mois clôturés 0 photo"); await capture(p, "sauvegarde-ouvrir");
  // Annuler, Retour et Échap : rien ne bouge.
  await bouton(p, "Annuler").click(); await dit(p, "Tout est enregistré"); await bouton(p, "Ouvrir une copie").click(); await bouton(p, "Retour").click(); await bouton(p, "Ouvrir une copie").click(); await bouton(p, "Remplacer par cette copie").waitFor(); await p.keyboard.press("Escape"); assert.equal(await prenom(p), "Autre");
  await montrer(p, "sauvegarde"); await dit(p, "Tout est enregistré"); await bouton(p, "Ouvrir une copie").click(); await bouton(p, "Remplacer par cette copie").click(); await dit(p, "La copie est ouverte."); assert.equal(await prenom(p), "Sylvie"); assert.equal(await essai(p, "etat.dossier.prenom"), "Sylvie"); await capture(p, "sauvegarde-ouverte");
  await bouton(p, "Revenir aux données d'avant").click(); await dit(p, "Les données d'avant sont remises."); assert.equal(await essai(p, "etat.dossier.prenom"), "Autre"); await bouton(p, "Remettre la copie").click(); await dit(p, "La copie est ouverte."); assert.equal(await prenom(p), "Sylvie");
  await bouton(p, "Terminer").click(); await fenetre(p).waitFor({ state: "detached" }); await p.getByText("Sylvie").first().waitFor();
  await p.close();
});
test("choix annulé, mauvais fichiers, panne : une phrase, et rien ne change", async () => {
  const p = await ouvrir(a); await montrer(p, "sauvegarde"); await essai(p, "await g.choisir(null)"); await bouton(p, "Faire une copie").click(); await bientot(() => bouton(p, "Faire une copie").isEnabled(), "bouton rendu"); await dit(p, "Aucune copie"); await bouton(p, "Ouvrir une copie").click(); await bientot(() => bouton(p, "Ouvrir une copie").isEnabled(), "bouton rendu");
  for (const [genre, phrase] of [["abime", /abîmée ou incomplète/], ["autre", /n'est pas une copie d'AB'assmat/], ["recente", /version plus récente/]] as const) { await essai(p, `(await g.deposer("x.abbmat", "${genre}"), await g.choisir("x.abbmat"))`); await bouton(p, "Ouvrir une copie").click(); await fenetre(p).getByRole("alert").getByText(phrase).waitFor(); }
  await capture(p, "sauvegarde-refus");
  await essai(p, "(await g.choisir('bon.abbmat'), essai.pannes.push('faire'))"); await bouton(p, "Faire une copie").click(); await dit(p, /pas assez de place/); assert.equal(await fenetre(p).getByText("Copie faite").count(), 0); await bouton(p, "Faire une copie").click(); await dit(p, "Copie faite et vérifiée.");
  await changerPrenom(p, "Autre"); await essai(p, "essai.pannes.push('restaurer')"); await bouton(p, "Ouvrir une copie").click(); await bouton(p, "Remplacer par cette copie").click(); await dit(p, /pas assez de place/); assert.deepEqual([await prenom(p), await essai(p, "etat.dossier.prenom")], ["Autre", "Autre"]); await bouton(p, "Remplacer par cette copie").waitFor();
  await p.close();
});
test("données d'avant : retrouvées bien après, avec leur date et leur contenu ; effacées seulement à la demande", async () => {
  const p = await ouvrir(a); await montrer(p, "sauvegarde"); assert.equal(await bouton(p, "Revenir à des données d'avant").count(), 0); for (const n of ["A", "B", "C"]) { await changerPrenom(p, n); await essai(p, `(await g.choisir("${n}.abbmat"), await etat.copies.faire())`); } await changerPrenom(p, "Origine");
  for (const n of ["A", "B", "C"]) { await essai(p, `await g.choisir("${n}.abbmat")`); await bouton(p, "Ouvrir une copie").click(); await bouton(p, "Remplacer par cette copie").click(); await dit(p, "La copie est ouverte."); await bouton(p, "Terminer").click(); await fenetre(p).waitFor({ state: "detached" }); await montrer(p, "sauvegarde"); }
  await bouton(p, "Revenir à des données d'avant").click(); await fenetre(p).getByRole("heading", { name: "Données d'avant" }).waitFor(); const l = fenetre(p).getByRole("list", { name: "Données gardées" }).getByRole("listitem"); assert.equal(await l.count(), 3); const origine = l.filter({ hasText: "Origine Martin" }); assert.match(net(await origine.innerText()), /Gardées le \d+.* à \d+h.*2025 à 2027, 3 enfants, 23 mois clôturés, 0 photo\. Moins de 1 Mo/); await capture(p, "donnees-avant");
  await origine.getByRole("button", { name: /^Remettre/ }).click(); await dit(p, "Les données d'avant sont remises."); assert.equal(await prenom(p), "Origine"); await bouton(p, "Terminer").click(); await fenetre(p).waitFor({ state: "detached" });
  await montrer(p, "sauvegarde"); await bouton(p, "Revenir à des données d'avant").click(); const n = await l.count(); await l.first().getByRole("button", { name: /^Effacer/ }).click(); assert.equal(await l.count(), n); await l.first().getByRole("button", { name: /^Effacer pour toujours/ }).click(); await bientot(async () => (await l.count()) === n - 1, "effacée");
  await bientot(async () => (await auFoyer(p)).startsWith(`Place prise en tout`), "foyer sur la place totale"); await p.keyboard.press("Tab"); assert.match(await auFoyer(p), /^Remettre/); await bouton(p, "Retour").click(); await dit(p, "Tout est enregistré");
  // Disque plein : le moyen de faire de la place est proposé, seulement s'il y a quelque chose à effacer.
  await essai(p, "(essai.pannes.push('faire'), null)"); await bouton(p, "Faire une copie").click(); await fenetre(p).getByText(/Si c'est le disque de cet ordinateur qui est plein/).waitFor(); await capture(p, "disque-plein"); await bouton(p, "Voir les données d'avant").click(); await fenetre(p).getByRole("heading", { name: "Données d'avant" }).waitFor();
  while (await l.count()) { const n = await l.count(); await l.first().getByRole("button", { name: /^Effacer/ }).click(); await l.first().getByRole("button", { name: /^Effacer pour toujours/ }).click(); await bientot(async () => (await l.count()) === n - 1, "effacée"); }
  await bientot(async () => (await auFoyer(p)) === "Aucune donnée gardée.", "foyer sur la liste vide"); await bouton(p, "Retour").click(); await essai(p, "(essai.pannes.push('faire'), null)"); await bouton(p, "Faire une copie").click(); await fenetre(p).getByText(/pas assez de place/).waitFor(); assert.equal(await fenetre(p).getByText(/disque de cet ordinateur/).count(), 0); await p.close();
});
test("deux fichiers ouverts coup sur coup : le dernier est montré, et c'est dit", async () => {
  const p = await ouvrir(a, { doubleClic: "Copie.abbmat" }); await fenetre(p).getByRole("heading", { name: "Ouvrir cette copie ?" }).waitFor(); await essai(p, "(await g.choisir('B.abbmat'), await etat.copies.faire(), essai.retard = 300, null)"); await p.keyboard.press("Escape"); await fenetre(p).waitFor({ state: "detached" }); await p.waitForTimeout(200);
  await essai(p, "(g.doubleCliquer('Copie.abbmat'), g.doubleCliquer('B.abbmat'), null)"); await dit(p, "B.abbmat"); await dit(p, "Plusieurs fichiers ont été ouverts : seul le dernier est montré."); await bouton(p, "Annuler").click(); assert.equal(await fenetre(p).getByText(/Plusieurs fichiers/).count(), 0); await p.close();
});
test("double-clic : au démarrage et pendant que le logiciel est ouvert, toujours avec confirmation", async () => {
  const p = await ouvrir(a, { doubleClic: "Copie.abbmat" }); await fenetre(p).getByRole("heading", { name: "Ouvrir cette copie ?" }).waitFor(); assert.equal(await prenom(p), "Sylvie"); await p.keyboard.press("Escape"); await fenetre(p).waitFor({ state: "detached" });
  await changerPrenom(p, "Autre"); await montrer(p, "reprise"); await essai(p, "await g.doubleCliquer('Copie.abbmat')"); await fenetre(p).getByRole("heading", { name: "Ouvrir cette copie ?" }).waitFor(); assert.equal(await p.locator("dialog[open]").count(), 1); assert.equal(await prenom(p), "Autre");
  // Un second fichier prend la place du premier, même mauvais.
  await essai(p, "(await g.deposer('m.abbmat', 'abime'), await g.doubleCliquer('m.abbmat'))"); await fenetre(p).getByRole("alert").getByText(/abîmée/).waitFor(); assert.equal(await bouton(p, "Remplacer par cette copie").count(), 0);
  await essai(p, "await g.doubleCliquer('Copie.abbmat')"); await bouton(p, "Remplacer par cette copie").click(); await dit(p, "La copie est ouverte."); assert.equal(await prenom(p), "Sylvie"); await p.close();
  const q = await ouvrir(a, { doubleClic: "absent.abbmat" }); await fenetre(q).getByRole("alert").getByText(/n'a pas pu être lu/).waitFor(); await q.close();
  const r = await ouvrir(a); await r.waitForTimeout(700); assert.equal(await r.locator("dialog[open]").count(), 0, "sans fichier, aucune fenêtre"); await r.close();
});
test("écran d'arrêt : la copie s'ouvre, les données reviennent", async () => {
  const p = await ouvrir(a, { lecture: "fichier-abime", doubleClic: "Copie.abbmat" }); await fenetre(p).getByText(/Les données illisibles. Elles seront gardées de côté/).waitFor(); await bouton(p, "Annuler").click(); await dit(p, "Choisir la dernière copie faite."); assert.equal(await bouton(p, "Faire une copie").count(), 0); assert.equal(await fenetre(p).getByText("Tout est enregistré").count(), 0); await capture(p, "arret");
  await bouton(p, "Ouvrir une copie").click(); await bouton(p, "Ouvrir cette copie").click(); await dit(p, "La copie est ouverte."); await bouton(p, "Terminer").click(); await p.getByRole("navigation", { name: "Menu principal" }).waitFor(); assert.equal(await essai(p, "etat.phase"), "pret"); await p.close();
});
test("bouton de l'écran d'arrêt : seulement quand une copie peut aider", async () => {
  for (const [code, n] of [["fichier-abime", 1], ["donnees-disparues", 1], ["deja-ouvert", 0], ["version-recente", 0], ["lecture-seule", 0]] as const) {
    const p = await ouvrir(a, { lecture: code }), b = p.getByRole("button", { name: "Ouvrir une copie" }); await bientot(async () => (await essai(p, "etat.phase")) === "bloque", code); assert.equal(await b.count(), n, code);
    if (n) { await b.click(); await dit(p, "Choisir la dernière copie faite."); } await p.close();
  }
});
test("fenêtre fermée pendant une copie lente : le résultat est dit ; pendant un remplacement, elle reste", async () => {
  const p = await ouvrir(a); await montrer(p, "sauvegarde"); await essai(p, "(essai.retard = 600, null)"); await bouton(p, "Faire une copie").click(); await dit(p, "Copie en cours…"); assert.ok(await bouton(p, "Ouvrir une copie").isDisabled()); await p.keyboard.press("Escape"); await fenetre(p).waitFor({ state: "detached" }); await p.getByText("Copie faite et vérifiée : Copie.abbmat").waitFor();
  await montrer(p, "sauvegarde"); await bouton(p, "Ouvrir une copie").click(); await dit(p, "Contrôle du fichier…"); await bouton(p, "Remplacer par cette copie").click(); await dit(p, "Remplacement des données…"); await p.keyboard.press("Escape"); assert.equal(await p.locator("dialog[open]").count(), 1); await dit(p, "La copie est ouverte."); await p.close();
});
test("une photo ou une saisie encore en cours est dans la copie", async () => {
  const p = await ouvrir(a); await montrer(p, "sauvegarde");
  await essai(p, `(etat.gestePhoto(2026, 12, "recto", async () => { await new Promise((r) => setTimeout(r, 300)); await etat.ecrirePhoto(2026, 12, "recto", new Uint8Array([255, 216, 255, 1])); }), null)`); await bouton(p, "Faire une copie").click(); await dit(p, "Copie faite et vérifiée."); assert.equal(await essai(p, "(await essai.copies.choisir()).resume.photos"), 1); await p.close();
});
test("clavier seul ; sans copies possibles, aucun bouton", async () => {
  const p = await ouvrir(a); await p.getByRole("button", { name: /Sauvegarde/ }).focus(); await p.keyboard.press("Enter"); await fenetre(p).waitFor();
  const aller = async (nom: string) => { for (let i = 0; i < 12; i++) { if (await auFoyer(p) === nom) return; await p.keyboard.press("Tab"); } assert.fail(`${nom} : pas atteint`); };
  await aller("Faire une copie"); await p.keyboard.press("Enter"); await dit(p, "Copie faite et vérifiée."); assert.ok(await fenetre(p).evaluate((d) => d.contains(document.activeElement)), "foyer gardé");
  await aller("Ouvrir une copie"); await p.keyboard.press("Enter"); await fenetre(p).getByRole("heading", { name: "Ouvrir cette copie ?" }).waitFor(); await aller("Remplacer par cette copie"); await p.keyboard.press("Enter"); await dit(p, "La copie est ouverte."); await aller("Terminer"); await p.keyboard.press("Enter"); await fenetre(p).waitFor({ state: "detached" }); assert.equal(await auFoyer(p), await p.locator("h1").innerText(), "la page a été refaite : foyer sur son titre"); await p.close();
  const q = await ouvrir(a, { sansCopies: true }); await montrer(q, "sauvegarde"); await dit(q, "Tout est enregistré"); assert.equal(await fenetre(q).getByRole("button").count(), 1); await q.close();
});
for (const [nom, o] of [["clair", {}], ["sombre", { sombre: true }], ["forcé", { force: true }]] as const) test(`contraste, débordements : ${nom}`, async () => {
  const p = await ouvrir(a, { ...o, largeur: 720, hauteur: 560, taille: "tres-grande" }), juger = async (quoi: string) => { await repos(p); assert.deepEqual((await contrastes(p, "dialog[open]")).l, [], quoi); assert.deepEqual(await defauts(p), [], quoi); await capture(p, `copie-${nom}-${quoi}`); };
  await montrer(p, "sauvegarde"); await juger("vide"); await essai(p, `await g.choisir("AB'assmat ${"Trèslongprénom".repeat(4)} 2027-01-05.abbmat")`); await bouton(p, "Faire une copie").click(); await dit(p, "Copie faite et vérifiée."); await juger("faite");
  await changerPrenom(p, "Unprénomvraimenttrèslongsansespace".repeat(3)); await bouton(p, "Ouvrir une copie").click(); await bouton(p, "Remplacer par cette copie").waitFor(); await juger("ouvrir"); await essai(p, "essai.pannes.push('restaurer')"); await bouton(p, "Remplacer par cette copie").click(); await dit(p, /pas assez de place/); await juger("erreur"); await bouton(p, "Remplacer par cette copie").click(); await bouton(p, "Terminer").click(); await fenetre(p).waitFor({ state: "detached" }); await montrer(p, "sauvegarde"); await bouton(p, "Revenir à des données d'avant").click(); await juger("données d'avant"); await p.close();
});
