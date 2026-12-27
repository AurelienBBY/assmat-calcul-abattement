<script lang="ts">
  /** Les douze mois : où en est chacun, ce qui a été reçu, l'abattement et ce qui reste. Puis les absences et les RTT. */
  import { bilanRtt, totauxAbsences, type TotauxAbsences } from "../../core/absences.ts";
  import { estProvisoire } from "../../core/bilan.ts";
  import { tarifRepas } from "../../core/repas.ts";
  import { Bouton, Carte, Etiquette } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { duree, majuscule, montant, nomMois, pluriel } from "../formats.ts";
  import { bilanDe, etapeUtile, etiquette, lignes, reglages, type LigneMois } from "./lecture.ts";

  const { etat, annee }: { etat: Etat; annee: number } = $props();
  const l = $derived(lignes(etat, annee)), clos = $derived(bilanDe(etat, annee, true)), n = $derived(clos.clotures.length);
  const absences = $derived(totauxAbsences(etat.dossier.mois, etat.contexte, annee)), rtt = $derived(bilanRtt(etat.dossier.mois, etat.contexte, annee));
  const MOTIFS: readonly (readonly [keyof TotauxAbsences, string])[] = [["conges", "Congés"], ["arret", "Arrêt maladie"], ["formation", "Formation"], ["autre", "Autre absence"], ["inconnu", "Sans motif noté"]];
  const posees = $derived(MOTIFS.filter(([m]) => absences[m] > 0));

  // Ce qui rend une colonne entière provisoire, même pour les mois clôturés.
  const smic = $derived(!clos.declaree && (clos.smicAVerifier || clos.smicManquant)), repas = $derived(!clos.declaree && clos.repas.aVerifier);
  const col = $derived({ recu: `Reçu${repas ? " provisoire" : ""}`, abattement: `Abattement${smic ? " provisoire" : ""}`, reste: `Reste${smic || repas ? " provisoire" : ""}` });
  const reste = (x: LigneMois): string => (x.bilan.salaireSaisi && !x.bilan.smicManquant ? montant(x.bilan.resteImposable) : "–");
  function ouvrir(x: LigneMois): void { etat.versMois(annee, x.n, clos.declaree ? "bilan" : etapeUtile(x.etape)); }
  const verbe = (x: LigneMois): string => (x.vide ? "Remplir" : clos.declaree || x.etape === "cloture" ? "Voir" : x.temps === "passe" ? "Terminer" : "Ouvrir");
</script>

