/** Lot 7 : accueil, années, déclaration, justificatifs. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Declaration } from "../src/core/bilan.ts";
import { aller, atelier, repos } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { auFoyer, defauts, euros, net } from "./lot6.outils.ts";
import { bouton, casesAffichees, disque, entier, essai, ouvrir, partie, versAnnee, type Ici } from "./lot7.outils.ts";

const a = atelier(), venir = (o?: Ici) => ouvrir(a, o);
const bandeau = async (p: Page) => net(await p.locator("#app .bandeau").innerText());
const texte = async (p: Page, nom: string) => net(await partie(p, nom).innerText());
const message = (p: Page, t: string | RegExp) => p.getByText(t).first().waitFor();
const saisie = (p: Page) => essai<string>(p, "[etat.page, etat.saisie.cle, etat.saisie.etape].join(' ')");

// --- Accueil
/** La bonne partie des Paramètres est dépliée, et elle seule. */
const partieOuverte = async (p: Page, partie: string): Promise<void> => {
  await p.locator(`[data-partie="${partie}"] details[open]`).first().waitFor();
  assert.deepEqual(await p.locator(".contenu > [data-partie]:has(> details[open])").evaluateAll((l) => l.map((x) => (x as HTMLElement).dataset["partie"])), [partie]);
};
test("accueil : mois à finir, ses étapes, ses points, le résumé de src/core", async () => {
  const p = await venir(), r = await essai<{ abattement: number }>(p, "essai.accueil().resume");
  assert.equal(await bandeau(p), "Bonjour Sylvie, et bonne année Plus que décembre, et l'année 2026 sera complète. Décembre 2026 Présences 2 jours à compléter Salaire deux montants à saisir Bilan mois à clôturer Saisir décembre");
  const resume = await texte(p, "Année 2026, à terminer");
  assert.match(resume, /11 mois clôturés sur 12/); assert.ok(resume.includes(`Abattement provisoire, mois non clôturés compris ${euros(r.abattement)}`), resume); assert.doesNotMatch(resume, /sup/i, "les heures supplémentaires sont dans leur module");
  const points = await texte(p, "Points à traiter"); assert.match(points, /SMIC 2027 à vérifier/); assert.match(points, /Facultatif Novembre 2026 Photo de la fiche de présence Ajouter/); assert.match(points, /9 autres mois/);
  await bouton(p, "Salaire deux montants à saisir").click(); assert.equal(await saisie(p), "saisie 2026-12 salaire");
  await p.getByRole("button", { name: "Accueil", exact: true }).last().click(); await bouton(p, "Saisir décembre").click(); assert.equal(await saisie(p), "saisie 2026-12 presences");
  await aller(p, "Accueil"); await bouton(p, /SMIC 2027/).click(); await partieOuverte(p, "smic");
  await aller(p, "Accueil"); await bouton(p, /Novembre 2026/).click(); assert.equal(await essai(p, "JSON.stringify(etat.annees)"), '{"annee":2026,"partie":"justificatifs"}');
  await p.close();
});
test("accueil : salutation selon l'heure et la date", async () => {
  for (const [date, heure, attendu] of [["2027-01-01", "17:59", "Bonjour Sylvie, et bonne année"], ["2027-01-15", "18:00", "Bonsoir Sylvie, et bonne année"], ["2027-01-16", "04:59", "Bonsoir Sylvie "], ["2026-06-10", "05:00", "Bonjour Sylvie "]] as const) {
    const p = await venir({ date, heure }), t = await bandeau(p); assert.ok(t.startsWith(attendu), t); if (!attendu.includes("bonne")) assert.ok(!t.includes("bonne année")); await p.close();
  }
  const p = await venir({ cas: "vide", heure: "19:00" }); assert.ok((await bandeau(p)).startsWith("Bonsoir Sylvie, et bonne année Première étape")); await p.close();
});
test("accueil : le bouton suit l'étape qui reste, puis la clôture ouvre l'année suivante", async () => {
  const p = await venir({ cas: "complete" });
  const decembre = (champs: string) => essai(p, `(etat.dossier = { ...etat.dossier, mois: etat.dossier.mois.map((m) => m.annee === 2026 && m.mois === 12 ? { ...m, cloture: false, ${champs} } : m) }, null)`);
  await decembre("netImposable: null"); assert.match(await bandeau(p), /Présences validées Salaire net imposable à saisir .* Saisir le salaire de décembre$/);
  await decembre("netImposable: 185040"); assert.match(await bandeau(p), /Salaire saisi Bilan mois à clôturer Clôturer décembre$/); await bouton(p, "Clôturer décembre").click(); assert.equal(await saisie(p), "saisie 2026-12 bilan");
  await aller(p, "Accueil"); await decembre("presencesValidees: false, semainesRelues: ['2026-11-30', '2026-12-07']"); assert.match(await bandeau(p), /2 semaines relues sur 5 .* Reprendre décembre$/);
  await decembre("cloture: true"); assert.match(await bandeau(p), /Le plus long est fait\. Année 2026 complète/); await bouton(p, "Préparer la déclaration").click(); assert.deepEqual(await essai(p, "({ ...etat.annees })"), { annee: 2026, partie: "declaration" });
  await p.close();
});
test("accueil : plusieurs mois à finir, année à trous, à jour, sans enfant", async () => {
  let p = await venir();
  await essai(p, "(etat.dossier = { ...etat.dossier, mois: etat.dossier.mois.map((m) => m.annee === 2026 && m.mois >= 5 ? { ...m, cloture: false } : m) }, null)");
  assert.match(await bandeau(p), /8 mois à terminer, un à la fois\. Mai 2026/); const t = await texte(p, "Points à traiter"); assert.match(t, /Juin 2026 .*Juillet 2026 .*Août 2026 .*4 autres mois Jusqu'à décembre 2026 Voir/); assert.ok(!t.includes("Septembre 2026"));
  await bouton(p, /^Juillet 2026/).click(); assert.equal(await saisie(p), "saisie 2026-07 presences"); await p.close();
  p = await venir({ cas: "debut" }); assert.match(await bandeau(p), /Année 2026 à compléter/); await bouton(p, "Voir ce qui manque").click(); await bouton(p, "Clôturer ces 8 mois").waitFor(); await p.close();
  p = await venir({ cas: "enfants" }); assert.match(await bandeau(p), /Aucun mois à terminer\. Saisie à jour Prochaine saisie : fin janvier\./); await bouton(p, "Ouvrir janvier").click(); assert.equal(await saisie(p), "saisie 2027-01 presences"); await p.close();
  p = await venir({ cas: "vide" }); await bouton(p, "Ajouter les enfants").click(); await partieOuverte(p, "enfants"); await p.close();
});

// --- Années
test("mois : chaque montant affiché est celui de src/core", async () => {
  for (const [cas, annees] of [["exemple", [2025, 2026]], ["repas", [2026]], ["dix", [2018, 2024]]] as const) {
    const p = await venir({ cas });
    for (const an of annees) {
      await versAnnee(p, an, "mois");
      const attendu = await essai<{ m: number; recu: number; abattement: number; reste: number; saisi: boolean }[]>(p, `etat.dossier.mois.filter((m) => m.annee === ${an}).map((m) => { const b = essai.mois(${an}, m.mois); return { m: m.mois, recu: b.recu, abattement: b.abattement, reste: b.resteImposable, saisi: b.salaireSaisi }; })`);
      const lignes = await p.locator("#app tbody tr").evaluateAll((l) => l.map((tr) => [...tr.querySelectorAll(".nombre")].map((c) => c.firstChild?.textContent ?? "")));
      assert.equal(attendu.length, 12);
      for (const x of attendu) assert.deepEqual(lignes[x.m - 1]?.map(net), [x.saisi ? euros(x.recu) : "à saisir", euros(x.abattement), x.saisi ? euros(x.reste) : "–"], `${cas} ${an}-${x.m}`);
      const b = await essai<{ recu: number; abattement: number; resteImposable: number; clotures: number[] }>(p, `essai.annee(${an}, true)`), pied = await p.locator("#app tfoot .nombre").allInnerTexts();
      assert.deepEqual(pied.map(net), [b.recu, b.abattement, b.resteImposable].map(euros));
      assert.match(net(await p.locator("#app tfoot th").innerText()), an === 2025 && cas === "exemple" ? /^Montants déclarés$/ : b.clotures.length < 12 ? /^Total provisoire, 11 mois clôturés$/ : /^Total/);
    }
    await p.close();
  }
  const p = await venir({ annee: 2026 }), t = await essai<{ conges: number; arret: number }>(p, "essai.core.absences.totauxAbsences(etat.dossier.mois, etat.contexte, 2026)");
  const s = await texte(p, "Absences"); assert.ok(s.includes(`Congés ${t.conges} jours`) && s.includes(`Arrêt maladie ${t.arret} jours`) && !s.includes("RTT"), s);
  await essai(p, "(etat.dossier = { ...etat.dossier, mois: etat.dossier.mois.map((m) => m.annee === 2026 && m.mois === 11 ? { ...m, jours: m.jours.map((j, i) => i < 2 ? { ...j, sansAccueil: 'rtt', presences: [], reunions: [] } : j) } : m) }, null)"); assert.ok((await texte(p, "Absences")).includes("RTT 2 jours"), "cité comme les autres motifs");
  assert.match(await texte(p, "Heures supplémentaires"), /^Heures supplémentaires \d+ h( \d\d)? dans les mois clôturés, pour information$/);
  await p.close();
});
test("navigation : un mois et retour, l'année et la partie restent ; un mois vide se remplit", async () => {
  const p = await venir({ annee: 2025 });
  await bouton(p, "Voir : mars 2025").click(); assert.equal(await saisie(p), "saisie 2025-03 bilan");
  await p.locator("main").getByRole("button", { name: "Années", exact: true }).click(); await p.getByRole("heading", { name: "Les mois de 2025" }).waitFor();
  await versAnnee(p, 2026, "declaration"); await bouton(p, "Terminer décembre").click(); assert.equal(await saisie(p), "saisie 2026-12 presences");
  await p.locator("main").getByRole("button", { name: "Années", exact: true }).click(); await p.getByRole("heading", { name: "Déclaration 2027, revenus de 2026" }).waitFor();
  await bouton(p, "Autres années").click(); await p.locator("dialog[open]").getByRole("button", { name: /^2024/ }).click(); await p.getByText("Aucune saisie pour l'instant.").waitFor();
  assert.equal(await bouton(p, /Clôturer ces/).count(), 0, "une année entièrement vide n'est pas à clôturer d'un geste");
  await p.getByText("Mois", { exact: true }).first().click(); await bouton(p, "Remplir : mai 2024").click(); assert.equal(await saisie(p), "saisie 2024-05 presences"); await p.getByText(/Aucun enfant n'est attendu en mai/).waitFor();
  assert.equal(await disque(p, "d.mois.some((m) => m.annee === 2024)"), false, "rien n'est créé sans demande");
  await p.close();
});
test("dix années : la plus utile en arrivant, remonter loin en arrière", async () => {
  const p = await venir({ cas: "dix" }); await aller(p, "Années"); await p.getByRole("heading", { name: "Les mois de 2018" }).waitFor();
  const cartes = p.getByRole("group", { name: "Choix de l'année" }).getByRole("button"); assert.deepEqual((await cartes.allInnerTexts()).map((t) => net(t).slice(0, 4)), ["2027", "2026", "2018", "Autr"]);
  await bouton(p, "Autres années").click(); const f = p.locator("dialog[open] .liste button"); assert.equal(await f.count(), 11); assert.match(await auFoyer(p), /^2018/);
  await bouton(p, "Années plus anciennes").click(); assert.equal(await f.count(), 16); assert.match(await auFoyer(p), /^2016/);
  for (let k = 0; k < 2; k++) await bouton(p, "Années plus anciennes").click(); assert.match(net(await f.last().innerText()), /^2002/); await bouton(p, "Années plus anciennes").click(); assert.match(net(await f.last().innerText()), /^2000/); assert.equal(await bouton(p, "Années plus anciennes").count(), 0);
  await f.filter({ hasText: "2010" }).click(); await p.getByRole("heading", { name: "Les mois de 2010" }).waitFor(); assert.equal(await bouton(p, /^Remplir/).count(), 12);
  await p.close();
});

// --- Déclaration
test("cases : en ligne et sur papier, déclarant 1 et 2, avec et sans abattement", async () => {
  for (const cas of ["complete", "sans", "repas"] as const) {
    const p = await venir({ cas, annee: 2026, partie: "declaration" });
    for (const qui of [1, 2] as const) {
      await p.getByText(`Déclarant ${qui}`).click();
      const d = await essai<Declaration>(p, `essai.declaration(2026, ${qui})`), rev = qui === 1 ? "1AJ" : "1BJ", abt = qui === 1 ? "1GA" : "1HA"; assert.equal(d.choix, cas === "sans" ? "sans" : "avec"); assert.equal(d.provisoire, false);
      assert.equal(d.cases.revenu.case, rev);
      await p.getByText("En ligne", { exact: true }).click(); assert.deepEqual(await casesAffichees(p), [`${rev} : ${entier(d.cases.revenu.montant)}`, `${abt} : ${d.cases.abattement.montant === null ? "laisser vide" : entier(d.cases.abattement.montant)}`]);
      await p.getByText("Sur papier", { exact: true }).click(); assert.deepEqual(await casesAffichees(p), [`${rev} : ${entier(d.papier.revenu)}`, `${abt} : ${d.papier.abattement === null ? "laisser vide" : entier(d.papier.abattement)}`]);
      if (cas !== "sans") assert.notEqual(d.papier.revenu, d.cases.revenu.montant);
      assert.match(await texte(p, "Heures supplémentaires exonérées"), qui === 1 ? /1GH.*1AJ/ : /1HH.*1BJ/);
      const c = await texte(p, "Avec ou sans l'abattement"); assert.ok(c.includes(`Avec l'abattement ${entier(d.avec.resteImposable)} €`) && c.includes(`Sans l'abattement ${entier(d.sans!.resteImposable)} €`), c);
      assert.match(c, cas === "sans" ? /indemnités ne se déclarent pas\. Montant imposable le plus bas/ : /moins l'abattement\. Montant imposable le plus bas/);
    }
    if (cas === "repas") { await p.getByText("En ligne", { exact: true }).click(); const m = await essai<number>(p, "essai.annee(2026).repas.montant"); assert.ok(m > 0); assert.ok((await texte(p, "Déclaration 2027, revenus de 2026")).includes(`${euros(m)} de repas fournis par les parents`)); }
    await p.close();
  }
});
test("copier : le nombre seul ; si l'ordinateur refuse, le montant est redonné", async () => {
  const p = await venir({ cas: "complete", annee: 2026, partie: "declaration" }), n = await essai<number>(p, "essai.declaration(2026, 1).cases.abattement.montant");
  await p.evaluate(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (t: string) => { (window as unknown as { pris: string }).pris = t; return Promise.resolve(); } } }); });
  await bouton(p, "Copier le montant de la case 1GA").click(); await message(p, /copié, pour la case 1GA/); assert.equal(await p.evaluate("window.pris"), String(n));
  // Presse-papiers moderne refusé : la seconde façon, puis l'échec annoncé.
  await p.evaluate(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }); document.execCommand = () => { (window as unknown as { pris: string }).pris = getSelection()?.toString() || (document.activeElement as HTMLTextAreaElement).value; return true; }; });
  await bouton(p, "Copier le montant de la case 1AJ").click(); await message(p, /copié, pour la case 1AJ/); assert.equal(await p.evaluate("window.pris"), String(await essai(p, "essai.declaration(2026, 1).cases.revenu.montant"))); assert.equal(await auFoyer(p), "Copier le montant de la case 1AJ");
  await p.evaluate(() => { document.execCommand = () => false; }); await bouton(p, "Copier le montant de la case 1AJ").click(); await message(p, /Copie impossible/);
  await p.close();
});
test("écouter : seulement avec une voix française de l'ordinateur", async () => {
  const p = await venir({ cas: "complete" });
  const voix = (l: string) => p.evaluate(`(() => { window.dit = []; const l = ${l}; speechSynthesis.getVoices = () => l; speechSynthesis.speak = (u) => { window.dit.push(u.text); window.u = u; }; speechSynthesis.cancel = () => {}; window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } }; speechSynthesis.dispatchEvent(new Event("voiceschanged")); })()`);
  await voix("[]"); await versAnnee(p, 2026, "declaration"); assert.equal(await bouton(p, "Écouter").count(), 0);
  await voix("[{ lang: 'fr-FR', localService: false }, { lang: 'en-US', localService: true }]"); assert.equal(await bouton(p, "Écouter").count(), 0);
  await voix("[{ lang: 'fr-FR', localService: true }]"); await bouton(p, "Écouter").click(); await bouton(p, "Arrêter la lecture").waitFor();
  const n = await essai<number>(p, "essai.declaration(2026, 1).cases.abattement.montant"); assert.ok((await p.evaluate<string>("window.dit[0]")).includes(`Case 1 G A : ${n} euros`));
  await p.getByText("Déclarant 2").click(); await bouton(p, "Écouter").waitFor();
  await p.close();
});
test("parcours complet : finir décembre, déclarer, tout est figé, rouvrir", async () => {
  const p = await venir({ annee: 2026, partie: "declaration" });
  assert.equal(await casesAffichees(p).then((l) => l.length), 0, "pas de case à recopier tant qu'il manque un mois"); assert.equal(await bouton(p, "J'ai fait ma déclaration").count(), 0);
  const prov = await essai<{ recu: number }>(p, "essai.annee(2026, true)"); assert.ok((await texte(p, "Déclaration 2027, revenus de 2026")).includes(`Reçu, provisoire ${entier(Math.round(prov.recu / 100))} €`));
  await essai(p, "etat.remplacer(essai.clore(etat.dossier, 2026, 12, 185040, 17000)).then(() => null)");
  await bouton(p, "J'ai fait ma déclaration").click(); const b = await essai<{ recu: number; abattement: number; resteImposable: number }>(p, "essai.annee(2026)"), f = net(await p.locator("dialog[open]").innerText());
  const c = await essai<Declaration>(p, "essai.declaration(2026, 1)"); assert.ok(f.includes(`Case 1AJ ${entier(c.cases.revenu.montant)} € Case 1GA ${entier(c.cases.abattement.montant ?? -1)} € Imposable après abattement ${entier(c.avec.resteImposable)} €`), f);
  await bouton(p, "Pas encore").click(); assert.equal(await disque(p, "d.annees.find((a) => a.annee === 2026).declaree"), false); assert.equal(await auFoyer(p), "J'ai fait ma déclaration");
  await bouton(p, "J'ai fait ma déclaration").click(); await bouton(p, "Oui, elle est envoyée").click(); await message(p, /Année 2026 déclarée/); assert.equal(await auFoyer(p), "Déclaration 2027, revenus de 2026");
  assert.deepEqual(await disque(p, "d.annees.find((a) => a.annee === 2026).montantsDeclares"), { recu: b.recu, abattement: b.abattement, resteImposable: b.resteImposable });
  // Un SMIC changé après coup : rien ne bouge, l'écart est dit.
  const avant = await casesAffichees(p);
  await essai(p, "(etat.dossier = { ...etat.dossier, smicAjoutes: [{ du: '2026-06-01', montant: 1300 }] }, null)"); const r = await essai<{ abattement: number; resteImposable: number }>(p, "essai.annee(2026).recalcul"), t = await texte(p, "Déclaration 2027, revenus de 2026");
  assert.ok(t.includes("Écart avec le calcul d'aujourd'hui") && t.includes(euros(b.abattement)) && t.includes(euros(r.abattement)) && t.includes(euros(r.resteImposable)), t); assert.deepEqual(await casesAffichees(p), avant);
  await essai(p, "(etat.dossier = { ...etat.dossier, smicAjoutes: [] }, null)"); assert.equal(await p.getByText("Écart avec le calcul").count(), 0);
  await versAnnee(p, 2026, "mois"); await bouton(p, "Voir : décembre 2026").click(); assert.equal(await essai(p, "etat.saisie.verrou"), "annee-declaree");
  await aller(p, "Accueil"); assert.match(await bandeau(p), /Saisie à jour/);
  await versAnnee(p, 2026, "declaration"); await bouton(p, "Rouvrir l'année 2026").click(); await p.getByText("Toute correction devra aussi être faite sur la déclaration.").waitFor(); await bouton(p, "Annuler").click(); assert.equal(await disque(p, "d.annees.find((a) => a.annee === 2026).declaree"), true);
  await bouton(p, "Rouvrir l'année 2026").click(); await p.locator("dialog[open]").getByRole("button", { name: "Rouvrir l'année" }).click(); await message(p, /Année 2026 rouverte/);
  assert.deepEqual(await disque(p, "(({ declaree, montantsDeclares }) => ({ declaree, montantsDeclares }))(d.annees.find((a) => a.annee === 2026))"), { declaree: false, montantsDeclares: null }); await bouton(p, "J'ai fait ma déclaration").waitFor();
  await p.close();
});
test("disque plein : ni la déclaration ni la clôture groupée ne sont annoncées", async () => {
  let p = await venir({ cas: "complete", annee: 2026, partie: "declaration" });
  await essai(p, "essai.pannes.push('ecrireAnnee')"); await bouton(p, "J'ai fait ma déclaration").click(); await bouton(p, "Oui, elle est envoyée").click(); await message(p, /Non enregistré\. Le disque est plein/);
  assert.equal(await p.getByText(/Année 2026 déclarée/).count(), 0); await bouton(p, "J'ai fait ma déclaration").waitFor(); assert.equal(await disque(p, "d.annees.find((a) => a.annee === 2026).declaree"), false); await p.close();
  p = await venir({ cas: "debut", annee: 2026, partie: "declaration" });
  await essai(p, "essai.pannes.push('ecrireEnsemble')"); await bouton(p, "Clôturer ces 8 mois").click(); await bouton(p, "Clôturer à 0 €").click(); await message(p, /Non enregistré/); await bouton(p, "Clôturer ces 8 mois").waitFor(); assert.equal(await disque(p, "d.mois.length"), 4); await p.close();
});
test("activité commencée en septembre : les mois d'avant se clôturent en une fois", async () => {
  let p = await venir({ cas: "debut", annee: 2026, partie: "declaration" });
  assert.match(await texte(p, "Ce qui manque"), /^Ce qui manque Janvier à août Rien n'est noté et aucun enfant n'était attendu/);
  await bouton(p, "Clôturer ces 8 mois").click(); await p.locator("dialog[open]").getByText("Janvier à août 2026").waitFor(); await bouton(p, "Annuler").click(); assert.equal(await disque(p, "d.mois.length"), 4);
  const avant = await essai<number>(p, "essai.annee(2026).recu"); await bouton(p, "Clôturer ces 8 mois").click(); await bouton(p, "Clôturer à 0 €").click(); await message(p, /8 mois clôturés à 0 €/); assert.equal(await auFoyer(p), "Déclaration 2027, revenus de 2026");
  assert.deepEqual(await disque(p, "d.mois.filter((m) => m.mois < 9).map((m) => [m.cloture, m.netImposable, m.indemnites, m.jours.length].join())"), Array(8).fill("true,0,0,0")); assert.equal(await essai(p, "essai.annee(2026).recu"), avant);
  await bouton(p, "J'ai fait ma déclaration").waitFor(); await p.close();
  // Sans premier jour indiqué, les enfants étaient attendus : jamais clôturé à 0 € d'un geste.
  p = await venir({ cas: "attendus", annee: 2026, partie: "declaration" }); assert.equal(await bouton(p, /Clôturer/).count(), 0); assert.match(await texte(p, "Ce qui manque"), /Janvier à août Rien n'est noté, alors que des enfants étaient attendus/);
  await bouton(p, "Remplir janvier").click(); assert.equal(await saisie(p), "saisie 2026-01 presences"); await versAnnee(p, 2026, "declaration"); await bouton(p, "Voir les enfants").click(); await partieOuverte(p, "enfants"); await p.close();
});
test("ce qui manque : année en cours, SMIC, montant absent d'un mois clôturé", async () => {
  let p = await venir({ date: "2026-10-05", annee: 2026, partie: "declaration" }), t = await texte(p, "Ce qui manque"); assert.match(t, /Septembre .*Terminer Octobre à décembre À clôturer après le dernier accueil de chaque mois/); assert.match(await texte(p, "Déclaration 2027, revenus de 2026"), /8 mois clôturés sur 12\. Rien à déclarer pour l'instant : .* au printemps 2027/); await p.close();
  p = await venir({ cas: "complete", annee: 2026, partie: "declaration" });
  await essai(p, "(etat.dossier = { ...etat.dossier, mois: etat.dossier.mois.map((m) => m.annee === 2026 && m.mois === 4 ? { ...m, indemnites: null } : m) }, null)"); t = await texte(p, "Ce qui manque"); assert.match(t, /Avril Un montant de la fiche de paie n'est pas saisi/); await bouton(p, "Ouvrir avril").click(); assert.equal(await saisie(p), "saisie 2026-04 bilan");
  await versAnnee(p, 2027, "declaration"); await bouton(p, "Ouvrir les Paramètres, SMIC").click(); await partieOuverte(p, "smic"); await p.close();
  p = await venir({ cas: "dix", annee: 2018, partie: "declaration" }); await essai(p, "(etat.dossier = { ...etat.dossier, smicAjoutes: [] }, null)"); await p.getByText("Aucun montant ne peut être donné : un SMIC manque.").waitFor(); assert.match(await texte(p, "Ce qui manque"), /SMIC 2018 Non connu/); assert.equal((await casesAffichees(p)).length, 0);
  await versAnnee(p, 2018, "mois"); assert.equal(net(await p.locator("#app tfoot .nombre").nth(1).innerText()), "non calculé"); await p.close();
});

// --- Justificatifs
test("justificatifs : photos par mois, bonne fenêtre, détail de l'année de src/core", async () => {
  const p = await venir({ annee: 2026, partie: "justificatifs" }), avant = await essai(p, "etat.saisie.cle");
  assert.match(await texte(p, "À garder"), /31 décembre 2029/); assert.match(await texte(p, "Photos des fiches de présence"), /Photos à compléter pour 12 mois/);
  await p.evaluate(`(async () => { const c = document.createElement("canvas"); c.width = c.height = 40; const o = new Uint8Array(await (await new Promise((r) => c.toBlob(r))).arrayBuffer()); for (const f of ["recto", "verso"]) await window.essai.etat.ecrirePhoto(2026, 5, f, o); await window.essai.etat.ecrirePhoto(2026, 6, "recto", o); })()`);
  const lignes = p.locator("#app .fiches li"); assert.equal(net(await lignes.nth(4).innerText()), "Mai Recto Verso Voir"); assert.equal(net(await lignes.nth(5).innerText()), "Juin Recto Verso : pas de photo Ajouter"); assert.match(await texte(p, "Photos des fiches de présence"), /pour 11 mois/);
  await bouton(p, "Voir : fiche de présence, mars 2026").count().then((n) => assert.equal(n, 0)); await bouton(p, "Ajouter : fiche de présence, juin 2026").click(); await p.getByRole("heading", { name: "Fiche de présence, juin 2026" }).waitFor(); await p.getByText("Recto enregistré. Il reste le verso.").waitFor(); await p.keyboard.press("Escape");
  assert.equal(await essai(p, "etat.saisie.cle"), avant, "le mois ouvert dans la page Saisie ne change pas"); assert.equal(await auFoyer(p), "Ajouter : fiche de présence, juin 2026");
  await p.locator("summary").click(); await p.locator("#app details table").first().waitFor(); await repos(p); const b = await essai<{ parEnfant: { joursPleins: number; joursPartiels: number; montant: number }[]; abattement: number }>(p, "essai.annee(2026)"), l = (await p.locator("#app details table").first().locator("tbody tr").allInnerTexts()).map(net);
  assert.equal(l.length, b.parEnfant.length); b.parEnfant.forEach((d, i) => { const x = l[i] ?? ""; assert.ok(x.includes(` ${d.joursPleins} ${d.joursPartiels}`) && x.endsWith(euros(d.montant)), x); });
  assert.ok(net(await p.locator("#app details tfoot").innerText()).endsWith(euros(b.abattement)));
  assert.deepEqual((await p.locator("#app details table").nth(1).locator("tbody tr").allInnerTexts()).map(net), ["1er janvier 2026 12,02 € 36,06 €", "1er juin 2026 12,31 € 36,93 €", "1er décembre 2026 12,51 € 37,53 €"]);
  await versAnnee(p, 2025, "justificatifs"); assert.equal(await bouton(p, /^Ajouter/).count(), 0, "année déclarée : consultation"); await p.close();
});

// --- Accès
test("clavier seul : de l'accueil à l'année déclarée", async () => {
  const p = await venir({ cas: "complete" });
  const jusqua = async (nom: string | RegExp) => { for (let k = 0; k < 60; k++) { await p.keyboard.press("Tab"); const f = await auFoyer(p); if (typeof nom === "string" ? f === nom : nom.test(f)) return; } assert.fail(`jamais atteint : ${nom}`); };
  await jusqua("Préparer la déclaration"); await p.keyboard.press("Enter"); await repos(p); assert.equal(await auFoyer(p), "Années");
  await jusqua(/Déclaration/); await p.keyboard.press("ArrowRight"); await p.getByRole("heading", { name: "À garder" }).waitFor(); assert.match(await auFoyer(p), /Justificatifs/); await p.keyboard.press("ArrowLeft");
  await jusqua(/Déclarant 1/); await p.keyboard.press("ArrowRight"); assert.match((await casesAffichees(p))[0] ?? "", /^1BJ/);
  await jusqua("Copier le montant de la case 1BJ"); await jusqua("J'ai fait ma déclaration"); await p.keyboard.press("Enter"); await jusqua("Oui, elle est envoyée"); await p.keyboard.press("Enter"); await message(p, /Année 2026 déclarée/); assert.equal(await auFoyer(p), "Déclaration 2027, revenus de 2026");
  await p.close();
});
test("double clic : la confirmation s'ouvre une fois et reste ouverte", async () => {
  const p = await venir({ cas: "complete", annee: 2026, partie: "declaration" }); await repos(p); await bouton(p, "J'ai fait ma déclaration").dblclick(); await p.waitForTimeout(100); await bouton(p, "Oui, elle est envoyée").waitFor(); assert.equal(await disque(p, "d.annees.find((a) => a.annee === 2026).declaree"), false);
  await bouton(p, "Oui, elle est envoyée").dblclick(); await message(p, /Année 2026 déclarée/); assert.equal(await p.locator("dialog[open]").count(), 0); await p.close();
});
/** Passe par tous les écrans du lot. */
async function tour(p: Page, juger: (quoi: string) => Promise<void>): Promise<void> {
  const voir = async (quoi: string) => { await repos(p); await juger(quoi); };
  await voir("accueil"); await versAnnee(p, 2026, "mois"); await voir("mois"); await versAnnee(p, 2026, "declaration"); await voir("pas prête"); await versAnnee(p, 2026, "justificatifs"); await p.locator("summary").click(); await voir("justificatifs");
  await versAnnee(p, 2025, "mois"); await voir("mois déclarés"); await bouton(p, "Autres années").click(); await voir("choix de l'année"); await p.keyboard.press("Escape");
  await essai(p, "etat.remplacer(essai.clore(etat.dossier, 2026, 12, 185040, 17000)).then(() => null)"); await versAnnee(p, 2026, "declaration"); await voir("prête"); await bouton(p, "Copier le montant de la case 1AJ").focus(); await voir("foyer"); await bouton(p, "J'ai fait ma déclaration").click(); await voir("confirmation"); await p.keyboard.press("Escape");
  await versAnnee(p, 2025, "declaration"); await essai(p, "(etat.dossier = { ...etat.dossier, smicAjoutes: [{ du: '2025-01-01', montant: 1100 }] }, null)"); await p.getByText("Écart avec le calcul").waitFor(); await voir("écart"); await bouton(p, "Rouvrir l'année 2025").click(); await voir("réouverture"); await p.keyboard.press("Escape");
  await essai(p, "(etat.aller('accueil'), null)"); await voir("accueil, à déclarer");
}
for (const [nom, o] of [["clair", {}], ["sombre", { sombre: true }], ["forcé clair", { force: true }], ["forcé sombre", { force: true, sombre: true }]] as const) test(`contraste : ${nom}`, async () => {
  const p = await venir(o);
  await tour(p, async (quoi) => { const dialogue = await p.locator("dialog[open]").count(), r = await contrastes(p, dialogue ? "dialog[open]" : "#app main"); assert.deepEqual(r.l, [], quoi); assert.ok(r.n >= 4, `${quoi} : ${r.n} mesures`); });
  await p.close();
});
for (const o of [{ largeur: 720, taille: "normale" }, { largeur: 720, taille: "grande" }, { largeur: 720, taille: "tres-grande" }, { largeur: 1000, taille: "tres-grande" }, { largeur: 1280, taille: "grande" }] as const) test(`${o.largeur} px, texte ${o.taille} : rien ne déborde, commandes assez grandes`, async () => {
  const p = await venir({ ...o, hauteur: 640 }); await tour(p, async (quoi) => { assert.deepEqual(await defauts(p), [], quoi); }); await p.close();
});
