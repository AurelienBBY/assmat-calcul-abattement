/** Première ouverture fermée tant qu'elle n'est pas finie, et exemple reconnaissable à tout moment. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { dossierVide } from "../src/core/modele.ts";
import { dossierExemple, estExemple } from "../src/exemple/exemple.ts";
import type { DateIso, Id } from "../src/core/types.ts";
import { atelier, repos } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { boite, depasse, dossier, ferme, foyer, message, parametres, petites, premiere, souffler } from "./lot8-outils.ts";
const a = atelier();
const titre = (p: Page, n: string) => p.getByRole("heading", { level: 1, name: n }).waitFor(), clic = async (p: Page, n: string | RegExp) => { await souffler(p); await p.locator("main, .exemple, dialog[open]").getByRole("button", { name: n }).last().click(); };
const bandeau = (p: Page) => p.getByRole("region", { name: "Exemple" }), nav = (p: Page) => p.getByRole("navigation", { name: "Menu principal" });
const etat = <T>(p: Page, f: string): Promise<T> => p.evaluate(`(async()=>{const etat=window.etat, essai=window.essai; return ${f}})()`) as Promise<T>;

test("reconnaître l'exemple : jamais de vraies données, toujours l'exemple même modifié", () => {
  const e = dossierExemple("2027-01-05" as DateIso), lea = e.enfants[0]; assert.ok(lea); const autre = (x: object) => ({ ...lea, id: "4f0c" as Id, prenom: "Exemple-Zoé", ...x });
  assert.equal(estExemple(e), true); assert.equal(estExemple(dossierVide()), false); assert.equal(estExemple({ ...dossierVide(), prenom: "Sylvie", nom: "Martin", employeur: "CCAS", enfants: [autre({})] }), false);
  assert.equal(estExemple({ ...e, prenom: "Autre", enfants: [...e.enfants, autre({})] }), true, "un enfant ajouté"); assert.equal(estExemple({ ...e, enfants: e.enfants.map((x) => ({ ...x, supprimeLe: "t" })) }), true, "tous retirés");
  assert.equal(estExemple({ ...e, enfants: [...e.enfants, autre({ ancienId: "c1" })] }), false, "des données reprises de l'ancien outil s'y sont mêlées : plus un exemple");
});

test("rien n'est accessible avant la fin, par aucun détour ; prénom obligatoire", async () => {
  const p = await premiere(a); assert.equal(await nav(p).count(), 0); await p.getByRole("button", { name: /^Affichage/ }).waitFor(); await p.getByRole("button", { name: "Aide" }).waitFor();
  for (const f of ["etat.aller('saisie')", "etat.aller('annees')", "etat.versParametres('smic')", "etat.versAnnee(2026)", "etat.versMois(2026, 12)", "(etat.page = 'parametres')"]) { await etat(p, `(${f}, null)`); await titre(p, "Bienvenue dans"); assert.equal(await p.evaluate(() => document.documentElement.dataset["page"]), "accueil", f); }
  assert.equal((await dossier(p)).mois.length, 0);
  await clic(p, /^Commencer/); await titre(p, "Assistante maternelle"); assert.equal(await p.getByRole("button", { name: "Passer cette étape" }).count(), 0); await clic(p, "Continuer"); await p.getByText("Indiquer le prénom.").waitFor(); assert.equal(await p.evaluate(() => (document.activeElement as HTMLInputElement).labels?.[0]?.textContent), "Prénom");
  await p.keyboard.type("Zoé"); assert.equal(await p.getByText("Indiquer le prénom.").count(), 0); await p.keyboard.press("Enter"); await titre(p, "Enfants accueillis"); for (let i = 0; i < 3; i++) await clic(p, "Passer cette étape"); await clic(p, "Terminer");
  await nav(p).waitFor(); await p.getByRole("button", { name: "Ajouter les enfants" }).waitFor(); await p.getByText("Nom et employeur").waitFor(); assert.equal((await dossier(p)).prenom, "Zoé");
  await nav(p).getByRole("button", { name: /^Paramètres/ }).click(); await titre(p, "Paramètres");
});

test("brouillon sans prénom, repris plus loin : ramené au prénom", async () => {
  const p = await premiere(a); await p.evaluate(() => { localStorage.setItem("abassmat:premiere-ouverture", JSON.stringify({ etape: "verification", prenom: "", nom: "Martin", employeur: "", enfants: [], enCours: null, depart: null })); }); await p.reload(); await titre(p, "Vérification"); await clic(p, "Terminer"); await titre(p, "Assistante maternelle"); await p.getByText("Indiquer le prénom.").waitFor(); assert.equal((await dossier(p)).nom, "");
});

test("des données sans prénom : jamais de première ouverture", async () => {
  for (const x of ["enfants: [{ ...etat.dossier.enfants[0], id: 'e1' }]", "mois: etat.dossier.mois.slice(0, 1).map((m) => ({ ...m, jours: [] }))", "employeur: 'CCAS'", "smicAjoutes: [{ du: '2027-01-01', montant: 1260 }]", "absences: etat.dossier.absences.slice(0, 1)"]) {
    const p = await parametres(a, "personne"); await etat(p, `etat.remplacer({ ...etat.dossier, prenom: '', nom: '', employeur: '', enfants: [], absences: [], annees: [], mois: [], smicAjoutes: [], ${x} })`); await etat(p, "(etat.aller('accueil'), null)"); await nav(p).waitFor(); await titre(p, ""); assert.equal(await p.getByText("Bienvenue dans").count(), 0, x); assert.equal(await bandeau(p).count(), 0); await etat(p, "(etat.versParametres('logiciel'), null)"); await p.getByRole("button", { name: "Reprendre l'ancien outil" }).waitFor(); await p.close();
  }
});

test("essayer avec un exemple : bandeau partout, retour, brouillon gardé", async () => {
  const p = await premiere(a); await clic(p, /^Commencer/); await p.getByLabel("Prénom", { exact: true }).fill("Zoé"); await p.keyboard.press("Tab"); await clic(p, "Retour");
  await clic(p, "Essayer avec un exemple"); await nav(p).waitFor(); await bandeau(p).getByText("Exemple : données inventées").waitFor(); assert.equal(await p.getByText("n'a pas été terminée").count(), 0);
  for (const n of ["Saisie", "Années", "Paramètres", "Accueil"]) { await nav(p).getByRole("button", { name: new RegExp(`^${n}`) }).click(); await repos(p); await p.evaluate(() => window.scrollTo(0, 600)); await p.waitForTimeout(60); assert.ok(await bandeau(p).evaluate((e) => { const r = e.getBoundingClientRect(), h = document.querySelector("header")?.getBoundingClientRect(); return r.top >= (h?.bottom ?? 0) - 1 && r.bottom <= innerHeight; }), `${n} : visible`); assert.equal(await p.getByText(/Charger l'exemple|n'a pas été terminée/).count(), 0); }
  // Dans l'exemple, reprendre l'ancien outil mêlerait vrai et faux.
  await etat(p, "(etat.versParametres('logiciel'), null)"); await p.getByText("Quitter d'abord l'exemple").waitFor(); assert.equal(await p.getByRole("button", { name: "Reprendre l'ancien outil" }).count(), 0);
  await etat(p, "etat.ecrirePhoto(2026, 1, 'recto', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))"); await etat(p, "etat.enregistrer({ ...etat.dossier, enfants: [...etat.dossier.enfants, { ...etat.dossier.enfants[0], id: 'vrai-1', prenom: 'Nil' }] }, (s) => s.ecrireEnfant({ ...etat.dossier.enfants[0], id: 'vrai-1', prenom: 'Nil' }))");
  await bandeau(p).getByRole("button", { name: "Quitter l'exemple" }).click(); await boite(p).getByText("Nil").waitFor(); await boite(p).getByRole("button", { name: "Rester dans l'exemple" }).click(); await ferme(p); assert.equal(await foyer(p), "Quitter l'exemple"); assert.equal((await dossier(p)).enfants.length, 4);
  await etat(p, "(essai.pannes.push('remplacerDossier'), null)"); await bandeau(p).getByRole("button", { name: "Quitter l'exemple" }).click(); await clic(p, "Quitter l'exemple"); await p.getByRole("alert").getByText("Non enregistré").waitFor(); await bandeau(p).waitFor(); assert.equal((await dossier(p)).enfants.length, 4);
  await bandeau(p).getByRole("button", { name: "Quitter l'exemple" }).click(); await clic(p, "Quitter l'exemple"); await titre(p, "Bienvenue dans"); assert.equal(await nav(p).count(), 0); assert.equal(await bandeau(p).count(), 0); assert.equal((await dossier(p)).mois.length, 0); assert.equal(await etat(p, "(await essai.vrai.listerPhotos()).length"), 0);
  await clic(p, /^Continuer/); assert.equal(await p.getByLabel("Prénom", { exact: true }).inputValue(), "Zoé");
});

test("tout effacer : la première ouverture revient, menu fermé, sans ancien brouillon", async () => {
  const p = await parametres(a, "logiciel"); await p.evaluate(() => { localStorage.setItem("abassmat:premiere-ouverture", JSON.stringify({ etape: "enfants", prenom: "Vieux", nom: "", employeur: "", enfants: [], enCours: null, depart: null })); });
  await p.locator("main").getByRole("button", { name: "Tout effacer…" }).click(); await boite(p).getByLabel("Pour confirmer, écrire EFFACER").fill("effacer"); await clic(p, "Tout effacer"); await titre(p, "Bienvenue dans"); assert.equal(await nav(p).count(), 0); await message(p).getByText("Tout est effacé").waitFor(); await clic(p, /^Commencer/); assert.equal(await p.getByLabel("Prénom", { exact: true }).inputValue(), "");
});

test("contrastes, débordements et cibles du bandeau et des trois entrées", async () => {
  for (const o of [{}, { sombre: true }, { force: true }, { largeur: 720, taille: "tres-grande" as const }]) {
    const p = await premiere(a, o); const juger = async (n: string) => { await repos(p); assert.deepEqual(await depasse(p), [], n); assert.deepEqual((await contrastes(p)).l, [], `${n} ${JSON.stringify(o)}`); assert.deepEqual(await petites(p), [], n); };
    await juger("entrées"); await clic(p, "Essayer avec un exemple"); await bandeau(p).waitFor(); await juger("exemple"); await bandeau(p).getByRole("button", { name: "Quitter l'exemple" }).click(); await juger("quitter"); await p.close();
  }
});
