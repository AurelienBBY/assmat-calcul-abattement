import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { dossierVide } from "../src/core/modele.ts";
import { ErreurStockage } from "../src/stockage/contrat.ts";
import { stockageMemoire } from "../src/stockage/memoire.ts";
import { stockageTauri } from "../src/stockage/tauri.ts";
import { conformite, dossierInvente } from "./stockage.conformite.ts";
import { copiesMemoire } from "../src/stockage/copies-memoire.ts";
import { conformiteCopies } from "./stockage.copies.ts";
import { monterDossier, type DossierVersion1 } from "../src/core/versions.ts";
import { brancher, enregistrer, fauxOrdinateur, posteTauri } from "./stockage.parcours.ts";

conformite("mémoire", () => stockageMemoire());
conformite("tauri.ts", () => { brancher(fauxOrdinateur(stockageMemoire())); return stockageTauri(); });

conformiteCopies("copies en mémoire", () => { const s = stockageMemoire(), c = copiesMemoire(s); return { s, c, g: c.gestes }; });
conformiteCopies("copies-tauri.ts", () => posteTauri(fauxOrdinateur(stockageMemoire())));

/** Comme Tauri : les demandes en cours se font la course. Ici la première partie est la dernière servie. */
conformite("tauri.ts, ordinateur qui sert dans le désordre", () => {
  const reel = fauxOrdinateur(stockageMemoire()); let retard = 6;
  brancher(async (c, d, o) => { await new Promise((r) => setTimeout(r, retard = retard > 0 ? retard - 1 : 6)); return reel(c, d, o); });
  return stockageTauri();
});

const jeu = (nom: string) => new URL(`../src-tauri/tests/jeux/${nom}.json`, import.meta.url);
const lireJeu = <T>(nom: string): T => JSON.parse(readFileSync(jeu(nom), "utf8")) as T;
for (const [nom, faire] of [["parcours", enregistrer], ["gros-dossier", async () => dossierInvente(100, { annees: 3, joursParMois: 23 })],
  // Ce que ces vieilles bases doivent devenir : 003.sql et monterDossier font la même chose.
  ["version-1-montee", async () => monterDossier(lireJeu<DossierVersion1>("version-1"))], ["version-2-montee", async () => monterDossier(lireJeu<{ dossier: DossierVersion1 }>("version-2").dossier)]] as const)
  test(`jeu d'essai de Rust à jour : ${nom}`, async () => {
    const attendu = `${JSON.stringify(await faire())}\n`;
    if (process.env["ECRIRE_JEUX"] === "1") writeFileSync(jeu(nom), attendu);
    // Sous Windows, git peut avoir changé la fin de ligne.
    assert.ok(readFileSync(jeu(nom), "utf8").trimEnd() === attendu.trimEnd(), "à refaire avec ECRIRE_JEUX=1 npm test");
  });

test("tauri.ts : toute erreur devient une ErreurStockage lisible", async () => {
  const echouer = async (brut: unknown): Promise<ErreurStockage> => { brancher(() => Promise.reject(brut)); try { await stockageTauri().lireDossier(); } catch (e) { assert.ok(e instanceof ErreurStockage); return e; } throw new Error("aurait dû échouer"); };
  const e = await echouer({ code: "fichier-abime", message: "Abîmé." }); assert.deepEqual([e.code, e.message], ["fichier-abime", "Abîmé."]);
  for (const brut of ["invalid args `enfant`", undefined, null, new TypeError("x"), { code: "toString", message: "x" }, { code: "autre" }]) { const x = await echouer(brut); assert.equal(x.code, "autre"); assert.match(x.message, /Rien n'a été enregistré/); }
});

test("tauri.ts : une valeur que le JSON changerait en « vide » n'est pas envoyée", async () => {
  let envois = 0; brancher(async () => { envois++; return null; });
  const s = stockageTauri(), d = dossierVide();
  for (const x of [NaN, Infinity, undefined]) await assert.rejects(s.remplacerDossier({ ...d, smicAjoutes: [{ du: "2026-01-01", montant: x } as never] }), ErreurStockage);
  assert.equal(envois, 0);
});
