<script lang="ts" generics="O extends keyof Endroits">
  /** Les écrans des modules actifs, à un endroit donné : `<Place ou="bilan" {etat} avec={{ ouvert }} />`. Rien si aucun n'en a. */
  import type { Component } from "svelte";
  import type { Endroits } from "../../modules/ecrans.ts";
  import { ecransDe } from "../../modules/registre.ts";
  import type { Etat } from "../etat.svelte.ts";
  import Isole from "./Isole.svelte";

  const { etat, ou, avec, seul }: { etat: Etat; ou: O; avec: Endroits[O]; /** Un seul module (ses réglages). */ seul?: string } = $props();
  const l = $derived(etat.modules.actifs.flatMap((m) => { const Ecran = ecransDe(m.id)[ou] as Component<Endroits[O]> | undefined; return Ecran && (seul === undefined || seul === m.id) ? [{ id: m.id, nom: m.nom, Ecran }] : []; }));
</script>

{#each l as { id, nom, Ecran } (id)}<Isole {etat} {id} {nom}><Ecran {...avec} /></Isole>{/each}
