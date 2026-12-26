import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { aller, atelier, regler, repos } from "./atelier.ts";
import { point } from "../src/ui/composants/trajet.ts";

const a = atelier();
const x = (p: Page) => p.locator(".train").evaluate((e) => e.getBoundingClientRect().left);
const etape = (p: Page, n: string) => p.getByRole("list", { name: "Étapes du mois" }).getByRole("button", { name: new RegExp(n) }).click();
/** Relève la position à chaque image jusqu'à l'arrêt ; `demiTour` : étape choisie quand le train a fait `apres` pixels. */
const suivre = (p: Page, vers: string, demiTour?: { vers: string; apres: number }) => p.evaluate(async ({ vers, demiTour }) => {
  const choisir = (n: string) => [...document.querySelectorAll<HTMLElement>("ol button")].find((b) => b.textContent?.includes(n))?.click();
  const train = document.querySelector(".train") as SVGSVGElement, voie = train.parentElement as HTMLElement;
  const l: { x: number; t: number; sens: string | undefined }[] = [], debut = train.getBoundingClientRect().left; let tourne = false, vu = false;
  choisir(vers);
  await new Promise<void>((fin) => { const image = (t: number) => {
    const ici = train.getBoundingClientRect().left; l.push({ x: ici, t, sens: voie.dataset["roule"] });
    if (demiTour && !tourne && Math.abs(ici - debut) > demiTour.apres) { tourne = true; choisir(demiTour.vers); }
    vu ||= Boolean(voie.dataset["roule"]);
    if ((vu && !voie.dataset["roule"]) || l.length > 600) fin(); else requestAnimationFrame(image);
  }; requestAnimationFrame(image); });
  return { l, meme: document.querySelector(".train") === train, nombre: document.querySelectorAll(".train").length };
}, { vers, demiTour });

