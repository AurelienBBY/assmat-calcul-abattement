/** Modules dans le vrai logiciel. Les essais « pour chaque module » valent pour tout module à venir : rien à y ajouter. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "playwright";
import type { Dossier, Json } from "../src/core/modele.ts";
import { atelier, repos, type Options } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { depasse, petites } from "./lot8-outils.ts";

const a = atelier();
interface Modules { liste: { id: string; nom: string; famille: string; mots: string[]; utilise?: unknown }[]; actif(id: string): boolean; activer(id: string): Promise<boolean>; desactiver(id: string): Promise<boolean>; regler(id: string, r: Json): Promise<boolean>; lire(id: string, cle: string): Json; ecrire(id: string, cle: string, v: Json): Promise<boolean> }
interface Fenetre { etat: { dossier: Dossier; page: string; message: { texte: string } | null; fenetre: string | null; modules: Modules; saisie: { ouvrir(x: number, m: number, e?: string, j?: string | null): void }; aller(p: string): void; versMois(x: number, m: number, e: string, j?: string): void; versAnnee(x: number, p: string): void; versParametres(p: string): void; enregistre(): Promise<void>; remplacer(d: Dossier): Promise<boolean> }; essai: { pannes: string[]; vrai: { lireDossier(): Promise<Dossier> } } }
const ici = <T, A = null>(p: Page, f: (w: Fenetre, x: A) => T | Promise<T>, x: A = null as A): Promise<T> => p.evaluate(`(${f.toString()})(window, ${JSON.stringify(x)})`) as Promise<T>;
const ouvrir = (o: Options & { vide?: boolean } = {}): Promise<Page> => a.ouvrir({ reduit: true, ...o, chemin: `/tests-ui/lot8.html${o.vide ? "?vide" : ""}` });
const net = (t: string): string => t.replace(/\s+/g, " ").trim();

/** Tout ce qui se lit à l'écran ou à voix haute, sauf la liste des modules elle-même. */
const lire = (p: Page): Promise<string> => p.evaluate(() => {
  const out: string[] = [], hors = (e: Element | null): boolean => Boolean(e?.closest("[data-partie=modules], .fantome, script, style"));
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (!hors(n.parentElement) && n.textContent?.trim()) out.push(n.textContent.trim());
  for (const e of document.querySelectorAll("[aria-label], [title], [placeholder]")) if (!hors(e)) for (const k of ["aria-label", "title", "placeholder"]) { const t = e.getAttribute(k); if (t) out.push(t); }
  return out.join("\n");
});
/** Toutes les pages, leurs étapes, leurs parties, et les fenêtres que l'on y ouvre. */
async function toutLire(p: Page): Promise<string> {
  const l: string[] = [], voir = async (): Promise<void> => { await repos(p); l.push(await lire(p)); };
  const echap = async (): Promise<void> => { await p.keyboard.press("Escape"); await p.locator("dialog[open]").waitFor({ state: "detached" }); };
  await ici(p, (w) => { w.etat.aller("accueil"); }); await voir();
  for (const mois of [12, 11]) for (const etape of ["presences", "salaire", "bilan"]) { await ici(p, (w, x) => { w.etat.versMois(2026, x.mois, x.etape, x.mois === 12 && x.etape === "presences" ? "2026-12-15" : undefined); }, { mois, etape }); await voir(); }
  await ici(p, (w) => { w.etat.versMois(2026, 12, "presences", "2026-12-15"); }); await p.getByRole("button", { name: "Ajouter", exact: true }).first().click(); await voir(); await echap();
  const jour = p.getByRole("button", { name: /^Ouvrir mardi 15 décembre/ }); if (await jour.count()) { await jour.click(); await voir(); await echap(); }
  for (const partie of ["mois", "declaration", "justificatifs"]) for (const an of [2025, 2026]) { await ici(p, (w, x) => { w.etat.versAnnee(x.an, x.partie); }, { an, partie }); await voir(); }
  await ici(p, (w) => { w.etat.versParametres("logiciel"); }); await p.evaluate(() => { for (const d of document.querySelectorAll<HTMLDetailsElement>("details")) d.open = true; }); await voir();
  for (const f of ["affichage", "sauvegarde", "aide"]) { await ici(p, (w, x) => { w.etat.fenetre = x; }, f); await p.locator("dialog[open]").waitFor(); await voir(); await echap(); }
  return l.join("\n");
}
/** L'exemple sans l'enfant en relais : aucune situation n'y sert, chacune peut s'éteindre. */
const sansSituation = (p: Page): Promise<void> => ici(p, async (w) => { const d = w.etat.dossier; await w.etat.remplacer({ ...d, mois: d.mois.map((m) => ({ ...m, jours: m.jours.map((j) => ({ ...j, presences: j.presences.filter((x) => x.qui.type === "enfant") })) })) }); });
const regler = (p: Page, actifs: "tous" | "aucun", sauf: string | null = null): Promise<void> => ici(p, async (w, x) => { for (const m of w.etat.modules.liste) await ((x.actifs === "tous") !== (m.id === x.sauf) ? w.etat.modules.activer(m.id) : w.etat.modules.desactiver(m.id)); }, { actifs, sauf });
const tous = (p: Page): Promise<Modules["liste"]> => ici(p, (w) => w.etat.modules.liste.map((m) => ({ id: m.id, nom: m.nom, famille: m.famille, mots: [...m.mots] })));
const restes = (texte: string, mots: readonly string[]): string[] => mots.flatMap((m) => texte.split("\n").filter((l) => l.includes(m)).slice(0, 2));

