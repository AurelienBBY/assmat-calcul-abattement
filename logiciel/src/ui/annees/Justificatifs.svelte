<script lang="ts">
  /** Ce qu'il faut garder, et le détail du calcul de l'année. */
  import { abattementEnfant, COEFFICIENT, COEFFICIENT_MAJORE, JOURNEE_PLEINE } from "../../core/abattement.ts";
  import { estProvisoire, smicsDeLAnnee } from "../../core/bilan.ts";
  import { Carte, Repliable } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { dateComplete, duree, montant, pluriel } from "../formats.ts";
  import Place from "../modules/Place.svelte";
  import { bareme, bilanDe, nomDe, reglages } from "./lecture.ts";

  const { etat, annee }: { etat: Etat; annee: number } = $props();
  const b = $derived(bilanDe(etat, annee, false)), r = $derived(reglages(etat, annee));
  const smics = $derived(smicsDeLAnnee(r, bareme(etat))), majore = $derived(b.parEnfant.some((x) => x.majore));
</script>

<!-- Lot 10 : la carte « En cas de contrôle » et le bouton du dossier justificatif viennent ici. -->
<Carte titre="À garder">
  <ul class="garder">
    <li>les fiches de présence sur papier, signées ;</li>
    <li>les fiches de paie de l'année ;</li>
    {#if majore}<li>le justificatif du salaire majoré ;</li>{/if}
    <li>une copie de la déclaration et l'avis d'impôt.</li>
  </ul>
  <p>Pour les revenus de {annee} : au moins jusqu'au <b>31 décembre {annee + 3}</b>, fin de la troisième année qui suit. Les fiches de paie se gardent jusqu'à la retraite.</p>
</Carte>

<Place {etat} ou="justificatifs" avec={{ etat, annee }} />

<Repliable titre="Détail du calcul de l'année" resume="Jours par enfant et SMIC utilisés">
  {#if b.recalcul}<p class="alerte">Ce détail est recalculé aujourd'hui. {b.choix === "sans" ? "L'année a été déclarée sans abattement." : `L'abattement déclaré est de ${montant(b.abattement)}.`}</p>
  {:else if b.declaree && b.choix === "sans"}<p class="doux">Pour information : l'année a été déclarée sans abattement.</p>
  {:else if estProvisoire(b)}<p class="doux">{b.clotures.length < 12 ? "Provisoire : les mois pas encore clôturés sont compris." : "Provisoire : il reste un point à vérifier avant la déclaration."}</p>{/if}
  {#if b.smicManquant}<p class="alerte">Un SMIC manque : l'abattement de certains jours n'est pas compté.</p>{/if}
  {#if b.parEnfant.length}
    <table class="nombre">
      <caption>Par enfant</caption>
      <thead><tr><th scope="col">Enfant</th><th scope="col">Jours de 8 h ou plus</th><th scope="col">Jours de moins de 8 h</th><th scope="col">Abattement</th></tr></thead>
      <tbody>
        {#each b.parEnfant as d, k (k)}
          <tr><th scope="row">{nomDe(etat, d.qui)}{#if d.majore}{" "}<span class="petit doux">(salaire majoré)</span>{/if}</th><td>{d.joursPleins}</td><td>{d.joursPartiels}{#if d.joursPartiels}{" "}<span class="petit doux">({duree(d.minutesPartielles)})</span>{/if}</td><td>{montant(d.montant)}</td></tr>
        {/each}
      </tbody>
      <tfoot><tr><th scope="row" colspan="3">Total</th><td>{montant(b.calcul.abattement)}</td></tr></tfoot>
    </table>
    <p class="petit doux">{pluriel(b.joursAccueil, "jour d'accueil", "jours d'accueil")} dans l'année. Un enfant absent ne donne pas d'abattement ce jour-là.</p>
  {:else}<p class="doux">Aucune présence complète cette année.</p>{/if}
  <table class="nombre">
    <caption>SMIC horaire brut utilisé</caption>
    <thead><tr><th scope="col">À partir du</th><th scope="col">SMIC horaire</th><th scope="col">Par enfant, 8 h ou plus</th></tr></thead>
    <tbody>
      {#each smics as s (s.du)}
        <tr><th scope="row">{dateComplete(s.du)}</th>
          {#if s.smic === null}<td colspan="2">non connu</td>{:else}<td>{montant(s.smic)}</td><td>{montant(abattementEnfant(JOURNEE_PLEINE, s.smic))}{#if majore}{" "}<span class="petit doux">(majoré : {montant(abattementEnfant(JOURNEE_PLEINE, s.smic, COEFFICIENT_MAJORE))})</span>{/if}</td>{/if}</tr>
      {/each}
    </tbody>
  </table>
  <p class="petit doux">{r.smicImpose !== null ? "Le SMIC a été saisi à la main pour toute l'année." : r.regleSmic === "janvier" ? "Le SMIC du 1er janvier sert pour toute l'année." : "Le SMIC est celui du jour de l'accueil."} Pour {duree(JOURNEE_PLEINE)} ou plus : {COEFFICIENT} fois ce montant par enfant. En dessous, en proportion.{b.smicAVerifier && !b.declaree ? ` Le SMIC ${annee} est à vérifier.` : ""}</p>
</Repliable>

<style>
  .garder { margin: 0; padding-left: 1.2rem; }
  .alerte { color: var(--alerte); font-weight: 700; }
  table { width: 100%; border-collapse: collapse; }
  caption { text-align: left; font-family: var(--police-titre); font-weight: 800; font-size: var(--t-moyen); padding-bottom: .2rem; }
  th, td { padding: .5rem .4rem; border-bottom: 1px solid var(--trait); text-align: right; vertical-align: top; }
  th:first-child { text-align: left; }
  thead th { color: var(--doux); font-size: var(--t-petit); font-weight: 650; vertical-align: bottom; }
  tfoot :is(th, td) { border: 0; font-weight: 800; }
</style>
