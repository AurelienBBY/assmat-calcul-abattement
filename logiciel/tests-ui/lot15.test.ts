/** Bibliothèque, fiche employeur et première ouverture, dans le vrai logiciel. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "playwright";
import type { Dossier } from "../src/core/modele.ts";
import { atelier, repos, type Options } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { depasse, dossier, foyer, message, petites, premiere, souffler } from "./lot8-outils.ts";

const a = atelier();
interface F { etat: { dossier: Dossier; page: string; modules: { liste: { id: string; nom: string; utilise?: unknown }[]; actifs: { id: string }[]; actif(i: string): boolean; activer(i: string): Promise<boolean>; desactiver(i: string): Promise<boolean> }; versParametres(p: string): void; versMois(x: number, m: number, e: string): void; versAnnee(x: number, p: string): void; aller(p: string): void }; essai: { pannes: string[] } }
const ici = <T>(p: Page, f: (w: F) => T | Promise<T>): Promise<T> => p.evaluate(`(${f.toString()})(window)`) as Promise<T>;
const ouvrir = (o: Options = {}): Promise<Page> => a.ouvrir({ reduit: true, ...o, taille: "normale", chemin: "/tests-ui/lot8.html" });
const boite = (p: Page) => p.locator("dialog[open]").last();
const bibliotheque = async (o: Options = {}): Promise<Page> => { const p = await ouvrir(o); await ici(p, (w) => { w.etat.versParametres("modules"); }); await p.getByRole("heading", { level: 1, name: "Bibliothèque" }).waitFor(); await repos(p); return p; };
const carte = (p: Page, id: string) => p.locator(`[data-carte-module="${id}"]`);

test("bibliothèque : ouverte des Paramètres, l'aperçu suit chaque interrupteur, « Annuler » rend le module", async () => {
  const p = await ouvrir(); await ici(p, (w) => { w.etat.aller("parametres"); }); await p.getByRole("button", { name: /^Bibliothèque/ }).click(); await p.getByRole("heading", { level: 1, name: "Bibliothèque" }).waitFor(); assert.equal(await foyer(p), "Bibliothèque");
  const l = await ici(p, (w) => w.etat.modules.liste.map((m) => m.id)); assert.equal(await p.locator("[data-carte-module]").count(), l.length);
  const puces = () => p.locator(".mini li").allInnerTexts(); assert.ok((await puces()).includes("Heures supplémentaires"));
  const bouton = carte(p, "heures-sup").getByRole("switch", { name: "Heures supplémentaires" }); await bouton.click(); await message(p).getByText("Heures supplémentaires : désactivé. Rien n'est effacé.").waitFor(); assert.equal(await bouton.getAttribute("aria-checked"), "false"); assert.ok(!(await puces()).includes("Heures supplémentaires"));
  assert.deepEqual((await dossier(p)).modules.find((m) => m.id === "heures-sup"), { id: "heures-sup", actif: false, reglages: { regle: "ccas-grenoble" } });
  await message(p).getByRole("button", { name: "Annuler" }).click(); await p.locator(".mini li", { hasText: "Heures supplémentaires" }).waitFor(); assert.equal((await dossier(p)).modules.find((m) => m.id === "heures-sup")?.actif, true);
  await p.getByRole("main").or(p.locator("#app")).first().getByRole("button", { name: "Paramètres", exact: true }).last().click(); await p.getByRole("heading", { level: 1, name: "Paramètres" }).waitFor(); assert.match(await foyer(p), /^Bibliothèque/);
});

test("page d'un module : tout y est, pour chacun ; captures agrandies ; interrupteur en vue", async () => {
  const p = await bibliotheque();
  for (const m of await ici(p, (w) => w.etat.modules.liste.map((x) => ({ id: x.id, nom: x.nom })))) {
    await carte(p, m.id).getByRole("button", { name: `${m.nom} En savoir plus` }).click(); const d = boite(p); await d.getByRole("heading", { level: 2, name: m.nom }).waitFor();
    for (const t of ["Pour qui", "Pas utile pour", "Comment ça marche", "Où le trouver", "Ce que ça change"]) assert.equal(await d.getByRole("heading", { name: t, exact: true }).count(), 1, `${m.id} : ${t}`);
    await repos(p); assert.ok(await d.getByRole("switch", { name: m.nom }).evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), `${m.id} : interrupteur en vue`);
    const images = d.locator(".galerie button"); assert.ok(await images.count()); assert.ok(await d.locator(".galerie img").evaluateAll((l) => Promise.all((l as HTMLImageElement[]).map(async (i) => { await i.decode(); return i.naturalWidth > 300; })).then((x) => x.every(Boolean))));
    await images.first().click(); assert.equal(await p.locator("dialog[open]").count(), 2); await p.keyboard.press("Escape"); await p.waitForFunction(() => document.querySelectorAll("dialog[open]").length === 1); assert.match(await foyer(p), /^Agrandir : /);
    await p.keyboard.press("Escape"); await p.locator("dialog[open]").waitFor({ state: "detached" }); assert.match(await foyer(p), new RegExp(`^${m.nom}`));
  }
  await p.close();
});

test("« Voir avec l'exemple » : à regarder seulement, les vraies données ne bougent pas", async () => {
  const p = await premiere(a); await ici(p, async (w) => { await (w.etat as unknown as { remplacer(d: unknown): Promise<boolean> }).remplacer({ ...w.etat.dossier, prenom: "Ana" }); w.etat.versParametres("modules"); }); const avant = JSON.stringify(await dossier(p));
  let vus = 0;
  for (const m of await ici(p, (w) => w.etat.modules.liste.map((x) => ({ id: x.id, nom: x.nom })))) {
    await carte(p, m.id).getByRole("button", { name: /En savoir plus/ }).click(); const voir = boite(p).getByRole("button", { name: "Voir avec l'exemple" });
    if (await voir.count()) {
      await voir.click(); await p.locator(".scene").getByText("Tom").first().waitFor(); vus++; assert.equal(await p.locator(".scene").getAttribute("inert"), "");
      const c = await p.locator(".scene").boundingBox(); if (c) for (const [x, y] of [[.2, .1], [.5, .3], [.8, .5]] as const) await p.mouse.click(c.x + c.width * x, Math.min(c.y + c.height * y, 700));
      for (let i = 0; i < 5; i++) { await p.keyboard.press("Tab"); assert.equal(await p.evaluate(() => document.activeElement?.closest(".scene") ?? null), null); } await p.keyboard.type("8");
      assert.equal(await p.locator("dialog[open]").count(), 2, "aucune fenêtre de l'exemple ne s'ouvre"); await p.keyboard.press("Escape");
    }
    await p.keyboard.press("Escape"); await p.locator("dialog[open]").waitFor({ state: "detached" });
  }
  assert.ok(vus >= 4); assert.equal(JSON.stringify(await dossier(p)), avant); assert.equal(await ici(p, (w) => w.etat.dossier.prenom), "Ana"); await p.close();
});

test("module qui sert déjà : ne s'éteint pas, dit pourquoi, sur la carte et dans sa page", async () => {
  const p = await ouvrir(); await ici(p, (w) => { const m = w.etat.modules.liste.find((x) => x.id === "jour"); if (m) m.utilise = () => "3 samedis saisis en 2026"; w.etat.versParametres("modules"); });
  const c = carte(p, "jour"); await c.getByText("Déjà utilisé : 3 samedis saisis en 2026.").waitFor(); await c.getByRole("switch").click(); await message(p).getByText(/ne peut pas être désactivé : 3 samedis/).waitFor(); assert.equal(await c.getByRole("switch").getAttribute("aria-checked"), "true");
  await c.getByRole("button").first().click(); await boite(p).getByText("Déjà utilisé : 3 samedis saisis en 2026. Le retirer fausserait la déclaration.").waitFor(); await p.close();
});

test("lien d'aide : ouvre la page du module sans quitter l'écran ; éteint, il part avec lui", async () => {
  const p = await ouvrir(); await ici(p, (w) => { w.etat.versMois(2026, 12, "bilan"); }); await p.getByRole("button", { name: "Aide : Heures supplémentaires" }).click(); await boite(p).getByRole("switch", { name: "Heures supplémentaires" }).click(); await boite(p).getByText("Ils s'affichent ici une fois le module activé.").waitFor();
  await p.keyboard.press("Escape"); await p.locator("dialog[open]").waitFor({ state: "detached" }); assert.equal(await ici(p, (w) => w.etat.page), "saisie"); assert.equal(await p.getByRole("button", { name: "Aide : Heures supplémentaires" }).count(), 0);
  await ici(p, (w) => { w.etat.versMois(2026, 12, "presences"); }); await p.getByRole("button", { name: "Aide : Semaine par semaine" }).waitFor(); await p.close();
});

test("changer d'employeur : effet annoncé, montants et modules intacts, « Annuler », panne", async () => {
  const p = await ouvrir(); await ici(p, (w) => { w.etat.versParametres("personne"); }); const avant = await dossier(p);
  const choisir = async (nom: RegExp): Promise<void> => { await p.getByRole("button", { name: "Changer d'employeur" }).click(); await p.getByRole("radio", { name: nom }).check(); };
  await choisir(/^Un ou plusieurs parents/); await p.getByText("Sans réponse, le logiciel fait comme si").waitFor(); await p.getByText("Déjà dans le net imposable", { exact: true }).click(); await p.getByRole("button", { name: "Continuer" }).click();
  for (const t of [/case 1AA, au lieu de 1AJ/, /ne sont plus demandées/, /L'année 2025 est déclarée/, "Aucun montant déjà saisi ne change."]) await boite(p).getByText(t).waitFor();
  assert.deepEqual(await dossier(p), avant, "rien avant « Enregistrer »"); await boite(p).getByRole("checkbox", { name: "Les revoir juste après" }).uncheck(); await boite(p).getByRole("button", { name: "Enregistrer" }).click(); await message(p).getByText("Employeur enregistré.").waitFor();
  const apres = await dossier(p); assert.deepEqual({ ...apres, annees: avant.annees }, { ...avant, ficheEmployeur: { fiche: "parents", type: "parents", indemnites: "comprises" } });
  // Les années pas encore déclarées gardent la trace de l'employeur d'avant ; rien d'autre n'y change.
  assert.deepEqual(apres.annees.map((x) => x.employeurDeclare), avant.annees.map(() => "collectivite")); assert.deepEqual(apres.annees.map((x) => ({ ...x, employeurDeclare: null, modifieLe: "" })), avant.annees.map((x) => ({ ...x, employeurDeclare: null, modifieLe: "" })));
  assert.equal(apres.employeur, "CCAS", "le nom écrit à la main reste");
  await message(p).getByRole("button", { name: "Annuler" }).click(); await message(p).getByText("Annulé.").waitFor(); assert.deepEqual(await dossier(p), avant);
  await choisir(/^Autre/); await p.getByText("Des parents", { exact: true }).click(); await p.getByRole("button", { name: "Continuer" }).click(); await ici(p, (w) => { w.essai.pannes.push("ecrireEnsemble"); }); await boite(p).getByRole("button", { name: "Enregistrer" }).click(); await p.getByRole("alert").getByText("Non enregistré").waitFor(); assert.deepEqual(await dossier(p), avant, "ni l'employeur ni les modules"); await p.close();
});
test("année déclarée : sa case ne suit ni le nouvel employeur ni le nouveau déclarant, celle des autres années si", async () => {
  const p = await ouvrir(), codes = async (annee: number): Promise<string> => { await p.evaluate((x) => { (window as unknown as F).etat.versAnnee(x, "declaration"); }, annee); await repos(p); return p.locator("#app main, #app .contenu").first().innerText(); };
  await ici(p, (w) => { w.etat.dossier = { ...w.etat.dossier, ficheEmployeur: { fiche: "parents", type: "parents", indemnites: "a-part" }, reglages: { ...w.etat.dossier.reglages, declarant: 2 } }; });
  const declaree = await codes(2025); assert.match(declaree, /1AJ/); assert.match(declaree, /1GA/); assert.doesNotMatch(declaree, /1HA/); assert.doesNotMatch(declaree, /Case 1AA/i); const ouverte = await codes(2026); assert.doesNotMatch(ouverte, /1AJ(?!\.)/); await p.close();
});
test("première ouverture : week-end coché, samedi et dimanche proposés aux horaires", async () => {
  const p = await premiere(a), clic = async (n: string | RegExp): Promise<void> => { await souffler(p); await p.getByRole("button", { name: n, exact: typeof n === "string" }).click(); };
  await clic(/^Commencer/); await p.getByLabel("Prénom").fill("Zoé"); await clic("Continuer"); await clic("Continuer"); await p.getByRole("checkbox", { name: /^Week-end/ }).check(); await clic("Continuer"); await p.getByLabel("Prénom").fill("Léa"); await p.getByRole("button", { name: "Samedi", exact: true }).click(); await p.getByLabel("Arrivée", { exact: true }).fill("9h"); await p.getByLabel("Départ", { exact: true }).fill("14h"); await clic("Continuer"); await clic("Continuer"); await clic("Continuer"); await clic("Terminer"); await message(p).getByText("Tout est prêt.").waitFor();
  const d = await dossier(p); assert.equal(d.modules.find((m) => m.id === "week-end")?.actif, true); assert.ok(d.enfants[0]?.horaires[0]?.semaine[5]); assert.ok(d.mois[0]?.jours.some((j) => j.date === "2027-01-02"), "le samedi est prérempli"); await p.close();
});

test("employeur connu : ses modules sont proposés d'un coup, et refusables", async () => {
  const p = await ouvrir(); await ici(p, async (w) => { for (const m of w.etat.modules.liste) await w.etat.modules.desactiver(m.id); const e = { fiche: null, type: null, indemnites: "a-part" } as const; w.etat.dossier = { ...w.etat.dossier, ficheEmployeur: e, modules: w.etat.dossier.modules.filter((m) => m.id !== "heures-sup") }; w.etat.versParametres("personne"); });
  const aller = async (): Promise<void> => { await p.getByRole("button", { name: /employeur$/ }).click(); await p.getByRole("radio", { name: /^CCAS de Grenoble/ }).check(); await p.getByRole("button", { name: "Continuer" }).click(); await boite(p).getByText(/souvent utiles/).waitFor(); };
  await p.getByRole("button", { name: "Choisir l'employeur" }).click(); await p.getByRole("button", { name: "Continuer" }).click(); await boite(p).getByText("Choisir une réponse.").waitFor(); await p.keyboard.press("Escape"); await p.locator("dialog[open]").waitFor({ state: "detached" });
  await aller(); await boite(p).getByRole("checkbox").uncheck(); await boite(p).getByRole("button", { name: "Enregistrer" }).click(); await message(p).getByText("Employeur enregistré.").waitFor(); assert.equal(await ici(p, (w) => w.etat.modules.actif("heures-sup")), false); assert.equal(await ici(p, (w) => w.etat.dossier.ficheEmployeur.fiche), "ccas-grenoble");
  await aller(); await boite(p).getByRole("button", { name: "Enregistrer" }).click(); await p.waitForFunction(() => (window as unknown as F).etat.modules.actif("heures-sup")); const d = await dossier(p); assert.deepEqual(d.modules.find((m) => m.id === "heures-sup")?.reglages, { regle: "ccas-grenoble" }); assert.equal(d.modules.find((m) => m.id === "fiches")?.actif, true); await p.close();
});

test("étape Salaire : les mots de l'employeur", async () => {
  const p = await ouvrir(); await ici(p, (w) => { w.etat.versMois(2026, 12, "salaire"); }); await p.getByLabel("2. IRF du mois").waitFor(); await p.getByText(/Indemnités représentatives de frais/).waitFor(); assert.match(await p.getByRole("img", { name: /^Exemple de fiche/ }).getAttribute("aria-label") ?? "", /la ligne « IRF »/);
  await ici(p, (w) => { w.etat.dossier = { ...w.etat.dossier, ficheEmployeur: { fiche: null, type: null, indemnites: "a-part" } }; }); await p.getByLabel("2. Indemnités du mois").waitFor(); assert.match(await p.getByRole("img", { name: /^Exemple de fiche/ }).getAttribute("aria-label") ?? "", /« Indemnités d'entretien » et « Indemnités de repas », additionnées/); await p.close();
});

test("première ouverture : employeur et modules repris après une fermeture, activés à la fin seulement", async () => {
  const p = await premiere(a), clic = async (n: string | RegExp): Promise<void> => { await souffler(p); await p.getByRole("button", { name: n, exact: typeof n === "string" }).click(); }, titre = (n: string) => p.getByRole("heading", { level: 1, name: n }).waitFor();
  await clic(/^Commencer/); await p.getByLabel("Prénom").fill("Zoé"); await clic("Continuer"); await titre("Employeur"); await p.getByRole("radio", { name: /^CCAS de Grenoble/ }).check(); assert.equal(await p.getByLabel("Nom de l'employeur").inputValue(), "CCAS de Grenoble");
  await p.getByRole("radio", { name: /^Un ou plusieurs/ }).check(); assert.equal(await p.getByLabel("Nom de l'employeur").inputValue(), ""); await clic("Continuer"); await titre("Votre situation"); assert.equal(await p.getByRole("checkbox", { name: /^Heures supplémentaires/ }).isChecked(), false);
  await clic("Retour"); await p.getByRole("radio", { name: /^CCAS de Grenoble/ }).check(); await clic("Continuer"); await p.getByText("Déjà cochés pour CCAS de Grenoble").waitFor(); assert.equal(await p.getByRole("checkbox", { name: /^Heures supplémentaires/ }).isChecked(), true); await p.getByRole("checkbox", { name: /^Fiches de présence/ }).uncheck();
  await p.reload(); await titre("Votre situation"); assert.deepEqual([await p.getByRole("checkbox", { name: /^Heures/ }).isChecked(), await p.getByRole("checkbox", { name: /^Fiches/ }).isChecked()], [true, false]); assert.deepEqual((await dossier(p)).modules, []);
  await clic("Continuer"); await clic("Passer cette étape"); await clic("Passer cette étape"); await p.getByRole("checkbox", { name: /^Jour par jour/ }).check(); assert.equal(await p.getByRole("checkbox", { name: /^Tableau/ }).isDisabled(), true); await clic("Continuer"); await titre("Vérification"); await clic("Terminer"); await message(p).getByText(/^Enregistré/).waitFor();
  const d = await dossier(p); assert.deepEqual(d.ficheEmployeur, { fiche: "ccas-grenoble", type: "collectivite", indemnites: "inconnu" }); assert.deepEqual([d.employeur, d.reglages.vueSaisie], ["CCAS de Grenoble", "jour"]); assert.deepEqual(await ici(p, (w) => w.etat.modules.actifs.map((m) => m.id).filter((x) => ["jour", "semaine", "heures-sup", "fiches"].includes(x)).sort()), ["heures-sup", "jour"]); await p.close();
});

for (const o of [{}, { sombre: true }, { force: true }, { largeur: 720, taille: "tres-grande" }, { largeur: 720, taille: "grande", sombre: true }] as Options[]) test(`contrastes, débordements et cibles : ${JSON.stringify(o)}`, async () => {
  const { taille, ...reste } = o, p = await ouvrir(reste); if (taille) await p.evaluate((t) => { const { etat } = window as unknown as F; etat.dossier = { ...etat.dossier, reglages: { ...etat.dossier.reglages, tailleTexte: t } }; }, taille);
  const voir = async (quoi: string): Promise<void> => { await repos(p); assert.deepEqual((await contrastes(p)).l, [], quoi); assert.deepEqual(await depasse(p), [], quoi); assert.deepEqual(await petites(p), [], quoi); };
  await ici(p, async (w) => { await w.etat.modules.desactiver("fiches"); w.etat.versParametres("modules"); }); await p.getByRole("heading", { level: 1, name: "Bibliothèque" }).waitFor(); await voir("bibliothèque");
  await carte(p, "heures-sup").getByRole("button").first().click(); await voir("page de module"); await p.keyboard.press("Escape"); await p.locator("dialog[open]").waitFor({ state: "detached" });
  await ici(p, (w) => { w.etat.versParametres("personne"); }); await p.getByRole("button", { name: "Changer d'employeur" }).click(); await p.getByRole("radio", { name: /^Autre/ }).check(); await voir("employeur"); await p.getByRole("button", { name: "Continuer" }).click(); await voir("effet"); await p.keyboard.press("Escape"); await p.locator("dialog[open]").waitFor({ state: "detached" });
  await ici(p, (w) => { w.etat.versMois(2026, 12, "salaire"); }); await voir("salaire"); await p.close();
});

// --- Corrections du contrôle des écrans
const poser = (p: Page, x: Partial<Dossier>): Promise<void> => p.evaluate((c) => { const { etat } = window as unknown as F; etat.dossier = { ...etat.dossier, ...c }; }, x);
const annee = async (p: Page, n: number, partie: string): Promise<string> => { await p.evaluate(([a, b]) => { (window as unknown as F).etat.versAnnee(a, b); }, [n, partie] as const); await repos(p); return (await p.locator("#app main").innerText()).replace(/\s+/g, " "); };
const rouverte = async (p: Page): Promise<Dossier["annees"]> => (await dossier(p)).annees.map((x) => (x.declaree ? { ...x, declaree: false, montantsDeclares: null, employeurDeclare: null, declarantDeclare: null } : x));

test("indemnités comprises : la déclaration ne chiffre pas « sans abattement » et ne conseille rien", async () => {
  const p = await ouvrir(), d = await dossier(p); await poser(p, { annees: await rouverte(p), ficheEmployeur: { fiche: "parents", type: "parents", indemnites: "comprises" }, mois: d.mois.map((m) => (m.annee === 2025 ? { ...m, indemnites: null } : m)) });
  const t = await annee(p, 2025, "declaration"); assert.match(t, /Sans l'abattement Montant pas connu/); assert.match(t, /la part des indemnités.*fiches de paie/); assert.doesNotMatch(t, /le plus bas|Salaires seuls/); assert.match(t, /Avec l'abattement [\d  ]+ €/); await p.close();
});
test("employeur pas indiqué : la case n'est pas donnée pour certaine, un bouton y mène ; l'accueil parle de la case", async () => {
  const p = await ouvrir(); await poser(p, { annees: await rouverte(p), ficheEmployeur: { fiche: null, type: null, indemnites: "a-part" }, employeur: "" });
  assert.match(await annee(p, 2025, "declaration"), /Employeur pas indiqué/); await p.getByRole("button", { name: "Indiquer l'employeur" }).click(); await p.getByRole("button", { name: "Choisir l'employeur" }).waitFor();
  await ici(p, (w) => { w.etat.aller("accueil"); }); await repos(p); const t = await p.locator("#app main").innerText(); assert.match(t, /Employeur/); assert.doesNotMatch(t, /documents imprimés/); await p.close();
});
test("« Je ne sais pas » : gardé, à vérifier dans les Paramètres et à l'étape Salaire", async () => {
  const p = await ouvrir(); await ici(p, (w) => { w.etat.versParametres("personne"); }); await p.getByRole("button", { name: "Changer d'employeur" }).click(); await p.getByText("Je ne sais pas", { exact: true }).click(); await p.getByRole("button", { name: "Continuer" }).click(); await boite(p).getByRole("button", { name: "Enregistrer" }).click(); await message(p).getByText("Employeur enregistré.").waitFor();
  assert.equal((await dossier(p)).ficheEmployeur.indemnites, "inconnu"); await p.getByText("Indemnités à vérifier").waitFor(); await ici(p, (w) => { w.etat.versMois(2026, 12, "salaire"); }); await p.getByText("À vérifier une fois.").waitFor(); assert.equal(await p.locator(".champs input").count(), 2);
  await p.getByRole("button", { name: "Indiquer la réponse" }).click(); await p.getByRole("button", { name: "Changer d'employeur" }).waitFor(); await p.close();
});
test("changer d'employeur avec la règle de l'ancien : annoncé, et la règle se choisit juste après", async () => {
  const p = await ouvrir(); await ici(p, (w) => { w.etat.versParametres("personne"); }); await p.getByRole("button", { name: "Changer d'employeur" }).click(); await p.getByRole("radio", { name: /^Un ou plusieurs/ }).check(); await p.getByRole("button", { name: "Continuer" }).click();
  await boite(p).getByText("« Heures supplémentaires » garde les réglages de CCAS de Grenoble.").waitFor(); assert.equal(await boite(p).getByRole("checkbox", { name: "Les revoir juste après" }).isChecked(), true); await boite(p).getByRole("button", { name: "Enregistrer" }).click();
  await p.locator("[data-un-module=heures-sup]").getByText("Ma règle", { exact: true }).waitFor(); await p.close();
});
test("double clic : la page d'un module reste ouverte, un interrupteur ne revient pas", async () => {
  const p = await bibliotheque(); await p.setViewportSize({ width: 1280, height: 860 });
  for (const quoi of [carte(p, "jour").getByRole("button").first(), carte(p, "fiches").getByRole("button").first()]) { await quoi.dblclick({ position: { x: 5, y: 40 } }); await p.waitForTimeout(700); assert.equal(await p.locator("dialog[open]").count(), 1); await p.keyboard.press("Escape"); await p.locator("dialog[open]").waitFor({ state: "detached" }); }
  await carte(p, "heures-sup").getByRole("switch").dblclick(); await p.waitForTimeout(600); assert.equal(await ici(p, (w) => w.etat.modules.actif("heures-sup")), false);
  await ici(p, (w) => { w.etat.versMois(2026, 12, "bilan"); }); await p.getByRole("button", { name: "Aide : Fiches de présence" }).dblclick(); await p.waitForTimeout(700); assert.equal(await p.locator("dialog[open]").count(), 1); await p.close();
});
test("vue éteinte depuis son « ? » : le clavier n'est pas perdu à la fermeture", async () => {
  const p = await ouvrir(); await ici(p, (w) => { w.etat.versMois(2026, 12, "presences"); }); await p.getByRole("button", { name: "Aide : Semaine par semaine" }).click(); await boite(p).getByRole("switch").click(); await p.keyboard.press("Escape"); await p.locator("dialog[open]").waitFor({ state: "detached" }); await p.waitForTimeout(100);
  assert.notEqual(await p.evaluate(() => document.activeElement?.tagName), "BODY"); await p.close();
});
test("première ouverture : accueil ponctuel dit seulement s'il est coché ; la première vue choisie s'ouvre, et c'est dit", async () => {
  const p = await premiere(a), clic = async (n: string | RegExp): Promise<void> => { await souffler(p); await p.getByRole("button", { name: n, exact: typeof n === "string" }).click(); };
  await clic(/^Commencer/); await p.getByLabel("Prénom").fill("Zoé"); await clic("Continuer"); await clic("Continuer"); await clic("Continuer"); assert.equal(await p.getByText(/s'ajoute dans le mois concerné/).count(), 0); await clic("Retour"); await p.getByRole("checkbox", { name: /^Accueil ponctuel/ }).check(); await clic("Continuer"); await p.getByText(/s'ajoute dans le mois concerné/).waitFor();
  await clic("Continuer"); await clic("Continuer"); await p.getByRole("checkbox", { name: /^Semaine/ }).check(); await p.getByRole("checkbox", { name: /^Jour par jour/ }).check(); await p.getByText("La saisie s'ouvrira avec « Semaine par semaine ».").waitFor(); await clic("Continuer"); await clic("Terminer"); await message(p).waitFor(); assert.equal((await dossier(p)).reglages.vueSaisie, "semaine"); await p.close();
});
test("bilan : les mots de l'employeur ; heures éteintes : la déclaration n'en parle plus ; exemple du week-end avec un samedi", async () => {
  const p = await ouvrir(); await ici(p, (w) => { w.etat.versMois(2026, 12, "bilan"); }); await repos(p); const t = await p.locator("#app main").innerText(); assert.match(t, /Net imposable et IRF/); assert.doesNotMatch(t, /Indemnités/);
  await ici(p, (w) => w.etat.modules.desactiver("heures-sup")); assert.doesNotMatch(await annee(p, 2025, "declaration"), /compte des heures/);
  await ici(p, (w) => { w.etat.versParametres("modules"); }); await carte(p, "week-end").getByRole("button").first().click(); await boite(p).getByRole("button", { name: "Voir avec l'exemple" }).click(); await p.locator(".scene").getByText("Tom").first().waitFor();
  assert.ok(await p.locator(".scene input").evaluateAll((l) => (l as HTMLInputElement[]).some((e) => /samedi/.test(e.getAttribute("aria-label") ?? "") && e.value !== ""))); await p.close();
});
