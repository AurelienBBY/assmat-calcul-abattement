<script lang="ts">
  /** Ce qu'il faut garder, les photos des fiches de présence, et le détail du calcul de l'année. */
  import { abattementEnfant, COEFFICIENT, COEFFICIENT_MAJORE, JOURNEE_PLEINE } from "../../core/abattement.ts";
  import { facesManquantes } from "../../core/accueil.ts";
  import { estProvisoire, smicsDeLAnnee } from "../../core/bilan.ts";
  import { Bouton, Carte, Icone, Repliable } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { dateComplete, duree, majuscule, montant, nomMois, pluriel } from "../formats.ts";
  import FenetreFiche from "../saisie/fiche/FenetreFiche.svelte";
  import { MoisOuvert } from "../saisie/ouvert.svelte.ts";
  import { bareme, bilanDe, lignes, nomDe, reglages } from "./lecture.ts";

  const { etat, annee }: { etat: Etat; annee: number } = $props();
  const l = $derived(lignes(etat, annee)), b = $derived(bilanDe(etat, annee, false)), r = $derived(reglages(etat, annee));
  const smics = $derived(smicsDeLAnnee(r, bareme(etat))), majore = $derived(b.parEnfant.some((x) => x.majore));
  const fiches = $derived(l.map((x) => ({ ...x, manquent: facesManquantes(etat.photos, annee, x.n) })).filter((x) => !x.vide || x.manquent.length < 2));
  const incompletes = $derived(fiches.filter((x) => x.temps === "passe" && x.manquent.length).length);

  // Un mois à part, pour ne pas changer celui qui est ouvert dans la page Saisie ; ses champs suffisent, sans préremplissage.
  // svelte-ignore state_referenced_locally (l'état partagé ne change jamais d'objet)
  const ouvert = new MoisOuvert(etat);
  let fiche = $state(false);
  function voir(n: number): void { ouvert.annee = annee; ouvert.numero = n; fiche = true; }
</script>

<!-- Lot 10 : la carte « En cas de contrôle » et le bouton du dossier justificatif viennent ici. -->
<Carte titre="À garder">
  <ul class="garder">
    <li>les fiches de présence sur papier, signées : la photo ne remplace pas l'original ;</li>
    <li>les fiches de paie de l'année ;</li>
    {#if majore}<li>le justificatif du salaire majoré ;</li>{/if}
    <li>une copie de la déclaration et l'avis d'impôt.</li>
  </ul>
  <p>Pour les revenus de {annee} : au moins jusqu'au <b>31 décembre {annee + 3}</b>, fin de la troisième année qui suit. Les fiches de paie se gardent jusqu'à la retraite.</p>
</Carte>

<Carte titre="Photos des fiches de présence">
  {#if !fiches.length}<p class="doux">Aucune saisie en {annee}.</p>
  {:else}
    <p class="doux">{incompletes ? `Photos à compléter pour ${pluriel(incompletes, "mois", "mois")}. C'est facultatif.` : "Rien à ajouter pour l'instant."}</p>
    <ul class="fiches">
      {#each fiches as x (x.n)}
        <li>
          <b>{majuscule(nomMois(x.n))}</b>
          {#each ["recto", "verso"] as const as f (f)}
            {const la = $derived(!x.manquent.includes(f))}
            <span class={["face", { la }]}>{#if la}<Icone nom="valide" />{/if}{majuscule(f)}{la ? "" : r.declaree || x.temps === "passe" ? " : pas de photo" : " : à venir"}</span>
          {/each}
          <Bouton aria-haspopup="dialog" aria-label={`${!r.declaree && x.manquent.length ? "Ajouter" : "Voir"} : fiche de présence, ${nomMois(x.n)} ${annee}`} onclick={() => voir(x.n)}>{!r.declaree && x.manquent.length ? "Ajouter" : "Voir"}</Bouton>
        </li>
      {/each}
    </ul>
  {/if}
</Carte>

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
<FenetreFiche {ouvert} ouverte={fiche} onfermer={() => { fiche = false; }} />

<style>
  .garder { margin: 0; padding-left: 1.2rem; }
  .fiches { list-style: none; margin: 0; padding: 0; }
  .fiches li { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1.4fr) minmax(0, 1.4fr) auto; align-items: center; gap: var(--e-1) var(--e-3); padding: .4rem 0; border-top: 1px solid var(--trait); }
  .fiches li > :global(.bouton) { min-width: 6rem; }
  .face { display: inline-flex; align-items: center; gap: .3rem; color: var(--doux); }
  .la { color: var(--ok); font-weight: 700; }
  .alerte { color: var(--alerte); font-weight: 700; }
  table { width: 100%; border-collapse: collapse; }
  caption { text-align: left; font-family: var(--police-titre); font-weight: 800; font-size: var(--t-moyen); padding-bottom: .2rem; }
  th, td { padding: .5rem .4rem; border-bottom: 1px solid var(--trait); text-align: right; vertical-align: top; }
  th:first-child { text-align: left; }
  thead th { color: var(--doux); font-size: var(--t-petit); font-weight: 650; vertical-align: bottom; }
  tfoot :is(th, td) { border: 0; font-weight: 800; }
  @media (max-width: 58rem) { .fiches li { grid-template-columns: repeat(2, minmax(0, 1fr)); } .fiches li > :global(.bouton) { grid-area: 1 / 2; justify-self: end; } }
</style>
