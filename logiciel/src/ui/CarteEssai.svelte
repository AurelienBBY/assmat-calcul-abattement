<script lang="ts">
  /** Versions d'essai seulement : avertissement et exemple. À retirer avec la première vraie version. */
  import { dossierVide } from "../core/modele.ts";
  import { dossierExemple } from "../exemple/exemple.ts";
  import { Bouton, Carte } from "./composants/index.ts";
  import type { Etat } from "./etat.svelte.ts";
  const { etat }: { etat: Etat } = $props();
  const exemple = $derived(etat.dossier.enfants.some((e) => e.id.startsWith("exemple-")));
</script>

{#if etat.vide || exemple}
  <Carte titre="Version d'essai">
    <p>Cette version sert aux essais. Ne pas y mettre de vraies données : elles pourront être effacées.</p>
    <div class="rangee">
      {#if exemple}<Bouton onclick={() => { void etat.remplacer(dossierVide()); }}>Effacer l'exemple</Bouton>
      {:else}<Bouton onclick={() => { void etat.remplacer(dossierExemple(etat.contexte.aujourdhui)); }}>Charger l'exemple</Bouton>{/if}
    </div>
  </Carte>
{/if}
