/** Lot 9 : reprise de l'ancien outil. Les copies viennent de son vrai code, photos comprises. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { atelier, repos } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { defauts } from "./lot6.outils.ts";
import { auFoyer, bientot, bouton, capture, essai, fenetre, montrer, net, ouvrir, type Ici } from "./lot9.outils.ts";

const a = atelier();
interface Fichier { name: string; mimeType: string; buffer: Buffer }
const fichier = (name: string, contenu: unknown): Fichier => ({ name, mimeType: "application/json", buffer: Buffer.from(typeof contenu === "string" ? contenu : JSON.stringify(contenu)) });
interface Copie { format: string; year: number; exportedAt?: string; months: Record<string, { netImposable: number; irf: number }>; photos: Record<string, { updatedAt: string; type: string; data: string | null }> }
interface Produites { annees: Copie[]; photos: Copie; abattements: Record<string, number>; empreintes: Record<string, number[]> }

/** 2024 à 2026 dans le vrai ancien outil : mois, profil, photos prises (réduites et redressées par lui), une supprimée. */
let produites: Promise<Produites> | null = null;
const produire = () => (produites ??= (async () => {
  const p = await a.ouvrir({ chemin: "/tests-ui/lot9-ancien.html" });
  const r = await p.evaluate(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const A = (window as any).ABMAT, S = A.storage, F = S.fiches, P = (n: number) => String(n).padStart(2, "0");
    const semaine = Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, { in: "08:00", out: "17:30" }]));
    S.saveProfile({ version: 2, firstName: "Sylvie", lastName: "Martin", employer: "CCAS", children: ["Zoé", "Max"].map((name, i) => ({ id: `c${i + 1}`, name, from: null, to: null, periods: [{ from: null, week: semaine }] })) });
    for (const an of [2024, 2025, 2026]) for (let m = 0; m < (an === 2024 ? 2 : 12); m++) {
      const d = S.blankMonthData(an, m);
      for (let j = 1; j <= 28; j++) { const w = new Date(an, m, j).getDay(); if (w && w < 6) d.days[`${an}-${P(m + 1)}-${P(j)}`] = { off: false, meetings: [], children: { c1: { absent: false, motif: "", slots: [{ in: "08:00", out: j % 3 ? "17:30" : "12:15" }] } } }; }
      d.netImposable = 1500 + m; d.irf = 120.5; d.verified = d.done = true; S.saveMonth(S.monthKey(an, m), d);
    }
    const image = async (l: number, h: number) => { const c = Object.assign(document.createElement("canvas"), { width: l, height: h }), x = c.getContext("2d")!; for (let i = 0; i < 60; i++) { x.fillStyle = `hsl(${i * 37} 80% 50%)`; x.fillRect((i * 97) % l, (i * 61) % h, l / 5, h / 5); } return A.image.compress(await new Promise((r) => c.toBlob(r, "image/png"))); };
    await F.put(F.key(2026, 0, "recto"), await image(2400, 1700)); await F.put(F.key(2026, 0, "verso"), await image(900, 1300)); await F.put(F.key(2026, 5, "recto"), await image(800, 500)); await F.remove(F.key(2026, 5, "recto"));
    const empreintes: Record<string, number[]> = {}; for (const f of ["recto", "verso"]) empreintes[f] = [...new Uint8Array(await (await F.get(F.key(2026, 0, f))).blob.arrayBuffer())];
    return JSON.parse(JSON.stringify({ annees: [2024, 2025, 2026].map((y) => S.buildYearExport(y)), photos: await F.exportYear(2026), abattements: Object.fromEntries([2024, 2025, 2026].map((y) => [y, A.compute.computeYearRecap(y).totals.abatt])), empreintes }));
  });
  await p.close(); return r as Produites;
})());
const tous = (x: Produites): Fichier[] => [...x.annees.map((o) => fichier(`abattement-assmat-${o.year}.json`, o)), fichier("abattement-assmat-2026-fiches.json", x.photos)];

