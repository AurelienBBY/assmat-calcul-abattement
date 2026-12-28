import type { EcransModule } from "../ecrans.ts";
import Bilan from "./Bilan.svelte";
import Justificatifs from "./Justificatifs.svelte";
import Outils from "./Outils.svelte";
import { points } from "./points.ts";

export default { outils: Outils, bilan: Bilan, justificatifs: Justificatifs, points } satisfies EcransModule;
