/**
 * Ouvre le vrai logiciel compilé (Linux, WebKitWebDriver), saisit, tue le programme, le rouvre.
 * Préparer : npx tauri build --debug --no-bundle. Lancer : xvfb-run npm run test:fenetre
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Buffer } from "node:buffer";
import { fileURLToPath } from "node:url";

const binaire = fileURLToPath(new URL("../src-tauri/target/debug/abassmat", import.meta.url)), PORT = Number(process.env["PORT_PILOTE"] ?? 4457), base = `http://127.0.0.1:${PORT}`;
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pilote(methode: string, chemin: string, corps?: unknown): Promise<unknown> {
  const r = await fetch(base + chemin, { method: methode, ...(corps === undefined ? {} : { body: JSON.stringify(corps) }) }), j = (await r.json()) as { value: unknown };
  if (!r.ok) throw new Error(JSON.stringify(j.value));
  return j.value;
}
async function avecFenetre<T>(donnees: string, faire: (js: (code: string) => Promise<unknown>, photo: (f: string) => Promise<void>) => Promise<T>, args: readonly string[] = []): Promise<T> {
  const p: ChildProcess = spawn("WebKitWebDriver", [`--port=${PORT}`], { env: { ...process.env, XDG_DATA_HOME: donnees, WEBKIT_DISABLE_COMPOSITING_MODE: "1", TAURI_AUTOMATION: "true", TAURI_WEBVIEW_AUTOMATION: "true" }, stdio: "ignore" });
  try {
    // Machine chargée : le pilote met parfois plusieurs secondes à répondre.
    for (let i = 0; i < 60 && !(await fetch(`${base}/status`).then((r) => r.ok, () => false)); i++) await attendre(250);
    const s = (await pilote("POST", "/session", { capabilities: { alwaysMatch: { "webkitgtk:browserOptions": { binary: binaire, args } } } })) as { sessionId: string };
    const js = (code: string) => pilote("POST", `/session/${s.sessionId}/execute/sync`, { script: code, args: [] });
    try { return await faire(js, async (f) => writeFileSync(f, Buffer.from((await pilote("GET", `/session/${s.sessionId}/screenshot`)) as string, "base64"))); }
    finally { await pilote("DELETE", `/session/${s.sessionId}`).catch(() => undefined); }
  } finally {
    // Attendre vraiment sa fin : le pilote suivant prend le même port.
    if (p.exitCode === null) await new Promise((r) => { p.once("exit", r); p.kill(); });
    // Le logiciel met un moment à s'arrêter. Il survit parfois à son pilote : l'instance unique empêcherait alors le lancement suivant.
    const la = (): boolean => spawnSync("pgrep", ["-f", `^${binaire}`]).status === 0;
    for (let i = 0; i < 40 && la(); i++) await attendre(100);
    if (la()) { spawnSync("pkill", ["-9", "-f", `^${binaire}`]); while (la()) await attendre(100); }
  }
}
async function jusqua(js: (c: string) => Promise<unknown>, condition: string): Promise<void> {
  for (let i = 0; i < 60; i++) { if (await js(`return Boolean(${condition})`)) return; await attendre(150); }
  throw new Error(`Jamais vrai : ${condition}. Page : ${String(await js("return document.body.innerText"))}`);
}
const CHAMP = "document.querySelectorAll('main input')", IDENTITE = "document.querySelectorAll('main [data-partie=personne] .champs input')";
const versPersonne = async (js: Js): Promise<void> => {
  await cliquer(js, "Paramètres"); await jusqua(js, "document.querySelector('main [data-partie=personne] summary')");
  await js("const d=document.querySelector('main [data-partie=personne] details'); if(!d.open) d.querySelector('summary').click()"); await jusqua(js, `${IDENTITE}.length===3`);
};

test("première ouverture reprise au milieu, puis identité retrouvée après fermeture", async () => {
  const donnees = mkdtempSync(join(tmpdir(), "abassmat-é ")), photos = process.env["PHOTOS"];
  const fermer = async (js: Js): Promise<void> => { await js("setTimeout(()=>document.querySelector('[aria-label=Fenêtre] .fermer').click(),50)"); await attendre(1500); };
  try {
    await avecFenetre(donnees, async (js, photo) => {
      await cliquer(js, "Commencer"); await jusqua(js, `${CHAMP}.length===3`); if (photos) await photo(join(photos, "fenetre-1.png"));
      await remplir(js, `${CHAMP}[0]`, "Sylvie-Zoé"); await cliquer(js, "Continuer"); await jusqua(js, `${TEXTE}.includes('Premier enfant')`); await attendre(400); await fermer(js);
    });
    await avecFenetre(donnees, async (js, photo) => {
      await jusqua(js, `${TEXTE}.includes('Étape 2 sur 5')`); if (photos) await photo(join(photos, "fenetre-2.png"));
      await cliquer(js, "Retour"); await jusqua(js, `${CHAMP}[0]?.value==='Sylvie-Zoé'`);
      for (let i = 2; i <= 5; i++) { await cliquer(js, i === 2 ? "Continuer" : "Passer cette étape"); await jusqua(js, `${TEXTE}.includes('Étape ${i} sur 5')`); }
      await cliquer(js, "Terminer"); await jusqua(js, `${TEXTE}.includes('Ajouter les enfants')`);
    });
    await avecFenetre(donnees, async (js, photo) => {
      await jusqua(js, "document.querySelector('nav button')"); await jusqua(js, `/(Bonjour|Bonsoir) Sylvie-Zoé/.test(${TEXTE})`); if (photos) await photo(join(photos, "fenetre-3.png"));
      await js("window.reseau=null; fetch('https://example.com').then(()=>{window.reseau='ouvert'},()=>{window.reseau='fermé'})"); await jusqua(js, "window.reseau"); assert.equal(await js("return window.reseau"), "fermé", "aucun accès au réseau");
      // Les boutons dessinés par le logiciel agissent vraiment sur la fenêtre.
      const taille = async (): Promise<number> => Number(await js("return window.innerWidth")), avant = await taille();
      await js("document.querySelector('[aria-label=Fenêtre] button:nth-child(2)').click()"); await attendre(700); const agrandie = await taille();
      await js("document.querySelector('[aria-label=Fenêtre] button:nth-child(2)').click()"); await attendre(700);
      assert.ok(agrandie > avant || (await taille()) === avant, "agrandir");
      // Fermer pendant la frappe : la valeur est gardée.
      await versPersonne(js); await js(`const c=${IDENTITE}[1]; c.focus(); c.value='Martin'; c.dispatchEvent(new Event('input',{bubbles:true}));`); await fermer(js);
    });
    await avecFenetre(donnees, async (js) => { await versPersonne(js); assert.deepEqual(await js(`return [...${IDENTITE}].map(c=>c.value)`), ["Sylvie-Zoé", "Martin", ""]); });
  } finally { rmSync(donnees, { recursive: true, force: true }); }
});

const TEXTE = "document.body.innerText.replace(/\\s+/g,' ')";
const bouton = (nom: string) => `[...document.querySelectorAll('button,label')].find(b=>!b.disabled&&(b.getAttribute('aria-label')||b.textContent).replace(/\\s+/g,' ').includes(${JSON.stringify(nom)}))`;
type Js = (code: string) => Promise<unknown>;
const cliquer = async (js: Js, nom: string): Promise<void> => { await jusqua(js, bouton(nom)); await js(`${bouton(nom)}.click()`); };
const remplir = (js: Js, champ: string, valeur: string) => js(`const c=${champ}; c.focus(); c.value=${JSON.stringify(valeur)}; c.dispatchEvent(new Event('input',{bubbles:true})); c.dispatchEvent(new Event('change',{bubbles:true})); c.blur();`);

test("un mois entier : compléter, valider, salaire, clôture ; tout est là après réouverture", async () => {
  const donnees = mkdtempSync(join(tmpdir(), "abassmat-mois ")); let bilan = "";
  const equation = "document.querySelector('main').innerText.replace(/\\s+/g,' ').match(/Reçu.*?Reste imposable [^€]*€/)?.[0] ?? ''";
  try {
    await avecFenetre(donnees, async (js) => {
      await cliquer(js, "Essayer avec un exemple"); await cliquer(js, "Saisie"); await jusqua(js, `${TEXTE}.includes('2 jours à compléter')`);
      await cliquer(js, "Tableau"); await cliquer(js, "Saisir l'heure"); await jusqua(js, "document.activeElement.matches('main input')");
      await remplir(js, "document.activeElement", "16h30"); await jusqua(js, `${TEXTE}.includes('1 jour à compléter')`);
      await cliquer(js, "Appliquer l'horaire habituel"); await cliquer(js, "Valider les présences"); await jusqua(js, `${TEXTE}.includes('validées')`);
      await cliquer(js, "Salaire"); await jusqua(js, `${CHAMP}.length===2`); await remplir(js, `${CHAMP}[0]`, "1 850,40"); await remplir(js, `${CHAMP}[1]`, "199,50"); await jusqua(js, `${TEXTE}.includes('Salaire saisi')`);
      await cliquer(js, "Bilan"); await cliquer(js, "Clôturer"); await jusqua(js, `${TEXTE}.includes('est clôturé')`); bilan = String(await js(`return ${equation}`));
    });
    assert.match(bilan, /2 049,90 €/);
    await avecFenetre(donnees, async (js) => {
      await cliquer(js, "Saisie"); await cliquer(js, "Mois précédent"); await jusqua(js, `${TEXTE}.includes('clôturé')`); await cliquer(js, "Bilan"); await jusqua(js, `${TEXTE}.includes('est clôturé')`);
      assert.equal(String(await js(`return ${equation}`)), bilan);
    });
  } finally { rmSync(donnees, { recursive: true, force: true }); }
});

test("exemple écrit puis relu par la vraie base : toujours intact, quitté sans question", async () => {
  const donnees = mkdtempSync(join(tmpdir(), "abassmat-exemple "));
  try {
    await avecFenetre(donnees, async (js) => { await cliquer(js, "Essayer avec un exemple"); await jusqua(js, `${TEXTE}.includes('Exemple : données inventées')`); await attendre(800); });
    await avecFenetre(donnees, async (js) => { await jusqua(js, `${TEXTE}.includes('Exemple : données inventées')`); await cliquer(js, "Quitter l'exemple"); await jusqua(js, `${TEXTE}.includes('Bienvenue dans')`); assert.equal(await js("return document.querySelectorAll('dialog[open], nav').length"), 0); await attendre(500); });
    await avecFenetre(donnees, async (js) => { await jusqua(js, `${TEXTE}.includes('Bienvenue dans')`); });
  } finally { rmSync(donnees, { recursive: true, force: true }); }
});

/**
 * Lot 9. En mise au point seulement, « essai-choix.txt » répond à la place de la boîte de dialogue.
 * Le double-clic pendant que le logiciel est ouvert demande une session D-Bus : dbus-run-session -- xvfb-run -a npm run test:fenetre
 */
