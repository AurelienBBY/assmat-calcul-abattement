import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Dossier, Enfant, Jour } from "../src/core/modele.ts";
import { effetsEnfant, phrases, plages } from "../src/ui/parametres/effets.ts";
import { basculer, fauteEnfant, enfantNeuf, lirePeriodes, saisieDe, semaineDe, texteSemaine } from "../src/ui/parametres/enfant.ts";
import { changerHoraires, reporterEnfant } from "../src/core/horaires.ts";
import { dossierExemple } from "../src/exemple/exemple.ts";
import type { DateIso, Minutes } from "../src/core/types.ts";
import { atelier } from "./atelier.ts";
import { boite, dossier, ferme, foyer, message, parametres, souffler, type Fenetre } from "./lot8-outils.ts";
const a = atelier();
const bouton = (p: Page, n: string | RegExp) => p.getByRole("button", { name: n, exact: typeof n === "string" });
const champ = (p: Page, n: string) => boite(p).getByLabel(n, { exact: true });
const valider = async (p: Page, n = "Enregistrer") => { await souffler(p); await boite(p).getByRole("button", { name: n, exact: true }).click(); };
const trouver = (d: Dossier, n: string): Enfant => { const e = d.enfants.find((x) => x.prenom === n); assert.ok(e, n); return e; };
const presences = (d: Dossier, e: Enfant) => d.mois.flatMap((m) => m.jours).filter((j: Jour) => j.presences.some((q) => q.qui.type === "enfant" && q.qui.enfant === e.id)).map((j) => j.date as string);
const J = (t: string) => t as DateIso, M = (n: number) => n as Minutes;

