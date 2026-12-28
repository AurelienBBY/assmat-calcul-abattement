<script lang="ts">
  import { Carte } from "../../ui/composants/index.ts";
  import type { Etat } from "../../ui/etat.svelte.ts";
  import { duree } from "../../ui/formats.ts";
  import { heuresAnnee, regle } from "./lecture.ts";
  import SansRegle from "./SansRegle.svelte";
  const { etat, annee }: { etat: Etat; annee: number } = $props();
  const r = $derived(regle(etat));
</script>

<Carte titre="Heures supplémentaires">
  <p data-module="heures-sup">{#if r}<b class="nombre">{duree(heuresAnnee(etat, annee, r))}</b> <span class="doux">dans les mois clôturés, pour information</span>{:else}<SansRegle {etat} />{/if}</p>
</Carte>