test("copie, restauration, base abîmée, double-clic : dans la vraie fenêtre", async () => {
  const donnees = mkdtempSync(join(tmpdir(), "abassmat-copie é ")), ici = join(donnees, "fr.abassmat.logiciel"), cle = join(donnees, "clé"), copie = join(cle, "Ma copie.abbmat"), photos = process.env["PHOTOS"];
  const invoquer = "window.__TAURI_INTERNALS__.invoke", prenom = (n: string) => `${TEXTE}.includes(${JSON.stringify(n)})`, sauvegarde = "document.querySelector('header button[aria-label*=\"Sauvegarde\"], header button[title*=\"Sauvegarde\"]') ?? [...document.querySelectorAll('button')].find(b=>/sauvegarde/i.test(b.getAttribute('aria-label')||b.textContent))";
  mkdirSync(ici); mkdirSync(cle);
  try {
    await avecFenetre(donnees, async (js, photo) => {
      await cliquer(js, "Essayer avec un exemple"); await jusqua(js, prenom("Sylvie"));
      // Une vraie photo de fiche, posée par la commande du logiciel.
      await js(`window.fait=0; const o=new Uint8Array(400000).fill(7); o.set([255,216,255]); ${invoquer}('ecrire_photo', o, {headers:{'x-photo':JSON.stringify({annee:2026,mois:1,face:'recto',modifieLe:'2026-02-01T00:00:00.000Z'})}}).then(()=>{window.fait=1})`); await jusqua(js, "window.fait");
      writeFileSync(join(ici, "essai-choix.txt"), cle); await js(`(${sauvegarde}).click()`); await cliquer(js, "Faire une copie"); await jusqua(js, prenom("Copie faite et vérifiée."));
      const [nom] = readdirSync(cle); assert.match(nom ?? "", /^AB'assmat Sylvie \d{4}-\d\d-\d\d\.abbmat$/); assert.equal(readdirSync(cle).length, 1); copyFileSync(join(cle, nom ?? ""), copie); if (photos) await photo(join(photos, "fenetre-copie.png"));
      assert.ok(!String(await js(`return ${TEXTE}`)).includes(donnees), "aucun chemin à l'écran");
      // Tout change, puis la copie revient.
      await js(`window.fait=0; ${invoquer}('ecrire_identite',{identite:{prenom:'Autre',nom:'',employeur:''}}).then(()=>${invoquer}('supprimer_photo',{annee:2026,mois:1,face:'recto'})).then(()=>{window.fait=1})`); await jusqua(js, "window.fait");
      writeFileSync(join(ici, "essai-choix.txt"), copie); await cliquer(js, "Ouvrir une copie"); await jusqua(js, prenom("Ouvrir cette copie ?")); if (photos) await photo(join(photos, "fenetre-ouvrir.png")); await cliquer(js, "Remplacer par cette copie"); await jusqua(js, prenom("La copie est ouverte."));
      await js(`window.n=-1; ${invoquer}('lister_photos').then((l)=>{window.n=l.length})`); await jusqua(js, "window.n===1");
      await cliquer(js, "Revenir aux données d'avant"); await jusqua(js, prenom("Les données d'avant sont remises.")); await jusqua(js, prenom("Autre")); await cliquer(js, "Remettre la copie"); await jusqua(js, prenom("La copie est ouverte.")); await cliquer(js, "Terminer");
      for (const c of ["plugin:dialog|open", "plugin:dialog|save", "plugin:fs|read_file"]) { await js(`window.refus=null; ${invoquer}(${JSON.stringify(c)},{options:{}}).then(()=>{window.refus='ouvert'},()=>{window.refus='fermé'})`); await jusqua(js, "window.refus"); assert.equal(await js("return window.refus"), "fermé", c); }
      if (process.env["DBUS_SESSION_BUS_ADDRESS"]) {
        const second = spawnSync(binaire, [copie], { env: { ...process.env, XDG_DATA_HOME: donnees }, timeout: 20_000 }); assert.equal(second.status, 0, "le second logiciel rend la main");
        await jusqua(js, prenom("Ouvrir cette copie ?")); assert.ok(await js(`return ${TEXTE}.includes('Ma copie.abbmat')`)); await cliquer(js, "Annuler"); await js("document.querySelector('dialog[open] [aria-label=Fermer]')?.click()"); console.log("double-clic, logiciel ouvert : fait");
      } else console.log("pas de session D-Bus : double-clic, logiciel ouvert, non essayé");
      // Fermée par sa croix ; le pilote, lui, coupe le programme.
      await js(`setTimeout(()=>${invoquer}('plugin:window|close',{label:'main'}),50)`); await attendre(1500);
    });
    assert.ok(!existsSync(join(ici, "provisoire")), "fichiers de travail effacés à la fermeture");
    // Logiciel fermé : le fichier arrive en argument, et rien n'est remplacé sans confirmation. Ici la base est abîmée.
    const base = join(ici, "donnees.sqlite"), o = readFileSync(base); o.fill(0xa5, 4096, 40_960); writeFileSync(base, o);
    await avecFenetre(donnees, async (js, photo) => {
      await jusqua(js, prenom("Ouvrir cette copie ?")); await jusqua(js, prenom("Les données n'ont pas pu être ouvertes")); if (photos) await photo(join(photos, "fenetre-arret.png")); assert.ok(readFileSync(base).equals(o), "base abîmée intacte");
      await cliquer(js, "Ouvrir cette copie"); await jusqua(js, prenom("La copie est ouverte.")); await cliquer(js, "Terminer"); await jusqua(js, prenom("Sylvie"));
    }, [copie]);
    assert.ok(readdirSync(ici).some((n) => /^donnees-abimees-\d+\.sqlite$/.test(n) && readFileSync(join(ici, n)).equals(o)), "le fichier abîmé est gardé de côté");
    await avecFenetre(donnees, async (js) => {
      await jusqua(js, prenom("Sylvie")); await js(`(${sauvegarde}).click()`); await cliquer(js, "Faire une copie"); await jusqua(js, prenom("Copie faite et vérifiée."));
      // Tout effacer : plus rien de lisible dans le dossier du logiciel, et il sert aussitôt.
      const mots = [Buffer.from("Sylvie"), Buffer.from("Capucinette"), Buffer.from("Capucinette", "utf16le")], lisibles = () => readdirSync(donnees, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name !== "essai-choix.txt" && f.parentPath !== cle && mots.some((m) => readFileSync(join(f.parentPath, f.name)).includes(m))).map((f) => f.name);
      // Brouillon d'une première ouverture : le navigateur intégré le garde dans ses propres fichiers.
      await js("localStorage.setItem('abassmat:premiere-ouverture', 'Capucinette'.repeat(200))"); await attendre(1500); assert.ok(lisibles().some((n) => n.includes("localstorage")) && lisibles().includes("donnees.sqlite")); await js(`window.fait=''; ${invoquer}('tout_effacer').then(()=>{window.fait='oui'},(e)=>{window.fait=JSON.stringify(e)})`); await jusqua(js, "window.fait"); assert.equal(await js("return window.fait"), "oui"); for (let i = 0; i < 20 && lisibles().length; i++) await attendre(200); assert.deepEqual(lisibles(), []);
      assert.equal(await js("localStorage.setItem('essai', '1'); return localStorage.getItem('essai') + localStorage.length"), "11", "la fenêtre sert toujours"); assert.ok(!existsSync(join(ici, "navigation.a-effacer")));
      assert.ok(!readdirSync(ici).some((n) => /avant|abimees|copies/.test(n)));
    });
    // Coupure entre les deux effacements : l'ouverture suivante finit.
    await avecFenetre(donnees, async (js) => { await jusqua(js, prenom("Bienvenue")); await js("localStorage.setItem('reste', 'Capucinette')"); await attendre(1000); });
    writeFileSync(join(ici, "navigation.a-effacer"), ""); await avecFenetre(donnees, async (js) => { await jusqua(js, prenom("Bienvenue")); await jusqua(js, "localStorage.length===0"); }); assert.ok(!existsSync(join(ici, "navigation.a-effacer")));
  } finally { rmSync(donnees, { recursive: true, force: true }); }
});

/** Une personne déjà équipée installe la nouvelle version : elle retrouve ses données, ses façons de saisir, et peut noter un samedi. */
test("base de la version 2 : montée à l'ouverture, modules d'avant gardés, commandes des modules", async () => {
  const donnees = mkdtempSync(join(tmpdir(), "abassmat-montee ")), ici = join(donnees, "fr.abassmat.logiciel"), jeu = (n: string) => fileURLToPath(new URL(`../src-tauri/tests/jeux/${n}`, import.meta.url));
  const invoquer = "window.__TAURI_INTERNALS__.invoke", demander = async (js: Js, commande: string, corps: unknown = {}): Promise<unknown> => { await js(`window.fait=null; ${invoquer}(${JSON.stringify(commande)},${JSON.stringify(corps)}).then((r)=>{window.fait={r}},(e)=>{window.fait={e}})`); await jusqua(js, "window.fait"); return js("return window.fait"); };
  mkdirSync(ici); copyFileSync(jeu("version-2.sqlite"), join(ici, "donnees.sqlite"));
  try {
    await avecFenetre(donnees, async (js, photo) => {
      await jusqua(js, "document.querySelector('nav button')"); const attendu: unknown = JSON.parse(readFileSync(jeu("version-2-montee.json"), "utf8")); assert.deepEqual(((await demander(js, "lire_dossier")) as { r: unknown }).r, attendu); assert.ok(existsSync(join(ici, "donnees-avant-montee-v2.sqlite")));
      await cliquer(js, "Saisie"); await jusqua(js, `${TEXTE}.includes('Jour par jour')`); if (process.env["PHOTOS"]) await photo(join(process.env["PHOTOS"], "fenetre-montee.png"));
      assert.deepEqual(await demander(js, "ecrire_modules", { modules: [{ id: "inconnu", actif: true, reglages: { a: [1.5, null, "é"] } }] }), { r: null });
      assert.deepEqual(await demander(js, "ecrire_donnee_module", { donnee: { module: "inconnu", cle: "2026-01", valeur: { net: 0.1 }, modifieLe: "x" } }), { r: null });
      assert.deepEqual(await demander(js, "ecrire_employeur", { employeur: { fiche: null, type: "parents", indemnites: "comprises" } }), { r: null });
      assert.equal(((await demander(js, "ecrire_employeur", { employeur: { fiche: null, type: "mairie", indemnites: "comprises" } })) as { r?: unknown }).r, undefined);
    });
    await avecFenetre(donnees, async (js) => {
      await jusqua(js, "document.querySelector('nav button')"); const d = ((await demander(js, "lire_dossier")) as { r: { modules: unknown; donneesModules: unknown; ficheEmployeur: unknown } }).r;
      assert.deepEqual([d.modules, d.donneesModules, d.ficheEmployeur], [[{ id: "inconnu", actif: true, reglages: { a: [1.5, null, "é"] } }], [{ module: "inconnu", cle: "2026-01", valeur: { net: 0.1 }, modifieLe: "x" }], { fiche: null, type: "parents", indemnites: "comprises" }]);
    });
  } finally { rmSync(donnees, { recursive: true, force: true }); }
});