test("effets annoncés = ce que src/core change, mois par mois", () => {
  const d = dossierExemple(J("2027-01-05")), tom = trouver(d, "Tom"), ctx = { ...d, aujourdhui: J("2027-01-05"), maintenant: "2027-01-05T10:00:00Z" };
  const c = { arrivee: M(500), depart: M(1000) }, apres = changerHoraires(tom, J("2026-12-10"), [c, c, c, c, c, null, null], ctx.maintenant), ctx2 = { ...ctx, enfants: d.enfants.map((e) => (e.id === tom.id ? apres : e)) }, e = effetsEnfant(d.mois, ctx2, tom), core = reporterEnfant(d.mois, ctx2, tom);
  assert.deepEqual(e.mois, core);
  for (const m of e.ouverts) { const v = d.mois.find((x) => x.annee === m.annee && x.mois === m.mois), n = core.find((x) => x.annee === m.annee && x.mois === m.mois); assert.deepEqual(m.changes, n?.jours.filter((j) => JSON.stringify(j) !== JSON.stringify(v?.jours.find((y) => y.date === j.date))).map((j) => j.date)); }
  assert.ok(e.ouverts[0]?.changes.every((x) => x >= "2026-12-10")); assert.equal(e.verrouilles.length, 0);
  // Depuis octobre : les mois clôturés sont nommés, sans jour changé ; validé : à relire.
  const loin = { ...ctx, enfants: d.enfants.map((x) => (x.id === tom.id ? changerHoraires(tom, J("2026-10-01"), [c, c, c, c, c, null, null], ctx.maintenant) : x)) }, l = phrases(effetsEnfant(d.mois.map((m) => (m.annee === 2027 ? { ...m, presencesValidees: true } : m)), loin, tom), () => "changent");
  assert.match(l.join("\n"), /Octobre et novembre 2026 : mois laissés clôturés, rien n'y change\./); assert.match(l.join("\n"), /Janvier 2027 : \d+\sjours changent\. Les présences de ce mois seront à relire\./); assert.match(l.join("\n"), /Décembre 2026 : .*1\sjour noté à la main ne change pas \(le 9\)/);
  assert.deepEqual(plages([{ annee: 2026, mois: 12 }, { annee: 2027, mois: 1 }, { annee: 2026, mois: 1 }, { annee: 2026, mois: 2 }, { annee: 2026, mois: 3 }]), ["janvier à mars 2026", "décembre 2026", "janvier 2027"]);
});

test("saisie d'une semaine et de périodes : aller-retour, bascule sans perte, chevauchements", () => {
  const c = { arrivee: M(480), depart: M(1020) }, d = { arrivee: M(540), depart: M(720) }, s = saisieDe([c, null, d, null, c, null, null]);
  assert.equal(s.differents, true); assert.deepEqual(semaineDe(s), [c, null, d, null, c, null, null]); assert.equal(texteSemaine(semaineDe(s)), "lundi 8h–17h, mercredi 9h–12h, vendredi 8h–17h");
  const un = basculer(s, false); assert.deepEqual(semaineDe(un), [c, null, c, null, c, null, null]); assert.deepEqual(basculer(un, true), s, "décoché par erreur, recoché : rien de perdu");
  assert.equal(fauteEnfant({ ...enfantNeuf(), prenom: "Léa", semaine: saisieDe([d, null, null, null, null, null, null]) }, [" LEA "])?.champ, "prenom");
  const p = (du: string | null, au: string | null) => ({ du: du as DateIso | null, au: au as DateIso | null }), lu = (...l: ReturnType<typeof p>[]) => { const r = lirePeriodes(l); return r.etat === "ok" ? r.periodes.map((x) => x.du) : r.faute.champ; };
  assert.deepEqual(lu(p("2026-05-01", null), p(null, null), p("2026-01-01", "2026-04-30")), ["2026-01-01", "2026-05-01"]);
  assert.equal(lu(p("2026-01-01", "2026-05-01"), p("2026-05-01", null)), "du-1"); assert.equal(lu(p("2026-01-01", null), p("2026-05-01", null)), "au-0"); assert.equal(lu(p(null, "2026-05-01")), "du-0"); assert.equal(lu(p("2026-05-01", "2026-04-01")), "au-0");
});

test("ajout avec une date passée : proposé pour les mois ouverts, refusé puis accepté, annulé", async () => {
  const p = await parametres(a, "enfants"), avant = await dossier(p);
  await bouton(p, "Ajouter un enfant").click(); await valider(p); await boite(p).getByText("Indiquer le prénom.").waitFor(); assert.equal(await p.evaluate(() => (document.activeElement as HTMLInputElement).labels?.[0]?.textContent), "Prénom");
  await champ(p, "Prénom").fill("Tom"); await champ(p, "Premier jour d'accueil").fill("3/11/2026"); await champ(p, "Arrivée").fill("9h"); await champ(p, "Départ").fill("16h"); await valider(p); await boite(p).getByText("« Tom » est déjà dans la liste").waitFor();
  await champ(p, "Prénom").fill("Zoé"); await valider(p); await valider(p, "Laisser ce mois clôturé"); await p.getByRole("dialog", { name: "Ajouter Zoé aux mois déjà remplis ?" }).waitFor();
  assert.match((await boite(p).getByRole("listitem").allInnerTexts()).join("|"), /^Décembre 2026 : \d+\sjours d'accueil à ajouter\.\|Janvier 2027 : \d+\sjours d'accueil à ajouter\.$/); assert.deepEqual(await dossier(p), avant);
  await valider(p, "Ne pas changer ces mois"); await ferme(p); let d = await dossier(p); assert.deepEqual(d.mois, avant.mois); assert.equal(trouver(d, "Zoé").premierJour, "2026-11-03"); assert.equal(await foyer(p), "Ajouter un enfant");
  await message(p).getByRole("button", { name: "Annuler" }).click(); d = await dossier(p); assert.notEqual(trouver(d, "Zoé").supprimeLe, null);
  await bouton(p, "Ajouter un enfant").click(); await champ(p, "Prénom").fill("Zoé B."); await champ(p, "Premier jour d'accueil").fill("3/11/2026"); await champ(p, "Arrivée").fill("9h"); await champ(p, "Départ").fill("16h"); await valider(p); await valider(p, "Laisser ce mois clôturé"); await valider(p, "Ajouter à ces mois"); await ferme(p);
  d = await dossier(p); const l = presences(d, trouver(d, "Zoé B.")); assert.ok(l.length > 20); assert.ok(l.every((x) => x >= "2026-12-01"));
  await message(p).getByRole("button", { name: "Annuler" }).click(); d = await dossier(p); assert.deepEqual(d.mois.map((m) => m.jours), avant.mois.map((m) => m.jours));
});

test("horaires changés en milieu de mois : comme src/core, brouillon abandonné, jours à la main gardés", async () => {
  const p = await parametres(a, "enfants"), avant = await dossier(p), tom = trouver(avant, "Tom");
  await bouton(p, "Changer les horaires de Tom").click(); await valider(p); await boite(p).getByText("Indiquer la date du changement.").waitFor();
  await champ(p, "À partir du").fill("10/12/2026"); await champ(p, "Arrivée").fill("8h20"); await valider(p, "Annuler"); await ferme(p); assert.deepEqual(await dossier(p), avant);
  await bouton(p, "Changer les horaires de Tom").click(); assert.equal(await champ(p, "Arrivée").inputValue(), "8h30"); await champ(p, "À partir du").fill("10/12/2026"); await champ(p, "Arrivée").fill("8h20"); await valider(p);
  await p.getByRole("dialog", { name: "Ce qui va changer" }).waitFor(); await valider(p); await ferme(p);
  const d = await dossier(p), attendu = await p.evaluate(([v, id]) => { const { core } = (window as unknown as Fenetre).essai as unknown as { core: typeof import("../src/core/horaires.ts") }, e = v.enfants.find((x) => x.id === id) as Enfant, c = { arrivee: 500 as Minutes, depart: 990 as Minutes }, n = core.changerHoraires(e, "2026-12-10" as DateIso, [c, c, c, c, c, null, null], "x"); return core.reporterEnfant(v.mois, { ...v, enfants: v.enfants.map((x) => (x.id === id ? n : x)), aujourdhui: "2027-01-05" as DateIso, maintenant: "x" }, e).map((m) => ({ ...m, modifieLe: "" })); }, [avant, tom.id] as const);
  assert.ok(attendu.length === 2); for (const m of attendu) assert.deepEqual({ ...d.mois.find((x) => x.annee === m.annee && x.mois === m.mois), modifieLe: "" }, m);
  assert.deepEqual(d.mois.filter((m) => m.cloture), avant.mois.filter((m) => m.cloture));
  // Retirer le changement remet les jours comme avant.
  await p.getByRole("region", { name: "Tom" }).getByText("Anciens horaires").click(); await bouton(p, /^Retirer le changement d'horaires de Tom/).click(); await valider(p, "Retirer"); await valider(p); await ferme(p); assert.deepEqual((await dossier(p)).mois.map((m) => m.jours), avant.mois.map((m) => m.jours));
});

test("départ : refusé dans un mois clôturé, accepté, repris ; suppression refusée puis acceptée ; panne", async () => {
  const p = await parametres(a, "enfants"), avant = await dossier(p), tom = trouver(avant, "Tom");
  await bouton(p, "Fin d'accueil de Tom").click(); await champ(p, "Dernier jour d'accueil").fill("15/10/2026"); await valider(p); await p.getByRole("dialog", { name: "Des mois clôturés sont concernés" }).getByText("Octobre et novembre 2026").waitFor(); assert.equal(await boite(p).getByRole("button", { name: /^Laisser/ }).count(), 0); await boite(p).getByRole("button", { name: "Retour" }).click(); assert.deepEqual(await dossier(p), avant);
  await champ(p, "Dernier jour d'accueil").fill("31/12/2026"); await valider(p); await boite(p).getByText(/^Janvier 2027 : \d+\sjours ne seront plus comptés/).waitFor(); await valider(p); await ferme(p);
  let d = await dossier(p); assert.equal(trouver(d, "Tom").dernierJour, "2026-12-31"); assert.ok(presences(d, tom).every((x) => x < "2027")); await p.getByText("2 enfants partis").click();
  await bouton(p, "Reprendre l'accueil de Tom").click(); await champ(p, "À partir du").fill("1/1/2027"); await valider(p, "Reprendre l'accueil"); await valider(p); await ferme(p); d = await dossier(p); assert.deepEqual(d.mois.map((m) => m.jours), avant.mois.map((m) => m.jours));
  await bouton(p, "Supprimer Léa").click(); await p.getByRole("dialog", { name: "Suppression impossible" }).waitFor(); assert.equal(await boite(p).getByRole("button", { name: "Supprimer", exact: true }).count(), 0); await valider(p, "Indiquer le dernier jour"); await p.getByRole("dialog", { name: "Dernier jour de Léa" }).waitFor(); await valider(p, "Annuler"); await ferme(p);
  await bouton(p, "Ajouter un enfant").click(); await champ(p, "Prénom").fill("Zoé"); await champ(p, "Premier jour d'accueil").fill("1/9/2027"); await champ(p, "Arrivée").fill("9h"); await champ(p, "Départ").fill("16h");
  await p.evaluate(() => { (window as unknown as Fenetre).essai.pannes.push("ecrireEnsemble"); }); await valider(p); await p.getByRole("alert").getByText("Non enregistré").waitFor(); assert.equal((await dossier(p)).enfants.some((e) => e.prenom === "Zoé"), false); assert.equal(await p.getByRole("region", { name: "Zoé" }).count(), 0);
  await bouton(p, "Ajouter un enfant").click(); await champ(p, "Prénom").fill("Zoé"); await champ(p, "Premier jour d'accueil").fill("1/9/2027"); await champ(p, "Arrivée").fill("9h"); await champ(p, "Départ").fill("16h"); await valider(p); await ferme(p);
  await bouton(p, "Supprimer Zoé").click(); await valider(p, "Supprimer"); await ferme(p); assert.notEqual(trouver(await dossier(p), "Zoé").supprimeLe, null); assert.equal(await p.getByRole("region", { name: "Zoé" }).count(), 0); assert.match(await foyer(p), /^Enfants accueillis/);
  await bouton(p, "Changer les horaires de Léa").click(); await boite(p).getByText("Horaires différents").click(); await bouton(p, "Pas d'accueil le lundi").focus(); await p.keyboard.press("Enter"); assert.equal(await p.evaluate(() => (document.activeElement as HTMLInputElement).labels?.[0]?.textContent), "Arrivée du lundi");
});

test("repas et salaire majoré : chevauchement, refus d'une année déclarée, confirmation des mois clôturés", async () => {
  const p = await parametres(a, "enfants"), avant = await dossier(p), total = () => p.evaluate(() => { const e = (window as unknown as Fenetre).essai; return [9, 10, 11].reduce((t, m) => t + e.abattement(2026, m), 0); }), ancien = await total();
  await bouton(p, "Abattement : modifier pour Léa").click(); await champ(p, "Du").fill("1/6/2025"); await valider(p); await p.getByRole("dialog", { name: "Changement impossible" }).getByText("L'année 2025 est déclarée").waitFor(); await valider(p, "Compris"); assert.deepEqual(await dossier(p), avant);
  await champ(p, "Du").fill("1/9/2026"); await bouton(p, "Ajouter une période").click(); await boite(p).getByRole("group", { name: "Période 2" }).getByLabel("Du", { exact: true }).fill("1/10/2026"); await valider(p); await boite(p).getByText("Indiquer la fin de la période du 1er septembre 2026").waitFor();
  await bouton(p, "Retirer la période 2").click(); await valider(p); await p.getByRole("dialog", { name: "Des mois clôturés vont changer" }).getByText("3 mois clôturés : septembre à novembre 2026").waitFor();
  const ligne = await boite(p).getByRole("row", { name: /Abattement/ }).getByRole("cell").allInnerTexts(); assert.deepEqual(await dossier(p), avant); await valider(p, "Annuler"); assert.equal(await champ(p, "Du").inputValue(), "01/09/2026", "le brouillon reste"); await valider(p); await valider(p, "Appliquer le changement"); await ferme(p);
  const nombre = (t: string | undefined) => Number((t ?? "").replace(/[^\d]/g, "")); assert.deepEqual(ligne.map(nombre), [ancien, await total()]); assert.deepEqual(trouver(await dossier(p), "Léa").salaireMajore, [{ du: "2026-09-01", au: null }]);
  await p.getByText("majoré (4 SMIC), depuis le 1er septembre 2026").waitFor();
  await bouton(p, "Repas : modifier pour Tom").click(); await champ(p, "Du").fill("1/11/2026"); await valider(p); await boite(p).getByRole("row", { name: /Repas à déclarer/ }).waitFor(); await valider(p, "Appliquer le changement"); await ferme(p); assert.equal(trouver(await dossier(p), "Tom").repasFournis.length, 1);
});
