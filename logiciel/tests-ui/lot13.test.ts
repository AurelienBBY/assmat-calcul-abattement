/** Week-end, situations montrées seulement si elles servent, cases selon l'employeur, indemnités comprises, agrément. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Dossier, ModuleRegle } from "../src/core/modele.ts";
import { atelier, repos } from "./atelier.ts";
import { boite, depasse, dossier, ferme, message, petites, souffler, type Fenetre } from "./lot8-outils.ts";

const a = atelier(), photos = process.env["PHOTOS"];
const photo = async (p: Page, nom: string): Promise<void> => { if (photos) await p.screenshot({ path: `${photos}/${nom}.png`, fullPage: true }); };
type Change = Partial<Pick<Dossier, "ficheEmployeur" | "enfants" | "mois">> & { modules?: readonly string[]; reglages?: Partial<Dossier["reglages"]> };
interface Lieu { page?: string; mois?: readonly [number, number]; etape?: string; partie?: string; largeur?: number; sombre?: boolean; taille?: "normale" | "grande" | "tres-grande" }
async function ouvrir(change: Change, o: Lieu = {}): Promise<Page> {
  const p = await a.ouvrir({ reduit: true, largeur: o.largeur ?? 1280, sombre: o.sombre ?? false, chemin: "/tests-ui/lot8.html" });
  await p.evaluate(async ([c, l]) => {
    const e = (window as unknown as Fenetre).etat, d = e.dossier, { modules, reglages, ...reste } = c;
    await e.remplacer({ ...d, ...reste, modules: modules ? modules.map((id): ModuleRegle => ({ id, actif: true, reglages: null })) : d.modules, reglages: { ...d.reglages, ...reglages, tailleTexte: l.taille ?? "normale" } });
    const x = e as unknown as { versMois(a: number, m: number, e: string): void; versAnnee(a: number, p: string): void };
    if (l.partie) e.versParametres(l.partie); else if (l.page === "annees") x.versAnnee(2025, "declaration"); else x.versMois(l.mois?.[0] ?? 2026, l.mois?.[1] ?? 12, l.etape ?? "presences");
  }, [change, o] as const);
  await repos(p); return p;
}
const b = (p: Page, n: string | RegExp) => p.getByRole("button", { name: n, exact: typeof n === "string" });
const entetes = (p: Page) => p.locator("thead th").evaluateAll((l) => l.map((x) => x.textContent?.replace(/\s+/g, "") ?? ""));

test("tableau : sans week-end, du lundi au vendredi ; avec le module, un samedi exceptionnel se note au clavier", async () => {
  const sans = await ouvrir({ reglages: { vueSaisie: "tableau" } }); assert.ok((await entetes(sans)).every((t) => !/^(sam|dim)/.test(t))); assert.equal((await entetes(sans)).length, 11, "1er au 15 décembre 2026"); await photo(sans, "tableau-sans");
  const p = await ouvrir({ modules: ["week-end"], reglages: { vueSaisie: "tableau" } }); assert.equal((await entetes(p)).filter((t) => /^(sam|dim)/.test(t)).length, 4); await photo(p, "tableau-avec");
  const c = p.getByRole("textbox", { name: /^Léa, samedi 12 décembre, arrivée/ }); await c.fill("9"); await c.press("Enter"); await p.keyboard.type("14"); await p.keyboard.press("Enter");
  const j = (await dossier(p)).mois.flatMap((m) => m.jours).find((x) => x.date === "2026-12-12"); assert.deepEqual(j?.presences.map((x) => (x.absent ? null : x.creneaux)), [[{ arrivee: 540, depart: 840 }]]);
  // Module éteint : ce samedi-là reste, lui seul.
  await p.evaluate(() => { const e = (window as unknown as Fenetre).etat; e.dossier = { ...e.dossier, modules: [{ id: "week-end", actif: false, reglages: null }] }; }); assert.equal((await entetes(p)).filter((t) => /^(sam|dim)/.test(t)).length, 4, "utilisé : encore actif");
});

test("semaine : sept jours avec le module, cinq sans ; à 720 px et en très grand, rien ne déborde", async () => {
  for (const [modules, n] of [[["semaine"], 5], [["semaine", "week-end"], 7]] as const) {
    const p = await ouvrir({ modules, reglages: { vueSaisie: "semaine" } }); await b(p, /^7–/).click(); assert.equal(await p.locator("[data-jour]").count(), n); await photo(p, `semaine-${n}`);
    if (n === 7) {
      await b(p, /^21–/).click();       await p.locator('[data-jour="2026-12-26"] > button').click(); await b(p, "Ajouter Tom ce jour-là").click(); assert.equal((await dossier(p)).mois.flatMap((m) => m.jours).find((x) => x.date === "2026-12-26")?.presences.length, 1);
      await b(p, /^Conforme/).click(); await message(p).filter({ hasText: "Il reste 1" }).waitFor(); // ses heures manquent encore
      const h = p.locator(".place-fiche input[type=text]"); await h.nth(0).fill("9"); await h.nth(0).press("Tab"); await h.nth(1).fill("14"); await h.nth(1).press("Tab"); await souffler(p);
      await b(p, /^Conforme/).click(); await p.getByText("Semaine du 1er au 6 décembre").waitFor(); assert.ok((await dossier(p)).mois.find((m) => m.annee === 2026 && m.mois === 12)?.semainesRelues.includes("2026-12-21" as never));
      await b(p, /^1–/).click(); assert.equal(await p.locator(".hors").count(), 1); assert.equal(await p.locator("[data-jour]").count(), 6, "1er décembre 2026, un mardi, au dimanche 6");
    }
  }
  for (const taille of ["normale", "tres-grande"] as const) for (const vueSaisie of ["semaine", "tableau"]) { const p = await ouvrir({ modules: ["semaine", "week-end"], reglages: { vueSaisie } }, { largeur: 720, taille }); assert.deepEqual((await depasse(p)).filter((x) => x.startsWith("page")), [], `${taille} ${vueSaisie}`); await photo(p, `etroit-${vueSaisie}-${taille}`); }
});

test("horaires : samedi et dimanche proposés avec le module, et le mois ouvert suit", async () => {
  const p = await ouvrir({}, { partie: "enfants" }); await b(p, "Changer les horaires de Tom").click(); assert.equal(await boite(p).getByRole("group", { name: "Jours d'accueil" }).getByRole("button").count(), 5); await p.keyboard.press("Escape"); await ferme(p);
  const q = await ouvrir({ modules: ["week-end"] }, { partie: "enfants" }); assert.equal(await q.locator(".enfant").first().locator("dl.semaine > div").count(), 7); await b(q, "Changer les horaires de Tom").click();
  await boite(q).getByRole("button", { name: "Samedi", exact: true }).click(); await boite(q).getByLabel(/partir du|changement/i).first().fill("01/01/2027"); await photo(q, "horaires"); assert.deepEqual(await depasse(q), []); assert.deepEqual(await petites(q), []);
  await souffler(q); await boite(q).getByRole("button", { name: "Enregistrer", exact: true }).click(); await souffler(q); await boite(q).getByRole("button").last().click(); await ferme(q);
  const d = await dossier(q), tom = d.enfants.find((e) => e.prenom === "Tom"); assert.deepEqual(tom?.horaires.at(-1)?.semaine[5], { arrivee: 510, depart: 990 }); assert.ok(d.mois.find((m) => m.annee === 2027)?.jours.some((j) => j.date === "2027-01-09"));
  await b(q, "Changer les horaires de Tom").focus(); await q.evaluate(() => { const e = (window as unknown as Fenetre).etat; e.dossier = { ...e.dossier, modules: [] }; }); assert.equal(await q.locator(".enfant").first().locator("dl.semaine > div").count(), 7, "un enfant vient le samedi : le module sert");
});

test("fiche d'un enfant : repas et salaire majoré seulement si le module est actif ou déjà utilisé", async () => {
  const lignes = (p: Page) => p.locator(".enfant").first().locator(".reglage b").allInnerTexts();
  const p = await ouvrir({ modules: [] }, { partie: "enfants" }); assert.deepEqual(await lignes(p), []); assert.equal(await p.getByText("Forfait des repas").count(), 0); await photo(p, "enfants-sans");
  const q = await ouvrir({ modules: ["salaire-majore", "repas-fournis"] }, { partie: "enfants" }); assert.deepEqual(await lignes(q), ["Repas", "Abattement"]);
  await q.evaluate(async () => { const e = (window as unknown as Fenetre).etat, d = e.dossier; await e.remplacer({ ...d, modules: [], enfants: d.enfants.map((x, i) => (i ? x : { ...x, repasFournis: [{ du: "2026-01-05" as never, au: null }] })) }); }); assert.deepEqual(await lignes(q), ["Repas"]); await q.getByText("Forfait des repas").waitFor();
});

test("accueil ponctuel : le mot de l'employeur, et rien si la situation ne sert pas", async () => {
  const parents = { fiche: "parents", type: "parents", indemnites: "a-part" } as const, sansRelais = await ouvrir({}).then(async (p) => (await dossier(p)).mois.map((m) => ({ ...m, jours: m.jours.map((j) => ({ ...j, presences: j.presences.filter((x) => x.qui.type === "enfant") })) })));
  const choix = async (p: Page): Promise<string[]> => { await b(p, "Ajouter").first().click(); return boite(p).locator(".choix b").allInnerTexts(); };
  assert.ok(!(await choix(await ouvrir({ modules: [], mois: sansRelais, reglages: { vueSaisie: "tableau" } }))).some((t) => /relais|ponctuel/i.test(t)));
  assert.ok((await choix(await ouvrir({ reglages: { vueSaisie: "tableau" } }))).includes("Accueil relais"));
  const p = await ouvrir({ ficheEmployeur: parents, reglages: { vueSaisie: "tableau" } }); assert.ok((await choix(p)).includes("Accueil ponctuel")); await p.keyboard.press("Escape"); await ferme(p); assert.doesNotMatch(await p.locator("main").innerText(), /relais/i); assert.match(await p.locator("table").innerText(), /ponctuel/);
});

test("déclaration : case selon l'employeur et le déclarant, gardé dans les réglages", async () => {
  const p = await ouvrir({}, { page: "annees" }); await p.getByText("Case").first().waitFor(); assert.match(await p.locator("main").innerText(), /1AJ/);
  // 2025 est déclarée : son déclarant ne se change plus, sauf à la rouvrir.
  await p.getByText("Déclarant 1, comme le jour de la déclaration.").waitFor(); assert.equal(await p.getByText("Déclarant 2", { exact: true }).count(), 0);
  const rouverte = (await dossier(p)).annees.map((x) => (x.declaree ? { ...x, declaree: false, montantsDeclares: null, employeurDeclare: null, declarantDeclare: null } : x)); await p.evaluate(async (annees) => { const e = (window as unknown as Fenetre).etat; await e.remplacer({ ...e.dossier, annees }); }, rouverte);
  await p.getByRole("group", { name: "Place de l'assistante maternelle sur la déclaration" }).getByText("Déclarant 2").click(); await message(p).waitFor();
  assert.equal((await dossier(p)).reglages.declarant, 2); const t = await p.locator("main").innerText(); assert.match(t, /1BJ/); assert.match(t, /1HA/); assert.match(t, /versé par des parents irait en 1BA/); assert.match(t, /1HH/);
  const q = await ouvrir({ ficheEmployeur: { fiche: null, type: "parents", indemnites: "a-part" } }, { page: "annees" }); await q.getByText("Case").first().waitFor();
  // 2025 est déclarée : elle garde sa case, sauf si elle a été déclarée pour des parents.
  assert.match(await q.locator("main").innerText(), /1AJ/); await q.evaluate(() => { const e = (window as unknown as Fenetre).etat; e.dossier = { ...e.dossier, annees: e.dossier.annees.map((x) => (x.declaree ? { ...x, employeurDeclare: "parents" as const } : x)) }; }); await q.getByText(/^La case 1AA vaut/).waitFor(); const u = await q.locator("main").innerText(); assert.match(u, /La case 1AA vaut pour un salaire versé par des parents/); assert.match(u, /irait en 1AJ/); assert.match(u, /1GA/); await photo(q, "cases-parents");
});

test("indemnités comprises : un seul montant demandé, rien à saisir pour clôturer ; un montant déjà saisi reste", async () => {
  const comprises = { fiche: null, type: "parents", indemnites: "comprises" } as const;
  const p = await ouvrir({ ficheEmployeur: comprises }, { etape: "salaire" }), champs = p.locator(".champs input"); assert.equal(await champs.count(), 1); await p.getByText("Un montant à recopier").waitFor(); await photo(p, "salaire-comprises"); assert.match(await p.locator("main").innerText(), /1\smontant à saisir/);
  await champs.fill("1850,40"); await champs.press("Enter"); await p.getByText("saisi", { exact: true }).first().waitFor(); assert.equal((await dossier(p)).mois.find((m) => m.annee === 2026 && m.mois === 12)?.indemnites, null);
  await b(p, /voir le bilan/).click(); await p.getByText("comprises dans le net imposable").waitFor(); assert.match(await p.locator("main").innerText(), /Net imposable, indemnités comprises/); await photo(p, "bilan-comprises");
  const q = await ouvrir({}, { etape: "salaire" }); await q.locator(".champs input").nth(1).fill("199,50"); await q.locator(".champs input").nth(1).press("Enter"); await dossier(q);
  await q.evaluate((f) => { const e = (window as unknown as Fenetre).etat; e.dossier = { ...e.dossier, ficheEmployeur: f }; }, comprises); assert.equal(await q.locator(".champs input").count(), 2); await q.locator(".champs input").nth(1).fill(""); await q.locator(".champs input").nth(1).press("Enter"); assert.equal(await q.locator(".champs input").count(), 2, "vidé : le champ ne disparaît pas sous les doigts");
});

test("agrément : nombre gardé, refus expliqué, vide = aucune alerte", async () => {
  const p = await ouvrir({}, { partie: "personne" }), c = p.getByLabel("Enfants accueillis en même temps"); assert.equal(await c.inputValue(), "4"); await photo(p, "agrement");
  await c.fill("15"); await c.press("Enter"); await p.getByText("Écrire un nombre de 1 à 12, ou laisser vide.").waitFor(); assert.equal((await dossier(p)).reglages.enfantsMax, 4);
  await c.fill("1"); await c.press("Enter"); await message(p).waitFor(); assert.equal((await dossier(p)).reglages.enfantsMax, 1); assert.equal(await p.getByText("Écrire un nombre de 1 à 12").count(), 0);
  const alerte = (n: number | null) => ouvrir({ reglages: { enfantsMax: n, vueSaisie: "jour" } }).then(async (x) => { await x.evaluate(() => { (window as unknown as { etat: { saisie: { jour: string } } }).etat.saisie.jour = "2026-12-10"; }); await x.getByRole("heading", { name: /jeudi 10/i }).waitFor(); return x.getByText(/enfants présents en même temps/).count(); });
  assert.ok((await alerte(1)) > 0); assert.equal(await alerte(null), 0);
  await c.fill(""); await c.press("Enter"); assert.equal((await dossier(p)).reglages.enfantsMax, null);
});
