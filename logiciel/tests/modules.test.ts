/** Essais communs : ils valent pour tout dossier de src/modules, présent ou à venir. Rien à y ajouter pour un nouveau module. */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { bilanAnnee, declaration } from "../src/core/bilan.ts";
import { reglagesAnnee } from "../src/core/contexte.ts";
import type { Dossier, Json } from "../src/core/modele.ts";
import { etatJour, etatSemaines, manquePourCloturer, pointsACompleter } from "../src/core/mois.ts";
import { bareme } from "../src/core/smic.ts";
import { FICHES } from "../src/employeurs/liste.ts";
import { dossierExemple } from "../src/exemple/exemple.ts";
import { MODULES_ANCIENS } from "../src/modules/anciens.ts";
import { estActif, FAMILLES, reglagesDe, type Module } from "../src/modules/contrat.ts";
import { BORNES } from "../src/stockage/contrat.ts";
import { hasard } from "./ancien.ts";
import { D, dossierHasard } from "./maquette.ts";

const RACINE = fileURLToPath(new URL("../src/", import.meta.url)), DOSSIER = join(RACINE, "modules");
const dossiers = readdirSync(DOSSIER).filter((n) => statSync(join(DOSSIER, n)).isDirectory()).sort();
const fichiers = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? fichiers(join(d, e.name)) : /\.(ts|svelte)$/.test(e.name) ? [join(d, e.name)] : []));
const MODULES: readonly { readonly dossier: string; readonly m: Module }[] = await Promise.all(dossiers.map(async (dossier) => ({ dossier, m: ((await import(join(DOSSIER, dossier, "module.ts"))) as { default: Module }).default })));
/** Imports écrits dans un fichier, en chemins depuis src/ ; un paquet garde son nom. */
const imports = (f: string): string[] => [...readFileSync(f, "utf8").matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["']([^"']+)["']/g)].map(([, x = ""]) => (x.startsWith(".") ? relative(RACINE, resolve(dirname(f), x)) : x));

