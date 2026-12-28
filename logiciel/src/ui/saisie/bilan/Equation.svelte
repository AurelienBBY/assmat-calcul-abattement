<script lang="ts">
  /** Reçu − Abattement = Reste imposable. */
  import { Bouton, Carte } from "../../composants/index.ts";
  import { de, duree, montant, nomMois, pluriel } from "../../formats.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import FenetreCalcul from "./FenetreCalcul.svelte";
  import FenetreHeures from "./FenetreHeures.svelte";
  import { bilanDe, heuresDe, periodesSmic, smicDouteux, titreAbattement, titreReste } from "./lecture.ts";

  const { ouvert }: { ouvert: MoisOuvert } = $props();
  const b = $derived(bilanDe(ouvert)), heures = $derived(heuresDe(ouvert)), negatif = $derived(b.resteImposable < 0), connu = $derived(b.salaireSaisi && !b.smicManquant);
  const dernierSmic = $derived(periodesSmic(ouvert).at(-1)?.smic ?? null);
  let calcul = $state(false), detail = $state(false);
</script>

<Carte titre={`Le bilan ${de(nomMois(ouvert.numero))}`}>
  <div class="equation" role="group" aria-label="Le calcul du mois">
    <div class="part"><small>Étape 2, la fiche de paie</small><span>Reçu</span><b class="nombre">{b.salaireSaisi ? montant(b.recu) : "à saisir"}</b><small>{ouvert.mois.indemnites === null && b.salaireSaisi ? "Net imposable, indemnités comprises" : "Net imposable et indemnités"}{b.repas.nombre ? ", repas des parents compris" : ""}</small></div>
    <i role="img" aria-label="moins">−</i>
    <div class="part abattement"><small>Étape 1, les présences</small><span>{titreAbattement(ouvert)}</span><b class="nombre">{b.smicManquant ? "non calculé" : montant(b.abattement)}</b><button type="button" aria-haspopup="dialog" onclick={() => { calcul = true; }}>Voir le calcul</button></div>
    <i role="img" aria-label="égale">=</i>
    <div class="part reste"><small>Pour la déclaration</small><span>{titreReste(ouvert)}</span><b class="nombre">{#if connu}{montant(b.resteImposable)}{:else}<span aria-hidden="true">–</span><span class="lecteur">pas encore connu</span>{/if}</b>
      <small>{connu ? (negatif ? "Négatif : se déduit des autres mois" : "S'ajoute aux autres mois") : b.smicManquant ? "Quand le SMIC sera connu" : "Quand le salaire sera saisi"}</small></div>
  </div>
  {#if connu && negatif}<p>L'abattement dépasse ce qui a été reçu ce mois-ci. C'est normal : la différence se retire des autres mois de l'année.</p>{/if}
  {#if b.smicManquant}
    <div class="avis"><p><b>SMIC non connu.</b> Il manque pour des jours de ce mois : l'abattement ne peut pas être calculé. Il s'ajoute dans les Paramètres.</p><Bouton onclick={() => ouvert.etat.versParametres("smic")}>Ouvrir les Paramètres</Bouton></div>
  {:else if smicDouteux(ouvert) && dernierSmic !== null}
    <div class="avis"><p><b>SMIC {ouvert.annee} à vérifier.</b> Il n'est pas encore dans le logiciel : le calcul utilise le dernier montant connu, <span class="nombre">{montant(dernierSmic)}</span>.</p><Bouton onclick={() => ouvert.etat.versParametres("smic")}>Ouvrir les Paramètres</Bouton></div>
  {/if}
  <p class="doux ligne">Heures supplémentaires, pour information : <b class="nombre">{heures.duesMinutes ? duree(heures.duesMinutes) : "0 h"}</b>
    {#if heures.duesMinutes || heures.incomplets.length}<Bouton genre="discret" aria-haspopup="dialog" aria-label="Détail des heures supplémentaires" onclick={() => { detail = true; }}>Détail</Bouton>{/if}</p>
  {#if b.repas.nombre}
    <p class="doux">Repas fournis par les parents : <b class="nombre">{pluriel(b.repas.nombre, "jour")}</b>, soit <b class="nombre">{montant(b.repas.montant)}</b> ajoutés au reçu. C'est un avantage en nature, compté au forfait{b.repas.aVerifier ? ` ; le forfait ${ouvert.annee} est à vérifier` : ""}.</p>
    {#if b.repas.aVerifier && ouvert.verrou !== "annee-declaree"}<div><Bouton onclick={() => ouvert.etat.versParametres("repas")}>Vérifier le forfait repas</Bouton></div>{/if}
  {/if}
</Carte>
<FenetreCalcul {ouvert} ouverte={calcul} onfermer={() => { calcul = false; }} />
<FenetreHeures {ouvert} ouverte={detail} onfermer={() => { detail = false; }} />

<style>
  .equation { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr); gap: var(--e-3); align-items: center; }
  .part { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: .15rem; height: 100%; padding: .95rem 1.05rem; border: 0 solid; border-radius: var(--r-moyen); background: var(--surface-2); }
  .part > span { font-weight: 700; }
  .part > b { font-size: 1.7rem; line-height: 1.2; }
  .abattement { background: var(--encre); color: var(--sur-encre); }
  .reste { background: var(--ok-fond); }
  small { font-size: var(--t-petit); }
  i { font-style: normal; font-size: 2rem; font-weight: 700; line-height: 1; text-align: center; }
  .part button { justify-self: start; min-height: 44px; margin: -.3rem 0 -.6rem -.5rem; padding: 0 .5rem; border: 0; border-radius: var(--r-petit); background: transparent; color: inherit; font-size: var(--t-petit); font-weight: 700; text-decoration: underline; text-underline-offset: .2em; }
  .part button:hover { text-decoration-thickness: .15em; }
  .ligne { display: flex; flex-wrap: wrap; align-items: center; column-gap: .35rem; }
  .avis { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--e-3); padding: .8rem 1rem; border: 2px solid var(--alerte); border-radius: var(--r-moyen); }
  .avis p { flex: 1 1 20rem; min-width: 0; }
  @media (max-width: 58rem) { .equation { grid-template-columns: minmax(0, 1fr); } i { line-height: .7; } }
  @media (forced-colors: active) { .part { border-width: 1px; } }
</style>
