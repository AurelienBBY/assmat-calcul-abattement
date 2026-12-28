/** Lot 4 : semaine, tirage des horaires, fiche du jour. Sur le vrai App, avec l'exemple du 5 janvier 2027 (décembre 2026 à finir). */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Locator, Page } from "playwright";
import { abattementMois } from "../src/core/abattement.ts";
import { reglagesAnnee } from "../src/core/contexte.ts";
import { changerHeure, journeeHabituelle } from "../src/core/jour.ts";
import type { Jour, Mois } from "../src/core/modele.ts";
import { bareme } from "../src/core/smic.ts";
import type { DateIso, Id, Minutes } from "../src/core/types.ts";
import { dossierExemple } from "../src/exemple/exemple.ts";
import { montant } from "../src/ui/formats.ts";
import { atelier, repos, type Options } from "./atelier.ts";
import { contrastes } from "./contraste.ts";

const a = atelier(), LEA = "exemple-1", TOM = "exemple-2", h = (t: string): number => { const [x = 0, y = 0] = t.split("h").map(Number); return x * 60 + y; };
declare global { interface Window { etat: any; ecrits: number } } // l'état du logiciel, sans ses types dans le navigateur

async function saisie(jour: string | null, o: Options = {}): Promise<Page> {
  const p = await a.ouvrir({ chemin: "/tests-ui/lot4.html?app", hauteur: 1250, ...o, taille: "normale" });
  await p.evaluate(([d, taille]) => {
    const e = window.etat, vrai = e.enregistrer.bind(e); window.ecrits = 0;
    if (taille) e.dossier = { ...e.dossier, reglages: { ...e.dossier.reglages, tailleTexte: taille } };
    e.aller("saisie"); if (d) e.saisie.jour = d;
    e.enregistrer = (...x: unknown[]) => { window.ecrits++; return vrai(...x); };
  }, [jour, o.taille ?? null] as const);
  await p.locator(".grille").waitFor(); await repos(p);
  return p;
}
const jourDe = (p: Page, d: string): Promise<Jour> => p.evaluate((x) => window.etat.saisie.mois.jours.find((j: { date: string }) => j.date === x) ?? null, d);
const heures = async (p: Page, d: string, enfant = LEA): Promise<unknown> => { const q = (await jourDe(p, d)).presences.find((x) => x.qui.type === "enfant" && x.qui.enfant === enfant); return q && !q.absent ? q.creneaux.map((c) => [c.arrivee, c.depart]) : q; };
const ecrits = (p: Page): Promise<number> => p.evaluate(() => window.ecrits);
const poignee = (p: Page, d: string, champ: string, ligne = `e:${LEA}`, rang = 0): Locator => p.locator(`[data-bord="${d}|${ligne}|${rang}|${champ}"]`);
const centre = async (l: Locator): Promise<{ x: number; y: number }> => { await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); assert.ok(b); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const pxParHeure = (p: Page): Promise<number> => p.locator(".grille").evaluate((g) => g.querySelector(".corps")!.getBoundingClientRect().height / Number((g as HTMLElement).style.getPropertyValue("--n")));
const bouton = (p: Page, nom: string | RegExp): Locator => p.getByRole("button", { name: nom, exact: typeof nom === "string" });
const champ = (p: Page, nom: string): Locator => p.locator(".fiche").getByLabel(nom, { exact: true });
const actif = (p: Page): Promise<string> => p.evaluate(() => { const e = document.activeElement; return (e?.getAttribute("aria-label") ?? (e instanceof HTMLInputElement ? e.labels?.[0]?.textContent : e?.textContent) ?? e?.tagName ?? "").trim(); });

async function tirer(p: Page, l: Locator, dy: number): Promise<{ x: number; y: number }> {
  const c = await centre(l); await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x, c.y + dy / 2, { steps: 3 }); await p.mouse.move(c.x, c.y + dy, { steps: 3 });
  return { x: c.x, y: c.y + dy };
}

test("tirer le bas : rien n'est écrit avant le relâcher, une seule écriture, seule la barre change, puis « Annuler »", async () => {
  const p = await saisie("2026-12-10"), px = await pxParHeure(p), d = "2026-12-10";
  await p.evaluate(() => {
    const w = window as unknown as { touches: Set<string> }; w.touches = new Set();
    new MutationObserver((l) => { for (const m of l) { const e = m.target instanceof Element ? m.target : m.target.parentElement; w.touches.add(e?.closest(".barre, .place, [data-champ]") ? "attendu" : `${e?.tagName}.${e?.className}`); } }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  });
  const c = await centre(poignee(p, d, "depart")); await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x, c.y + 5);
  await p.waitForTimeout(50);
  await p.evaluate(() => { (window as unknown as { touches: Set<string> }).touches.clear(); });
  await p.mouse.move(c.x, c.y + px * 0.5, { steps: 8 }); await p.waitForTimeout(50);
  assert.deepEqual(await p.evaluate(() => [...(window as unknown as { touches: Set<string> }).touches]), ["attendu"]);
  assert.equal(await ecrits(p), 0); assert.deepEqual(await heures(p, d), [[h("8h"), h("17h30")]]);
  assert.match(await p.locator(".place").innerText(), /18h00/); assert.equal(await champ(p, "Léa, départ").inputValue(), "18h");
  await p.mouse.up();
  assert.equal(await ecrits(p), 1); assert.deepEqual(await heures(p, d), [[h("8h"), h("18h")]]);
  await bouton(p, "Annuler").click();
  assert.deepEqual(await heures(p, d), [[h("8h"), h("17h30")]]); assert.equal(await champ(p, "Léa, départ").inputValue(), "17h30");
});

