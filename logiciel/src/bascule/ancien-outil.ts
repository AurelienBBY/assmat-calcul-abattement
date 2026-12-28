/**
 * Reprise des copies de l'ancien outil en ligne (« abattement-assmat-AAAA.json » et « …-fiches.json »).
 * Principes : le fichier d'origine n'est jamais modifié ; rien n'est ignoré en silence ; les montants
 * sont recalculés avec l'ancienne règle pour prouver que la reprise est exacte.
 */
import { bilanMois, totaliser, type Montants } from "../core/bilan.ts";
import { bareme, smicAVerifier, smicPour } from "../core/smic.ts";
import { BORNES } from "../stockage/contrat.ts";
import { eurosEnCentimes, lireDate, lireHeure, type Centimes, type DateIso, type Id } from "../core/types.ts";
import { MODULES_ANCIENS, FICHE_ANCIENNE } from "../modules/anciens.ts";
import { REGLAGES_DEPART, VERSION_DONNEES, type Annee, type Creneau, type Dossier, type Enfant, type Jour, type Mois, type MotifEnfant, type Presence, type Semaine } from "../core/modele.ts";

type Objet = Readonly<Record<string, unknown>>;
const objet = (v: unknown): Objet | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Objet) : null);
const texte = (v: unknown): string => (typeof v === "string" ? v : "");

export interface Avertissement { readonly ou: string; readonly message: string }
export interface LigneMois { readonly annee: number; readonly mois: number; readonly jours: number; readonly abattementAncien: Centimes; readonly abattementNouveau: Centimes }
export interface CompteRendu {
  readonly enfants: number;
  readonly mois: readonly LigneMois[];
  readonly annees: readonly { readonly annee: number; readonly ancien: Montants; readonly nouveau: Montants }[];
  /** Photos présentes ; celles supprimées dans l'ancien outil ne comptent pas. */
  readonly photos: number;
  readonly avertissements: readonly Avertissement[];
}
export interface Photo { readonly annee: number; readonly cle: string; readonly contenu: Objet }
export interface Reprise { readonly dossier: Dossier; readonly photos: readonly Photo[]; readonly compteRendu: CompteRendu }

export class FichierNonReconnu extends Error {}

export interface Options {
  readonly maintenant: string;
  /** Années déjà déclarées : l'ancienne copie ne le dit pas, il faut le demander. */
  readonly anneesDeclarees: readonly number[];
  /** Enfants d'une reprise précédente, pour ne pas les créer en double. */
  readonly dejaConnus?: readonly Enfant[];
  readonly nouvelId?: () => string;
}

