/** Mettre au format d'aujourd'hui un dossier écrit par une version plus ancienne. Une montée ne perd rien et ne change aucun montant. */
import { FICHE_ANCIENNE, MODULES_ANCIENS } from "../modules/anciens.ts";
import { EMPLOYEUR_DEPART, REGLAGES_DEPART, VERSION_DONNEES, type Annee, type Creneau, type Dossier, type Enfant, type Reglages, type Semaine } from "./modele.ts";

type Horaires = Enfant["horaires"][number];
/** Avant les modules : horaires du lundi au vendredi, ni fiche employeur, ni déclarant, ni agrément, ni employeur et déclarant gardés avec une année déclarée. */
export interface DossierVersion1 extends Omit<Dossier, "version" | "enfants" | "annees" | "reglages" | "ficheEmployeur" | "modules" | "donneesModules"> {
  readonly version: 1;
  readonly enfants: readonly (Omit<Enfant, "horaires"> & { readonly horaires: readonly (Omit<Horaires, "semaine"> & { readonly semaine: readonly (Creneau | null)[] })[] })[];
  readonly annees: readonly Omit<Annee, "employeurDeclare" | "declarantDeclare">[];
  readonly reglages: Pick<Reglages, "tailleTexte" | "animations" | "vueSaisie" | "chercherMisesAJour">;
}
const septJours = (s: readonly (Creneau | null)[]): Semaine => [s[0] ?? null, s[1] ?? null, s[2] ?? null, s[3] ?? null, s[4] ?? null, null, null];

/** Même règle que src-tauri/src/base/003.sql : des données gardent tout ce qui était visible ; un dossier vide commence avec la base seule. */
export function monterDossier(d: Dossier | DossierVersion1): Dossier {
  if (d.version === VERSION_DONNEES) return d as Dossier;
  if (d.version !== 1) throw new RangeError(`Version de données inconnue : ${d.version}`);
  const v = d as DossierVersion1, donnees = v.enfants.length > 0 || v.mois.length > 0;
  return {
    ...v, version: VERSION_DONNEES,
    enfants: v.enfants.map((e) => ({ ...e, horaires: e.horaires.map((h) => ({ ...h, semaine: septJours(h.semaine) })) })),
    // Seul un organisme était prévu, et le déclarant n'était pas gardé : ces années sont notées en 1AJ.
    annees: v.annees.map((a) => ({ ...a, employeurDeclare: a.declaree ? "collectivite" : null, declarantDeclare: a.declaree ? 1 : null })),
    reglages: { ...REGLAGES_DEPART, ...v.reglages, ...(donnees ? {} : { vueSaisie: REGLAGES_DEPART.vueSaisie }) },
    ficheEmployeur: donnees ? FICHE_ANCIENNE : EMPLOYEUR_DEPART, modules: donnees ? MODULES_ANCIENS : [], donneesModules: []
  };
}