test("tirer le haut, sur un autre jour que le jour choisi ; la semaine relue est à relire de nouveau", async () => {
  const p = await saisie("2026-12-01"), px = await pxParHeure(p), d = "2026-12-03";
  await bouton(p, "Conforme, semaine suivante").click(); await bouton(p, /^1–4 : .*, relue$/).click(); await repos(p);
  await tirer(p, poignee(p, d, "arrivee"), -px * 0.75); await p.mouse.up();
  assert.deepEqual(await heures(p, d), [[h("7h15"), h("17h30")]]); assert.equal(await bouton(p, /^1–4 : .*, à relire$/).count(), 1);
  assert.equal(await p.evaluate(() => window.etat.saisie.jour), d); assert.match(await p.locator(".fiche h2").innerText(), /3 décembre/);
});

test("arrivée et départ ne se croisent jamais, ni un autre horaire", async () => {
  const p = await saisie("2026-12-10"), d = "2026-12-10";
  await tirer(p, poignee(p, d, "arrivee"), 900); assert.match(await p.locator(".place").innerText(), /17h29/); await p.mouse.up();
  assert.deepEqual(await heures(p, d), [[h("17h29"), h("17h30")]]);
  await bouton(p, "Annuler").click(); await repos(p);
  await tirer(p, poignee(p, d, "depart"), -900); await p.mouse.up(); assert.deepEqual(await heures(p, d), [[h("8h"), h("8h01")]]);
  await bouton(p, "Annuler").click();
  await p.evaluate(([x, e]) => window.etat.saisie.changer((m: any) => ({ ...m, jours: m.jours.map((j: any) => (j.date !== x ? j : { ...j, presences: j.presences.map((q: any) => (q.qui.enfant === e ? { ...q, creneaux: [{ arrivee: 480, depart: 720 }, { arrivee: 840, depart: 1020 }] } : q)) })) })), [d, LEA] as const);
  await repos(p);
  await tirer(p, poignee(p, d, "depart"), 500); await p.mouse.up(); assert.deepEqual(await heures(p, d), [[480, 840], [840, 1020]]); await repos(p);
  // Deux horaires qui se touchent gardent chacun leur poignée.
  const haut = await poignee(p, d, "depart").boundingBox(); assert.ok(haut); await p.mouse.move(haut.x + haut.width / 2, haut.y + 2); await p.mouse.down(); await p.mouse.move(haut.x + haut.width / 2, haut.y - 30, { steps: 4 }); await p.mouse.up();
  const l = await heures(p, d) as number[][]; assert.ok((l[0]?.[1] ?? 0) < 840, "le premier départ a bougé"); assert.equal(l[1]?.[0], 840);
});

test("immobile : réglage à la minute ; puis − et + une minute, une écriture chacun", async () => {
  const p = await saisie("2026-12-10"), d = "2026-12-10", c = await centre(poignee(p, d, "depart"));
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.getByText("Réglage à la minute").waitFor();
  await p.mouse.move(c.x, c.y + 15, { steps: 5 }); assert.match(await p.locator(".place").innerText(), /17h33/); await p.mouse.up();
  assert.deepEqual(await heures(p, d), [[h("8h"), h("17h33")]]); assert.equal(await ecrits(p), 1);
  await bouton(p, "Léa, départ : 1 minute plus tard").click(); await bouton(p, "Léa, départ : 1 minute plus tard").click(); await bouton(p, "Léa, départ : 1 minute plus tôt").click();
  assert.deepEqual(await heures(p, d), [[h("8h"), h("17h34")]]); assert.equal(await ecrits(p), 4);
  assert.equal(await actif(p), "Léa, départ : 1 minute plus tôt");
  await p.keyboard.press("Escape"); await p.locator(".place").waitFor({ state: "detached" }); assert.match(await actif(p), /^jeudi 10 décembre/);
});

test("Échap abandonne ; un simple appui n'écrit rien ; relâcher hors de la fenêtre garde l'heure", async () => {
  const p = await saisie("2026-12-10"), d = "2026-12-10", px = await pxParHeure(p);
  await tirer(p, poignee(p, d, "depart"), px); await p.keyboard.press("Escape"); await p.mouse.move(300, 300); await p.mouse.up();
  assert.equal(await ecrits(p), 0); assert.deepEqual(await heures(p, d), [[h("8h"), h("17h30")]]); assert.equal(await champ(p, "Léa, départ").inputValue(), "17h30");
  await repos(p); await tirer(p, poignee(p, d, "depart"), 1); await p.mouse.up(); assert.equal(await ecrits(p), 0); assert.match(await p.locator(".place").innerText(), /17h30/);
  const c = await tirer(p, poignee(p, d, "depart"), px * 0.5); await p.mouse.move(-60, c.y, { steps: 4 }); await p.mouse.up();
  assert.deepEqual(await heures(p, d), [[h("8h"), h("18h")]]); assert.equal(await ecrits(p), 1);
  await p.mouse.move(c.x, c.y + 80); assert.equal(await champ(p, "Léa, départ").inputValue(), "18h", "le geste est bien fini");
});