test("chaque module, éteint seul : aucun texte de lui dans aucune page ; ses mots sont bien là quand il est allumé", async () => {
  const p = await ouvrir(); await sansSituation(p); await regler(p, "tous"); const l = await tous(p), avec = await toutLire(p);
  for (const m of l) { if (m.id !== "ancien-outil") assert.ok(restes(avec, m.mots).length, `${m.id} : ses mots ne servent à rien`); }
  for (const m of l) { await regler(p, "tous", m.id); assert.deepEqual(restes(await toutLire(p), m.mots), [], m.id); }
  await p.close();
});
test("tous éteints : aucun mot d'aucun module, aucun choix de vue, et les mêmes montants partout", async () => {
  const p = await ouvrir(); await sansSituation(p); const l = await tous(p), declaration = async (): Promise<string> => { await ici(p, (w) => { w.etat.versAnnee(2026, "declaration"); }); await repos(p); return net(await p.locator("#app main").innerText()); }, avant = await declaration(), donnees = await ici(p, (w) => JSON.stringify(w.etat.dossier.mois));
  await regler(p, "aucun"); const texte = await toutLire(p); for (const m of l) assert.deepEqual(restes(texte, m.mots), [], m.id);
  assert.equal(await declaration(), avant); assert.equal(await ici(p, (w) => JSON.stringify(w.etat.dossier.mois)), donnees);
  await ici(p, (w) => { w.etat.versMois(2026, 12, "presences"); }); await p.locator("table").waitFor(); assert.equal(await p.getByRole("group", { name: "Vue" }).count(), 0);
  await p.close();
});

test("vue enregistrée devenue inactive : le tableau ; réactivée, elle revient", async () => {
  const p = await ouvrir(); await ici(p, (w) => { w.etat.versMois(2026, 12, "presences", "2026-12-15"); }); await p.locator(".grille").waitFor();
  await ici(p, (w) => w.etat.modules.desactiver("semaine")); await p.locator("table").waitFor(); assert.equal(await p.locator(".grille").count(), 0);
  assert.deepEqual(await p.getByRole("group", { name: "Vue" }).locator("label").allInnerTexts(), ["Tableau", "Jour par jour"]);
  await ici(p, (w) => w.etat.modules.desactiver("jour")); await p.getByRole("group", { name: "Vue" }).waitFor({ state: "detached" });
  await ici(p, (w) => w.etat.modules.activer("semaine")); await p.locator(".grille").waitFor(); await p.close();
});
test("sans relecture par semaine : le mois se valide en une fois, depuis le tableau", async () => {
  const p = await ouvrir(); await regler(p, "aucun"); await ici(p, (w) => { w.etat.versMois(2026, 12, "presences"); }); await p.getByRole("group", { name: "Partie du mois" }).getByText("Mois entier").click();
  await p.getByRole("button", { name: "Remplir avec l'horaire habituel, vendredi 18 décembre" }).click(); await p.getByLabel(/^Tom, mercredi 9 décembre, départ/).fill("16h30"); await p.keyboard.press("Enter");
  await p.getByRole("button", { name: "Valider les présences" }).click(); await p.getByText("Présences validées. Étape suivante : le salaire.").waitFor();
  const m = await ici(p, (w) => w.etat.dossier.mois.find((x) => x.annee === 2026 && x.mois === 12)); assert.equal(m?.presencesValidees, true); assert.equal(m?.semainesRelues.length, 5); await p.close();
});

