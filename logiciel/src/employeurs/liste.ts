/** Pour ajouter un employeur : son fichier, puis une ligne ici. */
import { ccasGrenoble } from "./ccas-grenoble.ts";
import type { FicheEmployeur } from "./contrat.ts";
import { collectivite, parents } from "./generiques.ts";

export const FICHES: readonly FicheEmployeur[] = [ccasGrenoble, collectivite, parents];
export const ficheDe = (id: string | null): FicheEmployeur | null => FICHES.find((f) => f.id === id) ?? null;
