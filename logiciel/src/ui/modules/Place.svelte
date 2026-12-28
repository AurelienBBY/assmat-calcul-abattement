<script lang="ts" generics="O extends keyof Endroits">
  /** Les écrans des modules actifs, à un endroit donné : `<Place ou="bilan" {etat} avec={{ ouvert }} />`. Rien si aucun n'en a. */
  import type { Component } from "svelte";
  import type { Endroits } from "../../modules/ecrans.ts";
  import { ecransDe } from "../../modules/registre.ts";
  import type { Etat } from "../etat.svelte.ts";
  import LienModule from "../bibliotheque/LienModule.svelte";
  import Isole from "./Isole.svelte";

  const { etat, ou, avec, seul }: { etat: Etat; ou: O; avec: Endroits[O]; /** Un seul module (ses réglages). */ seul?: string } = $props();
  /** Encarts où un « ? » mène à la page du module. Ailleurs, un par bouton encombrerait. */
  const aide = $derived(["bilan", "annee", "justificatifs", "parametres"].includes(ou));
  const l = $derived(etat.modules.actifs.flatMap((m) => { const Ecran = ecransDe(m.id)[ou] as Component<Endroits[O]> | undefined; return Ecran && (seul === undefined || seul === m.id) ? [{ id: m.id, nom: m.nom, Ecran }] : []; }));
</script>

{#each l as { id, nom, Ecran } (id)}
  {#if aide}<div class={["encart", { ligne: ou === "parametres" }]}><Isole {etat} {id} {nom}><Ecran {...avec} /></Isole><LienModule {id} {nom} /></div>
  {:else}<Isole {etat} {id} {nom}><Ecran {...avec} /></Isole>{/if}
{/each}

<style>
  .encart{ position: relative; display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; }
  .encart > :global(.aide-module){ position: absolute; top: .7rem; right: .7rem; }
  .ligne{ display: flex; flex-wrap: wrap; align-items: center; gap: .3rem; }
  .ligne > :global(.aide-module){ position: static; }
  /* Le module n'a rien à montrer ici : son aide non plus. */
  .encart > :global(.aide-module:only-child){ display: none; }
</style>
