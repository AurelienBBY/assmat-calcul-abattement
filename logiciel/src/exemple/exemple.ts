/**
 * Données inventées pour les essais : la même famille d'accueil que la maquette. Le dernier mois terminé reste à finir
 * (un départ manque, un jour n'est pas noté, le salaire est à saisir), le précédent est clôturé, le mois en cours est prérempli.
 */
import { anneeDe, bornesMois, dateDe, estOuvre, joursOuvres, moisDe } from "../core/calendrier.ts";
import { moisVide, vivants } from "../core/contexte.ts";
import { bilanAnnee } from "../core/bilan.ts";
import { declarerAnnee } from "../core/annee.ts";
import { ajouterRelais, changerHeure, noterAbsent } from "../core/jour.ts";
import { cloturer, preremplir, validerPresences } from "../core/mois.ts";
import { REGLAGES_DEPART, dossierVide, type AbsencePrevue, type Annee, type Dossier, type Enfant, type Mois, type Semaine } from "../core/modele.ts";
import { FICHE_ANCIENNE, MODULES_ANCIENS } from "../modules/anciens.ts";
import { bareme } from "../core/smic.ts";
import { centimes, lireHeure, type DateIso, type Id, type Minutes } from "../core/types.ts";

const h = (t: string): Minutes => { const m = lireHeure(t); if (m === null) throw new Error(`Heure d'exemple : ${t}`); return m; };
const semaine = (a: string, b: string, sans = -1): Semaine => { const c = (n: number) => (n === sans ? null : { arrivee: h(a), depart: h(b) }); return [c(0), c(1), c(2), c(3), c(4), null, null]; };

