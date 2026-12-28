import { cleMois, dossierVide, reglagesAffichage, VERSION_DONNEES, type AbsencePrevue, type Annee, type Creneau, type DonneeModule, type Dossier, type Employeur, type Enfant, type Json, type ModuleRegle, type Mois, type Reglages, type SmicAjoute, type Suivi } from "../core/modele.ts";
import { lireDate } from "../core/types.ts";
import { BORNES, ErreurStockage, PHOTO_MAX, type Face, type Identite, type InfoPhoto, type PhotoReprise, type Stockage } from "./contrat.ts";

const copie = <T>(x: T): T => structuredClone(x);
export const typePhoto = (o: Uint8Array): InfoPhoto["type"] | null =>
  o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff ? "image/jpeg" : [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => o[i] === v) ? "image/png" : null;

// --- Mêmes refus que src-tauri/src/base : la suite commune le vérifie.
const exiger = (ok: boolean): void => { if (!ok) throw new ErreurStockage("autre", "Ces données ne sont pas valables. Rien n'a été enregistré."); };
const entier = (n: number, [min, max]: readonly [number, number]) => exiger(Number.isInteger(n) && n >= min && n <= max);
/** En caractères, comme Rust ; un demi-caractère isolé ne peut pas être enregistré. */
const texte = (t: string, min: number, max: number) => { const n = [...t].length; exiger(n >= min && n <= max && !/\p{Surrogate}/u.test(t)); };
const libelle = (t: string) => texte(t, 0, BORNES.texte), identifiant = (t: string) => texte(t, 1, BORNES.identifiant), date = (t: string) => exiger(lireDate(t) !== null);
const montant = (n: number) => entier(n, BORNES.montant), montantSmic = (n: number) => entier(n, [1, BORNES.montant[1]]);
const siDonne = <T>(x: T | null, controle: (x: T) => void) => { if (x !== null) controle(x); };
const parmi = (x: string, l: readonly string[]) => exiger(l.includes(x));
const booleen = (x: boolean) => exiger(typeof x === "boolean");
const sansDoublon = (l: readonly (string | number)[]) => exiger(new Set(l).size === l.length);
const horodatage = (t: string) => texte(t, 1, 64), suivi = (s: Suivi) => { horodatage(s.modifieLe); siDonne(s.supprimeLe, horodatage); };
const creneau = (c: Creneau) => { for (const h of [c.arrivee, c.depart]) siDonne(h, (n) => entier(n, [0, 1439])); };
const mois1a12 = (annee: number, mois: number) => { entier(annee, BORNES.annee); entier(mois, [1, 12]); };

