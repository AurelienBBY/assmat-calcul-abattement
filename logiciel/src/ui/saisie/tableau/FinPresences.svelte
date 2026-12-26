<script lang="ts">
  /** Sous le tableau et sous le calendrier : valider les présences en une fois, ou dire pourquoi c'est trop tôt. */
  import { bornesMois } from "../../../core/calendrier.ts";
  import { moisEnCours, validerPresences } from "../../../core/mois.ts";
  import { Bouton, peutQuitter } from "../../composants/index.ts";
  import { de, nomMois } from "../../formats.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  const { ouvert }: { ouvert: MoisOuvert } = $props();

  const fin = $derived(Number(bornesMois(ouvert.annee, ouvert.numero).dernier.slice(8)));
  function valider(): void {
    if (!peutQuitter()) return;
    if (!ouvert.changer((m, ctx) => { const r = validerPresences(m, ctx); return r.etat === "validees" ? r.mois : m; })) { ouvert.etat.message = { texte: "Des jours restent à compléter." }; return; }
    ouvert.etape = "salaire";
    ouvert.etat.message = { texte: "Présences validées. Étape suivante : le salaire." };
  }
</script>

{#if ouvert.mois.presencesValidees}<p class="ok">Présences validées.</p>
{:else if ouvert.verrou}<!-- rien à valider -->
{:else if moisEnCours(ouvert.mois, ouvert.ctx.aujourdhui)}<p class="doux">Mois en cours, prérempli avec les horaires habituels. Validation possible fin {nomMois(ouvert.numero)}.</p>
{:else}
  <div class="rangee">
    <Bouton genre="principal" onclick={valider}>Valider les présences</Bouton>
    <span class="petit doux">Après comparaison avec la fiche de présence {de(nomMois(ouvert.numero))}, du 1er au {fin}.</span>
  </div>
{/if}

<style>
  .ok{ color: var(--ok); font-weight: 700; }
</style>
