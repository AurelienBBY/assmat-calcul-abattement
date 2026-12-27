<script lang="ts">
  /** Sous le tableau et sous le calendrier : valider les présences en une fois, ou dire pourquoi c'est trop tôt. */
  import { bornesMois } from "../../../core/calendrier.ts";
  import { accueilsRestants, moisEnCours, pointsACompleter, validerPresences } from "../../../core/mois.ts";
  import { Bouton, peutQuitter } from "../../composants/index.ts";
  import { attente } from "../attente.ts";
  import { dateLongue, de, nomMois } from "../../formats.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import { secondClic } from "./clic.ts";
  const { ouvert }: { ouvert: MoisOuvert } = $props();

  const fin = $derived(Number(bornesMois(ouvert.annee, ouvert.numero).dernier.slice(8))), vide = $derived(!ouvert.mois.jours.length);
  /** Les listes et l'en-tête s'arrêtent à hier ; la validation, possible dès trois jours avant la fin, demande tout le mois. */
  const reste = $derived([...new Set(pointsACompleter(ouvert.mois, ouvert.etat.dossier.enfants, null).map((p) => p.date))]);
  function valider(e: MouseEvent): void {
    if (secondClic(e) || !peutQuitter()) return;
    if (!ouvert.changer((m, ctx) => { const r = validerPresences(m, ctx); return r.etat === "validees" ? r.mois : m; })) { ouvert.etat.message = { texte: "Des jours restent à compléter." }; return; }
    ouvert.etape = "salaire";
    ouvert.etat.message = { texte: "Présences validées. Étape suivante : le salaire." };
  }
</script>

{#if ouvert.mois.presencesValidees && !reste.length}<p class="ok">Présences validées.</p>
{:else if ouvert.verrou}<!-- rien à valider -->
{:else if moisEnCours(ouvert.mois, ouvert.ctx)}<p class="doux">{vide ? "" : "Mois en cours, prérempli avec les horaires habituels. "}{attente(ouvert.ctx.aujourdhui, bornesMois(ouvert.annee, ouvert.numero).premier, accueilsRestants(ouvert.mois, ouvert.ctx))}</p>
{:else if reste.length}<p><b>Avant de valider</b>, compléter aussi {reste.length > 1 ? "les derniers jours du mois" : "ce jour"} : {reste.map(dateLongue).join(", ")}.</p>
{:else}
  <div class="rangee">
    <Bouton genre="principal" onclick={valider}>Valider les présences</Bouton>
    <span class="petit doux">{vide ? "Aucun accueil ce mois-ci : la validation permet de passer au salaire, puis de clôturer." : `Après comparaison avec la fiche de présence ${de(nomMois(ouvert.numero))}, du 1er au ${fin}.`}</span>
  </div>
{/if}

<style>
  .ok{ color: var(--ok); font-weight: 700; }
</style>