test("nouvelle personne : base seule, la reprise proposée une fois, puis aucune trace", async () => {
  const p = await ouvrir({ vide: true }); await p.getByRole("button", { name: /^Reprendre les données de l'ancien outil/ }).click(); await p.locator("dialog[open]").getByRole("heading", { name: "Reprendre l'ancien outil" }).first().waitFor(); await p.keyboard.press("Escape"); await p.locator("dialog[open]").waitFor({ state: "detached" });
  await p.getByRole("button", { name: /^Commencer/ }).click(); await p.getByLabel("Prénom").fill("Ana"); await p.getByRole("button", { name: "Continuer" }).click();
  const vus: string[] = []; for (let i = 0; i < 10; i++) { vus.push(await lire(p)); if (await ici(p, (w) => w.etat.dossier.prenom)) break; const passer = p.getByRole("button", { name: "Passer cette étape" }); if (await passer.count()) await passer.click(); else await p.getByRole("button", { name: "Terminer" }).click(); await p.waitForTimeout(600); }
  assert.deepEqual(await ici(p, (w) => [w.etat.dossier.prenom, w.etat.dossier.modules, w.etat.dossier.reglages.vueSaisie]), ["Ana", [], "tableau"]);
  for (const page of ["accueil", "saisie", "annees", "parametres"]) { await ici(p, (w, x) => { w.etat.aller(x); }, page); await repos(p); vus.push(await lire(p)); }
  const texte = vus.join("\n"); for (const m of await tous(p)) assert.deepEqual(restes(texte, m.mots.filter((x) => x !== "données de l'ancien outil")), [], m.id); await p.close();
});

test("un module qui plante : une phrase à sa place, le reste de la page et les autres modules continuent", async () => {
  const p = await a.ouvrir({ reduit: true, chemin: "/tests-ui/lot14.html" }), planter = (cle: string): Promise<void> => p.evaluate((k) => { (window as unknown as { planter(k: string): void }).planter(k); }, cle), abattement = p.locator(".totaux").getByText(/€/);
  p.removeAllListeners("console"); // la panne voulue y est notée
  await planter("totaux"); await ici(p, (w) => { w.etat.versMois(2026, 12, "presences"); }); await p.getByText("« Heures supplémentaires » n'a pas pu s'afficher. Le reste n'est pas touché.").waitFor(); assert.equal(await abattement.count(), 1); await p.getByRole("button", { name: "Fiche de présence" }).waitFor();
  await planter("notes"); await ici(p, (w) => { w.etat.versMois(2026, 11, "presences"); }); await p.locator(".grille").waitFor(); assert.ok(await p.locator(".barre").count());
  await planter("vue"); await ici(p, async (w) => { await w.etat.modules.desactiver("semaine"); await w.etat.modules.activer("semaine"); w.etat.versMois(2026, 10, "presences"); }); await p.getByText("« Semaine par semaine » n'a pas pu s'afficher.").first().waitFor(); await p.locator("table").waitFor();
  await planter("points"); await ici(p, (w) => { w.etat.aller("accueil"); }); await p.getByRole("heading", { name: "Points à traiter" }).waitFor(); await p.close();
});

test("activer, régler, données : enregistrés, relus ; une panne revient à ce qui est gardé ; une situation qui sert ne s'éteint pas", async () => {
  const p = await ouvrir(), disque = () => ici(p, async (w) => { await w.etat.enregistre(); const d = await w.essai.vrai.lireDossier(); return { modules: d.modules, donnees: d.donneesModules.map((x) => [x.module, x.cle, x.valeur]) }; });
  await ici(p, async (w) => { await w.etat.modules.ecrire("fiches", "essai", { n: 1 }); await w.etat.modules.ecrire("fiches", "essai", { n: 2 }); await w.etat.modules.ecrire("jour", "x", true); await w.etat.modules.ecrire("jour", "x", null); });
  assert.deepEqual((await disque()).donnees, [["fiches", "essai", { n: 2 }]]);
  await ici(p, (w) => w.etat.modules.desactiver("fiches")); assert.deepEqual((await disque()).donnees.length, 1, "éteindre n'efface rien"); assert.deepEqual(await ici(p, (w) => w.etat.modules.lire("fiches", "essai")), { n: 2 });
  await ici(p, async (w) => { const d = w.etat.dossier; await w.etat.remplacer({ ...d, modules: [...d.modules, { id: "futur", actif: true, reglages: { x: 1 } }] }); await w.etat.modules.activer("fiches"); await w.etat.modules.desactiver("fiches"); }); assert.deepEqual((await disque()).modules.find((x) => x.id === "futur")?.reglages, { x: 1 }, "un module inconnu reste dans la liste");
  assert.equal(await ici(p, async (w) => { w.essai.pannes.push("ecrireModules"); return w.etat.modules.activer("fiches"); }), false); assert.equal(await ici(p, (w) => w.etat.modules.actif("fiches")), false); assert.match(await ici(p, (w) => w.etat.message?.texte ?? ""), /^Non enregistré\./);
  assert.equal(await ici(p, (w) => { const m = w.etat.modules.liste.find((x) => x.id === "jour"); if (m) m.utilise = () => "3 samedis saisis en 2026"; return w.etat.modules.desactiver("jour"); }), false);
  assert.equal(await ici(p, (w) => w.etat.message?.texte), "« Jour par jour » ne peut pas être désactivé : 3 samedis saisis en 2026. Le retirer fausserait la déclaration."); assert.equal(await ici(p, (w) => w.etat.modules.actif("jour")), true); await p.close();
});

test("règle des heures : à choisir, prête, puis la sienne ; aucun chiffre sans règle", async () => {
  const p = await ouvrir(); await ici(p, (w) => w.etat.modules.regler("heures-sup", { regle: null })); await ici(p, (w) => { w.etat.versMois(2026, 12, "presences"); });
  await p.locator("[data-module=heures-sup]").getByText("règle à choisir").waitFor(); await p.getByRole("button", { name: "Choisir la règle des heures supplémentaires" }).click();
  const m = p.locator("[data-un-module=heures-sup]"); await m.getByText("Ma règle", { exact: true }).click(); await m.getByLabel("Seuil par semaine").waitFor(); assert.match(net(await m.getByLabel("Seuil par semaine").inputValue()), /^45 h$/);
  await m.getByLabel("Seuil par jour").fill("9h30"); await p.keyboard.press("Enter"); await m.getByLabel("Seuil par semaine").fill(""); await p.keyboard.press("Enter"); await m.getByText("30 min", { exact: true }).click(); await m.getByText("Compter les réunions").click();
  await m.getByLabel("Seuil par jour").fill("trop"); await p.keyboard.press("Enter"); await m.getByText(/Écrire une durée/).first().waitFor();
  assert.deepEqual(await ici(p, (w) => w.etat.dossier.modules.find((x) => x.id === "heures-sup")?.reglages), { regle: "ma-regle", mienne: { seuilJour: 570, seuilSemaine: null, arrondi: { minutes: 30, sens: "plein" }, reunions: true, duree: "amplitude", par: "ensemble" } });
  await m.getByText("CCAS de Grenoble", { exact: true }).click(); await p.keyboard.press("Escape"); await p.locator("dialog[open]").waitFor({ state: "detached" }); await ici(p, (w) => { w.etat.versMois(2026, 12, "bilan"); }); await p.getByText(/Règle : CCAS de Grenoble/).waitFor();
  await p.getByRole("button", { name: "Détail des heures supplémentaires" }).click(); assert.match(net(await p.locator("dialog[open]").innerText()), /Au-delà de 10 h dans la journée, toute demi-heure commencée compte/); await p.close();
});
test("réunion incomplète : signalée par le module, elle ne retient plus la validation", async () => {
  const p = await ouvrir(); await ici(p, (w) => { w.etat.versMois(2026, 12, "presences", "2026-12-15"); }); await p.locator(".fiche").getByRole("button", { name: "Réunion", exact: true }).click();
  await p.locator(".fiche dl").getByText("à compléter").waitFor(); assert.doesNotMatch(net(await p.getByRole("button", { name: /^Présences/ }).innerText()), /3 jours/); await p.close();
});

for (const o of [{}, { sombre: true }, { force: true }, { largeur: 720, taille: "tres-grande" }] as Options[]) test(`contrastes, débordements et cibles : ${JSON.stringify(o)}`, async () => {
  const { taille, ...reste } = o, p = await ouvrir(reste); if (taille) await ici(p, (w, t) => { w.etat.dossier = { ...w.etat.dossier, reglages: { ...w.etat.dossier.reglages, tailleTexte: t as Dossier["reglages"]["tailleTexte"] } }; }, taille);
  const voir = async (quoi: string, cibles = true): Promise<void> => { await repos(p); assert.deepEqual((await contrastes(p)).l, [], quoi); assert.deepEqual(await depasse(p), [], quoi); if (cibles) assert.deepEqual(await petites(p), [], quoi); };
  await ici(p, async (w) => { await w.etat.modules.regler("heures-sup", { regle: "ma-regle", mienne: { seuilJour: 600, seuilSemaine: 2700, arrondi: { minutes: 30, sens: "commence" }, reunions: true, duree: "amplitude", par: "ensemble" } }); w.etat.versParametres("modules"); }); await voir("modules");
  await ici(p, (w) => { w.etat.versMois(2026, 12, "bilan"); }); await voir("bilan"); await ici(p, (w) => { w.etat.versAnnee(2026, "mois"); }); await voir("année"); await ici(p, (w) => { w.etat.versAnnee(2026, "justificatifs"); }); await voir("justificatifs");
  await ici(p, (w) => { w.etat.versMois(2026, 12, "presences"); }); await p.getByRole("button", { name: "Noter une réunion" }).click(); await voir("réunion"); await p.close();
});

test("réunion un samedi sans le module week-end : elle s'ajoute, se voit dans chaque vue, et disparaît avec son module", async () => {
  const p = await ouvrir(); await sansSituation(p); await ici(p, async (w) => { await w.etat.modules.desactiver("accueil-ponctuel"); w.etat.versMois(2026, 12, "presences"); });
  await p.getByRole("button", { name: "Noter une réunion" }).click(); const d = p.locator("dialog[open]"); await d.getByLabel("Jour", { exact: true }).fill("12/12"); await d.getByLabel("Début", { exact: true }).fill("10h"); await d.getByLabel("Fin", { exact: true }).fill("12h"); await d.getByRole("button", { name: "Enregistrer" }).click(); await d.waitFor({ state: "detached" });
  await p.locator('[data-jour="2026-12-12"] .barre').waitFor(); assert.equal(await p.locator("[data-jour]").count(), 6); assert.equal(await ici(p, (w) => w.etat.modules.actif("week-end")), false);
  const vue = (v: string): Promise<void> => ici(p, (w, x) => { w.etat.dossier = { ...w.etat.dossier, reglages: { ...w.etat.dossier.reglages, vueSaisie: x } }; w.etat.versMois(2026, 12, "presences", "2026-12-08"); }, v), samedi = p.getByRole("button", { name: /samedi 12 décembre/ });
  for (const [v, on] of [["tableau", 2], ["jour", 1], ["semaine", 1]] as const) {
    await vue(v); await repos(p); assert.ok(await samedi.count() >= on, `${v}, allumé`);
    await ici(p, (w) => w.etat.modules.desactiver("heures-sup")); await repos(p); assert.equal(await samedi.count(), 0, `${v}, éteint`); await ici(p, (w) => w.etat.modules.activer("heures-sup"));
  }
  await p.close();
});
test("mois qui commence un samedi : le week-end isolé se saisit dans la semaine, sans jamais retenir la validation", async () => {
  // Août 2026 commence un samedi.
  const p = await ouvrir(), aller = (): Promise<void> => ici(p, async (w) => { const d = w.etat.dossier; await w.etat.remplacer({ ...d, absences: [], annees: d.annees.filter((x) => x.annee !== 2026), mois: d.mois.map((m) => (m.annee === 2026 && m.mois === 8 ? { ...m, cloture: false, presencesValidees: false, semainesRelues: [] } : m)), reglages: { ...d.reglages, vueSaisie: "semaine" } }); w.etat.versMois(2026, 8, "presences"); });
  await aller(); const semaines = p.getByRole("list", { name: "Semaines du mois" }).getByRole("button"); assert.match(await semaines.first().getAttribute("aria-label") ?? "", /^3–7/);
  await ici(p, (w) => w.etat.modules.activer("week-end")); assert.match(await semaines.first().getAttribute("aria-label") ?? "", /^1–2 : .*sans accueil$/);
  await semaines.first().click(); await p.getByText("Aucun accueil ces jours-là : rien à relire.").waitFor(); assert.equal(await p.locator("[data-jour]").count(), 2); assert.equal(await p.getByRole("button", { name: /^Conforme/ }).count(), 0);
  await p.getByRole("button", { name: "Ajouter Léa ce jour-là" }).click(); await p.getByLabel("Léa, arrivée", { exact: true }).fill("9h"); await p.getByLabel("Léa, départ", { exact: true }).fill("17h"); await p.keyboard.press("Enter");
  assert.match(await semaines.first().getAttribute("aria-label") ?? "", /à relire$/); await p.getByRole("button", { name: /^Conforme/ }).click(); assert.match(await semaines.first().getAttribute("aria-label") ?? "", /relue$/);
  const m = await ici(p, (w) => w.etat.dossier.mois.find((x) => x.annee === 2026 && x.mois === 8)); assert.equal(m?.jours.find((j) => j.date === "2026-08-01")?.presences.length, 1); assert.ok(m?.semainesRelues.includes("2026-07-27" as never)); await p.close();
});
test("semaine : chaque heure tient dans sa barre, de cinq à sept jours, d'un à quatre enfants, à toutes les largeurs", async () => {
  for (const o of [{ largeur: 1280 }, { largeur: 1024 }, { largeur: 1600 }, { largeur: 720 }] as Options[]) for (const taille of ["normale", "tres-grande"] as const) {
    const p = await ouvrir(o); for (const weekend of [false, true]) for (const n of [2, 3, 4]) {
      await ici(p, async (w, x) => { const d = w.etat.dossier, plus = (i: number) => ({ qui: { type: "relais" as const, prenom: `Nina${i}`, ancienId: null }, absent: false as const, creneaux: [{ arrivee: 465 as never, depart: 1065 as never }] });
        await w.etat.remplacer({ ...d, modules: [...d.modules.filter((m) => m.id !== "week-end"), { id: "week-end", actif: x.weekend, reglages: null }], reglages: { ...d.reglages, vueSaisie: "semaine", tailleTexte: x.taille }, mois: d.mois.map((m) => (m.annee === 2026 && m.mois === 12 ? { ...m, jours: m.jours.map((j) => (j.date > "2026-12-13" || j.date < "2026-12-07" ? j : { ...j, presences: [...j.presences.filter((q) => q.qui.type === "enfant"), ...Array.from({ length: x.n - 2 }, (_, i) => plus(i))] })) } : m)) }); w.etat.versMois(2026, 12, "presences", "2026-12-10"); }, { weekend, n, taille }); await repos(p);
      const l = await p.locator(".barre").evaluateAll((b) => b.flatMap((e) => { const r = e.getBoundingClientRect(); return [...e.querySelectorAll<HTMLElement>(".h, b")].filter((t) => t.getClientRects().length).flatMap((t) => { const q = t.getBoundingClientRect(); return q.left < r.left - .5 || q.right > r.right + .5 || q.top < r.top - .5 || q.bottom > r.bottom + .5 ? [`${t.textContent} ${Math.round(q.width)}×${Math.round(q.height)} dans ${Math.round(r.width)}×${Math.round(r.height)}`] : []; }); }));
      assert.deepEqual(l, [], `${JSON.stringify(o)} ${taille}, ${n} enfants, week-end ${weekend}`);
    }
    await p.close();
  }
});
