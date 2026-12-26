/** L'état partagé, dans le navigateur, avec un stockage qui tombe en panne sur demande. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { atelier } from "./atelier.ts";
const a = atelier();

test("après un échec, l'écran et l'ordinateur disent la même chose et rien n'est effacé ensuite", async () => {
  const page = await a.ouvrir();
  const r = await page.evaluate(async () => {
    const charger = (f: string) => import(/* @vite-ignore */ f);
    const { Etat } = await charger("/src/ui/etat.svelte.ts"), { stockageMemoire } = await charger("/src/stockage/memoire.ts"), { ErreurStockage } = await charger("/src/stockage/contrat.ts");
    const vrai = stockageMemoire(); let panne = false;
    const etat = new Etat({ ...vrai, ecrireIdentite: async (i: unknown) => { if (panne) { panne = false; throw new ErreurStockage("disque-plein", "Le disque est plein."); } await vrai.ecrireIdentite(i); } });
    await etat.ouvrir();
    const ecrire = (x: Record<string, string>) => { const { prenom, nom, employeur } = etat.dossier, n = { prenom, nom, employeur, ...x }; return etat.enregistrer({ ...etat.dossier, ...n }, (s: typeof vrai) => s.ecrireIdentite(n)); };
    panne = true;
    const un = ecrire({ prenom: "Sylvie" }), deux = ecrire({ nom: "Martin" });
    const rendus = [await un, await deux], message = etat.message, apresPanne = [etat.dossier.prenom, etat.dossier.nom];
    await ecrire({ prenom: "Sylvie" }); await ecrire({ employeur: "CCAS" });
    const d = await vrai.lireDossier();
    return { rendus, message, apresPanne, ecran: [etat.dossier.prenom, etat.dossier.nom, etat.dossier.employeur], disque: [d.prenom, d.nom, d.employeur] };
  });
  assert.deepEqual(r.rendus, [false, false]); assert.deepEqual(r.apresPanne, ["", ""]);
  assert.match(r.message.texte, /^Non enregistré/); assert.equal(r.message.genre, "erreur");
  assert.deepEqual(r.ecran, ["Sylvie", "", "CCAS"]); assert.deepEqual(r.disque, r.ecran);
});

test("rouvert juste après fermeture : patiente, puis s'ouvre sans message", async () => {
  const page = await a.ouvrir();
  const r = await page.evaluate(async () => {
    const charger = (f: string) => import(/* @vite-ignore */ f);
    const { Etat } = await charger("/src/ui/etat.svelte.ts"), { stockageMemoire } = await charger("/src/stockage/memoire.ts"), { ErreurStockage } = await charger("/src/stockage/contrat.ts");
    const vrai = stockageMemoire(); let refus = 3;
    const etat = new Etat({ ...vrai, lireDossier: async () => { if (refus-- > 0) throw new ErreurStockage("deja-ouvert", "Déjà ouvert."); return vrai.lireDossier(); } });
    await etat.ouvrir(); return [etat.phase, etat.blocage];
  });
  assert.deepEqual(r, ["pret", null]);
});

test("une saisie faite pendant la relecture d'après panne est abandonnée, pas mélangée", async () => {
  const page = await a.ouvrir();
  const r = await page.evaluate(async () => {
    const charger = (f: string) => import(/* @vite-ignore */ f), pause = (ms: number) => new Promise((x) => setTimeout(x, ms));
    const { Etat } = await charger("/src/ui/etat.svelte.ts"), { stockageMemoire } = await charger("/src/stockage/memoire.ts"), { ErreurStockage } = await charger("/src/stockage/contrat.ts");
    const vrai = stockageMemoire(); let panne = true, lente = false;
    const etat = new Etat({ ...vrai, lireDossier: async () => { if (lente) await pause(200); return vrai.lireDossier(); }, ecrireIdentite: async (i: unknown) => { if (panne) { panne = false; lente = true; throw new ErreurStockage("disque-plein", "Le disque est plein."); } await vrai.ecrireIdentite(i); } });
    await etat.ouvrir();
    const ecrire = (x: Record<string, string>) => { const { prenom, nom, employeur } = etat.dossier, n = { prenom, nom, employeur, ...x }; return etat.enregistrer({ ...etat.dossier, ...n }, (s: typeof vrai) => s.ecrireIdentite(n)); };
    const un = ecrire({ prenom: "Sylvie" }); await pause(60); const deux = ecrire({ nom: "Martin" }); const rendus = [await un, await deux];
    const d = await vrai.lireDossier(); return { rendus, ecran: [etat.dossier.prenom, etat.dossier.nom], disque: [d.prenom, d.nom] };
  });
  assert.deepEqual(r.rendus, [false, false]); assert.deepEqual(r.ecran, r.disque);
});