const verifierIdentite = (i: Identite) => { libelle(i.prenom); libelle(i.nom); libelle(i.employeur); };
const verifierReglages = (r: Reglages) => { parmi(r.tailleTexte, ["normale", "grande", "tres-grande"]); identifiant(r.vueSaisie); booleen(r.animations); booleen(r.chercherMisesAJour); exiger(r.declarant === 1 || r.declarant === 2); siDonne(r.enfantsMax, (n) => entier(n, BORNES.enfantsMax)); };
const verifierEmployeur = (e: Employeur) => { siDonne(e.fiche, identifiant); siDonne(e.type, (t) => parmi(t, ["collectivite", "parents"])); parmi(e.indemnites, ["a-part", "comprises", "inconnu"]); };
/** Vrai JSON, que l'écriture ne changera pas : ni nombre infini, ni `undefined`, ni objet d'une classe, ni demi-caractère. */
function valeurJson(x: unknown, niveau = 0): void {
  exiger(niveau <= BORNES.jsonNiveaux);
  if (typeof x === "string") { texte(x, 0, BORNES.json); return; }
  if (typeof x === "number") { exiger(Number.isFinite(x)); return; }
  if (x === null || typeof x === "boolean") return;
  if (Array.isArray(x)) { for (const y of x as readonly unknown[]) valeurJson(y, niveau + 1); return; }
  if (typeof x !== "object" || Object.getPrototypeOf(x) !== Object.prototype) { exiger(false); return; }
  for (const [k, y] of Object.entries(x)) { texte(k, 0, BORNES.json); valeurJson(y, niveau + 1); }
}
const json = (x: Json) => { valeurJson(x); texte(JSON.stringify(x), 1, BORNES.json); };
const verifierModules = (l: readonly ModuleRegle[]) => { for (const m of l) { identifiant(m.id); booleen(m.actif); json(m.reglages); } sansDoublon(l.map((m) => m.id)); };
const verifierDonnee = (d: DonneeModule) => { identifiant(d.module); identifiant(d.cle); horodatage(d.modifieLe); json(d.valeur); };
const cleDonnee = (d: DonneeModule): string => JSON.stringify([d.module, d.cle]);
const verifierSmic = (l: readonly SmicAjoute[]) => { for (const s of l) { date(s.du); montantSmic(s.montant); } };
function verifierEnfant(e: Enfant): void {
  identifiant(e.id); libelle(e.prenom); siDonne(e.ancienId, identifiant); suivi(e);
  for (const d of [e.premierJour, e.dernierJour]) siDonne(d, date);
  for (const h of e.horaires) { siDonne(h.du, date); exiger(h.semaine.length === 7); for (const c of h.semaine) siDonne(c, creneau); }
  for (const p of [...e.salaireMajore, ...e.repasFournis]) { date(p.du); siDonne(p.au, date); }
}
const verifierAbsence = (a: AbsencePrevue) => { identifiant(a.id); date(a.du); date(a.au); parmi(a.motif, ["conges", "arret", "formation", "rtt", "autre"]); suivi(a); };
function verifierAnnee(a: Annee): void {
  entier(a.annee, BORNES.annee); parmi(a.regleSmic, ["janvier", "jour"]); siDonne(a.smicImpose, montantSmic); siDonne(a.forfaitRepas, montantSmic); suivi(a);
  siDonne(a.rtt, (r) => { siDonne(r.jours, (n) => exiger(n >= BORNES.rttJours[0] && n <= BORNES.rttJours[1])); date(r.du); date(r.au); });
  siDonne(a.montantsDeclares, (m) => { montant(m.recu); montant(m.abattement); montant(m.resteImposable); }); siDonne(a.employeurDeclare, (t) => parmi(t, ["collectivite", "parents"])); siDonne(a.declarantDeclare, (n) => entier(n, [1, 2]));
}
function verifierMois(m: Mois, enfants: ReadonlySet<string>): void {
  mois1a12(m.annee, m.mois); siDonne(m.netImposable, montant); siDonne(m.indemnites, montant); suivi(m); m.semainesRelues.forEach(date); sansDoublon(m.jours.map((j) => j.date));
  for (const j of m.jours) {
    date(j.date); exiger(j.date.startsWith(`${cleMois(m.annee, m.mois)}-`)); siDonne(j.sansAccueil, (x) => parmi(x, ["conges", "arret", "formation", "rtt", "autre", "inconnu"])); j.reunions.forEach(creneau);
    for (const p of j.presences) {
      if (p.qui.type === "enfant") exiger(enfants.has(p.qui.enfant)); else { libelle(p.qui.prenom); siDonne(p.qui.ancienId, identifiant); }
      if (p.absent) parmi(p.motif, ["malade", "conges", "autre", "inconnu"]); else p.creneaux.forEach(creneau);
    }
  }
}

function verifierDossier(n: Dossier): void {
  if (n.version > VERSION_DONNEES) throw new ErreurStockage("version-recente", "Ces données viennent d'une version plus récente du logiciel. Installez la dernière version pour les reprendre. Rien n'a été modifié.");
  exiger(n.version === VERSION_DONNEES); verifierIdentite(n); verifierEmployeur(n.ficheEmployeur); verifierReglages(n.reglages); verifierModules(n.modules); n.donneesModules.forEach((x) => { verifierDonnee(x); exiger(x.valeur !== null); }); sansDoublon(n.donneesModules.map(cleDonnee)); verifierSmic(n.smicAjoutes);
  n.enfants.forEach(verifierEnfant); n.absences.forEach(verifierAbsence); n.annees.forEach(verifierAnnee);
  const connus = new Set(n.enfants.map((e) => e.id)); n.mois.forEach((m) => verifierMois(m, connus));
  sansDoublon(n.enfants.map((e) => e.id)); sansDoublon(n.absences.map((a) => a.id)); sansDoublon(n.annees.map((a) => a.annee)); sansDoublon(n.mois.map((m) => cleMois(m.annee, m.mois)));
}

