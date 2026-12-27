<script lang="ts">
  /** Les SMIC de l'année, à comparer d'un coup d'œil avant de déclarer : une hausse en cours d'année peut manquer. */
  import { smicsDeLAnnee } from "../../core/bilan.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { dateComplete, montant } from "../formats.ts";
  import { bareme, reglages } from "./lecture.ts";
  const { etat, annee }: { etat: Etat; annee: number } = $props();
  const smics = $derived(smicsDeLAnnee(reglages(etat, annee), bareme(etat)));
</script>

<ul class="nombre">{#each smics as s (s.du)}<li><b>{s.smic === null ? "non connu" : montant(s.smic)}</b> à partir du {dateComplete(s.du)}</li>{/each}</ul>

<style>
  ul { margin: 0; padding-left: 1.2rem; }
</style>
