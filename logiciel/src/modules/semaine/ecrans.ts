import VueSemaine from "../../ui/saisie/semaine/VueSemaine.svelte";
import type { EcransModule } from "../ecrans.ts";

export default { vue: { texte: "Semaine par semaine", Ecran: VueSemaine, montre: "semaine" } } satisfies EcransModule;
