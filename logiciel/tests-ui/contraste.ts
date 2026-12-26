import type { Page } from "playwright";

/** Rapport de contraste calculé sur chaque texte visible, fonds transparents superposés compris. */
export const contrastes = (p: Page, dans = "body") => p.evaluate((dans) => {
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
  for (const e of document.querySelectorAll(`${dans}, ${dans} *`)) {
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
    // Anneau du clavier de l'élément mesuré : 3 pour 1 avec le halo posé juste à côté.
  const actif = document.activeElement, porteur = actif?.matches(":focus-visible") ? [actif, actif.nextElementSibling, actif.closest(".cadre")].find((x) => x && getComputedStyle(x).outlineStyle === "solid") : null;
  if (porteur) { const s = getComputedStyle(porteur), halo = s.getPropertyValue("--papier"), f = matchMedia("(forced-colors: active)").matches ? fond(porteur.parentElement) : porteur.closest(".message") ? fond(porteur) : lire(halo); juger(porteur, s.outlineColor, "anneau du clavier", 3, f); }
  return { l: [...new Set(l)], n };
}, dans);
