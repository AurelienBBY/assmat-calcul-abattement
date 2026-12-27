/** Le vrai App, avec des dossiers inventés construits par `src/core`. `?cas=` choisit le dossier. */
import { mount } from "svelte";
import * as accueil from "../src/core/accueil.ts";
import * as absences from "../src/core/absences.ts";
import * as annees from "../src/core/annee.ts";
import * as bilan from "../src/core/bilan.ts";
import { moisVide, reglagesAnnee } from "../src/core/contexte.ts";
import * as mois from "../src/core/mois.ts";
import { dossierVide } from "../src/core/modele.ts";
import { bareme } from "../src/core/smic.ts";
import { dossierExemple } from "../src/exemple/exemple.ts";
import { ErreurStockage } from "../src/stockage/contrat.ts";
import { stockageMemoire } from "../src/stockage/memoire.ts";
import App from "../src/ui/App.svelte";
import { Etat } from "../src/ui/etat.svelte.ts";
import "../src/ui/styles/index.css";

const p = new URLSearchParams(location.search), jour = p.get("date") ?? "2027-01-05", an = Number(jour.slice(0, 4)), heure = p.get("heure") ?? "10:12", maintenant = `${jour}T08:00:00.000Z`;
const ctxDe = (d) => ({ ...d, aujourdhui: jour, maintenant });
/** Un mois mené jusqu'à la clôture par les règles, comme à la main. */
function clore(d, a, m, net, ind) {
  const ctx = ctxDe(d); let x = d.mois.find((y) => y.annee === a && y.mois === m) ?? moisVide(a, m, maintenant);
  x = mois.preremplir(x, ctx);
  // Les oublis de l'exemple : départ manquant, jour sans rien.
  x = { ...x, jours: x.jours.map((j) => ({ ...j, presences: j.presences.map((q) => q.absent ? q : { ...q, creneaux: q.creneaux.map((c) => ({ ...c, depart: c.depart ?? 990 })) }) })) };
  for (const q of mois.pointsACompleter(x, d.enfants, null)) x = { ...x, jours: [...x.jours, { date: q.date, sansAccueil: "conges", confirme: false, presences: [], reunions: [] }].sort((y, z) => (y.date < z.date ? -1 : 1)) };
  const v = mois.validerPresences(x, ctx); if (v.etat === "refuse") throw new Error(JSON.stringify(v));
  const c = mois.cloturer(mois.saisirSalaire(v.mois, ctx, { netImposable: net, indemnites: ind }), ctx); if (c.etat === "refuse") throw new Error(JSON.stringify(c));
  return { ...d, mois: [...d.mois.filter((y) => !(y.annee === a && y.mois === m)), c.mois].sort((y, z) => y.annee - z.annee || y.mois - z.mois) };
}
const enfant = (du, a = 480, b = 1020) => ({ id: "exemple-e", prenom: "Zoé", premierJour: du, dernierJour: null, horaires: [{ du: null, semaine: [0, 1, 2, 3, 4].map(() => ({ arrivee: a, depart: b })) }], salaireMajore: [], repasFournis: [], ancienId: null, modifieLe: maintenant, supprimeLe: null });
const DOUZE = Array.from({ length: 12 }, (_, i) => i + 1), base = { ...dossierVide(), prenom: "Sylvie" };
const CAS = {
  exemple: () => dossierExemple(jour),
  complete: () => clore(dossierExemple(jour), an - 1, 12, 185040, 17000),
  /** Début d'activité en septembre de l'année dernière. */
  debut: () => [9, 10, 11, 12].reduce((d, m) => clore(d, an - 1, m, 150000, 15000), { ...base, enfants: [enfant(`${an - 1}-09-01`)] }),
  /** Même chose, sans premier jour indiqué : les mois d'avant sont attendus. */
  attendus: () => [9, 10, 11, 12].reduce((d, m) => clore(d, an - 1, m, 150000, 15000), { ...base, enfants: [enfant(null)] }),
  /** 30 minutes par jour et beaucoup d'indemnités : l'abattement n'est pas avantageux. */
  sans: () => DOUZE.reduce((d, m) => clore(d, an - 1, m, 100000, 60000), { ...base, enfants: [enfant(null, 480, 510)] }),
  repas: () => { const e = { ...enfant(null), repasFournis: [{ du: `${an - 1}-01-01`, au: null }], salaireMajore: [{ du: `${an - 1}-06-01`, au: null }] }; return DOUZE.reduce((d, m) => clore(d, an - 1, m, 250000, 15000), { ...base, enfants: [e] }); },
  dix: () => { let d = { ...base, enfants: [enfant(null)] }; for (let a = an - 9; a < an; a++) for (const m of DOUZE) d = clore(d, a, m, 180000, 15000); return { ...d, smicAjoutes: Array.from({ length: 10 }, (_, i) => ({ du: `${an - 9 + i}-01-01`, montant: 1000 + i * 20 })) }; },
  /** Avril : janvier et février clôturés, mars jamais ouvert. À ouvrir avec `date=2027-04-05`. */
  oubli: () => [1, 2].reduce((d, m) => clore(d, an, m, 150000, 15000), { ...base, enfants: [enfant(`${an}-01-04`)], smicAjoutes: [{ du: `${an}-01-01`, montant: 1260 }] }),
  /** Année passée complète, avec des repas fournis. En 2028, ni le SMIC ni le forfait repas de 2027 ne sont connus. */
  douteux: () => DOUZE.reduce((d, m) => clore(d, an - 1, m, 150000, 15000), { ...base, enfants: [{ ...enfant(null), repasFournis: [{ du: `${an - 1}-01-01`, au: null }] }] }),
  enfants: () => ({ ...base, enfants: [enfant(`${an}-01-04`)] }),
  vide: () => dossierVide()
};
const cas = CAS[p.get("cas") ?? "exemple"](), vrai = stockageMemoire(cas), essai = { pannes: [], vrai, etat: null, clore, core: { accueil, absences, annees, bilan, mois } };
const stockage = Object.fromEntries(Object.entries(vrai).map(([nom, f]) => [nom, async (...a) => {
  const i = essai.pannes.indexOf(nom);
  if (i >= 0) { essai.pannes.splice(i, 1); throw new ErreurStockage("disque-plein", "Le disque est plein."); }
  return f(...a);
}]));
let tic = 0;
const etat = essai.etat = new Etat(stockage, () => new Date(new Date(`${jour}T${heure}:00`).getTime() + tic++));
if (p.get("cas") === "vide") etat.ouverturePassee = true;
/** Demandé directement à src/core, sans passer par les écrans. */
essai.bareme = () => bareme(etat.dossier.smicAjoutes);
essai.annee = (a, clos = false) => bilan.bilanAnnee(etat.dossier.mois, reglagesAnnee(etat.dossier.annees, a, ""), etat.contexte, essai.bareme(), clos);
essai.mois = (a, m) => bilan.bilanMois(etat.dossier.mois.find((x) => x.annee === a && x.mois === m), reglagesAnnee(etat.dossier.annees, a, ""), etat.dossier.enfants, essai.bareme());
essai.declaration = (a, qui) => bilan.declaration(essai.annee(a), qui);
essai.accueil = () => accueil.donneesAccueil(etat.dossier.mois, etat.contexte, essai.bareme(), etat.photos);
window.essai = essai;
mount(App, { target: document.getElementById("app"), props: { etat } });