/** Tout reste en mémoire : pour construire les écrans et pour les tests. */
export function stockageMemoire(depart: Dossier = dossierVide()): Stockage {
  let d = copie(depart), base: Dossier | null = null, reprises: readonly PhotoReprise[] = [];
  const photos = new Map<string, { info: InfoPhoto; contenu: Uint8Array }>();
  const cle = (a: number, m: number, f: Face) => `${cleMois(a, m)}-${f}`;
  const poser = <T>(l: readonly T[], x: T, id: (t: T) => string | number): T[] => { const i = l.findIndex((y) => id(y) === id(x)), n = [...l]; if (i < 0) n.push(copie(x)); else n[i] = copie(x); return n; };
  const ensemble: Stockage["ecrireEnsemble"] = async (l) => {
    let n = d;
    if (l.employeur) { verifierEmployeur(l.employeur); n = { ...n, ficheEmployeur: copie(l.employeur) }; }
    if (l.modules) { verifierModules(l.modules); n = { ...n, modules: copie(l.modules) }; }
    l.enfants?.forEach(verifierEnfant); l.absences?.forEach(verifierAbsence); l.annees?.forEach(verifierAnnee);
    const connus = new Set([...d.enfants, ...(l.enfants ?? [])].map((e) => e.id)); l.mois?.forEach((m) => verifierMois(m, connus));
    for (const e of l.enfants ?? []) n = { ...n, enfants: poser(n.enfants, e, (x) => x.id) };
    for (const a of l.absences ?? []) n = { ...n, absences: poser(n.absences, a, (x) => x.id) };
    for (const a of l.annees ?? []) n = { ...n, annees: poser(n.annees, a, (x) => x.annee).sort((x, y) => x.annee - y.annee) };
    for (const m of l.mois ?? []) n = { ...n, mois: poser(n.mois, m, (x) => cleMois(x.annee, x.mois)).sort((x, y) => x.annee - y.annee || x.mois - y.mois) };
    d = n;
  };
  return {
    // En mémoire, rien ne peut disparaître : toujours refusé, sans effet.
    repartirDeZero: async () => { throw new ErreurStockage("autre", "Le logiciel n'a pas constaté de disparition de vos données : il ne repart pas de zéro. Rien n'a été modifié."); },
    lireDossier: async () => copie(d),
    ecrireIdentite: async (i) => { verifierIdentite(i); d = { ...d, prenom: i.prenom, nom: i.nom, employeur: i.employeur }; },
    ecrireReglages: async (r) => { verifierReglages(r); d = { ...d, reglages: copie(r) }; },
    ecrireEmployeur: async (e) => { verifierEmployeur(e); d = { ...d, ficheEmployeur: copie(e) }; },
    ecrireModules: async (l) => { verifierModules(l); d = { ...d, modules: copie(l) }; },
    ecrireDonneeModule: async (x) => { verifierDonnee(x); d = { ...d, donneesModules: x.valeur === null ? d.donneesModules.filter((y) => cleDonnee(y) !== cleDonnee(x)) : poser(d.donneesModules, x, cleDonnee) }; },
    ecrireSmicAjoutes: async (l) => { verifierSmic(l); d = { ...d, smicAjoutes: copie(l) }; },
    ecrireEnfant: (e) => ensemble({ enfants: [e] }),
    ecrireAbsence: (a) => ensemble({ absences: [a] }),
    ecrireAnnee: (a) => ensemble({ annees: [a] }),
    ecrireMois: (m) => ensemble({ mois: [m] }),
    ecrireEnsemble: ensemble,
    lireBaseReprise: async () => (base ? copie(base) : null),
    lirePhotosReprises: async () => copie(reprises),
    enregistrerReprise: async (n, b, l) => {
      verifierDossier(n); siDonne(b, verifierDossier); sansDoublon(l.map((p) => cle(p.annee, p.mois, p.face)));
      for (const p of l) { mois1a12(p.annee, p.mois); horodatage(p.modifieLe); parmi(p.etat, ["attendue", "reprise", "ecartee"]); }
      [d, base, reprises] = [copie(n), b ? copie(b) : base, [...copie(l)].sort((x, y) => (cle(x.annee, x.mois, x.face) < cle(y.annee, y.mois, y.face) ? -1 : 1))];
    },
    // Remplacer tout sans reprise : la base d'avant ne décrit plus ces données.
    remplacerDossier: async (n) => { verifierDossier(n); [d, base, reprises] = [copie(n), null, []]; },
    toutEffacer: async () => { [d, base, reprises] = [{ ...dossierVide(), reglages: reglagesAffichage(d.reglages) }, null, []]; photos.clear(); },
    ecrirePhoto: async (annee, mois, face, contenu, modifieLe) => {
      mois1a12(annee, mois); horodatage(modifieLe);
      const type = typePhoto(contenu);
      if (!type) throw new ErreurStockage("photo-refusee", "Ce fichier n'est pas une photo JPEG ou PNG.");
      if (contenu.length > PHOTO_MAX) throw new ErreurStockage("photo-refusee", "Cette photo est trop lourde.");
      const info: InfoPhoto = { annee, mois, face, type, octets: contenu.length, modifieLe };
      photos.set(cle(annee, mois, face), { info, contenu: contenu.slice() });
      reprises = reprises.map((p) => (cle(p.annee, p.mois, p.face) === cle(annee, mois, face) && p.modifieLe === modifieLe && p.etat === "attendue" ? { ...p, etat: "reprise" } : p));
      return info;
    },
    lirePhoto: async (a, m, f) => { mois1a12(a, m); const p = photos.get(cle(a, m, f)); if (!p) throw new ErreurStockage("introuvable", "Cette photo n'existe pas."); return p.contenu.slice(); },
    supprimerPhoto: async (a, m, f) => { mois1a12(a, m); photos.delete(cle(a, m, f)); },
    listerPhotos: async () => [...photos.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, p]) => copie(p.info))
  };
}
