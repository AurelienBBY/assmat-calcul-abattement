<script lang="ts">
  import { Bouton, Carte, TitrePage } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  const { etat }: { etat: Etat } = $props();
  const heure = $derived(etat.instant.getHours()), soir = $derived(heure >= 18 || heure < 5);
  const prenom = $derived(etat.dossier.prenom), voeux = $derived(etat.instant.getMonth() === 0 && etat.instant.getDate() <= 15);
  const salut = $derived(`${soir ? "Bonsoir" : "Bonjour"}${prenom ? ` ${prenom}` : ""}${voeux ? `${prenom ? "," : ""} et bonne année` : ""}`);
</script>

<TitrePage page="accueil" titre="Bienvenue" {salut} {soir}>
  <Bouton genre="principal" gros onclick={() => { etat.page = "parametres"; }}>{prenom ? "Voir mes informations" : "Indiquer mon nom"}</Bouton>
</TitrePage>
<div class="contenu">
  <Carte titre="Version en construction">
    <p>Cette version sert à vérifier que le logiciel s'ouvre et garde ce qui est saisi. Ne pas y mettre de vraies données.</p>
  </Carte>
</div>
