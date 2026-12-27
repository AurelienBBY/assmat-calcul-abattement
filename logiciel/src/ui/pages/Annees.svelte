<script lang="ts">
  /** Lot 7. */
  import { Carte, TitrePage } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  const { etat }: { etat: Etat } = $props();
</script>

<TitrePage page="annees" titre="Années" />
<div class="contenu"><Carte titre="À construire"><p>{etat.annees.annee} {etat.annees.partie}</p></Carte></div>