test("il y a des modules, chacun avec sa description et ses écrans", () => {
  assert.ok(dossiers.length >= 5);
  // Les écrans d'une situation sont dans la base, qui les montre ou les cache : `ecrans.ts` est facultatif pour elle.
  for (const { dossier, m } of MODULES) if (m.famille !== "situation") assert.ok(existsSync(join(DOSSIER, dossier, "ecrans.ts")), dossier);
});
for (const { dossier, m } of MODULES) {
  const situation = m.famille === "situation";
  test(`${dossier} : description complète`, () => {
    const p = m.presentation, plein = (t: unknown, ou: string): void => { assert.ok(typeof t === "string" && t.trim().length > 2, `${dossier}, ${ou}`); };
    assert.equal(m.id, dossier); assert.match(m.id, /^[a-z0-9]+(-[a-z0-9]+)*$/); assert.ok(m.famille in FAMILLES);
    for (const [ou, t] of Object.entries({ nom: m.nom, resume: p.resume, pour: p.pour, inutile: p.inutile })) plein(t, ou);
    assert.ok(p.etapes.length >= 3 && p.etapes.length <= 4, "trois ou quatre étapes"); p.etapes.forEach((t) => plein(t, "étape")); assert.ok(p.ou.length); p.ou.forEach((t) => plein(t, "où"));
    if (m.famille !== "saisie") plein(p.exemple, "exemple");
    assert.match(p.couleur, /^#[0-9a-f]{6}$/); assert.match(p.picto, /^(<(rect|path|circle|ellipse|polygon|g)\b[^<>]*\/?>|<\/g>)+$/, "tracés seulement"); assert.doesNotMatch(p.picto, /\bon\w+=|href|url\(|style=/i);
    assert.ok(p.captures.length, "au moins une capture"); assert.equal(new Set(p.captures.map((c) => c.nom)).size, p.captures.length); for (const c of p.captures) { assert.match(c.nom, /^[a-z0-9-]+$/); plein(c.legende, "légende"); }
    if (situation) { assert.ok(p.sources.length, "une situation cite sa source"); for (const s of p.sources) { assert.match(s.adresse ?? "", /^https:\/\//); assert.match(s.verifieLe ?? "", /^\d{4}-\d\d-\d\d$/); } assert.ok(m.utilise, "une situation dit où elle sert"); }
    else assert.equal(m.utilise, undefined, "seule une situation peut refuser de s'éteindre");
    assert.ok(m.mots.length, "au moins un mot à lui"); m.mots.forEach((t) => plein(t, "mot"));
  });
  test(`${dossier} : \`lire\` accepte n'importe quoi et rend toujours des réglages valables`, () => {
    const r = hasard(41), tirer = (n: number): Json => { const k = Math.floor(r() * (n > 0 ? 9 : 6)); return ([null, true, -1.5, 1e9, "", "é".repeat(30)] as Json[])[k] ?? (k === 6 ? [tirer(n - 1)] : Object.fromEntries(["regle", "mienne", "x", "__proto__", "actif"].map((c) => [c, tirer(n - 1)]))); };
    const essais: Json[] = [m.reglages.depart, null, [], {}, "", 0, ...Array.from({ length: 400 }, () => tirer(3))];
    // Chaque champ du départ remplacé par autre chose.
    const depart = m.reglages.depart; if (depart && typeof depart === "object" && !Array.isArray(depart)) for (const c of Object.keys(depart)) for (let i = 0; i < 40; i++) essais.push({ ...depart, [c]: tirer(3) });
    for (const x of essais) {
      const lu = m.reglages.lire(x), ecrit = JSON.stringify(lu); assert.ok(ecrit.length <= BORNES.json); assert.deepEqual(JSON.parse(ecrit), lu, "du JSON, rien d'autre"); assert.deepEqual(m.reglages.lire(lu), lu, "relire ne change plus rien");
    }
    assert.deepEqual(m.reglages.lire(depart), depart);
  });
  if (!situation) test(`${dossier} : allumé ou éteint, mêmes présences, même abattement, même déclaration`, () => {
    const regler = (d: Dossier, actif: boolean): Dossier => ({ ...d, modules: [...d.modules.filter((x) => x.id !== m.id), { id: m.id, actif, reglages: reglagesDe(m, d) }] });
    const tout = (d: Dossier, jour: string): unknown => {
      const ctx = { ...d, aujourdhui: D(jour), maintenant: "2027-01-05T10:00:00.000Z" }, B = bareme(d.smicAjoutes);
      return { mois: d.mois.map((x) => [x, etatSemaines(x, ctx), pointsACompleter(x, d.enfants, null), manquePourCloturer(x, ctx), x.jours.map((j) => etatJour(x, j.date, ctx))]), annees: [...new Set(d.mois.map((x) => x.annee))].map((a) => { const b = bilanAnnee(d.mois, reglagesAnnee(d.annees, a, ""), ctx, B); return [b, declaration(b, 1), declaration(b, 2)]; }) };
    };
    const l: [Dossier, string][] = [[dossierExemple(D("2027-01-05")), "2027-01-05"], ...Array.from({ length: 12 }, (_, g): [Dossier, string] => [dossierHasard(hasard(700 + g), 2025 + (g % 2), { majore: g % 2 === 0, repas: g % 3 === 0, oublis: g % 4 === 0 }), "2027-01-05"])];
    for (const [d, jour] of l) { const on = regler(d, true), off = regler(d, false); assert.equal(estActif(m, on), true); assert.equal(estActif(m, off), false); assert.deepEqual(tout(on, jour), tout(off, jour)); assert.deepEqual(tout(off, jour), tout(d, jour)); }
  });
}

// --- Qui peut lire et écrire quoi
/** Écritures permises en plus de `etat.modules`, avec leur raison. Une vue ou une situation modifie les présences ; tout autre module est refusé ici. */
const ECRITURES: Readonly<Record<string, readonly string[]>> = {
  "heures-sup": ["changerEnsemble"], // les réunions, rangées dans les jours depuis toujours ; l'essai du module vérifie que rien d'autre ne change
  fiches: ["ecrirePhoto", "supprimerPhoto"] // les photos ont leur propre rangement
};
const ECRIRE = /\.(enregistrer|changer|changerEnsemble|remplacer|remplacerDossier|toutEffacer|ecrirePhoto|supprimerPhoto|repartirDeZero|ecrire(?:Reglages|Identite|Employeur|Modules|DonneeModule|SmicAjoutes|Enfant|Absence|Annee|Mois|Ensemble))\s*\(|\.(dossier|photos)\s*=[^=]/g;
const DEHORS = /\bfetch\b|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|__TAURI|\bimport\s*\(|<iframe|\bsrc="http/;
for (const { dossier, m } of MODULES) test(`${dossier} : pas de réseau, pas d'autre module, pas d'écriture ailleurs`, () => {
  for (const f of fichiers(join(DOSSIER, dossier))) {
    if (f.includes(`${dossier}/essais/`)) continue;
    const ici = relative(DOSSIER, f), texte = readFileSync(f, "utf8"), permis = m.famille === "saisie" || m.famille === "situation" ? ["changer", "changerEnsemble"] : ECRITURES[dossier] ?? [];
    for (const x of imports(f)) assert.ok(x === "svelte" || x.startsWith("svelte/") || x === "stockage/contrat.ts" || /^modules\/(?!registre|anciens)[\w-]+\.ts$/.test(x) || ["core/", "ui/", `modules/${dossier}/`].some((d) => x.startsWith(d)), `${ici} importe ${x}`);
    assert.doesNotMatch(texte, DEHORS, ici);
    for (const [ecrit, nom, champ] of texte.matchAll(ECRIRE)) assert.ok(nom && permis.includes(nom), `${ici} écrit : ${ecrit} (${nom ?? champ})`);
  }
});
/** Écrans restés dans src/ui mais montrés par un seul module : la base ne s'en sert pas. */
const A_UN_MODULE = /^ui\/(saisie\/(semaine\/(?!jours\.ts)|journee\/)|copies\/(FenetreReprise|reprise\/))/;
/** Seule exception, les situations : leurs écrans et leur calcul sont dans la base, qui demande seulement si elles sont actives. */
test("la base ne connaît aucun module : elle passe par le registre", () => {
  for (const f of fichiers(RACINE)) {
    const ici = relative(RACINE, f); if (ici.startsWith("modules/") || A_UN_MODULE.test(ici)) continue;
    for (const x of imports(f)) { assert.ok(!MODULES.some(({ dossier: d, m }) => x.startsWith(`modules/${d}/`) && !(m.famille === "situation" && x.endsWith("/module.ts"))), `${ici} importe ${x}`); assert.ok(!A_UN_MODULE.test(x), `${ici} importe ${x}`); if (/^(core|stockage)\//.test(ici)) assert.ok(!x.startsWith("modules/") && !x.startsWith("ui/"), `${ici} importe ${x}`); }
  }
  for (const f of fichiers(join(RACINE, "ui"))) if (!A_UN_MODULE.test(relative(RACINE, f))) for (const { dossier: d, m } of MODULES) if (m.famille !== "situation") assert.ok(!new RegExp(`(actif|activer|vueSaisie\\s*===?|module:)\\W*["'\`]?${d}["'\`]`).test(readFileSync(f, "utf8")), `${relative(RACINE, f)} nomme ${d}`);
});

test("personne déjà équipée : ses modules existent, ses réglages sont compris tels quels", () => {
  // « accueil-ponctuel » arrive avec le lot 13.
  for (const x of MODULES_ANCIENS) { const m = MODULES.find((y) => y.dossier === x.id)?.m; if (!m) { assert.equal(x.id, "accueil-ponctuel"); continue; } assert.equal(x.actif, true); if (x.reglages) assert.deepEqual({ ...(m.reglages.lire(x.reglages) as object), ...(x.reglages as object) }, m.reglages.lire(x.reglages)); }
  for (const f of FICHES) for (const x of f.modules) { const m = MODULES.find((y) => y.dossier === x.id)?.m; if (!m) { assert.equal(x.id, "accueil-ponctuel"); continue; } if (x.reglages) assert.notDeepEqual(m.reglages.lire(x.reglages), m.reglages.depart, `${f.id} : réglage non compris par ${x.id}`); }
});
