/** Ce qui relie les lots 7, 8 et 9. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { atelier } from "./atelier.ts";
const a = atelier();
const accueil = async (derniere: string) => {
  const p = await a.ouvrir();
  return p.evaluate(`(async () => {
    const [{ mount }, App, { Etat }, { stockageMemoire }, { dossierExemple }] = await Promise.all(["/node_modules/svelte/src/index-client.js","/src/ui/App.svelte","/src/ui/etat.svelte.ts","/src/stockage/memoire.ts","/src/exemple/exemple.ts"].map((f) => import(f)));
    // De vraies données : l'exemple, lui, n'a pas de rappel.
    const d = JSON.parse(JSON.stringify(dossierExemple("2027-01-05")).replaceAll("exemple-", "enfant-")), etat = new Etat(stockageMemoire(d), () => new Date("2027-01-05T10:12:00"), { derniere: async () => (${derniere}), demandee: async () => null, surDemande: () => () => {} });
    document.body.innerHTML = "<div id=x></div>"; mount(App.default, { target: document.getElementById("x"), props: { etat } });
    await new Promise((r) => setTimeout(r, 900));
    const e = new DragEvent("drop", { cancelable: true, bubbles: true }); document.body.dispatchEvent(e);
    return [document.body.innerText.match(/Copie de sauvegarde[^A-Z]*\\n?.*/)?.[0]?.replace(/\\s+/g, " ") ?? null, e.defaultPrevented];
  })()`);
};
test("rappel de copie sur l'accueil, et fichier lâché à côté sans effet", async () => {
  assert.deepEqual(await accueil(`{ nomFichier: "x", octets: 1, le: "2026-11-20T10:00:00.000Z" }`), ["Copie de sauvegarde La dernière date de 45 jours", true]);
  assert.deepEqual(await accueil(`{ nomFichier: "x", octets: 1, le: "2027-01-05T08:30:00.000Z" }`), [null, true]);
});
test("une fenêtre rouverte aussitôt après sa fermeture reste ouverte", async () => {
  const p = await a.ouvrir({ chemin: "/?date=2027-01-05" }); await p.waitForFunction("window.etat?.phase === 'pret'");
  assert.equal(await p.evaluate(`(async () => { const e = window.etat; e.fenetre = "affichage"; await new Promise((r) => setTimeout(r, 200)); e.fenetre = null; await new Promise((r) => queueMicrotask(r)); await Promise.resolve(); await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); e.fenetre = "affichage"; await new Promise((r) => setTimeout(r, 400)); return e.fenetre + document.querySelectorAll("dialog[open]").length; })()`), "affichage1");
  await p.close();
});
