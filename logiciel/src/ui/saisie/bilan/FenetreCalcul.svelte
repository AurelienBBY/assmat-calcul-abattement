<script lang="ts">
  /** L'abattement expliqué : le SMIC utilisé, puis une ligne par enfant. */
  import { abattementEnfant, COEFFICIENT, COEFFICIENT_MAJORE, JOURNEE_PLEINE } from "../../../core/abattement.ts";
  import { Fenetre } from "../../composants/index.ts";
  import { dateLongue, duree, moisAnnee, montant, pluriel } from "../../formats.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import { aRevoir, bilanDe, nomDe, periodesSmic } from "./lecture.ts";

  const { ouvert, ouverte, onfermer }: { ouvert: MoisOuvert; ouverte: boolean; onfermer: () => void } = $props();
  const nom = $derived(moisAnnee(ouvert.annee, ouvert.numero));
</script>

<Fenetre {ouverte} large titre={`Abattement, ${nom}`} {onfermer}>
  {const b = $derived(bilanDe(ouvert))} {const periodes = $derived(periodesSmic(ouvert))} {const r = $derived(ouvert.reglages)}
  <p>Pour chaque enfant et chaque jour de {duree(JOURNEE_PLEINE)} ou plus : {COEFFICIENT} fois le SMIC horaire. En dessous, en proportion.</p>
  {#each periodes as p (p.du)}
    <section>
      {#if periodes.length > 1}<h3>Du {dateLongue(p.du)} au {dateLongue(p.au)}</h3>{/if}
      {#if p.smic === null}<p class="alerte">SMIC horaire non connu : l'abattement de ces jours n'est pas calculé.</p>
      {:else}
        <p>SMIC horaire : <b class="nombre">{montant(p.smic)}</b> × {COEFFICIENT} = <b class="nombre">{montant(abattementEnfant(JOURNEE_PLEINE, p.smic))}</b> par jour.
          {#if p.bilan.parEnfant.some((x) => x.majore)}Salaire majoré : × {COEFFICIENT_MAJORE} = <b class="nombre">{montant(abattementEnfant(JOURNEE_PLEINE, p.smic, COEFFICIENT_MAJORE))}</b>.{/if}</p>
        {#if p.bilan.parEnfant.length}
          <!-- svelte-ignore a11y_no_noninteractive_tabindex (peut défiler sur le côté en très grand texte) -->
          <div class="defile" tabindex="0" role="region" aria-label={`Détail par enfant${periodes.length > 1 ? `, à partir du ${dateLongue(p.du)}` : ""}`}>
            <table class="nombre">
              <thead><tr><th scope="col">Enfant</th><th scope="col">Jours de 8 h ou plus</th><th scope="col">Jours de moins de 8 h</th><th scope="col">Abattement</th></tr></thead>
              <tbody>
                {#each p.bilan.parEnfant as d, k (k)}
                  <tr><th scope="row">{nomDe(ouvert, d.qui)}{#if d.majore}{" "}<span class="petit doux">(salaire majoré)</span>{/if}</th><td>{d.joursPleins}</td><td>{d.joursPartiels}{#if d.joursPartiels}{" "}<span class="petit doux">({duree(d.minutesPartielles)})</span>{/if}</td><td>{montant(d.montant)}</td></tr>
                {/each}
              </tbody>
              {#if p.bilan.parEnfant.length > 1}<tfoot><tr><th scope="row" colspan="3">Total</th><td>{montant(p.bilan.abattement)}</td></tr></tfoot>{/if}
            </table>
          </div>
        {:else}<p class="doux">Aucune présence complète sur ces jours.</p>{/if}
      {/if}
    </section>
  {/each}
  {#if !b.smicManquant && periodes.length > 1}<p class="total">Abattement du mois : <b class="nombre">{montant(b.abattement)}</b></p>{/if}
  {#if b.horairesIncomplets}<p class="alerte">Provisoire : {pluriel(b.horairesIncomplets, "horaire")} à revoir.</p>{:else if aRevoir(ouvert)}<p class="alerte">Provisoire : ce montant peut encore changer.</p>{/if}
  <p class="petit doux">
    {#if r.smicImpose !== null}Le SMIC a été saisi à la main pour toute l'année.{:else if r.regleSmic === "janvier"}Le SMIC du 1er janvier {ouvert.annee} sert pour toute l'année.{:else}Le SMIC est celui du jour de l'accueil.{/if}
    Chaque journée est arrondie au centime.
  </p>
</Fenetre>

<style>
  section { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-2); }
  .defile { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: .55rem .5rem; border-bottom: 1px solid var(--trait); text-align: right; vertical-align: top; }
  th:first-child { text-align: left; }
  thead th { color: var(--doux); font-size: var(--t-petit); font-weight: 650; vertical-align: bottom; }
  td:last-child { white-space: nowrap; font-weight: 700; }
  tfoot :is(th, td) { border: 0; font-weight: 800; }
  .alerte { color: var(--alerte); font-weight: 700; }
  .total { font-size: var(--t-moyen); }
</style>
