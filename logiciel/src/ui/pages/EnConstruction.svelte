<script lang="ts">
  import type { Page } from "../affichage.ts";
  import { Carte, TitrePage } from "../composants/index.ts";
  const { page }: { page: Page } = $props();
  const titre = $derived(page === "saisie" ? "Saisie" : "Années");
</script>

<TitrePage {page} {titre} />
<div class="contenu"><Carte titre="Page en construction"><p>Elle arrivera à la prochaine étape.</p></Carte></div>