test("départ manquant : la poignée est à l'heure habituelle ; un départ encore plus tard agrandit le tableau", async () => {
  const p = await saisie("2026-12-09"), d = "2026-12-09", ligne = `e:${TOM}`, px = await pxParHeure(p);
  const k = await centre(poignee(p, d, "depart", ligne)), corps = await p.locator(`[data-jour="${d}"] .corps`).boundingBox(); assert.ok(corps);
  assert.ok(Math.abs(k.y - (corps.y + (h("16h30") - 420) / 60 * px)) < 12);
  await tirer(p, poignee(p, d, "depart", ligne), 1); await p.mouse.up(); assert.equal(await ecrits(p), 0);
  await tirer(p, poignee(p, d, "depart", ligne), 400); await p.mouse.up(); assert.deepEqual(await heures(p, d, TOM), [[h("8h30"), h("19h")]]);
  await repos(p); assert.match(await p.locator(".axe").innerText(), /19h/); assert.equal(await p.locator(".grille").evaluate((g) => (g as HTMLElement).style.getPropertyValue("--n")), "13");
});

test("au doigt : premier appui pour choisir le jour, puis tirer ; deux doigts ne dérangent pas", async () => {
  const p = await saisie("2026-12-08"), cdp = await p.context().newCDPSession(p), d = "2026-12-10", px = await pxParHeure(p);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 }); await repos(p);
  const doigt = (type: "touchStart" | "touchMove" | "touchEnd", l: { x: number; y: number; id: number }[]) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: l });
  const glisser = async (): Promise<void> => {
    const b = await poignee(p, d, "depart").boundingBox(); assert.ok(b); const x = b.x + b.width / 2, y = b.y + b.height * 0.4;
    await doigt("touchStart", [{ x, y, id: 1 }]); for (let i = 1; i <= 6; i++) await doigt("touchMove", [{ x, y: y + px * i / 6, id: 1 }]);
    await doigt("touchStart", [{ x, y: y + px, id: 1 }, { x: 200, y: 300, id: 2 }]); await doigt("touchEnd", []);
  };
  await glisser(); assert.equal(await ecrits(p), 0, "jour non choisi : le doigt fait défiler");
  await p.evaluate(() => { window.scrollTo(0, 0); window.etat.saisie.jour = "2026-12-10"; }); await repos(p);
  await glisser(); assert.deepEqual(await heures(p, d), [[h("8h"), h("18h30")]]); assert.equal(await ecrits(p), 1);
});

test("un texte non compris n'est jamais perdu : ni tirage, ni changement de jour ou de semaine", async () => {
  const p = await saisie("2026-12-10");
  await champ(p, "Léa, départ").fill("dix-sept");
  await p.locator('[data-jour="2026-12-08"] > button').click({ position: { x: 20, y: 20 } }); assert.equal(await p.evaluate(() => window.etat.saisie.jour), "2026-12-10");
  await bouton(p, /^14–18/).click(); await bouton(p, "Jour suivant").click(); await tirer(p, poignee(p, "2026-12-10", "arrivee"), 60); await p.mouse.up();
  assert.equal(await p.evaluate(() => window.etat.saisie.jour), "2026-12-10"); assert.equal(await ecrits(p), 0);
  assert.equal(await champ(p, "Léa, départ").inputValue(), "dix-sept"); assert.equal(await actif(p), "Léa, départ");
});

test("clavier : Tab va d'une heure à l'autre et de jour en jour, puis à « Conforme » ; Maj+Tab revient", async () => {
  const p = await saisie("2026-12-09"), tab = async (n = 1) => { for (let i = 0; i < n; i++) await p.keyboard.press("Tab"); return actif(p); };
  await p.locator('[data-jour="2026-12-09"] > button').focus();
  await p.keyboard.press("ArrowLeft"); assert.match(await actif(p), /^mardi 8 décembre/); await p.keyboard.press("Home"); assert.match(await actif(p), /^lundi 7/); await p.keyboard.press("End"); assert.match(await actif(p), /^vendredi 11/);
  await p.keyboard.press("ArrowLeft"); await p.keyboard.press("ArrowLeft");
  assert.equal(await tab(), "Tom, arrivée"); assert.equal(await tab(), "Tom, départ");
  await p.keyboard.type("17h10"); assert.equal(await tab(), "Léa, arrivée"); // le 10, la proposition devenue inutile est sautée
  assert.deepEqual(await heures(p, "2026-12-09", TOM), [[510, 1030]]); assert.match(await p.locator(".fiche h2").innerText(), /10 décembre/);
  await p.keyboard.press("ArrowUp"); await p.keyboard.press("Shift+ArrowUp"); assert.deepEqual(await heures(p, "2026-12-10"), [[486, 1050]]); assert.equal(await actif(p), "Léa, arrivée");
  await p.keyboard.press("Shift+Tab"); assert.equal(await actif(p), "Tom, départ"); assert.match(await p.locator(".fiche h2").innerText(), /9 décembre/);
  assert.equal(await tab(8), "Tom, départ"); assert.match(await p.locator(".fiche h2").innerText(), /11 décembre/);
  assert.equal(await tab(), "Conforme, semaine suivante");
});

test("clavier : Entrée sur un jour ouvre toute sa fiche, chaque commande est atteinte", async () => {
  const p = await saisie("2026-12-09"); await p.locator('[data-jour="2026-12-09"] > button').focus(); await p.keyboard.press("Enter");
  assert.equal(await actif(p), "Mercredi 9 décembre");
  const vus: string[] = []; for (let i = 0; i < 16; i++) { await p.keyboard.press("Tab"); vus.push(await actif(p)); if (vus.at(-1)?.startsWith("Conforme")) break; }
  assert.deepEqual(vus, ["Jour suivant", "Présent", "Tom, arrivée", "Tom, départ", "Départ habituel : 16h30", "Ajouter Léa ce jour-là", "Réunion", "Relais", "Congés", "Arrêt maladie", "RTT", "Autre", "Conforme, semaine suivante"]);
});

