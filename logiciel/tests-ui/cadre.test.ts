/** Barre de fenêtre intégrée : boutons, déplacement, boîtes de dialogue. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { atelier } from "./atelier.ts";
import { cadreDe } from "../src/ui/cadre.ts";
const a = atelier();
const ouvrir = async (cadre: string) => { const p = await a.ouvrir({ chemin: `/?date=2027-01-05${cadre}` }); await p.waitForFunction("window.etat?.phase === 'pret'"); return p; };

test("le cadre dépend du système, jamais dans un navigateur", () => {
  assert.equal(cadreDe("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", true), "mac");
  assert.equal(cadreDe("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/130", true), "boutons");
  assert.equal(cadreDe("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/130", false), null);
});
test("Windows : trois boutons hors du parcours au clavier, jamais recouverts, présents aussi dans une boîte de dialogue", async () => {
  for (const [largeur, taille] of [[1280, "normale"], [720, "normale"], [720, "tres-grande"]] as const) {
    const p = await ouvrir("&cadre=boutons"); await p.setViewportSize({ width: largeur, height: 560 });
    await p.evaluate(`etat.enregistrer({ ...etat.dossier, reglages: { ...etat.dossier.reglages, tailleTexte: "${taille}" } }, async () => {})`); await p.waitForTimeout(300);
    const noms = ["Réduire", "Agrandir", "Fermer le logiciel"], atteints = (): Promise<string[]> => p.evaluate(() => [...document.querySelectorAll<HTMLElement>("[aria-label=Fenêtre] button")].filter((b) => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest("button") === b; }).map((b) => b.ariaLabel ?? ""));
    assert.deepEqual(await atteints(), noms, `${largeur} ${taille}`);
    assert.equal(await p.locator("[aria-label=Fenêtre] button:not([tabindex='-1'])").count(), 0);
    assert.equal(await p.evaluate(() => { const b = document.querySelector("[aria-label=Fenêtre]")!.getBoundingClientRect(); return [...document.querySelectorAll("header button")].some((x) => { const r = x.getBoundingClientRect(); return r.right > b.left && r.top < b.bottom; }); }), false, "l'en-tête laisse la place");
    await p.evaluate("etat.fenetre = 'affichage'"); await p.waitForTimeout(500); assert.deepEqual(await atteints(), noms, "au-dessus de la boîte de dialogue");
    await p.close();
  }
});
test("l'en-tête sert à déplacer la fenêtre ; sur Mac, la place des pastilles reste libre ; dans un navigateur, rien ne change", async () => {
  const p = await ouvrir("&cadre=mac"); assert.equal(await p.locator("header").getAttribute("data-tauri-drag-region"), "deep"); assert.equal(await p.locator("[aria-label=Fenêtre]").count(), 0);
  assert.ok(await p.evaluate(() => document.querySelector("header .marque")!.getBoundingClientRect().left >= 90)); await p.close();
  const q = await ouvrir(""); assert.equal(await q.locator("[aria-label=Fenêtre]").count(), 0); assert.equal(await q.evaluate(() => document.documentElement.dataset["cadre"] ?? null), null); await q.close();
});
test("logiciel qui ne démarre pas : un message et un bouton pour fermer", async () => {
  const { readFileSync } = await import("node:fs"); const p = await a.ouvrir({ chemin: "/?date=2027-01-05" });
  const lancer = (contenu: string): Promise<string> => p.evaluate(([code, html]) => { document.body.innerHTML = `<div id="app">${html}</div>`; const w = window as unknown as Record<string, unknown>, appels: string[] = []; w["__TAURI_INTERNALS__"] = { invoke: (c: string) => { appels.push(c); return Promise.resolve(); } };
    const vrai = window.setTimeout; w["setTimeout"] = (f: () => void) => { f(); return 0; }; new Function(code!)(); w["setTimeout"] = vrai; const b = document.querySelector<HTMLButtonElement>("#app button"); b?.click(); delete w["__TAURI_INTERNALS__"]; return `${document.querySelector("#app")!.textContent}|${appels.join()}`; }, [readFileSync(new URL("../public/secours.js", import.meta.url), "utf8"), contenu] as const);
  assert.match(await lancer(""), /n'a pas pu démarrer.*Fermer\|plugin:window\|destroy$/); assert.equal(await lancer("<main>prêt</main>"), "prêt|"); await p.close();
});