test("train : avance puis recule jusqu'à l'étape, un seul élément gardé en place", async () => {
  const p = await a.ouvrir(); await aller(p, "Saisie"); await repos(p);
  const x0 = await x(p), av = await suivre(p, "Bilan"), x1 = await x(p);
  assert.ok(x1 > x0 + 400); assert.ok(av.meme); assert.equal(av.nombre, 1);
  assert.ok(av.l.every((q, i, l) => i === 0 || q.x >= (l[i - 1]?.x ?? 0) - 0.1), "toujours vers l'avant");
  assert.ok(av.l.some((q) => q.sens === "avant") && !av.l.some((q) => q.sens === "arriere"));
  const ar = await suivre(p, "Salaire"), x2 = await x(p);
  assert.ok(x2 < x1 - 50 && x2 > x0); assert.ok(ar.meme);
  assert.ok(ar.l.every((q, i, l) => i === 0 || q.x <= (l[i - 1]?.x ?? 0) + 0.1), "toujours vers l'arrière");
  assert.ok(ar.l.some((q) => q.sens === "arriere"));
  await p.close();
});
test("train : demi-tour en route sans saut", async () => {
  const p = await a.ouvrir(); await aller(p, "Saisie"); await repos(p);
  const x0 = await x(p), r = await suivre(p, "Bilan", { vers: "Présences", apres: 250 }), haut = Math.max(...r.l.map((q) => q.x));
  assert.ok(haut > x0 + 250, "il était parti"); assert.ok(Math.abs((await x(p)) - x0) < 1, "il est revenu"); assert.ok(r.meme);
  // Au plus 3 px par milliseconde : une position qui saute dépasserait largement.
  r.l.forEach((q, i, l) => { const v = l[i - 1]; if (v) assert.ok(Math.abs(q.x - v.x) <= 3 * Math.max(8, q.t - v.t), `saut de ${q.x - v.x} px en ${q.t - v.t} ms`); });
  await p.close();
});
test("trajet : position et vitesse continues au demi-tour, arrêt exact", () => {
  const un = { de: 0, vers: 1, vitesse: 0, duree: 1200 }, m = point(un, 500), deux = { de: m.x, vers: 0, vitesse: m.vitesse, duree: 1000 }, d = point(deux, 0);
  assert.ok(m.vitesse > 0); assert.ok(Math.abs(d.x - m.x) < 1e-9 && Math.abs(d.vitesse - m.vitesse) < 1e-9);
  assert.ok(point(deux, 10).x > m.x, "il freine avant de repartir");
  assert.deepEqual(point(deux, 1000), { x: 0, vitesse: 0 });
  const e = 1e-3; for (const t of [1, 300, 700, 999]) assert.ok(Math.abs((point(deux, t + e).x - point(deux, t - e).x) / (2 * e) - point(deux, t).vitesse) < 1e-6);
});
test("train : approche à chaque semaine relue, suit la largeur, wagons chargés", async () => {
  const p = await a.ouvrir(); await aller(p, "Saisie"); await repos(p);
  const x0 = await x(p); await p.getByRole("button", { name: /Relire une semaine/ }).click(); await repos(p); assert.ok((await x(p)) > x0 + 20);
  assert.equal(await p.locator(".charge.vide").count(), 2);
  await p.getByRole("checkbox", { name: "Présences validées" }).click(); assert.equal(await p.locator(".charge.vide").count(), 1);
  await etape(p, "Bilan"); await repos(p); await p.setViewportSize({ width: 800, height: 860 });
  const [t, g] = await p.evaluate(() => [".train", ".gare"].map((s) => document.querySelector(s)?.getBoundingClientRect())); assert.ok(t && g && t.right <= g.left && g.left - t.right < 30, "le train est à la gare");
  await p.close();
});
for (const cas of ["réglage", "système"] as const) test(`animations coupées (${cas}) : tout est immédiat`, async () => {
  const p = await a.ouvrir({ reduit: cas === "système" });
  if (cas === "réglage") await regler(p, "Animations", "Non");
  const actives = () => p.evaluate(() => document.getAnimations().length + document.querySelectorAll(".fantome").length);
  for (const n of ["Années", "Paramètres", "Accueil", "Saisie"] as const) { await aller(p, n); assert.equal(await actives(), 0, n); }
  const x0 = await x(p); await etape(p, "Bilan"); assert.ok((await x(p)) > x0 + 400); assert.equal(await actives(), 0);
  await p.getByRole("button", { name: "Ouvrir une fenêtre" }).click(); assert.equal(await actives(), 0);
  await p.close();
});
test("au repos : aucune animation active ni calcul à chaque image", async () => {
  const p = await a.ouvrir();
  await p.evaluate(() => { const w = window as unknown as { n: number }; w.n = 0; const vrai = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { w.n++; return vrai(f); }; });
  for (const n of ["Accueil", "Saisie", "Années", "Paramètres"] as const) {
    await aller(p, n); await p.mouse.move(3, 500); await p.waitForTimeout(5000);
    assert.equal(await p.evaluate(() => document.getAnimations().length), 0, n);
    await p.evaluate(() => { (window as unknown as { n: number }).n = 0; }); await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => (window as unknown as { n: number }).n), 0, n);
  }
  await p.close();
});
test("fondu entre pages : l'ancienne page couvre l'écran pendant que la nouvelle arrive, puis s'en va", async () => {
  const p = await a.ouvrir(); await repos(p);
  const r = await p.evaluate(async () => {
    [...document.querySelectorAll<HTMLElement>("nav button")].find((b) => b.textContent?.includes("Années"))?.click();
    await new Promise((f) => setTimeout(f, 0));
    const f = document.querySelector<HTMLElement>(".fantome"); if (!f) return null;
    const q = f.getBoundingClientRect();
    return { ancien: f.querySelector("h1")?.textContent, nouveau: document.querySelector("main h1")?.textContent, teinte: getComputedStyle(f).getPropertyValue("--teinte"), couvre: q.left <= 0 && q.right >= document.documentElement.clientWidth && q.bottom >= innerHeight, cache: f.inert && f.getAttribute("aria-hidden") };
  });
  assert.deepEqual(r, { ancien: "Décembre 2026", nouveau: "Années", teinte: "rgb(255, 122, 92)", couvre: true, cache: "true" });
  await p.locator(".fantome").waitFor({ state: "detached" });
  await p.close();
});
