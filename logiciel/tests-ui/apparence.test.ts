import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { aller, atelier, NOMS_PAGES, repos } from "./atelier.ts";

const a = atelier();

/** Tout ce qui dépasse : la page, un texte coupé, ou un élément qui sort de son cadre. */
const debordements = (p: Page) => p.evaluate(() => {
  const l: string[] = [], large = document.documentElement.clientWidth, dit = (e: Element) => `${e.tagName.toLowerCase()}.${e.getAttribute("class") ?? ""} « ${(e.textContent ?? "").trim().slice(0, 30)} »`;
  if (document.documentElement.scrollWidth > large) l.push(`page : ${document.documentElement.scrollWidth} px pour ${large}`);
  for (const e of document.querySelectorAll("header *, main *, dialog[open] *")) {
    if (e.closest("svg, .lecteur, details:not([open]) > :not(summary)") || !e.getClientRects().length) continue;
    const r = e.getBoundingClientRect(); if (r.right > large + 0.5 || r.left < -0.5) l.push(`hors de l'écran : ${dit(e)}`);
    if (e instanceof HTMLElement && e.clientWidth && e.scrollWidth > e.clientWidth + 1 && !e.querySelector("svg, .lecteur") && !e.closest(".ligne, .titre")) l.push(`contenu coupé : ${dit(e)}`);
    if (e.matches("button, label, .carte *")) { const c = e.closest(".carte, dialog, header")?.getBoundingClientRect(); if (c && (r.right > c.right + 1 || r.left < c.left - 1)) l.push(`sort du cadre : ${dit(e)}`); }
  }
  return [...new Set(l)];
});
for (const largeur of [720, 1024, 1366]) test(`aucun débordement à ${largeur} px, trois tailles de texte`, async () => {
  for (const taille of ["normale", "grande", "tres-grande"] as const) {
    const p = await a.ouvrir({ largeur, taille });
    for (const n of NOMS_PAGES) {
      await aller(p, n); await repos(p); assert.deepEqual(await debordements(p), [], `${taille}, ${n}`);
      if (n === "Accueil") assert.ok(await p.evaluate(() => { const d = document.querySelector(".dessin svg"), r = d?.getBoundingClientRect(); return !r?.width || [...document.querySelectorAll(".bandeau h1, .bandeau p span, .bandeau button")].every((e) => { const x = document.createRange(); x.selectNodeContents(e); return x.getBoundingClientRect().right < r.left + r.width * 0.2; }); }), `le dessin passe sous le texte, ${taille}`);
    }
    for (const b of ["Ouvrir une fenêtre", "Fenêtre en deux étapes"]) { await p.getByRole("button", { name: b }).click(); await repos(p); assert.deepEqual(await debordements(p), [], `${taille}, ${b}`); await p.keyboard.press("Escape"); }
    await p.close();
  }
});

test("commandes : au moins 44 px de haut et un nom", async () => {
  const p = await a.ouvrir({ largeur: 1024 });
  for (const n of NOMS_PAGES) {
    await aller(p, n);
    const petits = await p.evaluate(() => [...document.querySelectorAll("button, summary, .choix label, label:has(input[type=checkbox]), input[type=text]")].filter((e) => e.getClientRects().length && !e.closest(".fantome")).flatMap((e) => {
      const r = e.getBoundingClientRect(), z = getComputedStyle(e, "::after"), h = Math.max(r.height, z.content !== "none" ? parseFloat(z.height) || 0 : 0), w = Math.max(r.width, z.content !== "none" ? parseFloat(z.width) || 0 : 0);
      const cadre = e.closest(".cadre")?.getBoundingClientRect().height ?? 0, nom = e.getAttribute("aria-label") ?? e.textContent?.trim() ?? "";
      return [...(Math.max(h, cadre) < 43.9 || w < 43.9 ? [`${nom} : ${w} × ${h}`] : []), ...(!nom && e.tagName === "BUTTON" ? ["bouton sans nom"] : [])];
    }));
    assert.deepEqual(petits, [], n);
  }
  await p.close();
});

