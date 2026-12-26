<script lang="ts">
  import { Bouton, Carte, TitrePage } from "../composants/index.ts";
  import { dossierExemple } from "../../exemple/exemple.ts";
  import { dossierVide } from "../../core/modele.ts";
  import type { Etat } from "../etat.svelte.ts";
  const { etat }: { etat: Etat } = $props();
  const vide = $derived(!etat.dossier.enfants.length && !etat.dossier.mois.length), exemple = $derived(etat.dossier.enfants.some((e) => e.id.startsWith("exemple-")));
  const heure = $derived(etat.instant.getHours()), soir = $derived(heure >= 18 || heure < 5);
  const prenom = $derived(etat.dossier.prenom), voeux = $derived(etat.instant.getMonth() === 0 && etat.instant.getDate() <= 15);
  const salut = $derived(`${soir ? "Bonsoir" : "Bonjour"}${prenom ? ` ${prenom}` : ""}${voeux ? `${prenom ? "," : ""} et bonne année` : ""}`);
</script>

<TitrePage page="accueil" titre="Bienvenue" {salut} {soir}>
  <Bouton genre="principal" gros onclick={() => etat.aller("parametres")}>{prenom ? "Voir mes informations" : "Indiquer mon nom"}</Bouton>
</TitrePage>
<div class="contenu">
  <Carte titre="Version en construction">
    <p>Cette version sert aux essais. Ne pas y mettre de vraies données : elles pourront être effacées.</p>
    <div class="rangee">
      {#if vide}<Bouton genre="principal" onclick={() => { void etat.remplacer(dossierExemple(etat.contexte.aujourdhui)); }}>Charger l'exemple</Bouton>
      {:else}
        <Bouton genre="principal" onclick={() => etat.aller("saisie")}>Ouvrir la saisie</Bouton>
        {#if exemple}<Bouton onclick={() => { void etat.remplacer(dossierVide()); }}>Effacer l'exemple</Bouton>{/if}
      {/if}
    </div>
  </Carte>
</div>