test("le foyer ne se perd après aucune modification de la fiche", async () => {
  const p = await saisie("2026-12-09"), faire = async (nom: string | RegExp, attendu: string): Promise<void> => { await p.locator(".fiche").getByRole("button", { name: nom, exact: typeof nom === "string" }).focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(30); assert.equal(await actif(p), attendu, String(nom)); };
  await faire("Départ habituel : 16h30", "Tom, départ");
  await faire("Tom : ajouter un second horaire", "Tom, second horaire, arrivée"); await faire("Retirer le second horaire de Tom", "Tom, arrivée");
  await faire("Ajouter Léa ce jour-là", "Léa, arrivée"); assert.deepEqual(await heures(p, "2026-12-09"), [[null, null]]); await faire("Retirer Léa de cette journée", "Mercredi 9 décembre");
  await faire("Relais", "Prénom de l'enfant en relais"); assert.match(await p.locator(".alertes").innerText(), /prénom/); await p.keyboard.type("Zoé"); await p.keyboard.press("Tab"); assert.equal(await p.locator(".alertes").innerText(), "");
  await faire("Retirer Zoé de cette journée", "Mercredi 9 décembre");
  await faire("Réunion", "Réunion, début"); await p.keyboard.type("18"); await p.keyboard.press("Tab"); await p.keyboard.type("17h"); await p.keyboard.press("Enter");
  assert.match(await p.locator("section.reunion").innerText(), /La fin doit être après le début/); await faire("Retirer la réunion", "Mercredi 9 décembre");
  await faire("Congés", "Mercredi 9 décembre"); assert.equal((await jourDe(p, "2026-12-09")).sansAccueil, "conges"); await faire("Rétablir l'accueil", "Tom, arrivée");
  assert.deepEqual(await heures(p, "2026-12-09", TOM), [[510, 990]]);
  await p.locator('[data-jour="2026-12-18"]').waitFor({ state: "detached" }); await p.evaluate(() => { window.etat.saisie.jour = "2026-12-31"; }); await p.waitForTimeout(50);
  assert.equal(await bouton(p, "Jour suivant").isDisabled(), true); await faire("Rétablir l'accueil", "Léa, arrivée");
  assert.equal(await p.evaluate(() => window.etat.dossier.absences.find((x: { du: string }) => x.du === "2026-12-28").au), "2026-12-30", "la période prévue est raccourcie");
});