const donner = (p: Page, f: Fichier[]) => fenetre(p).locator("input[type=file]").setInputFiles(f);
const titre = (p: Page, t: string) => fenetre(p).getByRole("heading", { name: t, level: 2 }).waitFor();
/** Répond « aucune photo » si la question est posée. */
async function continuer(p: Page): Promise<void> { await bouton(p, "Continuer").click(); await p.waitForTimeout(80); if (await fenetre(p).getByRole("heading", { name: "Et les photos ?", level: 2 }).count()) await bouton(p, "Non, aucune photo").click(); }
async function commencer(o: Ici = {}): Promise<Page> { const p = await ouvrir(a, o); await montrer(p, "reprise"); return p; }
/** Jusqu'à l'étape de vérification, sans décider d'écart. */
async function verifier(p: Page, f: Fichier[]): Promise<void> { await donner(p, f); await continuer(p); await titre(p, "Années déjà déclarées"); await continuer(p); await titre(p, "Vérifier avant de reprendre"); }
const ici = (p: Page) => essai<string>(p, "JSON.stringify([await essai.vrai.lireDossier(), await essai.vrai.lireBaseReprise(), await essai.vrai.listerPhotos()])");
const texte = async (p: Page) => net(await fenetre(p).innerText());

test("première reprise : trois années et les photos, à l'octet et au centime près", async () => {
  const x = await produire(), p = await commencer({ donnees: "vide" }), avant = await ici(p); await capture(p, "reprise-1");
  assert.ok(await bouton(p, "Continuer").isDisabled()); await donner(p, tous(x)); await fenetre(p).getByText("Présences 2024 : 2 mois").waitFor(); await fenetre(p).getByText("Photos 2026 : 2 photos").waitFor(); await fenetre(p).getByText(/Photos 2025 : aucun fichier choisi/).waitFor(); await capture(p, "reprise-2");
  await continuer(p); await titre(p, "Années déjà déclarées"); const c = (n: number) => fenetre(p).getByRole("checkbox", { name: `${n} : déjà déclarée` }); assert.deepEqual([await c(2024).isChecked(), await c(2025).isChecked(), await c(2026).isChecked()], [true, true, false]); await capture(p, "reprise-3");
  await continuer(p); await titre(p, "Vérifier avant de reprendre"); await fenetre(p).getByText("À reprendre : 26 mois, 2 enfants, 2 photos.").waitFor(); await fenetre(p).getByText(/Ce logiciel suit chaque hausse du SMIC/).waitFor(); assert.equal(await fenetre(p).getByText("Déclarée", { exact: true }).count(), 2); await capture(p, "reprise-4"); assert.equal(await ici(p), avant, "rien d'écrit avant la confirmation");
  await fenetre(p).locator("summary").filter({ hasText: "2026" }).click(); const lignes = await fenetre(p).locator("details[open] tbody tr").allInnerTexts(); assert.equal(lignes.length, 12); assert.equal(await fenetre(p).locator("details[open] tr.change").count(), 7, "de juin à décembre"); await capture(p, "reprise-5");
  await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée"); await fenetre(p).getByText("26 mois et 2 photos : c'est enregistré sur cet ordinateur.").waitFor(); await capture(p, "reprise-6");
  const r = await p.evaluate(async () => { const v = (window as unknown as { essai: { vrai: { lirePhoto(a: number, m: number, f: string): Promise<Uint8Array>; listerPhotos(): Promise<{ modifieLe: string }[]> } } }).essai.vrai; return { recto: [...await v.lirePhoto(2026, 1, "recto")], verso: [...await v.lirePhoto(2026, 1, "verso")], dates: (await v.listerPhotos()).map((i) => i.modifieLe) }; });
  assert.deepEqual([r.recto, r.verso], [x.empreintes["recto"], x.empreintes["verso"]], "photos gardées à l'octet près"); assert.deepEqual(r.dates, [x.photos.photos["2026-01:recto"]?.updatedAt, x.photos.photos["2026-01:verso"]?.updatedAt]);
  const annees = await essai<{ annee: number; declaree: boolean; montantsDeclares: { abattement: number } | null }[]>(p, "etat.dossier.annees"); for (const n of [2024, 2025]) { const y = annees.find((z) => z.annee === n); assert.ok(y?.declaree); assert.equal(y.montantsDeclares?.abattement, Math.round((x.abattements[n] ?? 0) * 100)); }
  await bouton(p, "Terminer").click(); await fenetre(p).waitFor({ state: "detached" }); assert.equal(await essai(p, "etat.photos.length"), 2);
  // Aussitôt refaite : rien de nouveau, rien à confirmer.
  await montrer(p, "reprise"); await donner(p, tous(x)); await continuer(p); await titre(p, "Vérifier avant de reprendre"); await fenetre(p).getByText("Tout est déjà ici : rien de nouveau dans ces fichiers.").waitFor(); await fenetre(p).getByText("2 photos déjà ici.").waitFor(); assert.equal(await bouton(p, "Reprendre ces données").count(), 0); await p.close();
});
test("deuxième reprise, changements des deux côtés : décider, puis ne plus être interrogée", async () => {
  const x = structuredClone(await produire()), p = await commencer({ donnees: "vide" }); await verifier(p, tous(x)); await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée"); await bouton(p, "Terminer").click(); await fenetre(p).waitFor({ state: "detached" });
  const m = (n: number) => { const v = x.annees[2]?.months[n]; assert.ok(v); return v; }; m(1).netImposable = 1999; m(2).netImposable = 1888; // clôturés ici : demandés
  const neuve = await p.evaluate(async () => { const c = Object.assign(document.createElement("canvas"), { width: 300, height: 200 }); c.getContext("2d")!.fillRect(0, 0, 90, 90); return c.toDataURL("image/jpeg"); }); x.photos.photos["2026-01:recto"] = { updatedAt: "2027-03-01T00:00:00.000Z", type: "image/jpeg", data: neuve };
  await montrer(p, "reprise"); await donner(p, tous(x)); await continuer(p); await titre(p, "Données déjà ici"); assert.equal(await fenetre(p).locator("li").count(), 3); await capture(p, "reprise-ecarts");
  const groupe = (n: string) => fenetre(p).getByRole("group", { name: n }); assert.ok(await groupe("Février 2026").getByRole("radio", { name: "Garder ici" }).isChecked(), "sans choix, ce qui est ici reste");
  await bouton(p, "Tout prendre de l'ancien outil").click(); await groupe("Février 2026").getByText("Garder ici").click(); await continuer(p); await titre(p, "Vérifier avant de reprendre"); await fenetre(p).getByText("À reprendre : 1 mois, 2 enfants, 1 photo.").waitFor();
  // Retour : les choix sont encore là.
  await bouton(p, "Retour").click(); assert.ok(await groupe("Février 2026").getByRole("radio", { name: "Garder ici" }).isChecked()); assert.ok(await groupe("Mars 2026").getByRole("radio", { name: "Prendre l'ancien" }).isChecked()); await continuer(p);
  await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée"); assert.deepEqual(await essai(p, "etat.dossier.mois.filter((m) => m.annee === 2026 && m.mois < 5).map((m) => m.netImposable)"), [150000, 150100, 188800, 150300]); assert.equal(await essai(p, "etat.photos.find((i) => i.face === 'recto').modifieLe"), "2027-03-01T00:00:00.000Z");
  await bouton(p, "Terminer").click(); await fenetre(p).waitFor({ state: "detached" }); await montrer(p, "reprise"); await donner(p, tous(x)); await continuer(p); await titre(p, "Vérifier avant de reprendre"); await fenetre(p).getByText(/rien de nouveau/).waitFor(); await p.close();
});
test("mauvais fichiers, doubles et manques : dits un par un ; retirer un fichier", async () => {
  const x = await produire(), p = await commencer({ donnees: "vide" }), [a24, , a26] = x.annees;
  await donner(p, [fichier("abattement-assmat-2024.json", a24), fichier("abattement-assmat-2026.json", a26), fichier("abattement-assmat-2026 (1).json", { ...a26, exportedAt: "2020-01-01T00:00:00.000Z" }), fichier("coupe.json", JSON.stringify(a26).slice(0, 5000)), fichier("photo.json", "\xff\xd8\xff"), fichier("vide.json", "")]);
  for (const t of [/Année 2025 : aucun fichier choisi \(abattement-assmat-2025\.json\)/, /Présences 2026 : 12\smois, à réunir/, /3\sfichiers non reconnus/, /Fichier incomplet/, /Photos 2024 : aucun fichier/]) await fenetre(p).getByText(t).first().waitFor(); assert.equal(await fenetre(p).getByText("Ce n'est pas une copie de l'ancien outil.").count(), 2); await capture(p, "reprise-refus");
  await bouton(p, "Retirer coupe.json").click(); await bientot(async () => (await fenetre(p).getByText(/Fichier incomplet/).count()) === 0, "retiré"); assert.match(await auFoyer(p), /Ajouter des fichiers/);
  // Seulement de mauvais fichiers : impossible de continuer.
  await p.keyboard.press("Escape"); await fenetre(p).waitFor({ state: "detached" }); await montrer(p, "reprise"); assert.equal(await fenetre(p).getByRole("list", { name: "Fichiers choisis" }).count(), 0, "fenêtre fermée : tout est oublié"); await donner(p, [fichier("vide.json", "")]); await fenetre(p).getByText(/pas une copie/).waitFor(); assert.ok(await bouton(p, "Continuer").isDisabled());
  // Profil trop ancien : la raison s'affiche, on reste aux fichiers.
  await donner(p, [fichier("abattement-assmat-2026.json", { ...a26, profile: { version: 1 } })]); await continuer(p); await continuer(p); await fenetre(p).getByRole("alert").getByText(/très ancien format/).waitFor(); await titre(p, "Reprendre l'ancien outil"); assert.equal(await essai(p, "etat.vide"), true); await p.close();
});
test("photos : coupée, HEIC, faux contenu et trop grande", async () => {
  const x = await produire(), p = await commencer({ donnees: "vide" }), bonne = x.photos.photos["2026-01:recto"]; assert.ok(bonne?.data); const octets = Buffer.from(bonne.data.split(",")[1] ?? "", "base64"), url = (b: Buffer, t = "image/jpeg") => `data:${t};base64,${b.toString("base64")}`, ph = (data: unknown) => ({ updatedAt: "2026-02-01T00:00:00.000Z", type: "", data });
  const grande = await p.evaluate(() => { const c = Object.assign(document.createElement("canvas"), { width: 4000, height: 3000 }); c.getContext("2d")!.fillRect(0, 0, 900, 900); return c.toDataURL("image/png"); });
  const photos = { "2026-01:recto": ph(url(octets.subarray(0, octets.length / 2))), "2026-02:recto": ph(url(Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic\0\0\0\0mif1heic", "latin1"), Buffer.alloc(64)]), "image/heic")), "2026-03:verso": ph(url(Buffer.from("bonjour"))), "2026-04:recto": ph("rien"), "2026-05:recto": ph(grande), "2026-06:recto": ph(null) };
  await verifier(p, [fichier("abattement-assmat-2026.json", x.annees[2]), fichier("f.json", { ...x.photos, photos })]); await fenetre(p).getByText("À reprendre : 12 mois, 2 enfants, 1 photo.").waitFor();
  const t = await texte(p); for (const m of [/Photo 01\/2026, recto : Non reprise\. Cette photo est incomplète/, /Photo 02\/2026, recto : Non reprise\. .*HEIC/, /Photo 03\/2026, verso : Non reprise\. Ce fichier n'est pas une photo/, /Photo 04\/2026, recto : Photo illisible/]) assert.match(t, m); assert.doesNotMatch(t, /06\/2026/);
  await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée"); const i = await essai<{ mois: number; type: string }[]>(p, "etat.photos"); assert.deepEqual(i.map((y) => [y.mois, y.type]), [[5, "image/jpeg"]], "réduite, comme une photo ajoutée à la main"); await p.close();
});
test("pannes et annulations : tout ou rien, et chaque étape se quitte", async () => {
  const x = await produire(), p = await commencer({ donnees: "vide" }), avant = await ici(p), sortir = async () => { await p.keyboard.press("Escape"); await fenetre(p).waitFor({ state: "detached" }); assert.equal(await ici(p), avant); await montrer(p, "reprise"); await titre(p, "Reprendre l'ancien outil"); };
  await donner(p, tous(x)); await fenetre(p).getByText("Présences 2024 : 2 mois").waitFor(); await sortir(); await donner(p, tous(x)); await continuer(p); await titre(p, "Années déjà déclarées"); await sortir(); await verifier(p, tous(x)); await bouton(p, "Annuler").click(); await fenetre(p).waitFor({ state: "detached" }); assert.equal(await ici(p), avant); await montrer(p, "reprise");
  await verifier(p, tous(x)); await essai(p, "essai.pannes.push('enregistrerReprise')"); await bouton(p, "Reprendre ces données").click(); await fenetre(p).getByText("Rien n'a été repris. Les données d'ici n'ont pas changé.").waitFor(); assert.equal(await ici(p), avant); assert.equal(await essai(p, "etat.vide"), true);
  // Nouvel essai : contrôlé de nouveau, puis une photo sur deux ne passe pas ; la reprise suivante l'ajoute.
  await bouton(p, "Reprendre ces données").click(); await fenetre(p).getByText(/ont changé entre-temps/).waitFor(); await essai(p, "essai.pannes.push('ecrirePhoto')"); await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée"); await fenetre(p).getByText("26 mois et 1 photo : c'est enregistré sur cet ordinateur.").waitFor(); await fenetre(p).getByText(/Photo 01\/2026, recto : Il n'y a pas assez de place/).waitFor(); await capture(p, "reprise-photo-ratee");
  await bouton(p, "Terminer").click(); await fenetre(p).waitFor({ state: "detached" }); await montrer(p, "reprise"); await donner(p, [fichier("abattement-assmat-2026-fiches.json", x.photos)]); await fenetre(p).getByText(/les photos sont là, pas les présences/).waitFor(); await continuer(p); await titre(p, "Vérifier avant de reprendre"); await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée"); assert.equal(await essai(p, "etat.photos.length"), 2); assert.equal(await essai(p, "etat.dossier.mois.length"), 26); await p.close();
});
test("données déjà saisies ici sans reprise : rien n'est écrasé ; l'exemple, lui, est effacé", async () => {
  const x = await produire(), p = await commencer(), mois = "JSON.stringify(etat.dossier.mois)", avant = await essai<string>(p, mois);
  await donner(p, tous(x)); await continuer(p); if (await fenetre(p).getByRole("heading", { name: "Années déjà déclarées", level: 2 }).count()) await continuer(p); await titre(p, "Données déjà ici"); await fenetre(p).getByText("Année déclarée ici : le mois d'ici est gardé.").first().waitFor(); await continuer(p); await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée");
  const apres = JSON.parse(await essai<string>(p, mois)) as { annee: number }[]; assert.deepEqual(apres.filter((m) => m.annee > 2024), JSON.parse(avant)); assert.equal(apres.filter((m) => m.annee === 2024).length, 2); await p.close();
  const q = await commencer({ donnees: "exemple" }); await verifier(q, tous(x)); await fenetre(q).getByText("L'exemple de la version d'essai sera effacé.").waitFor(); await bouton(q, "Reprendre ces données").click(); await titre(q, "Reprise terminée"); assert.deepEqual(await essai(q, "etat.dossier.enfants.map((e) => e.prenom)"), ["Zoé", "Max"]); await q.close();
});
test("glisser les fichiers, n'importe où dans la fenêtre ; clavier seul", async () => {
  const x = await produire(), p = await commencer({ donnees: "vide" }), json = JSON.stringify(x.annees[2]);
  const lacher = (ou: string) => p.evaluate(([ou, json]) => { const d = new DataTransfer(); d.items.add(new File([json], "abattement-assmat-2026.json")); const e = new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: d }); document.querySelector(ou)?.dispatchEvent(e); return e.defaultPrevented; }, [ou, json] as const);
  assert.ok(await lacher("dialog[open] .poser")); await fenetre(p).getByText("Présences 2026 : 12 mois").waitFor(); assert.ok(await lacher("dialog[open] h2")); await p.waitForTimeout(200); assert.equal(await fenetre(p).getByText("Présences 2026 : 12 mois").count(), 1, "le même fichier ne compte qu'une fois");
  const aller = async (nom: string) => { for (let i = 0; i < 25; i++) { if (await auFoyer(p) === nom) return; await p.keyboard.press("Tab"); } assert.fail(`${nom} : pas atteint, foyer sur ${await auFoyer(p)}`); };
  await aller("Continuer"); await p.keyboard.press("Enter"); await titre(p, "Et les photos ?"); await aller("Non, aucune photo"); await p.keyboard.press("Enter"); await titre(p, "Années déjà déclarées"); await bientot(async () => (await auFoyer(p)) === "Années déjà déclarées", "foyer sur le titre de l'étape"); assert.ok(await lacher("dialog[open] h2"), "à une autre étape, le logiciel ne change pas de page");
  await aller("Continuer"); await p.keyboard.press("Enter"); await titre(p, "Vérifier avant de reprendre"); await aller("Reprendre ces données"); await p.keyboard.press("Enter"); await titre(p, "Reprise terminée"); await aller("Terminer"); await p.keyboard.press("Enter"); await fenetre(p).waitFor({ state: "detached" }); assert.equal(await essai(p, "etat.dossier.mois.length"), 12); await p.close();
});
const image = (p: Page, couleur: string): Promise<string> => p.evaluate((c) => { const k = Object.assign(document.createElement("canvas"), { width: 300, height: 200 }), x = k.getContext("2d")!; x.fillStyle = c; x.fillRect(0, 0, 300, 200); return k.toDataURL("image/jpeg"); }, couleur);
const photosDe = (year: number, photos: Record<string, [string, string | null]>, exportedAt = "2026-12-30T00:00:00.000Z") => fichier(`p${exportedAt}.json`, { format: "abmat-fiches", version: 1, year, exportedAt, photos: Object.fromEntries(Object.entries(photos).map(([k, [updatedAt, data]]) => [k, { updatedAt, type: data ? "image/jpeg" : "", data }])) });
const finir = async (p: Page) => { await bouton(p, "Terminer").click(); await fenetre(p).waitFor({ state: "detached" }); };

test("sans fichier de photos : la question est posée ; l'aide se suit pas à pas", async () => {
  const x = await produire(), p = await commencer({ donnees: "vide" }); await fenetre(p).getByText("Le bouton « Continuer » sera disponible une fois les fichiers choisis.").waitFor(); assert.ok(await bouton(p, "Continuer").isDisabled());
  await donner(p, [fichier("abattement-assmat-2026.json", x.annees[2])]); await bientot(async () => (await fenetre(p).getByText(/sera disponible/).count()) === 0, "explication retirée"); await bouton(p, "Continuer").click(); await titre(p, "Et les photos ?"); await fenetre(p).getByText("Y a-t-il des photos de fiches dans l'ancien outil pour 2026 ?").waitFor(); await capture(p, "reprise-question");
  await bouton(p, "Oui, ou je ne sais pas").click(); await bouton(p, "Préparer le dossier").waitFor(); assert.doesNotMatch(await texte(p), /n'existe pas|c'est normal/); await fenetre(p).getByLabel("Première année").selectOption("2025");
  await essai(p, "(essai.dossierAncien = async (l) => { essai.demandees = l; return { nom: 'Copie', crees: 0, dejaLa: [], aRetirer: ['abc.json'] }; }, null)"); await bouton(p, "Préparer le dossier").click(); await fenetre(p).getByText("abc.json", { exact: true }).waitFor(); assert.equal(await fenetre(p).getByText(/est prêt/).count(), 0); assert.deepEqual(await essai(p, "essai.demandees"), [2028, 2027, 2026, 2025]);
  await essai(p, "(essai.dossierAncien = async () => ({ nom: 'Copie', crees: 4, dejaLa: [2025], aRetirer: [] }), null)"); await bouton(p, "Préparer le dossier").click(); await fenetre(p).getByText("Le dossier « Copie » est prêt.").waitFor(); await fenetre(p).getByText(/Il contient déjà 2025\. .*elle y reviendrait/).waitFor(); await capture(p, "reprise-aide-ordinateur");
  await fenetre(p).getByText("Les deux", { exact: true }).click(); await fenetre(p).getByRole("heading", { name: "Ensuite, sur l'ordinateur" }).waitFor(); await bouton(p, "Préparer le dossier").waitFor(); await fenetre(p).getByText("Un iPhone", { exact: true }).click(); assert.equal(await bouton(p, "Préparer le dossier").count(), 0); assert.doesNotMatch(await texte(p), /Tourner|Prendre la photo|puis (toucher )?Supprimer/); await capture(p, "reprise-aide-iphone"); await p.close();
});
test("étape de l'ancien outil sautée : bloqué avec la consigne, puis débloqué par les vrais fichiers", async () => {
  const x = await produire(), p = await commencer({ donnees: "vide" }), vide = (a: number, photos: boolean) => fichier(`abattement-assmat-${a}${photos ? "-fiches" : ""}.json`, { format: photos ? "abmat-fiches" : "abmat-year", version: photos ? 1 : 2, year: a, [photos ? "photos" : "months"]: {}, demande: true });
  await donner(p, [vide(2024, false), vide(2024, true), vide(2025, false), fichier("abattement-assmat-2026.json", x.annees[2])]); await fenetre(p).getByText(/L'ancien outil n'a pas encore écrit les années 2024, 2025\..*« Reprendre une copie \(fichier\) » en prenant tous les fichiers/).waitFor(); await fenetre(p).getByText("Photos 2024 : pas encore écrites par l'ancien outil").waitFor(); assert.ok(await bouton(p, "Continuer").isDisabled()); await capture(p, "reprise-bloquee");
  await donner(p, tous(x)); await fenetre(p).getByText("Présences 2024 : 2 mois").waitFor(); assert.equal(await fenetre(p).getByText(/L'ancien outil n'a pas encore écrit/).count(), 0); await continuer(p); await continuer(p); await titre(p, "Vérifier avant de reprendre"); await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée");
  assert.deepEqual((await fenetre(p).locator("tbody tr").allInnerTexts()).map(net), ["2024 2 0", "2025 12 0", "2026 12 2"], "compte à comparer"); await capture(p, "reprise-compte"); await p.close();
});
test("deux fichiers de la même année : tout est repris, et l'écarté est redit avant de confirmer", async () => {
  const x = structuredClone(await produire()), p = await commencer({ donnees: "vide" }), a26 = x.annees[2]; assert.ok(a26); const { 2: mars, ...reste } = a26.months, rouge = await image(p, "red");
  await donner(p, [fichier("abattement-assmat-2026.json", { ...a26, months: reste, exportedAt: "2027-01-02" }), fichier("abattement-assmat-2026 (1).json", { ...a26, months: { 0: { ...a26.months[0], netImposable: 5, updatedAt: "2020-01-01T00:00:00.000Z" }, 2: mars }, exportedAt: "2027-01-01" }), photosDe(2026, { "2026-01:recto": ["2026-06", rouge], "2026-02:recto": ["2026-06", rouge] }, "2026-12-01"), photosDe(2026, { "2026-03:recto": ["2026-06", rouge] }, "2026-12-02"), fichier("page.html", "<html>")]);
  await fenetre(p).getByText("Présences 2026 : 11 mois, à réunir").waitFor(); await fenetre(p).getByText("Photos 2026 : 2 photos, à réunir").waitFor(); await capture(p, "reprise-reunir"); await continuer(p); await continuer(p); await titre(p, "Vérifier avant de reprendre"); await fenetre(p).getByText("À reprendre : 12 mois, 2 enfants, 3 photos.").waitFor();
  const t = await texte(p); assert.match(t, /01\/2026 : Deux versions de ce mois dans les fichiers/); assert.match(t, /page\.html : Fichier non repris/); await p.close();
});
test("photo supprimée ici, puis là-bas, puis différente sur une année déclarée : toujours dit", async () => {
  const x = await produire(), p = await commencer({ donnees: "vide" }), [rouge, bleu] = [await image(p, "red"), await image(p, "blue")], un = (d: string | null, le: string, an = 2026) => [fichier("a.json", x.annees[an - 2024]), photosDe(an, { [`${an}-01:recto`]: [le, d] })];
  await verifier(p, un(rouge, "2026-02")); await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée"); await finir(p); await essai(p, "await etat.supprimerPhoto(2026, 1, 'recto')");
  await montrer(p, "reprise"); await donner(p, un(rouge, "2026-02")); await continuer(p); await titre(p, "Données déjà ici"); await fenetre(p).getByText("Supprimée ici depuis la dernière reprise.").waitFor(); await capture(p, "reprise-photo-effacee"); await continuer(p); await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée"); assert.equal(await essai(p, "etat.photos.length"), 0); await finir(p);
  await montrer(p, "reprise"); await donner(p, un(rouge, "2026-02")); await continuer(p); await titre(p, "Vérifier avant de reprendre"); await fenetre(p).getByText("1 photo laissée comme décidé à la reprise précédente.").waitFor(); await p.keyboard.press("Escape"); await fenetre(p).waitFor({ state: "detached" });
  // Reprise avec une date plus récente, puis supprimée là-bas : supprimée ici sur demande.
  await montrer(p, "reprise"); await donner(p, un(bleu, "2026-03")); await continuer(p); await titre(p, "Données déjà ici"); await fenetre(p).getByText("Prendre l'ancien", { exact: true }).click(); await continuer(p); await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée"); assert.equal(await essai(p, "etat.photos.length"), 1); await finir(p);
  await montrer(p, "reprise"); await donner(p, un(null, "2026-04")); await continuer(p); await titre(p, "Données déjà ici"); await fenetre(p).getByText("Supprimée dans l'ancien outil depuis la dernière reprise.").waitFor(); await fenetre(p).getByText("Prendre l'ancien", { exact: true }).click(); await continuer(p); await fenetre(p).getByText("1 photo sera supprimée ici, comme dans l'ancien outil.").waitFor(); await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée"); assert.equal(await essai(p, "etat.photos.length"), 0); await finir(p);
  await montrer(p, "reprise"); await verifier(p, un(rouge, "2025-02", 2025)); await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée"); await finir(p); await montrer(p, "reprise"); await donner(p, un(bleu, "2026-08", 2025)); await continuer(p); await titre(p, "Vérifier avant de reprendre"); await fenetre(p).getByText("1 photo différente sur une année déclarée ici : rien n'y change.").waitFor(); assert.doesNotMatch(await texte(p), /Tout est déjà ici/); await capture(p, "reprise-declaree"); await p.close();
});
test("logiciel arrêté au milieu des photos : dit à l'ouverture suivante, puis réparé", async () => {
  const x = await produire(), p = await commencer({ donnees: "vide" }); await verifier(p, tous(x)); await essai(p, "(essai.arret = 'ecrirePhoto', null)"); await bouton(p, "Reprendre ces données").click(); await bientot(async () => (await essai(p, "(await essai.vrai.lireDossier()).mois.length")) === 26, "données écrites"); assert.equal(await essai(p, "(await essai.vrai.listerPhotos()).length"), 0);
  // La même mémoire, un logiciel neuf.
  await essai(p, "(essai.relancer(), null)"); await p.getByText("La reprise de l'ancien outil s'est arrêtée avant la fin : 2 photos manquent.").waitFor(); await capture(p, "reprise-interrompue"); await p.getByRole("button", { name: "Reprendre", exact: true }).click(); await fenetre(p).getByText(/2\sphotos manquent. Redonner les mêmes fichiers/).waitFor();
  await donner(p, tous(x)); await continuer(p); await titre(p, "Vérifier avant de reprendre"); await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée"); assert.equal(await essai(p, "(await essai.vrai.lirePhotosReprises()).filter((v) => v.etat === 'attendue').length"), 0); assert.equal(await essai(p, "etat.photos.length"), 2); await p.close();
});

for (const [nom, o] of [["clair", {}], ["sombre", { sombre: true }], ["forcé", { force: true }]] as const) test(`contraste, débordements : ${nom}`, async () => {
  const x = await produire(), p = await commencer({ ...o, largeur: 720, hauteur: 560, taille: "tres-grande" }), juger = async (quoi: string) => { await repos(p); assert.deepEqual((await contrastes(p, "dialog[open]")).l, [], quoi); assert.deepEqual(await defauts(p), [], quoi); await capture(p, `reprise-${nom}-${quoi}`); };
  await juger("debut"); await fenetre(p).locator("summary").click(); await juger("aide"); await donner(p, [...tous(x), fichier(`${"unnomtrèslong".repeat(12)}.json`, "x")]); await fenetre(p).getByText("Présences 2024 : 2 mois").waitFor(); await juger("fichiers"); assert.ok(await fenetre(p).locator("p.refus").isVisible());
  await bouton(p, "Continuer").click(); await titre(p, "Et les photos ?"); await juger("question"); await bouton(p, "Retour").click();
  await continuer(p); if (await fenetre(p).getByRole("heading", { name: "Années déjà déclarées", level: 2 }).count()) { await juger("declarees"); await continuer(p); } await titre(p, "Données déjà ici"); await juger("ecarts"); await continuer(p); await titre(p, "Vérifier avant de reprendre"); await fenetre(p).locator("summary").nth(1).click(); await juger("comparaison"); await bouton(p, "Reprendre ces données").click(); await titre(p, "Reprise terminée"); await juger("fin"); await p.close();
});