export function dossierExemple(aujourdhui: DateIso): Dossier {
  const an = anneeDe(aujourdhui), m0 = moisDe(aujourdhui), maintenant = `${aujourdhui}T08:00:00.000Z`, suivi = { modifieLe: maintenant, supprimeLe: null };
  const aFinir = m0 === 1 ? { annee: an - 1, mois: 12 } : { annee: an, mois: m0 - 1 }, base = aFinir.annee;
  const enfant = (n: number, prenom: string, du: DateIso, au: DateIso | null, s: Semaine): Enfant => ({ id: `exemple-${n}` as Id, prenom, premierJour: du, dernierJour: au, horaires: [{ du: null, semaine: s }], salaireMajore: [], repasFournis: [], ancienId: null, ...suivi });
  const lea = enfant(1, "Léa", dateDe(base - 1, 1, 6), null, semaine("08:00", "17:30", 2)), tom = enfant(2, "Tom", dateDe(base - 1, 9, 1), null, semaine("08:30", "16:30"));
  const enfants = [lea, tom, enfant(3, "Inès", dateDe(base - 1, 1, 6), dateDe(base, 7, 10), semaine("09:00", "16:00"))];
  const absence = (n: number, motif: AbsencePrevue["motif"], du: DateIso, au: DateIso): AbsencePrevue => ({ id: `exemple-absence-${n}` as Id, du, au, motif, ...suivi });
  const absences = [absence(1, "conges", dateDe(base - 1, 8, 4), dateDe(base - 1, 8, 22)), absence(2, "arret", dateDe(base, 2, 10), dateDe(base, 2, 12)), absence(3, "conges", dateDe(base, 8, 3), dateDe(base, 8, 21)), absence(4, "conges", dateDe(base, 12, 28), dateDe(base, 12, 31))]
    // Le mois à finir doit garder assez de jours pour ses écarts et ses oublis.
    .filter((x) => x.motif === "conges" && moisDe(x.du) === 12 ? true : !x.du.startsWith(`${aFinir.annee}-${String(aFinir.mois).padStart(2, "0")}`));
  const annee = (a: number): Annee => ({ annee: a, declaree: false, regleSmic: "jour", smicImpose: null, forfaitRepas: null, rtt: null, montantsDeclares: null, employeurDeclare: null, declarantDeclare: null, ...suivi });
  let annees = [annee(base - 1), annee(base), ...(an > base ? [annee(an)] : [])];
  const ctx = () => ({ enfants, absences, annees, aujourdhui, maintenant }), cible = (e: Enfant) => ({ type: "enfant", enfant: e.id }) as const;

  const clos = (a: number, m: number): Mois => {
    let x = preremplir(moisVide(a, m, maintenant), ctx());
    const presents = x.jours.filter((j) => j.presences.some((p) => p.qui.type === "enfant" && p.qui.enfant === lea.id)).map((j) => j.date);
    const malade = presents[(m * 5) % presents.length], long = presents[(m * 3 + 4) % presents.length];
    if (long && m % 2 === 0) x = changerHeure(changerHeure(x, ctx(), long, cible(lea), 0, "arrivee", h("07:20")), ctx(), long, cible(lea), 0, "depart", h("17:45"));
    if (malade) x = noterAbsent(x, ctx(), malade, cible(lea), "malade");
    x = { ...x, netImposable: centimes(179000 + ((m * 37 + a) % 11) * 1230), indemnites: centimes(x.jours.filter((j) => j.presences.length).length * 950) };
    const v = validerPresences(x, ctx()); if (v.etat === "refuse") throw new Error(`Exemple ${m}/${a} : présences incomplètes`);
    const c = cloturer(v.mois, ctx()); if (c.etat === "refuse") throw new Error(`Exemple ${m}/${a} : clôture refusée`);
    return c.mois;
  };
  const mois: Mois[] = [];
  for (let m = 1; m <= 12; m++) mois.push(clos(base - 1, m));
  for (let m = 1; m < aFinir.mois; m++) mois.push(clos(base, m));

  // Le mois à finir : quelques écarts, puis deux oublis.
  let x = preremplir(moisVide(aFinir.annee, aFinir.mois, maintenant), ctx());
  const jours = joursOuvres(dateDe(aFinir.annee, aFinir.mois, 1), aFinir.mois === 12 ? dateDe(aFinir.annee, 12, 24) : bornesMois(aFinir.annee, aFinir.mois).dernier), avecLea = jours.filter((d) => x.jours.some((j) => j.date === d && j.presences.some((p) => p.qui.type === "enfant" && p.qui.enfant === lea.id)));
  const pris = (l: readonly DateIso[], n: number): DateIso => { const d = l[n]; if (!d) throw new Error("Exemple : mois trop court"); return d; };
  x = noterAbsent(x, ctx(), pris(avecLea, 2), cible(lea), "malade");
  const longue = pris(avecLea, 6);
  x = changerHeure(changerHeure(x, ctx(), longue, cible(lea), 0, "arrivee", h("07:15")), ctx(), longue, cible(lea), 0, "depart", h("18:00"));
  for (const d of jours.slice(9, 13)) if (estOuvre(d)) x = ajouterRelais(x, ctx(), d, "Nino", { arrivee: h("09:00"), depart: h("17:00") });
  const soir = pris(jours, 10);
  x = { ...x, jours: x.jours.map((j) => (j.date === soir ? { ...j, reunions: [{ arrivee: h("19:00"), depart: h("20:30") }] } : j)) };
  x = changerHeure(x, ctx(), pris(jours, 6), cible(tom), 0, "depart", null);
  mois.push({ ...x, jours: x.jours.filter((j) => j.date !== pris(jours, 13)) });
  mois.push(preremplir(moisVide(an, m0, maintenant), ctx()));

  const passee = annees[0], declaree = passee && bilanAnnee(mois, passee, ctx(), bareme([])) && declarerAnnee(mois, passee, ctx(), bareme([]));
  if (!declaree || declaree.etat === "refuse") throw new Error("Exemple : année passée incomplète");
  annees = annees.map((a) => (a.annee === base - 1 ? declaree.annee : a));
  return { ...dossierVide(), prenom: "Sylvie", nom: "Martin", employeur: "CCAS", ficheEmployeur: FICHE_ANCIENNE, modules: MODULES_ANCIENS, reglages: { ...REGLAGES_DEPART, vueSaisie: "semaine" }, enfants, absences, annees, mois };
}

/**
 * Seul l'exemple a des enfants nommés « exemple-… » : ailleurs, les identifiants sont tirés au hasard. Une fois tous ses enfants retirés, ou des
 * données de l'ancien outil mêlées aux siennes, ce n'est plus l'exemple : rien ne propose de l'effacer.
 */
export const estExemple = (d: Dossier): boolean => vivants(d.enfants).some((e) => e.id.startsWith("exemple-")) && !d.enfants.some((e) => e.ancienId !== null);
