<script lang="ts">
  import { Bouton, TitrePage } from "../composants/index.ts";
  import CarteEssai from "../CarteEssai.svelte";
  import type { Etat } from "../etat.svelte.ts";
  const { etat }: { etat: Etat } = $props();
  const heure = $derived(etat.instant.getHours()), soir = $derived(heure >= 18 || heure < 5);
  const prenom = $derived(etat.dossier.prenom), voeux = $derived(etat.instant.getMonth() === 0 && etat.instant.getDate() <= 15);
  const salut = $derived(`${soir ? "Bonsoir" : "Bonjour"}${prenom ? ` ${prenom}` : ""}${voeux ? `${prenom ? "," : ""} et bonne année` : ""}`);
</script>

<TitrePage page="accueil" titre="Bienvenue" {salut} {soir}>
  <Bouton genre="principal" gros onclick={() => etat.aller("saisie")}>Ouvrir la saisie</Bouton>
</TitrePage>
<div class="contenu">
  <CarteEssai {etat} />
</div>