export function reprendre(fichiers: readonly { readonly nom: string; readonly texte: string }[], options: Options): Reprise {
  const avertissements: Avertissement[] = [], dire = (ou: string, message: string) => { avertissements.push({ ou, message }); };
  const nouvelId = options.nouvelId ?? (() => crypto.randomUUID());
  const copies: { nom: string; o: Objet; annee: number }[] = [], photos: Photo[] = [];

  for (const f of fichiers) {
    let brut: unknown;
    try { brut = JSON.parse(f.texte); } catch { throw new FichierNonReconnu(`« ${f.nom} » est illisible ou incomplet.`); }
    const o = objet(brut), annee = Number(o?.["year"]);
    if (!o || !Number.isInteger(annee) || annee < BORNES.annee[0] || annee > BORNES.annee[1]) throw new FichierNonReconnu(`« ${f.nom} » n'est pas une copie de l'ancien outil.`);
    if (o["format"] === "abmat-year") {
      if (Number(o["version"]) > 2) throw new FichierNonReconnu(`« ${f.nom} » vient d'une version plus récente, non prise en charge.`);
      copies.push({ nom: f.nom, o, annee });
    } else if (o["format"] === "abmat-fiches") {
      for (const [cle, contenu] of Object.entries(objet(o["photos"]) ?? {})) {
        const c = objet(contenu), data = c?.["data"];
        if (c && typeof data === "string" && data) photos.push({ annee, cle, contenu: c }); else if (data !== null) dire(f.nom, `Photo « ${cle} » illisible.`); // null : supprimée dans l'ancien outil
      }
    } else throw new FichierNonReconnu(`« ${f.nom} » n'est pas une copie de l'ancien outil.`);
  }
  if (!copies.length) throw new FichierNonReconnu("Aucune copie d'année parmi les fichiers choisis.");
  const vues = new Set<number>();
  for (const c of copies) { if (vues.has(c.annee)) throw new FichierNonReconnu(`Deux copies de l'année ${c.annee} : n'en choisir qu'une.`); vues.add(c.annee); }

  // Le profil le plus récent fait foi : chaque fichier d'année en contient un exemplaire.
  const profils = copies.map((c) => ({ nom: c.nom, p: objet(c.o["profile"]) })).filter((x): x is { nom: string; p: Objet } => x.p !== null)
    .sort((a, b) => texte(b.p["updatedAt"]).localeCompare(texte(a.p["updatedAt"])));
  const profil = profils[0]?.p ?? null;
  if (!profil) dire("Profil", "Aucun profil dans les copies : prénoms et horaires habituels à compléter.");
  else if (profil["version"] !== 2) throw new FichierNonReconnu("Profil d'un très ancien format : ouvrir l'ancien outil une fois, puis refaire la copie.");

  const heure = (v: unknown, ou: string) => { const t = texte(v); if (!t) return null; const h = lireHeure(t); if (h === null) dire(ou, `Heure « ${t} » non comprise, laissée vide.`); return h; };
  // Une heure illisible laisse un créneau à compléter ; seul un créneau sans aucun texte disparaît, comme dans l'ancien outil.
  const creneau = (v: unknown, ou: string): Creneau | null => { const o = objet(v); return o && (texte(o["in"]) || texte(o["out"])) ? { arrivee: heure(o["in"], ou), depart: heure(o["out"], ou) } : null; };
  const creneaux = (v: unknown, ou: string): Creneau[] => (Array.isArray(v) ? v : []).map((x) => creneau(x, ou)).filter((x): x is Creneau => x !== null);
  const date = (v: unknown, ou: string, quoi: string): DateIso | null => { if (v === null || v === undefined || v === "") return null; const d = lireDate(texte(v)); if (!d) dire(ou, `${quoi} « ${String(v)} » illisible, laissé vide.`); return d; };
  const mot = (v: unknown, ou: string, quoi: string): string => { const t = texte(v).trim(); if (t.length <= BORNES.texte) return t; dire(ou, `${quoi} : texte trop long, laissé vide.`); return ""; };
  /** Montant en euros ; hors limites ou illisible : laissé vide, avec un avertissement. */
  const montant = (v: unknown, ou: string, quoi: string): Centimes | null => {
    if (v === null || v === undefined || v === "") return null;
    const x = Number(v), c = Number.isFinite(x) ? Math.round(x * 100) : NaN;
    if (c >= BORNES.montant[0] && c <= BORNES.montant[1]) return eurosEnCentimes(x);
    dire(ou, `${quoi} « ${String(v)} » illisible ou hors limites : à ressaisir.`); return null;
  };
  const suivi = (o: Objet | null) => { const t = texte(o?.["updatedAt"]); return { modifieLe: /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(t) ? t : options.maintenant, supprimeLe: null }; };

  const motif = (t: string, ou: string): MotifEnfant => { if (t === "") return "inconnu"; if (t === "malade" || t === "conges" || t === "autre") return t; dire(ou, `Motif d'absence « ${t} » non reconnu, noté « autre ».`); return "autre"; };

  // --- Enfants
  const enfants = new Map<string, Enfant>();
  const connus = new Map((options.dejaConnus ?? []).flatMap((e) => (e.ancienId ? [[e.ancienId, e] as const] : [])));
  for (const v of Array.isArray(profil?.["children"]) ? (profil["children"] as unknown[]) : []) {
    const o = objet(v), id = texte(o?.["id"]);
    if (!o || !/^c\d{1,6}$/.test(id)) { dire("Profil", "Un enfant sans numéro reconnu n'a pas été repris."); continue; }
    if (enfants.has(id)) { dire("Profil", `L'enfant ${id} figure deux fois : seul le premier est repris.`); continue; }
    const prenom = mot(o["name"], "Profil", `Prénom de l'enfant ${id}`), ou = `Profil, ${prenom || id}`, connu = connus.get(id);
    if (!prenom) dire("Profil", `L'enfant ${id} n'a pas de prénom.`);
    const horaires = (Array.isArray(o["periods"]) ? (o["periods"] as unknown[]) : []).map((p) => { const x = objet(p), w = objet(x?.["week"]) ?? {}; return { du: date(x?.["from"], ou, "Début des horaires"), semaine: [...[1, 2, 3, 4, 5].map((n) => creneau(w[String(n)], `Horaires de ${prenom || id}`)), null, null] as unknown as Semaine }; });
    enfants.set(id, { id: connu?.id ?? (nouvelId() as Id), prenom: prenom || id, premierJour: date(o["from"], ou, "Premier jour"), dernierJour: date(o["to"], ou, "Dernier jour"), horaires, salaireMajore: connu?.salaireMajore ?? [], repasFournis: connu?.repasFournis ?? [], ancienId: id, ...suivi(profil) });
  }
  /** Enfant noté dans un jour ; absent du profil, il garde ce que l'on sait déjà de lui. */
  const enfantDuJour = (id: string): Enfant => {
    const la = enfants.get(id); if (la) return la;
    const e: Enfant = connus.get(id) ?? { id: nouvelId() as Id, prenom: `Enfant ${id.slice(1)}`, premierJour: null, dernierJour: null, horaires: [], salaireMajore: [], repasFournis: [], ancienId: id, modifieLe: options.maintenant, supprimeLe: null };
    dire("Enfants", `L'enfant ${id} a des présences mais n'est plus dans le profil : repris sous le nom « ${e.prenom} ».`);
    enfants.set(id, e); return e;
  };

  /** Présences d'un jour. Les plus anciennes copies notent un seul horaire par enfant, dans `slots`. */
  const lirePresences = (j: Objet, iso: string): { presences: Presence[]; confirme: boolean } => {
    const vieux = objet(j["slots"]), brut = objet(j["children"]) ?? (vieux ? Object.fromEntries(Object.entries(vieux).map(([k, x]) => [k, { slots: [x] }])) : {});
    const presences: Presence[] = []; let confirme = false;
    for (const [ancien, pv] of Object.entries(brut)) {
      const p = objet(pv), id = /^[123]$/.test(ancien) ? `c${ancien}` : ancien;
      if (!p || !/^[cr]\d{1,6}$/.test(id)) { dire(iso, `Présence « ${ancien} » non reconnue.`); continue; }
      if (id !== ancien && id in brut) { dire(iso, `L'enfant ${id} est noté deux fois : la ligne « ${ancien} » n'est pas reprise.`); continue; }
      const absent = p["absent"] === true, l = absent ? [] : creneaux(p["slots"], iso);
      if (!absent && !l.length) continue; // aucune donnée, comme dans l'ancien outil
      const qui: Presence["qui"] = id.startsWith("r") ? { type: "relais", prenom: mot(p["name"], iso, "Prénom du relais"), ancienId: id } : { type: "enfant", enfant: enfantDuJour(id).id };
      if (p["punched"] === true) confirme = true;
      presences.push(absent ? { qui, absent: true, motif: motif(texte(p["motif"]), iso) } : { qui, absent: false, creneaux: l });
    }
    return { presences, confirme };
  };

  // --- Mois
  const annees: Annee[] = [], mois: Mois[] = [], fourni = bareme([]);
  for (const { nom, o, annee } of copies) {
    const r = objet(o["settings"]), declaree = options.anneesDeclarees.includes(annee), ouAnnee = `Année ${annee}`;
    const smic = montant(r?.["smic"], ouAnnee, "SMIC saisi à la main"), impose = smic === 0 ? null : smic;
    if (impose !== null) dire(ouAnnee, "SMIC saisi à la main dans l'ancien outil : conservé pour toute l'année.");
    const a: Annee = { annee, declaree, regleSmic: declaree ? "janvier" : "jour", smicImpose: impose, forfaitRepas: null, rtt: null, montantsDeclares: null, employeurDeclare: declaree ? "collectivite" : null, declarantDeclare: declaree ? 1 : null, ...suivi(r) };
    if (smicPour(`${annee}-01-01` as DateIso, a, fourni) === null) dire(ouAnnee, "Aucun SMIC connu pour cette année : abattement non calculé tant qu'il n'est pas ajouté.");
    else if (smicAVerifier(a, fourni)) dire(ouAnnee, "SMIC de cette année à vérifier : le dernier montant connu est utilisé.");
    annees.push(a);
    const liste = objet(o["months"]) ?? {}, lus = new Set<number>();
    if (typeof o["monthsCount"] === "number" && o["monthsCount"] !== Object.keys(liste).length) dire(nom, `Le fichier annonce ${o["monthsCount"]} mois et en contient ${Object.keys(liste).length}.`);
    for (const [k, v] of Object.entries(liste)) {
      const m = objet(v), n = /^\d{1,2}$/.test(k) ? Number(k) : NaN;
      if (!m || !(n <= 11)) { dire(nom, `Mois « ${k} » illisible, non repris.`); continue; }
      const ouMois = `${String(n + 1).padStart(2, "0")}/${annee}`, prefixe = `${annee}-${String(n + 1).padStart(2, "0")}-`, jours: Jour[] = [];
      if (lus.has(n)) { dire(ouMois, `Mois présent deux fois : « ${k} » n'est pas repris.`); continue; }
      lus.add(n);
      if (m["smicOverride"] != null && m["smicOverride"] !== "") dire(ouMois, "SMIC propre à ce mois, d'une très ancienne copie : non repris, comme dans l'ancien outil.");
      for (const [iso, jv] of Object.entries(objet(m["days"]) ?? {}).sort(([x], [y]) => x.localeCompare(y))) {
        const d = lireDate(iso), j = objet(jv);
        if (!d || !j || !iso.startsWith(prefixe)) { dire(ouMois, `Jour « ${iso} » non repris : date hors du mois ou illisible.`); continue; }
        const inconnus = Object.keys(j).filter((x) => !["off", "children", "meetings", "slots"].includes(x));
        if (inconnus.length) dire(iso, `Contenu non reconnu, non repris : ${inconnus.join(", ")}.`);
        const { presences, confirme } = lirePresences(j, iso), off = j["off"] === true, reunions = creneaux(j["meetings"], iso);
        if (off && (presences.length || reunions.length)) dire(iso, "Jour sans accueil : les présences ou réunions notées ce jour-là ne sont pas reprises, elles ne comptaient pas.");
        if (off) jours.push({ date: d, sansAccueil: "inconnu", confirme: false, presences: [], reunions: [] });
        else if (presences.length || reunions.length) jours.push({ date: d, sansAccueil: null, confirme, presences, reunions });
      }
      const clos = m["done"] === true, net = montant(m["netImposable"], ouMois, "Net imposable"), indemnites = montant(m["irf"], ouMois, "Indemnités");
      // L'ancien outil note 0 aussi bien pour « rien » que pour « pas saisi » : le doute n'est levé que si le mois est terminé.
      const saisi = (c: Centimes | null) => (c === 0 && !clos ? null : c);
      mois.push({ annee, mois: n + 1, netImposable: saisi(net), indemnites: saisi(indemnites), presencesValidees: m["verified"] === true, semainesRelues: [], cloture: clos, jours, ...suivi(m) });
    }
  }
  mois.sort((a, b) => a.annee - b.annee || a.mois - b.mois); annees.sort((a, b) => a.annee - b.annee);

  // L'ancien outil ne connaît ni le SMIC du jour ni le salaire majoré : le contrôle se fait avec ses propres règles.
  const tous = [...enfants.values()], sansMajoration = tous.map((e) => ({ ...e, salaireMajore: [] }));
  const lignes = annees.map((a) => { const l = mois.filter((m) => m.annee === a.annee); return { a, ancien: l.map((m) => bilanMois(m, { ...a, regleSmic: "janvier" }, sansMajoration, fourni)), nouveau: l.map((m) => bilanMois(m, a, tous, fourni)) }; });
  const finales = lignes.map(({ a, ancien }): Annee => {
    if (!a.declaree) return a;
    if (ancien.some((b) => b.smicManquant)) { dire(`Année ${a.annee}`, "Montants déclarés inconnus : le SMIC de cette année manque."); return a; }
    return { ...a, montantsDeclares: totaliser(ancien) };
  });
  const dossier: Dossier = { version: VERSION_DONNEES, ficheEmployeur: FICHE_ANCIENNE, modules: MODULES_ANCIENS, donneesModules: [], prenom: mot(profil?.["firstName"], "Profil", "Prénom"), nom: mot(profil?.["lastName"], "Profil", "Nom"), employeur: mot(profil?.["employer"], "Profil", "Employeur"), enfants: tous, absences: [], smicAjoutes: [], reglages: { ...REGLAGES_DEPART, vueSaisie: "semaine" }, annees: finales, mois };
  return { dossier, photos, compteRendu: {
    enfants: tous.length, photos: photos.length, avertissements,
    mois: lignes.flatMap(({ ancien, nouveau }) => ancien.map((b, i) => ({ annee: b.annee, mois: b.mois, jours: mois.find((m) => m.annee === b.annee && m.mois === b.mois)?.jours.length ?? 0, abattementAncien: b.abattement, abattementNouveau: nouveau[i]?.abattement ?? b.abattement }))),
    annees: lignes.map(({ a, ancien, nouveau }) => ({ annee: a.annee, ancien: totaliser(ancien), nouveau: totaliser(nouveau) }))
  } };
}
