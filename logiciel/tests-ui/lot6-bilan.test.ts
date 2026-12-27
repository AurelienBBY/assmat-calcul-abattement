/** Lot 6 : salaire, bilan, clôture. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { atelier, repos } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { auFoyer, completer, defauts, essai, euros, net, ouvrir, type Ici } from "./lot6.outils.ts";

const a = atelier(), aller = (o?: Ici) => ouvrir(a, o);
const NET = "1. Net imposable du mois", IND = "2. Indemnités (entretien et repas)";
const champ = (p: Page, nom: string) => p.getByLabel(nom, { exact: true });
const bouton = (p: Page, nom: string | RegExp) => p.locator("main .contenu, dialog[open]").getByRole("button", { name: nom });
const part = async (p: Page, k: number) => net(await p.locator("#app .equation .part > b").nth(k).innerText());
const disque = (p: Page, quoi: string, m = 12, an = 2026) => p.evaluate(`window.essai.vrai.lireDossier().then((d) => d.mois.find((x) => x.annee === ${an} && x.mois === ${m})?.${quoi})`);

test("montants : formes acceptées, 0, vide, incompris, enregistrés en quittant le champ", async () => {
  const p = await aller();
  for (const [t, c] of [["1850,40", 185040], ["1 850.4", 185040], ["1.850,40 €", 185040], ["0", 0], ["", null], ["12", 1200]] as const) {
    await champ(p, NET).fill(t); await p.keyboard.press("Tab");
    assert.equal(await disque(p, "netImposable"), c, `« ${t} »`);
  }
  assert.equal(await auFoyer(p), IND);
  await champ(p, IND).fill("0"); await champ(p, IND).blur();
  assert.equal(await champ(p, IND).inputValue(), "0,00"); assert.equal(await disque(p, "indemnites"), 0);
  assert.match(await p.getByRole("list", { name: "Étapes du mois" }).innerText(), /Salaire\s+saisi/, "0 compte comme saisi");
  await champ(p, IND).fill(""); await champ(p, IND).blur();
  assert.equal(await disque(p, "indemnites"), null); assert.match(net(await p.getByRole("list", { name: "Étapes du mois" }).innerText()), /1 montant à saisir/);
  // Incompris : la valeur reste, et l'étape suivante attend.
  await champ(p, NET).fill("1.850"); await bouton(p, /voir le bilan/).click();
  assert.equal(await essai(p, "o.etape"), "salaire"); assert.equal(await auFoyer(p), NET); assert.equal(await disque(p, "netImposable"), 1200);
  await p.getByText("Montant non compris").waitFor(); await p.keyboard.press("Escape");
  // Plus que ce que le stockage accepte : retenu comme un texte incompris, sans tentative d'écriture.
  await champ(p, NET).fill("123456789"); await champ(p, NET).blur();
  await p.getByText(/Montant trop élevé, non enregistré/).waitFor(); assert.equal(await disque(p, "netImposable"), 1200); assert.equal(await champ(p, NET).inputValue(), "123456789");
  await bouton(p, /voir le bilan/).click(); assert.equal(await essai(p, "o.etape"), "salaire"); assert.equal(await auFoyer(p), NET);
  await p.getByRole("button", { name: "Mois précédent" }).click(); assert.equal(await essai(p, "o.cle"), "2026-12");
  await bouton(p, `Annuler la frappe : ${NET}`).click(); assert.equal(await champ(p, NET).inputValue(), "12,00");
  assert.equal(await p.getByRole("alert").innerText(), "");
  await p.close();
});
for (const o of [{ largeur: 1280 }, { largeur: 720 }, { largeur: 720, taille: "tres-grande" }] as const) test(`montant inhabituel : signalé, enregistré, et le clic qui suit n'est pas perdu (${Object.values(o).join(", ")})`, async () => {
  const p = await aller({ ...o, hauteur: 2200 });
  const autres = await essai<number[]>(p, "etat.dossier.mois.filter((m) => m.cloture).map((m) => m.netImposable).sort((x, y) => x - y)"), milieu = autres[Math.floor(autres.length / 2)] ?? 0;
  await champ(p, IND).fill("150"); await champ(p, IND).blur(); await bouton(p, /voir le bilan/).scrollIntoViewIfNeeded(); await repos(p);
  await champ(p, NET).evaluate((e) => (e as HTMLElement).focus({ preventScroll: true })); await p.keyboard.type("18000");
  const b = await bouton(p, /voir le bilan/).boundingBox(); assert.ok(b);
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(80); await p.mouse.up();
  await p.getByRole("heading", { name: "Avant de clôturer" }).waitFor();
  assert.equal(await disque(p, "netImposable"), 1800000);
  const ligne = p.getByRole("listitem").filter({ hasText: "La virgule est-elle bien placée" }); assert.ok(net(await ligne.innerText()).includes(`environ ${euros(milieu)}`));
  await bouton(p, "Vérifier : Net imposable").click(); await champ(p, NET).waitFor();
  assert.ok(net(await p.getByText(/Les autres mois : environ/).innerText()).includes(euros(milieu)));
  await champ(p, NET).fill("1850"); await champ(p, NET).blur(); await p.getByText(/Les autres mois : environ/).waitFor({ state: "detached" });
  await p.close();
});
test("exemple de fiche de paie : suit le champ actif", async () => {
  const p = await aller(); const actifs = () => p.locator(".fiche .actif span").allInnerTexts();
  assert.deepEqual(await actifs(), []);
  await champ(p, NET).focus(); assert.deepEqual(await actifs(), ["Net imposable"]);
  await p.keyboard.press("Tab"); assert.deepEqual(await actifs(), ["Indemnités d'entretien", "Indemnités de repas"]);
  await p.getByText(/pas encore reçue/).waitFor(); await p.keyboard.press("Tab"); assert.deepEqual(await actifs(), []);
  await p.close();
});
test("panne d'enregistrement : le montant affiché redevient celui de l'ordinateur", async () => {
  const p = await aller(); await champ(p, NET).fill("1700"); await champ(p, NET).blur();
  await essai(p, "essai.pannes.push('ecrireEnsemble')"); await champ(p, NET).fill("1900"); await champ(p, NET).blur();
  await p.getByRole("alert").getByText(/^Non enregistré/).waitFor(); assert.equal(net(await champ(p, NET).inputValue()), "1 700,00");
  await p.close();
});

test("équation : identique à src/core pour les 24 mois de l'exemple", async () => {
  const p = await aller({ etape: "bilan" }); let n = 0;
  for (const an of [2025, 2026]) for (let m = 1; m <= 12; m++) {
    await essai(p, `(o.ouvrir(${an}, ${m}, "bilan"), null)`); await p.getByRole("heading", { name: /^Le bilan / }).waitFor();
    const b = await essai<{ recu: number; abattement: number; resteImposable: number; salaireSaisi: boolean }>(p, `essai.bilan(${an}, ${m})`);
    await p.waitForFunction((t) => document.querySelector("#app .part.abattement b")?.textContent?.replace(/\s+/g, " ") === t, euros(b.abattement));
    assert.deepEqual([await part(p, 0), await part(p, 2)], b.salaireSaisi ? [euros(b.recu), euros(b.resteImposable)] : ["à saisir", net(await p.locator("#app .reste b").innerText())]);
    if (b.salaireSaisi) { n++; assert.equal(b.recu - b.abattement, b.resteImposable); }
  }
  assert.equal(n, 23);
  // Recalcul à la main : décembre 2026, 32 journées pleines à 3 × 12,51 €.
  assert.equal(await part(p, 1), euros(32 * 3 * 1251));
  assert.match(await p.locator("#app .reste").innerText(), /pas encore connu[\s\S]*Quand le salaire sera saisi/);
  await p.close();
});
test("mois négatif : expliqué, jamais une erreur ; montant de l'année", async () => {
  const p = await aller({ etape: "bilan" });
  await completer(p); await essai(p, "o.changer((m) => ({ ...m, netImposable: 50000, indemnites: 0 }))");
  const b = await essai<{ resteImposable: number }>(p, "essai.bilan(2026, 12)"); assert.ok(b.resteImposable < 0);
  await p.getByText("C'est normal").waitFor(); assert.equal(await part(p, 2), euros(b.resteImposable)); assert.match(await p.locator("#app .reste").innerText(), /se déduit des autres mois/);
  assert.equal(await p.locator(".reste").evaluate((e) => getComputedStyle(e.querySelector("b") as Element).color === getComputedStyle(e).color), true, "pas en rouge");
  const provisoire = () => p.getByText(/^Reste imposable (provisoire|de l'année)/).locator("b").innerText().then(net), avant = await essai<{ resteImposable: number }>(p, "essai.annee(2026)");
  assert.equal(await provisoire(), euros(avant.resteImposable));
  assert.equal(await p.getByRole("img", { name: "Année 2026 : 11 mois clôturés sur 12" }).count(), 1);
  await bouton(p, "Clôturer décembre").click(); await p.getByText(/Les 12 mois sont clôturés/).waitFor();
  const apres = await essai<{ resteImposable: number }>(p, "essai.annee(2026)"); assert.equal(await provisoire(), euros(apres.resteImposable)); assert.equal(apres.resteImposable, avant.resteImposable + b.resteImposable);
  await p.close();
});

test("chaque manque mène au bon endroit", async () => {
  const p = await aller({ etape: "bilan" }), ici = () => essai(p, "[o.etape, o.jour]"), retour = async () => { await essai(p, "(o.etape = 'bilan', o.jour = null)"); await p.getByRole("heading", { name: "Avant de clôturer" }).waitFor(); };
  const mener = async (nom: string | RegExp, attendu: unknown[]) => { await bouton(p, nom).click(); assert.deepEqual(await ici(), attendu, String(nom)); await retour(); };
  assert.equal(await bouton(p, /^Clôturer/).count(), 0);
  await mener("Compléter : mercredi 9 décembre", ["presences", "2026-12-09"]);
  await mener("Compléter : vendredi 18 décembre", ["presences", "2026-12-18"]);
  await p.getByText("Tom, départ manquant").waitFor();
  await mener("Saisir : Net imposable", ["salaire", null]); await mener("Saisir : Indemnités", ["salaire", null]);
  await bouton(p, "Ajouter : Fiche de présence").click(); await p.getByRole("dialog", { name: "Fiche de présence, décembre 2026" }).waitFor(); await p.keyboard.press("Escape"); assert.equal(await auFoyer(p), "Ajouter : Fiche de présence");
  // Plus de quatre jours : un seul bouton, vers le premier.
  await essai(p, "o.changer((m) => ({ ...m, jours: m.jours.slice(6) }))"); await mener("Ouvrir : Présences", ["presences", "2026-12-01"]);
  // Rien de noté du tout.
  await essai(p, "(etat.dossier = { ...etat.dossier, mois: etat.dossier.mois.map((m) => m.annee === 2026 && m.mois === 12 ? { ...m, jours: [] } : m) }, null)"); await p.getByText("rien n'est encore noté").waitFor(); await bouton(p, "Ouvrir : Présences").click(); assert.equal((await ici() as unknown[])[0], "presences");
  await p.close();
});
test("présences complètes mais pas relues : vers la première semaine à relire ; mois en cours : pas de clôture", async () => {
  const p = await aller({ etape: "bilan" }); await completer(p);
  await essai(p, "o.changer((m) => ({ ...m, presencesValidees: false, semainesRelues: ['2026-11-30'], netImposable: 0, indemnites: 0 }))");
  await p.getByText("à relire avec la fiche papier").waitFor(); assert.equal(await bouton(p, /^Clôturer/).count(), 0);
  await bouton(p, "Ouvrir : Présences").click(); assert.deepEqual(await essai(p, "[o.etape, o.jour]"), ["presences", "2026-12-07"]);
  await essai(p, "(o.ouvrir(2027, 1, 'bilan'), null)"); await p.getByRole("heading", { name: "Mois en cours" }).waitFor();
  await p.getByText("La clôture sera possible dès qu'il ne restera plus d'accueil prévu.").waitFor(); assert.equal(await bouton(p, /^Clôturer/).count(), 0);
  await p.close();
});

test("clôture, joie, réouverture : enregistrées, au clavier, foyer jamais perdu", async () => {
  const p = await aller({ etape: "bilan" }); await completer(p); await essai(p, "o.changer((m) => ({ ...m, netImposable: 180000, indemnites: 0 }))");
  await essai(p, "essai.pannes.push('ecrireEnsemble')"); await bouton(p, "Clôturer décembre").focus(); await p.keyboard.press("Enter");
  await p.getByRole("alert").getByText(/^Non enregistré/).waitFor(); await p.getByRole("heading", { name: "Avant de clôturer" }).waitFor();
  assert.equal(await auFoyer(p), "Avant de clôturer"); assert.equal(await disque(p, "cloture"), false);
  await p.getByRole("alert").getByRole("button", { name: "Fermer" }).click();
  await bouton(p, "Clôturer décembre").focus(); await p.keyboard.press("Enter");
  await p.getByRole("heading", { name: "Décembre 2026 est clôturé" }).waitFor();
  assert.equal(await auFoyer(p), "Décembre 2026 est clôturé"); assert.equal(await p.locator(".tampon i").count(), 10);
  await repos(p); assert.equal(await p.locator(".tampon i").evaluateAll((l) => l.every((e) => getComputedStyle(e).opacity === "0")), true, "il n'en reste rien");
  assert.equal(await disque(p, "cloture"), true);
  // Lecture seule à l'étape Salaire.
  await essai(p, "(o.etape = 'salaire', null)"); await p.getByText("Mois clôturé. Pour corriger").waitFor(); assert.equal(await p.locator("main .contenu input").count(), 0); assert.match(net(await p.locator("main dl").first().innerText()), /1 800,00 €/);
  await essai(p, "(o.etape = 'bilan', null)"); await bouton(p, "Rouvrir le mois").waitFor(); assert.equal(await p.locator(".tampon i").count(), 0, "la fête ne se rejoue pas");
  await bouton(p, "Rouvrir le mois").click(); const d = p.getByRole("dialog", { name: "Rouvrir décembre 2026 ?" });
  await d.getByRole("button", { name: "Annuler" }).click(); assert.equal(await disque(p, "cloture"), true);
  await bouton(p, "Rouvrir le mois").focus(); await p.keyboard.press("Enter"); await d.waitFor(); await d.getByRole("button", { name: "Rouvrir le mois" }).focus(); await p.keyboard.press("Enter");
  await p.getByRole("heading", { name: "Avant de clôturer" }).waitFor(); assert.equal(await auFoyer(p), "Avant de clôturer"); assert.equal(await disque(p, "cloture"), false); assert.equal(await disque(p, "presencesValidees"), true);
  await p.close();
});
test("mouvement réduit : aucun éclat visible", async () => {
  const p = await aller({ etape: "bilan", reduit: true }); await completer(p); await essai(p, "o.changer((m) => ({ ...m, netImposable: 180000, indemnites: 0 }))");
  await bouton(p, "Clôturer décembre").click(); await p.locator(".tampon").waitFor();
  assert.equal(await p.evaluate(() => document.getAnimations().length), 0); assert.equal(await p.locator(".tampon i").evaluateAll((l) => l.every((e) => getComputedStyle(e).opacity === "0")), true);
  await p.close();
});
test("année déclarée : expliquée, sans réouverture ; montants enregistrés", async () => {
  const p = await aller({ annee: 2025, mois: 6, etape: "bilan" });
  await p.getByRole("heading", { name: "Année 2025 déclarée" }).waitFor(); assert.equal(await bouton(p, /Rouvrir|Clôturer|Saisir|Ouvrir :/).count(), 0);
  const m = await essai<number>(p, "etat.dossier.annees.find((x) => x.annee === 2025).montantsDeclares.resteImposable"); assert.ok(net(await p.getByText(/^Reste imposable déclaré/).innerText()).endsWith(euros(m)));
  await essai(p, "(o.etape = 'salaire', null)"); await p.getByText("Année 2025 déclarée : ces montants ne changent plus.").waitFor(); assert.equal(await p.locator("main .contenu input").count(), 0);
  await p.close();
});

const calcul = async (p: Page) => { await bouton(p, "Voir le calcul").click(); const d = p.getByRole("dialog", { name: /^Abattement/ }); await d.waitFor(); return net(await d.innerText()); };
test("calcul : SMIC de juin et de décembre 2026, changement en cours de mois", async () => {
  const p = await aller({ etape: "bilan" }); const smics: Record<number, string> = { 5: "12,02 €", 6: "12,31 €", 11: "12,31 €", 12: "12,51 €" };
  for (const [m, s] of Object.entries(smics)) { await essai(p, `(o.ouvrir(2026, ${m}, "bilan"), null)`); await p.waitForTimeout(250); assert.ok((await calcul(p)).includes(`SMIC horaire : ${s} × 3 =`), `mois ${m}`); await p.keyboard.press("Escape"); }
  // Un montant saisi à la main au 14 décembre coupe le mois en deux.
  await essai(p, "(o.ouvrir(2026, 12, 'bilan'), etat.dossier = { ...etat.dossier, smicAjoutes: [{ du: '2026-12-14', montant: 1300 }] }, null)"); await p.waitForTimeout(250);
  const t = await calcul(p); assert.ok(t.includes("Du mardi 1er décembre au dimanche 13 décembre") && t.includes("Du lundi 14 décembre au jeudi 31 décembre"), t);
  assert.ok(t.includes("SMIC horaire : 12,51 € × 3 = 37,53 €") && t.includes("SMIC horaire : 13,00 € × 3 = 39,00 €"));
  const b = await essai<{ abattement: number }>(p, "essai.bilan(2026, 12)"); assert.ok(t.includes(`Abattement du mois : ${euros(b.abattement)}`));
  const montants = await p.locator("dialog[open] tbody td:last-child").allInnerTexts(), total = montants.reduce((s, x) => s + Number(x.replace(/\D/g, "")), 0); assert.equal(total, b.abattement, "les lignes font le total");
  assert.ok(t.includes("Provisoire : 1 horaire à revoir."));
  await p.close();
});
test("calcul : moins de 8 h, salaire majoré, règle du SMIC de janvier", async () => {
  const p = await aller({ etape: "bilan" }); await completer(p);
  await essai(p, "(etat.dossier = { ...etat.dossier, enfants: etat.dossier.enfants.map((e) => e.prenom === 'Tom' ? { ...e, salaireMajore: [{ du: '2026-01-01', au: null }] } : e), annees: etat.dossier.annees.map((x) => x.annee === 2026 ? { ...x, regleSmic: 'janvier' } : x) }, null)");
  await essai(p, "o.changer((m) => ({ ...m, jours: m.jours.map((j) => j.date === '2026-12-01' ? { ...j, presences: j.presences.map((q) => ({ ...q, creneaux: [{ arrivee: 480, depart: 900 }] })) } : j) }))");
  const t = await calcul(p); assert.ok(t.includes("SMIC horaire : 12,02 € × 3 = 36,06 €") && t.includes("Salaire majoré : × 4 = 48,08 €") && t.includes("Le SMIC du 1er janvier 2026 sert pour toute l'année."), t);
  assert.match(t, /Tom \(salaire majoré\) \d+ 1 \(7 h\)/); assert.match(t, /Léa \d+ 1 \(7 h\)/);
  await p.close();
});
test("SMIC manquant ou à vérifier : dit, aucun montant inventé", async () => {
  const p = await aller({ annee: 2027, mois: 1, etape: "bilan" });
  await p.getByText("SMIC 2027 à vérifier.").waitFor(); assert.ok(net(await p.locator(".avis").innerText()).includes("12,51 €")); assert.match(await p.locator(".abattement").innerText(), /Abattement provisoire/);
  await bouton(p, "Ouvrir les Paramètres").first().click(); assert.equal(await essai(p, "etat.page"), "parametres");
  // 2022 : avant le premier montant connu.
  await essai(p, "(etat.dossier = { ...etat.dossier, mois: [...etat.dossier.mois, { ...etat.dossier.mois.find((m) => m.annee === 2026 && m.mois === 3), annee: 2022, cloture: false, jours: [{ date: '2022-03-01', sansAccueil: null, confirme: false, reunions: [], presences: [{ qui: { type: 'enfant', enfant: 'exemple-2' }, absent: false, creneaux: [{ arrivee: 480, depart: 1000 }] }] }] }] }, o.ouvrir(2022, 3, 'bilan'), etat.page = 'saisie', null)");
  await p.getByText("SMIC non connu.").waitFor(); assert.equal(await part(p, 1), "non calculé"); assert.match(await part(p, 2), /pas encore connu/);
  const t = await calcul(p); assert.match(t, /SMIC horaire non connu/); assert.doesNotMatch(t, /€/); await p.keyboard.press("Escape");
  await essai(p, "(etat.dossier = { ...etat.dossier, mois: etat.dossier.mois.map((m) => m.annee === 2022 ? { ...m, cloture: true } : m) }, null)"); await p.getByText(/un SMIC manque/).waitFor();
  await p.close();
});
test("heures supplémentaires pour information ; repas des parents ajoutés au reçu", async () => {
  const p = await aller({ etape: "bilan" }), avant = [await part(p, 0), await part(p, 1)];
  assert.equal(await p.getByText(/Repas fournis/).count(), 0);
  await bouton(p, "Détail des heures supplémentaires").click(); const d = p.getByRole("dialog", { name: "Heures supplémentaires, décembre 2026" });
  const jours = await essai<number>(p, "o.mois.jours.length"); assert.ok(jours > 5);
  const lignes = (await d.getByRole("listitem").allInnerTexts()).map(net); assert.equal(lignes.length, 2); assert.match(lignes.join("|"), /10 h 45 de travail 1 h/);
  assert.match(net(await d.innerText()), /^Heures supplémentaires, décembre 2026 .*2 h pour information/); assert.match(net(await d.innerText()), /1 journée à l'horaire incomplet, pas encore comptée/); await p.keyboard.press("Escape");
  await essai(p, "(etat.dossier = { ...etat.dossier, enfants: etat.dossier.enfants.map((e) => e.prenom === 'Léa' ? { ...e, repasFournis: [{ du: '2026-01-01', au: null }] } : e) }, null)");
  const r = net(await p.getByText(/Repas fournis/).innerText()); assert.match(r, /12 jours, soit 66,00 € ajoutés au reçu/); assert.equal(await part(p, 1), avant[1]);
  await p.close();
});

for (const [nom, o] of [["clair", {}], ["sombre", { sombre: true }], ["forcé clair", { force: true }], ["forcé sombre", { force: true, sombre: true }]] as const) test(`contraste : ${nom}`, async () => {
  const p = await aller(o), juger = async (quoi: string, mini = 10) => { await repos(p); const r = await contrastes(p, (await p.locator("dialog[open]").count()) ? "dialog[open]" : "main .contenu"); assert.deepEqual(r.l, [], quoi); assert.ok(r.n >= mini, `${quoi} : ${r.n} mesures`); };
  await champ(p, IND).focus(); await juger("salaire, champ 2"); await champ(p, NET).fill("99999"); await p.keyboard.press("Tab"); await juger("salaire, inhabituel");
  await champ(p, IND).fill("abc"); await p.keyboard.press("Tab"); await juger("salaire, incompris"); await champ(p, IND).press("Escape");
  await essai(p, "(o.etape = 'bilan', null)"); await juger("bilan"); await p.keyboard.press("Tab"); await bouton(p, "Voir le calcul").focus(); await juger("foyer sur l'aplat");
  await calcul(p); await juger("calcul"); await p.keyboard.press("Escape"); await bouton(p, "Détail des heures supplémentaires").click(); await juger("heures", 5); await p.keyboard.press("Escape");
  await essai(p, "(o.ouvrir(2027, 1, 'bilan'), null)"); await juger("SMIC à vérifier"); await essai(p, "(o.ouvrir(2026, 11, 'bilan'), null)"); await juger("clôturé"); await essai(p, "(o.ouvrir(2025, 11, 'bilan'), null)"); await juger("déclaré");
  await p.close();
});
for (const taille of ["normale", "grande", "tres-grande"] as const) test(`720 px, texte ${taille} : rien ne déborde, commandes assez grandes`, async () => {
  const p = await aller({ largeur: 720, hauteur: 560, taille }), juger = async (quoi: string) => { await repos(p); assert.deepEqual(await defauts(p), [], quoi); };
  await juger("salaire"); await champ(p, NET).fill("999999,99"); await champ(p, IND).fill("0,01"); await champ(p, IND).blur(); await juger("grands montants");
  await essai(p, "(o.etape = 'bilan', null)"); await juger("bilan"); await calcul(p); await juger("calcul"); await p.keyboard.press("Escape"); await bouton(p, "Détail des heures supplémentaires").click(); await juger("heures"); await p.keyboard.press("Escape");
  await essai(p, "(o.ouvrir(2026, 11, 'bilan'), null)"); await juger("clôturé"); await bouton(p, "Rouvrir le mois").click(); await juger("réouverture"); await p.keyboard.press("Escape");
  await essai(p, "(o.ouvrir(2027, 1, 'bilan'), null)"); await juger("SMIC à vérifier");
  await p.close();
});
