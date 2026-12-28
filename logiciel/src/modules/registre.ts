/** Trouve les modules : chaque dossier de src/modules qui contient `module.ts`. Aucune liste à tenir. */
import { FAMILLES, type Famille, type Module } from "./contrat.ts";
import type { EcransModule } from "./ecrans.ts";

const descriptions = import.meta.glob<Module>("./*/module.ts", { eager: true, import: "default" });
const ecrans = import.meta.glob<EcransModule>("./*/ecrans.ts", { eager: true, import: "default" });
const dossier = (chemin: string): string => chemin.split("/")[1] ?? "";

const ordre = Object.keys(FAMILLES) as Famille[];
/** Par famille, puis par nom. */
export const MODULES: readonly Module[] = Object.values(descriptions).sort((a, b) => ordre.indexOf(a.famille) - ordre.indexOf(b.famille) || a.nom.localeCompare(b.nom, "fr"));
// Lu à l'appel, et non au chargement : les écrans des modules se servent eux-mêmes de ceux du logiciel, qui passent par ici.
let parModule: ReadonlyMap<string, EcransModule> | null = null;
const SANS_ECRAN: EcransModule = {};
export const ecransDe = (id: string): EcransModule => (parModule ??= new Map(Object.entries(ecrans).map(([chemin, e]) => [dossier(chemin), e]))).get(id) ?? SANS_ECRAN;