/** Rapport de contraste calculé sur chaque texte visible, fonds transparents superposés compris. */
const contrastes = (p: Page) => p.evaluate(() => {
  type C = [number, number, number, number];
  const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas");
  const memo = new Map<string, C>();
  const lire = (c: string): C => { let v = memo.get(c); if (!v) { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const d = ctx.getImageData(0, 0, 1, 1).data; v = [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0, (d[3] ?? 0) / 255]; memo.set(c, v); } return v; };
  const sur = (h: C, b: C): C => [0, 1, 2].map((i) => (h[i] ?? 0) * h[3] + (b[i] ?? 0) * (1 - h[3])).concat(1) as C;
  const fond = (e: Element | null): C => { if (!e) return lire(getComputedStyle(document.documentElement).colorScheme.includes("dark") ? "#000" : "#fff"); const c = lire(getComputedStyle(e).backgroundColor); return c[3] === 1 ? c : sur(c, fond(e.tagName === "DIALOG" ? null : e.parentElement)); };
  const lum = (c: C) => { const [r, v, b] = c.map((x) => { const y = x / 255; return y <= 0.04045 ? y / 12.92 : ((y + 0.055) / 1.055) ** 2.4; }); return 0.2126 * (r ?? 0) + 0.7152 * (v ?? 0) + 0.0722 * (b ?? 0); };
  const rapport = (x: C, y: C) => { const [h, b] = [lum(x), lum(y)].sort((m, n) => n - m); return ((h ?? 0) + 0.05) / ((b ?? 0) + 0.05); };
  const l: string[] = []; let n = 0;
  const juger = (e: Element, couleur: string, texte: string, seuil: number, f = fond(e)) => { n++; const r = rapport(sur(lire(couleur), f), f); if (r < seuil) l.push(`${r.toFixed(2)} < ${seuil} : ${texte.trim().slice(0, 40)} (${e.tagName}.${e.getAttribute("class")})`); };
  for (const e of document.querySelectorAll("body *")) {
    if (e.closest("svg, script, .fantome, .lecteur, :disabled, .desactive, fieldset:disabled") || e.matches("input:disabled + span") || !e.getClientRects().length) continue;
    if (document.querySelector("dialog[open]") && !e.closest("dialog")) continue;
    const s = getComputedStyle(e), px = parseFloat(s.fontSize), seuil = px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5;
    const t = [...e.childNodes].filter((x) => x.nodeType === 3).map((x) => x.textContent).join("");
    if (t.trim()) juger(e, s.color, t, seuil);
    if (e instanceof HTMLInputElement && e.type === "text") { juger(e, e.value ? s.color : getComputedStyle(e, "::placeholder").color, e.value || e.placeholder || "champ", seuil); }
    // Bord des champs et cases : 3 pour 1 avec ce qui l'entoure.
    if (e.matches("input:not(.lecteur), .cadre") && parseFloat(s.borderTopWidth) > 0) juger(e, s.borderTopColor, "bord de champ", 3, fond(e.parentElement));
    for (const svg of e.querySelectorAll(":scope > svg[stroke=currentColor]")) juger(e, getComputedStyle(svg).color, "icône", 3);
  }
  return { l: [...new Set(l)], n };
});
for (const sombre of [false, true]) test(`contraste ${sombre ? "en sombre" : "en clair"} sur les quatre couleurs`, async () => {
  const p = await a.ouvrir({ sombre });
  await p.locator("summary").click(); 
  for (const n of NOMS_PAGES) {
    await aller(p, n); await p.mouse.move(2, 500); await repos(p);
    const r = await contrastes(p); assert.ok(r.n > 90, `${r.n} textes mesurés`); assert.deepEqual(r.l, [], n);
    if (n === "Saisie") { await p.getByRole("checkbox", { name: "Présences validées" }).click(); await p.getByRole("button", { name: /^Salaire/ }).click(); await repos(p); assert.deepEqual((await contrastes(p)).l, [], "étape faite"); }
    // Anneau du clavier : visible sur la couleur de la page et sur une carte.
    const anneau = await p.evaluate(() => [".bandeau", ".carte", "header"].map((s) => { const c = getComputedStyle(document.querySelector(s) as Element); return [c.getPropertyValue("--foyer").trim(), c.getPropertyValue("--papier").trim()]; }));
    for (const [f, papier] of anneau) assert.notEqual(f, papier);
  }
  await p.getByRole("button", { name: "Ouvrir une fenêtre" }).click(); await repos(p); assert.deepEqual((await contrastes(p)).l, [], "fenêtre"); await p.keyboard.press("Escape");
  await p.getByRole("button", { name: "Message avec « Annuler »" }).click(); await repos(p); assert.deepEqual((await contrastes(p)).l, [], "message");
  await p.close();
});
test("le mode sombre du système change bien les couleurs", async () => {
  const fond = async (sombre: boolean) => { const p = await a.ouvrir({ sombre }); const c = await p.evaluate(() => getComputedStyle(document.querySelector(".carte") as Element).backgroundColor); await p.close(); return c; };
  assert.equal(await fond(false), "rgb(255, 255, 255)"); assert.equal(await fond(true), "rgb(35, 31, 46)");
});
test("polices livrées avec le logiciel, vraiment utilisées", async () => {
  const p = await a.ouvrir();
  assert.deepEqual(await p.evaluate(() => ["400 16px 'Figtree Variable'", "800 16px 'Gabarito Variable'"].map((f) => document.fonts.check(f, "Été 1 850 €"))), [true, true]);
  assert.ok(await p.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").length >= 2));
  await p.close();
});
