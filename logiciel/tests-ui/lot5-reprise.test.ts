/** Défauts trouvés par le contrôle de la vague 2. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Locator, Page } from "playwright";
import type { DateIso, Id, Minutes } from "../src/core/types.ts";
import { atelier } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { etat, foyer, message, resume, saisie, type Fenetre } from "./lot5-outils.ts";
const a = atelier();
const boite = (p: Page) => p.getByRole("dialog");
/** Second clic au même endroit, comme une vraie souris. */
async function double(p: Page, l: Locator): Promise<void> {
  await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); assert.ok(b); const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await p.mouse.click(x, y); await p.waitForTimeout(120); await p.mouse.move(x, y); await p.mouse.down({ clickCount: 2 }); await p.mouse.up({ clickCount: 2 }); await p.waitForTimeout(150);
}
const absences = (p: Page, l: [string, string, string?][]) => p.evaluate((l) => { const e = (window as unknown as Fenetre).etat; e.dossier = { ...e.dossier, absences: [...e.dossier.absences, ...l.map(([du, au, motif], i) => ({ id: `z${i}` as Id, du: du as DateIso, au: au as DateIso, motif: (motif ?? "conges") as "conges", modifieLe: "x", supprimeLe: null }))] }; }, l);
const ouvrirListe = async (p: Page) => { await p.getByRole("button", { name: "Ajouter", exact: true }).click(); await boite(p).getByRole("button", { name: /^Absences de l'année/ }).click(); };
const lignes = (p: Page) => boite(p).getByRole("listitem").allInnerTexts().then((l) => l.map((t) => t.replace(/\s+/g, " ")));
const posees = (p: Page) => etat(p, (e) => e.dossier.absences.filter((x) => !x.supprimeLe && x.id.startsWith("z")).map((x) => `${x.du} ${x.au}`));

for (const vue of ["tableau", "jour"] as const) for (const [cas, date] of [["enfants partis", "2026-10-05"], ["aucun enfant", "2026-10-05"]] as const) test(`mois passé sans personne (${cas}), vue ${vue} : validé, salaire, clôturé`, async () => {
  const p = await saisie(a, { vue, date });
  await p.evaluate(async (aucun) => { const e = (window as unknown as Fenetre).etat; e.aller("accueil");
    await e.remplacer({ ...e.dossier, mois: [], absences: [], enfants: aucun ? [] : e.dossier.enfants.map((x) => ({ ...x, dernierJour: "2026-08-31" as DateIso })) }); e.saisie.ouvrir(2026, 9); e.aller("saisie"); }, cas === "aucun enfant");
  assert.equal(await p.getByRole("button", { name: /^Préremplir/ }).count(), 0);
  await p.getByRole("button", { name: "Valider les présences" }).click(); assert.equal(await etat(p, (e) => e.saisie.etape), "salaire");
  await p.getByLabel(/^(\d\. )?Net imposable/).first().fill("0"); await p.getByLabel(/IRF|Indemnités/).first().fill("0"); await p.keyboard.press("Tab");
  await p.getByRole("button", { name: /Bilan/ }).first().click(); await p.getByRole("button", { name: /^Clôturer/ }).first().click();
  const c = boite(p).getByRole("button", { name: /^Clôturer/ }); await p.waitForTimeout(100); if (await c.count()) await c.click();
  assert.equal(await etat(p, (e) => e.dossier.mois.find((m) => m.annee === 2026 && m.mois === 9)?.cloture), true); await p.close();
});
test("mois sans personne encore en cours : la phrase ne parle pas d'horaires préremplis", async () => {
  const p = await saisie(a); await p.evaluate(async () => { const e = (window as unknown as Fenetre).etat; e.aller("accueil"); await e.remplacer({ ...e.dossier, mois: [], enfants: e.dossier.enfants.map((x) => ({ ...x, dernierJour: "2026-08-31" as DateIso })) }); e.saisie.ouvrir(2027, 1); e.aller("saisie"); });
  await p.getByText(/^(Mois en cours.*)?(Encore|Validation possible)/).waitFor(); await p.close();
});

test("double clic sur « Retirer » : une seule absence part, la ligne garde sa place", async () => {
  const p = await saisie(a, { mois: [2027, 1] }); await absences(p, [["2027-02-08", "2027-02-10"], ["2027-03-08", "2027-03-10"], ["2027-04-12", "2027-04-14"]]);
  await ouvrirListe(p); await double(p, boite(p).getByRole("button", { name: /^Retirer/ }).first());
  assert.deepEqual(await posees(p), ["2027-02-08 2027-02-10", "2027-03-08 2027-03-10"]); assert.match((await lignes(p))[0] ?? "", /avril.*Retirée$/);
  // Même lentement, la souris n'a pas bougé : rien d'autre ne part.
  await p.waitForTimeout(700); const b = await boite(p).getByText("Retirée", { exact: true }).boundingBox(); assert.ok(b); await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); assert.equal((await posees(p)).length, 2);
  await boite(p).getByRole("button", { name: "Annuler" }).click(); assert.equal((await posees(p)).length, 3); assert.equal(await boite(p).getByText("Retirée", { exact: true }).count(), 0);
  await boite(p).getByRole("button", { name: /^Retirer.*mars/ }).focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(80); await p.keyboard.press("Enter"); assert.equal((await posees(p)).length, 2, "Entrée deux fois"); assert.equal((await contrastes(p)).l.length, 0); await p.close();
});
test("double clic sur les autres boutons remplacés par un autre", async () => {
  const p = await saisie(a);
  await p.evaluate(async () => { const e = (window as unknown as Fenetre).etat; e.aller("accueil"); await e.remplacer({ ...e.dossier, mois: e.dossier.mois.map((m) => (m.annee === 2026 && m.mois === 12 ? { ...m, jours: m.jours.filter((j) => !["2026-12-07", "2026-12-08"].includes(j.date)) } : m)) }); e.saisie.ouvrir(2026, 12); e.aller("saisie"); });
  await double(p, p.getByRole("button", { name: /^Lundi 7.*journée non saisie/ })); assert.match(await resume(p, "2026-12-07"), /Tom/); assert.equal(await resume(p, "2026-12-08"), "rien", "liste des points");
  for (const n of [/^Mardi 8.*non saisie/, /^Vendredi 18.*non saisie/]) await p.getByRole("button", { name: n }).click(); await p.getByRole("button", { name: /départ manquante/ }).click(); await p.keyboard.type("1630"); await p.keyboard.press("Enter"); await p.getByRole("button", { name: "Valider les présences" }).waitFor();
  assert.equal(await etat(p, (e) => e.saisie.etape), "presences");
  await p.getByRole("button", { name: "Ajouter", exact: true }).click(); await boite(p).getByRole("button", { name: /^Absence de l'assistante/ }).click(); await boite(p).getByLabel("Jour, ou premier jour", { exact: true }).fill("11/12"); await p.keyboard.press("Tab");
  await double(p, boite(p).getByRole("button", { name: "Enregistrer" })); await boite(p).getByText(/présences notées à la main/).waitFor(); assert.match(await resume(p, "2026-12-11"), /Léa 435/, "la confirmation reste à lire"); await p.close();
  const q = await saisie(a, { vue: "jour" }); await q.evaluate(() => { const e = (window as unknown as Fenetre).etat; e.dossier = { ...e.dossier, mois: e.dossier.mois.map((m) => (m.annee === 2026 && m.mois === 12 ? { ...m, jours: m.jours.filter((j) => j.date !== "2026-12-22") } : m)) }; });
  await double(q, q.getByRole("button", { name: /^Suivant à compléter/ })); assert.equal(await etat(q, (e) => e.saisie.jour), "2026-12-18"); await q.close();
});

test("second horaire vide : ignoré, et l'heure tapée va au bon horaire", async () => {
  const p = await saisie(a);
  await p.evaluate(async () => { const e = (window as unknown as Fenetre).etat, v = { arrivee: null, depart: null }, c = { arrivee: 480 as Minutes, depart: 1050 as Minutes }; e.aller("accueil");
    await e.remplacer({ ...e.dossier, mois: e.dossier.mois.map((m) => ({ ...m, jours: m.jours.map((j) => ({ ...j, presences: j.presences.map((x, i) => (i || x.absent ? x : j.date === "2026-12-07" ? { ...x, creneaux: [c, v] } : j.date === "2026-12-08" ? { ...x, creneaux: [v, c] } : x)) })) })) }); e.saisie.ouvrir(2026, 12); e.aller("saisie"); });
  for (const [j, d] of [["lundi 7", "07"], ["mardi 8", "08"]] as const) { const x = p.getByRole("textbox", { name: `Léa, ${j} décembre, arrivée`, exact: true }); assert.equal(await x.inputValue(), "8h"); assert.equal(await p.getByRole("button", { name: `Ouvrir ${j} décembre`, exact: true }).count(), 1, "pas « modifié »"); await x.click(); await p.keyboard.type("815"); await p.keyboard.press("Tab"); assert.match(await resume(p, `2026-12-${d}`), /495-1050/); assert.doesNotMatch(await resume(p, `2026-12-${d}`), /495-\?/); }
  await p.close();
});

for (const vue of ["tableau", "jour"] as const) test(`vider un mois puis le préremplir, vue ${vue}`, async () => {
  const p = await saisie(a, { vue, mois: [2027, 1] }), n = () => etat(p, (e) => e.dossier.mois.find((m) => m.annee === 2027 && m.mois === 1)?.jours.length ?? 0), avant = await n(); assert.ok(avant > 15);
  const b = p.getByRole("button", { name: "Vider ce mois…" }); await b.click(); await boite(p).getByText(`Les ${avant} jours notés seront effacés`).waitFor(); await boite(p).getByRole("button", { name: "Annuler", exact: true }).click(); assert.equal(await n(), avant);
  await b.click(); await boite(p).getByRole("button", { name: "Vider le mois" }).click(); assert.equal(await n(), 0); await p.getByRole("heading", { name: "Rien n'est encore noté en janvier 2027." }).waitFor(); await p.waitForTimeout(50); assert.match(await foyer(p), /^Préremplir le mois/); assert.deepEqual((await contrastes(p)).l, []);
  await message(p).getByRole("button", { name: "Annuler" }).click(); assert.equal(await n(), avant);
  await b.click(); await boite(p).getByRole("button", { name: "Vider le mois" }).click(); await p.getByRole("button", { name: /^Préremplir le mois/ }).click(); assert.equal(await n(), avant); assert.notEqual(await foyer(p), "", "le clavier n'est pas perdu"); await p.close();
});
test("mois passé vide : préremplissage proposé ; mois clôturé : rien à vider", async () => {
  const p = await saisie(a); await p.evaluate(async () => { const e = (window as unknown as Fenetre).etat; e.aller("accueil"); await e.remplacer({ ...e.dossier, mois: e.dossier.mois.filter((m) => m.annee !== 2026 || m.mois !== 10) }); e.saisie.ouvrir(2026, 10); e.aller("saisie"); });
  await p.getByText(/^Préremplir ce mois y note les horaires habituels et les absences enregistrées/).waitFor(); await p.getByRole("button", { name: /^Préremplir le mois \(2\d jours\)/ }).click(); assert.match(await resume(p, "2026-10-01"), /Tom/);
  await p.evaluate(() => { (window as unknown as Fenetre).etat.saisie.ouvrir(2026, 11); }); assert.equal(await p.getByRole("button", { name: "Vider ce mois…" }).count(), 0); await p.close();
});

test("absence posée en une fois, interrompue ou à cheval sur deux années : une ligne, un retrait", async () => {
  const p = await saisie(a, { mois: [2027, 1] }); await absences(p, [["2027-01-11", "2027-01-22", "formation"], ["2027-12-27", "2028-01-05"]]);
  await p.evaluate(() => { const e = (window as unknown as Fenetre).etat; e.dossier = { ...e.dossier, mois: e.dossier.mois.map((m) => (m.annee === 2027 && m.mois === 1 ? { ...m, jours: m.jours.map((j) => (j.date < "2027-01-11" || j.date > "2027-01-22" || j.date === "2027-01-13" ? j : { date: j.date, sansAccueil: j.date === "2027-01-20" ? "arret" as const : "formation" as const, confirme: false, presences: [], reunions: [] })) } : m)) }; });
  await ouvrirListe(p); const l = await lignes(p); assert.equal(l.length, 3); assert.match(l[0] ?? "", /^Congés \(CA\), 8 jours Du lundi 27 décembre 2027 au mercredi 5 janvier 2028/); assert.match(l[1] ?? "", /^Arrêt maladie/); assert.match(l[2] ?? "", /^Formation \(FO\), 8 jours Entre le lundi 11 janvier et le vendredi 22 janvier/);
  await boite(p).getByRole("button", { name: /^Retirer : Formation/ }).click(); await message(p).getByText(/Formation : 8\sjours retirés/).waitFor();
  for (const d of ["11", "12", "18", "22"]) assert.match(await resume(p, `2027-01-${d}`), /Tom/); assert.equal(await resume(p, "2027-01-20"), "sans accueil arret", "l'autre motif reste");
  await boite(p).getByRole("button", { name: /^Retirer : Congés/ }).click(); assert.deepEqual(await posees(p), ["2027-01-20 2027-01-20"]); await p.close();
});

test("couleur d'un enfant : la même que dans la fiche, malgré un enfant supprimé ; légende du tableau en bon français", async () => {
  const p = await saisie(a, { mois: [2026, 8] }); await p.evaluate(() => { const e = (window as unknown as Fenetre).etat, x = e.dossier.enfants[0]; if (x) e.dossier = { ...e.dossier, enfants: [{ ...x, id: "vieux" as Id, supprimeLe: "x" }, ...e.dossier.enfants] }; });
  const k = await p.locator("tbody.enfant").evaluateAll((l) => l.map((x) => [x.querySelector("th span")?.textContent, (x as HTMLElement).style.getPropertyValue("--k")])); assert.deepEqual(k[0], ["Léa", "var(--enfant-0)"]); assert.deepEqual(k[1], ["Tom", "var(--enfant-1)"]);
  assert.match(await p.locator("caption").innerText(), /^Présences d'août 2026/); await p.close();
});

for (const vue of ["tableau", "jour"] as const) test(`trois derniers jours du mois, vue ${vue} : la liste et l'en-tête s'accordent, le reste est nommé`, async () => {
  const p = await saisie(a, { vue, date: "2027-01-28" }); await p.evaluate(async () => { const e = (window as unknown as Fenetre).etat; e.aller("accueil"); await e.remplacer({ ...e.dossier, mois: e.dossier.mois.map((m) => (m.annee === 2027 ? { ...m, jours: m.jours.filter((j) => j.date < "2027-01-26" || j.date === "2027-01-28") } : m)) }); e.saisie.ouvrir(2027, 1); e.aller("saisie"); });
  const entete = p.getByRole("button", { name: /Présences.*à compléter/s }).first(); assert.match(await entete.innerText(), /2\sjours à compléter/);
  if (vue === "tableau") assert.equal(await p.getByRole("list", { name: "À compléter" }).getByRole("listitem").count(), 2); else await p.getByText("2 jours à compléter :").waitFor();
  await p.evaluate(async () => { const e = (window as unknown as Fenetre).etat, j = e.dossier.mois.flatMap((m) => m.jours).find((x) => x.date === "2027-01-28"); e.aller("accueil"); await e.remplacer({ ...e.dossier, mois: e.dossier.mois.map((m) => (m.annee === 2027 && j ? { ...m, jours: [...m.jours, { ...j, date: "2027-01-26" as DateIso }, { ...j, date: "2027-01-27" as DateIso }].sort((x, y) => (x.date < y.date ? -1 : 1)) } : m)) }); e.saisie.ouvrir(2027, 1); e.aller("saisie"); });
  await p.getByText("Avant de valider, compléter aussi ce jour : vendredi 29 janvier.").waitFor(); assert.equal(await p.getByRole("button", { name: "Valider les présences" }).count(), 0); await p.close();
});
