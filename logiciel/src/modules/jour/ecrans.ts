import VueJour from "./VueJour.svelte";
import type { EcransModule } from "../ecrans.ts";

export default { vue: { texte: "Jour par jour", Ecran: VueJour, montre: "jour" } } satisfies EcransModule;
