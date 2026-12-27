<script lang="ts">
  /** Lot 8. Affichée à la place des pages tant que rien n'est saisi et que `etat.ouverturePassee` est faux. */
  import { Bouton, Carte, TitrePage } from "../composants/index.ts";
  import CarteEssai from "../CarteEssai.svelte";
  import type { Etat } from "../etat.svelte.ts";
  const { etat }: { etat: Etat } = $props();
</script>

<TitrePage page="accueil" titre="Bienvenue" />
<div class="contenu"><Carte titre="À construire"><Bouton onclick={() => { etat.ouverturePassee = true; }}>Continuer</Bouton></Carte><CarteEssai {etat} /></div>