<!-- Lot 10 : le bouton « PDF de l'année » va dans `actions` de cette carte. -->
<Carte titre={`Les mois de ${annee}`}>
  <table>
    <thead><tr><th scope="col">Mois</th><th scope="col">État</th><th scope="col">{col.recu}</th><th scope="col">{col.abattement}</th><th scope="col">{col.reste}</th><td></td></tr></thead>
    <tbody>
      {#each l as x (x.n)}
        {const e = $derived(etiquette(x))} {const nom = $derived(majuscule(nomMois(x.n)))}
        <tr class={{ vide: x.vide }}>
          <th scope="row">{nom}</th>
          <td class="etat"><Etiquette etat={e.etat} texte={e.texte} /></td>
          {#if x.vide}<td class="rien" colspan="3"></td>
          {:else}
            <td class="nombre" data-nom={col.recu}>{x.bilan.salaireSaisi ? montant(x.bilan.recu) : x.temps === "futur" ? "–" : "à saisir"}</td>
            <td class="nombre" data-nom={col.abattement}>{x.bilan.smicManquant ? "non calculé" : montant(x.bilan.abattement)}{#if x.bilan.horairesIncomplets && !clos.declaree}{" "}<small>provisoire, horaire à compléter</small>{/if}</td>
            <td class="nombre" data-nom={col.reste}>{reste(x)}</td>
          {/if}
          <td class="ouvrir">{#if !x.vide || (x.temps !== "futur" && !clos.declaree)}<Bouton aria-label={`${verbe(x)} : ${nomMois(x.n)} ${annee}`} onclick={() => ouvrir(x)}>{verbe(x)}</Bouton>{/if}</td>
        </tr>
      {/each}
    </tbody>
    {#if n || clos.declaree}
      <tfoot>
        <tr>
          <th scope="row" colspan="2">{clos.declaree ? `Montants déclarés${clos.choix === "sans" ? ", sans abattement" : ""}` : !estProvisoire(clos) ? `Total ${annee}` : `Total provisoire, ${pluriel(n, "mois clôturé", "mois clôturés")}`}</th>
          <td class="nombre" data-nom={col.recu}>{montant(clos.recu)}</td>
          <td class="nombre" data-nom={col.abattement}>{clos.smicManquant && !clos.declaree ? "non calculé" : clos.declaree && clos.choix === "sans" ? "–" : montant(clos.abattement)}</td>
          <td class="nombre" data-nom={col.reste}>{clos.smicManquant && !clos.declaree ? "–" : montant(clos.resteImposable)}</td><td class="ouvrir"></td>
        </tr>
      </tfoot>
    {/if}
  </table>
  <p class="petit doux">Reçu : net imposable et indemnités{clos.repas.nombre ? ", avec la valeur des repas fournis par les parents" : ""}. Reste : ce qui compte pour l'impôt. Un mois négatif se déduit des autres.</p>
  {#if clos.smicAVerifier && smic}<p class="petit">Provisoire : le SMIC {annee} est à vérifier dans les Paramètres.</p>{/if}
  {#if repas}<p class="petit">Provisoire : le forfait repas {annee} n'est pas connu, celui de {montant(tarifRepas(reglages(etat, annee)).montant)} sert en attendant.</p>
    <div><Bouton onclick={() => etat.versParametres("repas")}>Vérifier le forfait repas</Bouton></div>{/if}
  {#if clos.choix === "sans" && n === 12}<p class="petit">{clos.declaree ? "L'année a été déclarée sans abattement : le salaire seul, sans les indemnités. Le détail par mois reste avec l'abattement, pour information." : `Cette année, déclarer sans l'abattement donne un montant imposable plus bas : ${montant(clos.netImposable)}.`}</p>{/if}
  {#if clos.recalcul}<p class="petit">Le détail par mois est recalculé aujourd'hui : il ne tombe pas juste avec les montants déclarés. L'explication est dans la partie Déclaration.</p>{/if}
</Carte>
<Carte titre="Absences et heures supplémentaires">
  <dl>
    {#each posees as [m, nom] (m)}<div><dt>{nom}</dt><dd>{pluriel(absences[m], "jour")}</dd></div>{/each}
    {#if rtt}<div><dt>RTT</dt><dd>{pluriel(rtt.poses, "jour posé", "jours posés")}{#if rtt.restants !== null}{" "}<span class="doux">{rtt.restants < 0 ? `${pluriel(-rtt.restants, "jour")} de trop` : `${pluriel(rtt.restants, "jour restant", "jours restants")}`}</span>{/if}</dd></div>{/if}
    {#if !posees.length}<div><dt>Absences de l'assistante maternelle</dt><dd>aucune</dd></div>{/if}
    <div><dt>Heures supplémentaires, pour information</dt><dd>{duree(clos.heuresSupMinutes)} <span class="doux">dans les mois clôturés</span></dd></div>
  </dl>
</Carte>

<style>
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: .4rem .5rem; border-bottom: 1px solid var(--trait); text-align: right; }
  :is(thead, tbody) th:first-child, tfoot th, .etat, thead th:nth-child(2) { text-align: left; }
  thead :is(th, td) { color: var(--doux); font-size: var(--t-petit); font-weight: 650; }
  tbody th { font-size: var(--t-moyen); }
  td.nombre { white-space: nowrap; }
  small { display: block; color: var(--alerte); font-size: var(--t-note); white-space: normal; }
  .ouvrir { width: 1%; }
  .ouvrir > :global(.bouton) { min-width: 6.4rem; }
  tbody tr:hover { background: var(--surface-2); }
  .vide th { color: var(--doux); }
  tfoot :is(th, td) { border: 0; font-weight: 800; padding-top: .9rem; }
  dl { margin: 0; display: flex; flex-wrap: wrap; gap: var(--e-3) var(--e-6); }
  dl div { display: grid; }
  dt { color: var(--doux); font-size: var(--t-petit); }
  dd { margin: 0; font-weight: 700; }
  dd span { font-weight: 400; }

  /* Étroit ou très grand texte : une fiche par mois, chaque montant porte son nom. */
  @media (max-width: 58rem) {
    table, tbody, tfoot { display: block; }
    thead { display: none; }
    tr { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: center; gap: .3rem var(--e-3); padding: .7rem .2rem; border-bottom: 1px solid var(--trait); }
    th, td { display: block; padding: 0; border: 0; text-align: left; }
    tbody tr:hover { background: transparent; }
    .etat { grid-column: 2; }
    .ouvrir { grid-column: 3; grid-row: 1; width: auto; justify-self: end; }
    .rien { display: none; }
    tfoot tr { border: 0; }
    tfoot th { grid-column: 1 / -1; padding: 0; }
    tfoot .ouvrir { display: none; }
    td.nombre { white-space: normal; }
    td.nombre::before { content: attr(data-nom); display: block; color: var(--doux); font-size: var(--t-petit); font-weight: 400; }
  }
</style>
