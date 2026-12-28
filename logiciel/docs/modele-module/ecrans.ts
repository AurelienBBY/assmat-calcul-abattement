import type { EcransModule } from "../ecrans.ts";
import Bilan from "./Bilan.svelte";
import Reglages from "./Reglages.svelte";

/** Tous les endroits possibles, et ce que chacun reçoit : src/modules/ecrans.ts. */
export default { bilan: Bilan, reglages: Reglages } satisfies EcransModule;
