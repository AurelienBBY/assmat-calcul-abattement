import VueJour from "../../ui/saisie/journee/VueJour.svelte";
import type { EcransModule } from "../ecrans.ts";

export default { vue: { texte: "Jour par jour", Ecran: VueJour, montre: "jour" } } satisfies EcransModule;
