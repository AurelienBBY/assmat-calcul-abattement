<script lang="ts">
  /** Fenêtres des modules, ouvertes par `etat.fenetre = "module:…"`. Montées même éteintes : la première ouverture peut en proposer une. */
  import { ecransDe, MODULES } from "../../modules/registre.ts";
  import type { Etat } from "../etat.svelte.ts";
  import FenetreModule from "../bibliotheque/FenetreModule.svelte";
  import Isole from "./Isole.svelte";
  const { etat }: { etat: Etat } = $props();
  const l = MODULES.flatMap((m) => { const Ecran = ecransDe(m.id).fenetre; return Ecran ? [{ id: m.id, nom: m.nom, Ecran }] : []; });
  const fermer = (): void => { etat.fenetre = null; };
</script>

{#each l as { id, nom, Ecran } (id)}<Isole {etat} {id} {nom}><Ecran {etat} ouverte={etat.fenetre === `module:${id}`} onfermer={fermer} /></Isole>{/each}
<FenetreModule {etat} />
