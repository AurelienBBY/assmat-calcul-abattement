<script lang="ts">
  import { Etiquette, Repliable } from "../../composants/index.ts";
  import { majuscule, montant, nomMois, pluriel } from "../../formats.ts";
  import PhotosLaissees from "./PhotosLaissees.svelte";
  import type { RepriseEnCours } from "./reprise.svelte.ts";
  const { r }: { r: RepriseEnCours } = $props();
  const annees = $derived(r.comparaison), change = $derived(annees.some((a) => a.lignes.some((l) => l.nouveau !== null && l.nouveau !== l.ancien)));
  const gardes = $derived(r.ecarts.some((e) => e.type === "mois" && !r.anciens.has(e)));
  const aucune = $derived(r.sansPhotos("aucune"));
  const n = $derived(r.photos), retirees = $derived(r.photosASupprimer.length);
  const enfants = $derived(r.plan?.reprise.compteRendu.enfants ?? 0), avertissements = $derived(r.avertissements);
</script>

{#if r.rienDeNouveau}<p><b>{n.figees.length ? "Rien à reprendre dans ces fichiers." : "Tout est déjà ici : rien de nouveau dans ces fichiers."}</b></p>
{:else}<p><b>À reprendre : {pluriel(r.moisRepris, "mois", "mois")}{#if r.plan}, {pluriel(enfants, "enfant")}{/if}, {pluriel(r.photosAPrendre.length, "photo")}.</b></p>{/if}
{#if n.figees.length}
  <p><b>{pluriel(n.figees.length, "photo différente", "photos différentes")} sur une année déclarée ici : rien n'y change.</b> {n.figees.map((p) => `${majuscule(nomMois(p.mois))} ${p.annee}, ${p.face}`).join(" ; ")}.</p>
{/if}
{#if retirees}<p>{pluriel(retirees, "photo sera supprimée", "photos seront supprimées")} ici, comme dans l'ancien outil.</p>{/if}
{#if aucune.length}<p>Aucune photo pour {aucune.join(", ")} : réponse donnée, il n'y en a pas dans l'ancien outil.</p>{/if}
<PhotosLaissees {r} />
{#if n.dejaIci.length}<p class="doux">{pluriel(n.dejaIci.length, "photo déjà ici", "photos déjà ici")}.</p>{/if}
{#if n.dejaDecidees}<p class="doux">{pluriel(n.dejaDecidees, "photo laissée", "photos laissées")} comme décidé à la reprise précédente.</p>{/if}
{#if n.plusRecentesIci}<p class="doux">{pluriel(n.plusRecentesIci, "photo plus récente ici, gardée", "photos plus récentes ici, gardées")}.</p>{/if}
{#if r.plan?.remplaceExemple}<p>L'exemple de la version d'essai sera effacé.</p>{/if}

{#if annees.length}
  <h3>Abattement, mois par mois</h3>
  {#if change}<p>Certains montants sont différents. L'ancien outil garde toute l'année le SMIC de janvier. Ce logiciel suit chaque hausse du SMIC, comme le prévoit l'administration fiscale : l'abattement est souvent plus élevé quand le SMIC a augmenté en cours d'année.{#if gardes} Les mois gardés d'ici peuvent aussi être différents.{/if}</p>
  {:else}<p>Les montants sont les mêmes dans les deux outils.</p>{/if}
  {#each annees as a (a.annee)}
    <Repliable titre={String(a.annee)} ouvert={annees.length === 1} resume={a.nouveau === a.ancien ? `Abattement : ${montant(a.nouveau)}, inchangé` : `Abattement : ${montant(a.ancien)} dans l'ancien outil, ${montant(a.nouveau)} ici`}>
      {#snippet etiquette()}{#if a.declaree}<Etiquette etat="declare" />{/if}{/snippet}
      {#if a.declaree}<p>Année déclarée : ses montants restent ceux de la déclaration.</p>{/if}
      <table>
        <thead><tr><th scope="col">Mois</th><th scope="col">Ancien outil</th><th scope="col">Ici</th></tr></thead>
        <tbody>
          {#each a.lignes as l (l.mois)}
            <tr class={{ change: l.nouveau !== l.ancien }}><th scope="row">{majuscule(nomMois(l.mois))}</th><td class="nombre">{montant(l.ancien)}</td><td class="nombre">{l.nouveau === null ? "Non repris" : montant(l.nouveau)}</td></tr>
          {/each}
        </tbody>
        <tfoot><tr><th scope="row">Total</th><td class="nombre">{montant(a.ancien)}</td><td class="nombre">{montant(a.nouveau)}</td></tr></tfoot>
      </table>
    </Repliable>
  {/each}
{/if}
{#if avertissements.length}
  <Repliable titre="À vérifier après la reprise" resume={pluriel(avertissements.length, "remarque")} ouvert={avertissements.length <= 5}>
    <ul>{#each avertissements as a, i (i)}<li><b>{a.ou}</b> : {a.message}</li>{/each}</ul>
  </Repliable>
{/if}

<style>
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: .35rem .3rem; border-bottom: 1px solid var(--trait); text-align: right; overflow-wrap: anywhere; }
  th:first-child { text-align: left; }
  tbody th { font-weight: 400; }
  .change td:last-child, tfoot td, tfoot th { font-weight: 800; }
  ul { margin: 0; padding-left: 1.2rem; display: grid; gap: .35rem; overflow-wrap: anywhere; }
</style>
