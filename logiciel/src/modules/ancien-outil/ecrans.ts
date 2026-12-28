import FenetreReprise from "../../ui/copies/FenetreReprise.svelte";
import type { EcransModule } from "../ecrans.ts";
import Parametres from "./Parametres.svelte";

export default {
  parametres: Parametres,
  fenetre: FenetreReprise,
  ouverture: { icone: "recevoir", titre: "Reprendre les données de l'ancien outil", detail: "Avec le fichier de copie de l'outil en ligne." }
} satisfies EcransModule;