test("noter absent puis présent rend les heures d'avant ; « Remettre » revient à l'habitude", async () => {
  const p = await saisie("2026-12-11"), d = "2026-12-11", choix = (t: string) => p.locator('[data-ligne="e:exemple-1"]').getByText(t, { exact: true }).click();
  await choix("Malade"); assert.deepEqual(await heures(p, d), { qui: { type: "enfant", enfant: LEA }, absent: true, motif: "malade" }); assert.match(await p.locator('[data-ligne="e:exemple-1"]').innerText(), /Pas d'abattement/);
  await choix("Congé"); await choix("Présent"); assert.deepEqual(await heures(p, d), [[h("7h15"), h("18h")]]);
  await bouton(p, /remettre l'horaire habituel/).click(); assert.deepEqual(await heures(p, d), [[480, 1050]]); assert.equal(await p.locator(".fiche").getByText("Horaire habituel").count(), 2);
});

test("relecture : refusée avec le bon jour, puis corrigée, jusqu'aux présences validées et au salaire", async () => {
  const p = await saisie(null); // s'ouvre sur la première semaine à relire
  assert.match(await p.locator("[data-semaine]").innerText(), /du 1er au 4 décembre/);
  await bouton(p, "Conforme, semaine suivante").click(); assert.match(await actif(p), /du 7 au 11 décembre/); assert.equal(await bouton(p, /^1–4 : .*relue$/).count(), 1);
  await p.evaluate(() => { window.etat.saisie.jour = "2026-12-07"; });
  await bouton(p, "Conforme, semaine suivante").click(); await p.getByText("Il reste 1 jour à compléter dans cette semaine.").waitFor();
  assert.equal(await p.evaluate(() => window.etat.saisie.jour), "2026-12-09"); assert.equal(await actif(p), "Départ habituel : 16h30");
  await p.keyboard.press("Enter"); await bouton(p, "Conforme, semaine suivante").click(); assert.match(await actif(p), /du 14 au 18 décembre/); await p.waitForTimeout(30);
  assert.equal(await p.evaluate(() => window.etat.saisie.jour), "2026-12-18"); await p.waitForTimeout(550); await bouton(p, "Conforme, semaine suivante").click(); await p.waitForTimeout(30);
  assert.equal(await actif(p), "Journée habituelle"); await p.keyboard.press("Enter");
  await bouton(p, "Conforme, semaine suivante").click(); await p.waitForTimeout(550); await bouton(p, "Conforme, semaine suivante").click(); assert.match(await actif(p), /du 28 au 31 décembre/);
  await bouton(p, "Conforme, terminer les présences").click(); await p.getByText("Présences validées. Étape suivante : le salaire.").waitFor();
  assert.equal(await p.evaluate(() => window.etat.saisie.etape), "salaire"); assert.match(await bouton(p, /^Présences/).innerText(), /validées/);

  // Le même mois, complété directement par src/core.
  const d = dossierExemple("2027-01-05" as DateIso), ctx = { ...d, aujourdhui: "2027-01-05" as DateIso, maintenant: "" };
  let m = d.mois.find((x) => x.annee === 2026 && x.mois === 12) as Mois;
  m = journeeHabituelle(changerHeure(m, ctx, "2026-12-09" as DateIso, { type: "enfant", enfant: TOM as Id }, 0, "depart", 990 as Minutes), ctx, "2026-12-18" as DateIso);
  const fait = await p.evaluate(() => window.etat.saisie.mois) as Mois; assert.equal(fait.presencesValidees, true); assert.deepEqual(fait.jours, m.jours);
  assert.equal(montant(abattementMois(fait, reglagesAnnee(d.annees, 2026, ""), d.enfants, bareme(d.smicAjoutes))).replace(/\s/g, " "), "1 313,55 €");
});

// --- Défauts relevés par le contrôle de la vague 2
/** Les deux clics d'une main, au même endroit : `systeme` = compté comme double par l'ordinateur. */
async function doubler(p: Page, l: Locator, systeme = true): Promise<void> {
  const c = await centre(l); await p.mouse.click(c.x, c.y); await p.waitForTimeout(130); await p.mouse.down({ clickCount: systeme ? 2 : 1 }); await p.mouse.up({ clickCount: systeme ? 2 : 1 }); await p.waitForTimeout(100);
}
const poser = (p: Page, d: string, code: string): Promise<void> => p.evaluate(([x, f]) => { const c = (arrivee: number | null, depart: number | null) => ({ arrivee, depart }), r = (prenom: string, a: number, b: number) => ({ qui: { type: "relais", prenom, ancienId: null }, absent: false, creneaux: [c(a, b)] }), g = new Function("j", "c", "r", `return ${f}`);
  window.etat.saisie.changer((m: any) => ({ ...m, jours: m.jours.map((j: any) => (j.date === x ? { ...j, ...g(j, c, r) } : j)) })); }, [d, code] as const);
const resume = async (p: Page, d: string): Promise<string> => { const j = await jourDe(p, d); return [...j.presences.flatMap((x) => (x.qui.type === "relais" ? [x.qui.prenom] : [])), ...j.reunions.map((x) => String(x.arrivee))].join(" "); };
const DEUX = '({ presences: [...j.presences, r("Nino", 540, 1020), r("Zoé", 600, 900)], reunions: [c(1080, 1140), c(1200, 1260)] })';

for (const systeme of [true, false]) test(`double clic (${systeme ? "compté par l'ordinateur" : "deux clics rapprochés"}) : un seul effet`, async () => {
  const p = await saisie("2026-12-08"), d = "2026-12-08"; await poser(p, d, DEUX); await repos(p);
  await doubler(p, bouton(p, "Retirer Nino de cette journée"), systeme); assert.equal(await resume(p, d), "Zoé 1080 1200"); assert.equal(await actif(p), "Mardi 8 décembre");
  await p.waitForTimeout(550); await doubler(p, bouton(p, "Retirer la réunion").first(), systeme); assert.equal(await resume(p, d), "Zoé 1200");
  await p.waitForTimeout(550); await doubler(p, bouton(p, "Léa : ajouter un second horaire"), systeme); assert.equal((await heures(p, d) as unknown[]).length, 2); assert.equal(await actif(p), "Léa, second horaire, arrivée");
  await p.waitForTimeout(550); await doubler(p, bouton(p, "Congés"), systeme); assert.equal((await jourDe(p, d)).sansAccueil, "conges"); assert.equal(await actif(p), "Mardi 8 décembre");
  await p.evaluate(() => { window.etat.saisie.jour = "2026-12-01"; }); await p.waitForTimeout(550);
  await doubler(p, bouton(p, "Conforme, semaine suivante"), systeme); assert.deepEqual(await p.evaluate(() => window.etat.saisie.mois.semainesRelues), ["2026-11-30"]); assert.match(await actif(p), /du 7 au 11/);
  // Les boutons faits pour être pressés plusieurs fois comptent chaque clic.
  await p.evaluate(() => { window.etat.saisie.jour = "2026-12-10"; }); await p.waitForTimeout(550); await doubler(p, bouton(p, "Léa, départ : 15 minutes plus tard"), systeme); assert.deepEqual(await heures(p, "2026-12-10"), [[480, 1080]]);
});

test("double clic sur la dernière semaine : rien n'est pressé dans l'étape Salaire", async () => {
  const p = await saisie("2026-12-28"); await p.evaluate(() => { const o = window.etat.saisie; o.changer((m: any) => ({ ...m, jours: m.jours.map((j: any) => (j.date === "2026-12-09" ? { ...j, presences: [{ ...j.presences[0], creneaux: [{ arrivee: 510, depart: 990 }] }] } : j)).concat({ date: "2026-12-18", sansAccueil: "autre", confirme: false, presences: [], reunions: [] }).sort((x: any, y: any) => (x.date < y.date ? -1 : 1)), semainesRelues: ["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21"] })); });
  const avant = await ecrits(p); await doubler(p, bouton(p, "Conforme, terminer les présences")); assert.equal(await p.evaluate(() => window.etat.saisie.etape), "salaire"); assert.equal(await ecrits(p), avant + 1);
});

test("clavier : Entrée maintenue n'agit qu'une fois ; chaque appui distinct compte", async () => {
  const p = await saisie("2026-12-08"), d = "2026-12-08"; await bouton(p, "Relais").focus();
  await p.keyboard.down("Enter"); await p.keyboard.down("Enter"); await p.keyboard.down("Enter"); await p.keyboard.up("Enter"); await p.waitForTimeout(50); assert.equal((await jourDe(p, d)).presences.length, 3);
  await poser(p, d, DEUX); await bouton(p, "Retirer Nino de cette journée").focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(30); await bouton(p, "Retirer Zoé de cette journée").focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(30);
  assert.equal((await resume(p, d)).trim(), "1080 1200", "deux retraits voulus");
});

test("un texte incompris retient tout retrait, et reste attaché à son champ", async () => {
  const p = await saisie("2026-12-08"), d = "2026-12-08"; await poser(p, d, DEUX);
  for (const [nom, action] of [["Nino, arrivée", "Retirer Nino de cette journée"], ["Zoé, arrivée", "Retirer Nino de cette journée"], ["Tom, départ", "Congés"], ["Tom, départ", "Relais"]] as const) {
    await champ(p, nom).fill("8h5"); await bouton(p, action).click(); await p.waitForTimeout(30);
    assert.equal(await resume(p, d), "Nino Zoé 1080 1200", action); assert.equal(await actif(p), nom); assert.equal(await champ(p, nom).inputValue(), "8h5"); await p.keyboard.press("Escape"); await p.waitForTimeout(520);
  }
  await champ(p, "Tom, départ").fill("8h5"); await p.locator('[data-ligne="e:exemple-2"]').getByText("Malade").click(); assert.deepEqual(await heures(p, d, TOM), [[510, 990]]); assert.equal(await champ(p, "Tom, départ").inputValue(), "8h5"); await p.keyboard.press("Escape");
  // Retrait venu d'ailleurs (« Annuler ») pendant une frappe : le texte ne passe pas à un autre.
  await champ(p, "Zoé, arrivée").fill("8h5"); await champ(p, "Réunion, début").nth(1).fill("9h5"); await poser(p, d, "({ presences: j.presences.filter((x) => x.qui.prenom !== 'Nino'), reunions: j.reunions.slice(1) })"); await p.waitForTimeout(30);
  assert.equal(await champ(p, "Zoé, arrivée").inputValue(), "8h5"); assert.equal(await champ(p, "Réunion, début").inputValue(), "9h5");
  await champ(p, "Zoé, arrivée").fill("8h5"); await poser(p, d, "({ presences: [...j.presences.slice(0, 2), r('Nina', 500, 600), r('Lou', 540, 700)] })"); await p.waitForTimeout(30); assert.equal(await champ(p, "Nina, arrivée").inputValue(), "8h20");
});

test("mois sans aucune saisie : proposé comme dans les autres vues, puis prérempli", async () => {
  const p = await saisie(null); await p.evaluate(() => { window.etat.saisie.ouvrir(2027, 4); }); await repos(p); assert.equal(await p.locator(".grille, .fiche").count(), 0);
  await p.getByRole("button", { name: /^Préremplir le mois/ }).focus(); await p.keyboard.press("Enter"); await p.locator(".grille").waitFor(); await p.waitForTimeout(50); assert.match(await actif(p), /^Semaine du 1er au 2 avril/);
});

test("jour oublié : un relais ou une réunion s'ajoute avec les présences habituelles, et c'est dit", async () => {
  for (const nom of ["Relais", "Réunion"]) {
    const p = await saisie("2026-12-18"), d = "2026-12-18"; await bouton(p, nom).click(); await p.getByText(/, avec les présences habituelles de ce jour\.$/).waitFor();
    assert.deepEqual([await heures(p, d), await heures(p, d, TOM)], [[[480, 1050]], [[510, 990]]]); await bouton(p, "Annuler").click(); assert.equal(await jourDe(p, d), null); await p.close();
  }
});

test("second horaire laissé vide : ni lu, ni dessiné, ni signalé ; il ressert ensuite", async () => {
  const p = await saisie("2026-12-08"), d = "2026-12-08"; await bouton(p, "Léa : ajouter un second horaire").click();
  assert.doesNotMatch(await p.locator(`[data-jour="${d}"] > button`).getAttribute("aria-label") ?? "", /manquant|modifié/); assert.equal(await p.locator(`[data-jour="${d}"] .barre`).count(), 2); assert.equal(await p.locator(".fiche .etat").innerText(), "Comme d'habitude");
  await bouton(p, "Jour suivant").click(); await bouton(p, "Jour précédent").click(); assert.equal(await champ(p, "Léa, second horaire, arrivée").count(), 0);
  await bouton(p, "Léa : ajouter un second horaire").click(); assert.equal((await heures(p, d) as unknown[]).length, 2); await p.waitForTimeout(30); assert.equal(await actif(p), "Léa, second horaire, arrivée");
  await champ(p, "Léa, arrivée").fill(""); await champ(p, "Léa, départ").fill(""); await champ(p, "Léa, second horaire, arrivée").fill("9h"); await champ(p, "Léa, second horaire, départ").fill("12h"); await p.keyboard.press("Enter"); await p.waitForTimeout(30);
  assert.match(await p.locator(`[data-jour="${d}"] > button`).getAttribute("aria-label") ?? "", /Léa 9h à 12h, Tom/); assert.equal(await p.locator(`[data-jour="${d}"] .barre`).count(), 2);
});

test("« Il reste un jour à compléter » s'efface une fois la semaine complétée ou quittée", async () => {
  const p = await saisie("2026-12-07"), texte = p.getByText("Il reste 1 jour à compléter dans cette semaine.");
  await bouton(p, "Conforme, semaine suivante").click(); await texte.waitFor(); await bouton(p, /^21–25/).click(); await texte.waitFor({ state: "detached", timeout: 1000 });
  await p.evaluate(() => { window.etat.saisie.jour = "2026-12-07"; }); await p.waitForTimeout(550); await bouton(p, "Conforme, semaine suivante").click(); await texte.waitFor(); await bouton(p, "Départ habituel : 16h30").click(); await texte.waitFor({ state: "detached", timeout: 1000 });
});

test("deux réunions qui se chevauchent : côte à côte, chacune se tire", async () => {
  const p = await saisie("2026-12-08"), d = "2026-12-08"; await poser(p, d, "({ reunions: [c(1080, 1170), c(1110, 1200)] })"); await repos(p);
  const [a1, b1] = [await p.locator(".barre.reunion").nth(0).boundingBox(), await p.locator(".barre.reunion").nth(1).boundingBox()]; assert.ok(a1 && b1); assert.ok(a1.x + a1.width <= b1.x + 1);
  await tirer(p, poignee(p, d, "depart", "heures-sup", 0), 40); await p.mouse.up(); assert.ok(((await jourDe(p, d)).reunions[0]?.depart ?? 0) > 1080); assert.equal((await jourDe(p, d)).reunions[1]?.arrivee, 1110);
});

test("semaine en cours : ni « à venir », ni relecture proposée", async () => {
  const p = await saisie(null); await p.evaluate(() => { window.etat.saisie.ouvrir(2027, 1, "presences", "2027-01-05"); }); await repos(p);
  assert.match(await p.locator(".titre .doux").innerText(), /^Semaine en cours\./); assert.equal(await bouton(p, /^4–8 : .*, en cours$/).count(), 1); assert.equal(await bouton(p, /^11–15 : .*, à venir$/).count(), 1); assert.equal(await bouton(p, /^Conforme/).count(), 0);
});

test("tirer sur un autre jour depuis un champ garde le clavier", async () => {
  const p = await saisie("2026-12-10"); await champ(p, "Léa, arrivée").click(); await tirer(p, poignee(p, "2026-12-08", "depart"), 40); await p.mouse.up(); assert.match(await actif(p), /^mardi 8 décembre/);
});

test("plusieurs réglages dans la bulle : « Annuler » rend l'heure d'avant la bulle", async () => {
  const p = await saisie("2026-12-10"), d = "2026-12-10"; await tirer(p, poignee(p, d, "depart"), 40); await p.mouse.up();
  for (let i = 0; i < 3; i++) await bouton(p, "Léa, départ : 1 minute plus tard").click(); assert.equal(await ecrits(p), 4);
  await bouton(p, "Annuler").click(); assert.deepEqual(await heures(p, d), [[480, 1050]]); assert.match(await p.locator(".place").innerText(), /17h30/);
  // Un nouveau réglage ne remonte pas au-delà d'une saisie faite entre-temps.
  await bouton(p, "Léa, départ : 1 minute plus tard").click(); await p.evaluate(() => window.etat.saisie.changer((m: any) => ({ ...m, indemnites: 100 }))); await bouton(p, "Léa, départ : 1 minute plus tard").click(); await bouton(p, "Annuler").click();
  assert.deepEqual(await heures(p, d), [[480, 1051]]); assert.equal(await p.evaluate(() => window.etat.saisie.mois.indemnites), 100);
});

test("semaine à venir : pas de relecture proposée ; « Arrêter ici » ramène à l'accueil", async () => {
  const p = await saisie(null); await p.evaluate(() => { window.etat.saisie.ouvrir(2027, 1); }); await repos(p);
  await bouton(p, /^11–15/).click(); await p.getByText("Relecture possible après le dernier accueil de la semaine.").waitFor(); assert.equal(await bouton(p, /^Conforme/).count(), 0);
  await bouton(p, "Arrêter ici").click(); await p.getByText("Reprise prévue : semaine du 11 au 15 janvier.").waitFor(); assert.equal(await p.evaluate(() => window.etat.page), "accueil");
});

test("férié et samedi : une journée travaillée s'ajoute, le samedi vidé disparaît sans perdre l'écran", async () => {
  const p = await saisie("2026-12-25"); assert.match(await p.locator(".fiche .haut").innerText(), /Férié : Noël/);
  await bouton(p, "Saisir une journée travaillée").click(); assert.equal((await jourDe(p, "2026-12-25")).presences.length, 2);
  await p.evaluate(() => { const o = window.etat.saisie; o.changer((m: any) => ({ ...m, jours: [...m.jours, { date: "2026-12-12", sansAccueil: null, confirme: false, presences: [], reunions: [{ arrivee: 540, depart: 600 }] }].sort((x, y) => (x.date < y.date ? -1 : 1)) })); o.jour = "2026-12-12"; });
  await p.locator('[data-jour="2026-12-12"]').waitFor(); assert.equal(await p.locator(".jour").count(), 6);
  await bouton(p, "Retirer la réunion").click(); await p.locator('[data-jour="2026-12-12"]').waitFor({ state: "detached" }); assert.equal(await p.evaluate(() => window.etat.saisie.jour), "2026-12-11"); assert.notEqual(await actif(p), "BODY");
});

test("mois clôturé : tout se lit, rien ne se change", async () => {
  const p = await saisie(null); await p.evaluate(() => { window.etat.saisie.ouvrir(2026, 11, "presences", "2026-11-10"); }); await repos(p);
  assert.equal(await p.locator(".poignee, .vue input, .fin").count(), 0);
  assert.deepEqual(await p.locator(".fiche button").evaluateAll((l) => l.map((b) => b.getAttribute("aria-label"))), ["Jour précédent", "Jour suivant"]);
  assert.match(await p.locator(".fiche").innerText(), /8h – 17h30/);
  await bouton(p, "Jour suivant").click(); assert.match(await p.locator(".fiche h2").innerText(), /11 novembre/); assert.equal(await actif(p), "Jour suivant");
  await p.locator('[data-jour="2026-11-12"] > button').click(); assert.equal(await ecrits(p), 0);
});

/** Le jour le plus rempli : 6 h à 21 h, six enfants, deux horaires, un départ manquant, une réunion pendant l'accueil. */
const charger = (p: Page): Promise<void> => p.evaluate(() => {
  const o = window.etat.saisie, c = (x: number | null, y: number | null) => ({ arrivee: x, depart: y }), r = (prenom: string, ...creneaux: unknown[]) => ({ qui: { type: "relais", prenom, ancienId: null }, absent: false, creneaux });
  o.changer((m: any) => ({ ...m, jours: [...m.jours.map((j: any) => (j.date === "2026-12-10" ? { ...j, reunions: [c(840, 900)], presences: [{ ...j.presences[0], creneaux: [c(360, 1050)] }, { ...j.presences[1], creneaux: [c(510, 1260)] }, r("Marie-Emmanuelle", c(480, 720), c(720, 900)), r("Nino", c(540, 1020)), r("", c(500, 560)), r("Zoé", c(500, null))] }
    : j.date === "2026-12-08" ? { ...j, presences: [{ qui: j.presences[0].qui, absent: true, motif: "malade" }, j.presences[1]] } : j.date === "2026-12-07" ? { ...j, sansAccueil: "rtt", presences: [] } : j)), { date: "2026-12-12", sansAccueil: null, confirme: false, presences: [], reunions: [c(540, 600)] }].sort((x: any, y: any) => (x.date < y.date ? -1 : 1)) }));
  o.jour = "2026-12-10";
});
for (const o of [{}, { sombre: true }, { force: true }, { largeur: 720 }, { largeur: 720, taille: "grande" }, { largeur: 720, taille: "tres-grande", sombre: true }, { taille: "tres-grande" }] satisfies Options[])
  test(`contraste, débordement et tailles : ${JSON.stringify(o)}`, async () => {
    const p = await saisie("2026-12-09", o); await charger(p); await repos(p);
    assert.match(await p.locator(".alertes").innerText(), /5 enfants présents en même temps/);
    for (const jour of ["2026-12-10", "2026-12-09", "2026-12-07"]) {
      await p.evaluate((d) => { window.etat.saisie.jour = d; }, jour); await repos(p);
      const c = await contrastes(p, ".vue"); assert.ok(c.n > 40); assert.deepEqual(c.l, []);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "défilement horizontal");
      assert.deepEqual(await p.evaluate(() => {
        const l: string[] = []; for (const z of document.querySelectorAll(".fiche, .enfant, .reunion, .autre, .haut, .fin, .titre")) { const r = z.getBoundingClientRect(); for (const e of z.querySelectorAll("*:not(.lecteur)")) { const s = e.getBoundingClientRect(); if (s.width > 1 && !e.closest(".lecteur, svg") && (s.right > r.right + 2 || s.left < r.left - 2)) l.push(`${e.tagName}.${e.className} sort de ${z.className}`); } }
        for (const b of document.querySelectorAll<HTMLElement>(".vue button, .vue label span")) { const r = b.getBoundingClientRect(); if (r.height < 43.9 || r.width < 43.9) l.push(`petit : ${b.textContent} ${r.width.toFixed()}×${r.height.toFixed()}`); }
        return l;
      }), []);
    }
    // La bulle reste dans l'écran, à gauche comme à droite.
    await p.evaluate(() => { window.etat.saisie.jour = "2026-12-11"; }); await repos(p); const c = await centre(poignee(p, "2026-12-11", "depart")); await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.up(); await p.locator(".place").waitFor(); await repos(p);
    const b = await p.locator(".place").boundingBox(); assert.ok(b && b.x >= 0 && b.x + b.width <= (o.largeur ?? 1280)); assert.deepEqual((await contrastes(p, ".vue")).l, []);
  });

test("frise de la fiche en grand : tirer, à la minute, Échap ; Tab parcourt le mois", async () => {
  const p = await a.ouvrir({ chemin: "/tests-ui/lot4.html", largeur: 1000 }); await p.evaluate(() => { window.etat.saisie.jour = "2026-12-11"; }); await repos(p);
  const d = "2026-12-11", c = await centre(poignee(p, d, "arrivee")), px = await p.locator(".piste").first().evaluate((e) => e.getBoundingClientRect().width / 12);
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x + px, c.y, { steps: 5 }); assert.equal(await champ(p, "Léa, arrivée").inputValue(), "8h15"); await p.keyboard.press("Escape"); await p.mouse.up();
  assert.deepEqual(await heures(p, d), [[435, 1080]]);
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x + px, c.y, { steps: 5 }); await p.getByText("à la minute").waitFor(); await p.mouse.move(c.x + px + 10, c.y, { steps: 5 }); await p.mouse.up();
  assert.deepEqual(await heures(p, d), [[497, 1080]]);
  await champ(p, "Tom, départ").click(); await p.keyboard.press("Tab"); assert.match(await p.locator(".fiche h2").innerText(), /14 décembre/); assert.equal(await actif(p), "Léa, arrivée");
  assert.deepEqual((await contrastes(p, ".fiche")).l, []);
});
