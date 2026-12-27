<script lang="ts">
  import { reglerAnnee } from "../../core/annee.ts";
  import { dateDe } from "../../core/calendrier.ts";
  import { reglagesAnnee, vivants } from "../../core/contexte.ts";
  import type { Annee } from "../../core/modele.ts";
  import { bareme, smicAVerifier } from "../../core/smic.ts";
  import { Bouton, Segment } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { dateComplete, montant } from "../formats.ts";
  import type { Demande } from "./demande.svelte.ts";
  import FenetreSmic, { type Ouverture } from "./FenetreSmic.svelte";
  import { changerSmic } from "./regler.ts";
  import { lignesSmic, sansSmic, type LigneSmic } from "./smic.ts";
  const { etat, demande }: { etat: Etat; demande: Demande } = $props();
  const d = $derived(etat.dossier), cetteAnnee = $derived(Number(etat.contexte.aujourdhui.slice(0, 4)));
  const annees = $derived([...new Set([cetteAnnee, ...vivants(d.mois).map((m) => m.annee), ...vivants(d.annees).map((a) => a.annee)])].sort((a, b) => b - a));
  const toutes = $derived(lignesSmic(d, etat.contexte.aujourdhui)), premiere = $derived(dateDe(Math.min(...annees), 1, 1));
  /** Un montant plus ancien que la première année suivie ne sert à rien ici, sauf le dernier avant elle. */
  const utiles = $derived(toutes.filter((_, i) => { const s = toutes[i + 1]; return !s || s.du > premiere; })), anciennes = $derived(toutes.filter((x) => !utiles.includes(x)));
  const aVerifier = $derived(smicAVerifier(reglagesAnnee(d.annees, cetteAnnee, ""), bareme(d.smicAjoutes)));
  let ouverture = $state.raw<Ouverture | null>(null);

  function retirer(x: LigneSmic): void {
    const liste = sansSmic(d.smicAjoutes, x.du);
    demande.essayer({ ...d, smicAjoutes: liste }, () => changerSmic(etat, liste, x.fourni === null ? "Montant supprimé." : `Montant du logiciel rétabli : ${montant(x.fourni)}.`));
  }
  function regler(annee: number, r: Partial<Pick<Annee, "regleSmic" | "smicImpose">>): void {
    const maintenant = etat.contexte.maintenant, neuve = reglerAnnee(reglagesAnnee(d.annees, annee, maintenant), r, maintenant);
    const apres = { ...d, annees: d.annees.some((a) => a.annee === annee) ? d.annees.map((a) => (a.annee === annee ? neuve : a)) : [...d.annees, neuve] };
    demande.essayer(apres, () => etat.saisie.changerEnsemble({ annees: [neuve] }, `Règle du SMIC ${annee} : changement enregistré.`));
  }
  const ORIGINES = { fourni: "Fourni avec le logiciel", corrige: "Corrigé à la main", ajoute: "Ajouté à la main" } as const;
</script>

{#snippet tableau(l: readonly LigneSmic[], titre: string)}
  <ul aria-label={titre}>
    {#each l as x (x.du)}
      <li>
        <span class="quand"><b>{dateComplete(x.du)}</b><span class="petit doux">{ORIGINES[x.origine]}{x.etat === "en-vigueur" ? ", en vigueur" : x.etat === "a-venir" ? ", à venir" : ""}</span></span>
        <span class="combien nombre"><b>{montant(x.montant)}</b><span class="petit doux">abattement 8 h : {montant(x.parJour)}</span></span>
        <span class="gestes">
          {#if x.fige}<span class="petit doux">Année déclarée</span>{:else}
            {#if x.origine !== "fourni"}<Bouton genre="discret" aria-label={x.fourni === null ? `Supprimer le montant du ${dateComplete(x.du)}` : `Rétablir le montant du logiciel au ${dateComplete(x.du)}`} onclick={() => retirer(x)}>{x.fourni === null ? "Supprimer" : "Rétablir"}</Bouton>{/if}
            <Bouton aria-label={`Corriger le montant du ${dateComplete(x.du)}`} onclick={() => { ouverture = { ligne: x }; }}>Corriger</Bouton>
          {/if}
        </span>
      </li>
    {/each}
  </ul>
{/snippet}

<p>Le SMIC horaire brut sert à calculer l'abattement. Le logiciel connaît les montants ci-dessous.</p>
{#if aVerifier}
  <div class="note">
    <p><b>Le SMIC du 1er janvier {cetteAnnee} n'est pas encore indiqué.</b> Le dernier montant connu sert en attendant.</p>
    <Bouton onclick={() => { ouverture = { propose: dateDe(cetteAnnee, 1, 1) }; }}>Indiquer le SMIC de janvier {cetteAnnee}</Bouton>
  </div>
{/if}
{@render tableau([...utiles].reverse(), "Montants du SMIC")}
{#if anciennes.length}<details><summary>Montants plus anciens</summary>{@render tableau([...anciennes].reverse(), "Montants plus anciens")}</details>{/if}
<div><Bouton icone="plus" onclick={() => { ouverture = { propose: null }; }}>Ajouter un montant</Bouton></div>

<section class="bloc" aria-labelledby="titre-regle">
  <h3 id="titre-regle">Quel SMIC pour chaque année ?</h3>
  <p><b>SMIC du jour :</b> chaque journée est calculée avec le SMIC en vigueur ce jour-là. C'est la règle des impôts, à garder dans le doute.</p>
  <p><b>SMIC de janvier :</b> un seul montant pour toute l'année, comme dans l'ancien outil. L'abattement est plus bas si le SMIC augmente en cours d'année.</p>
  {#each annees as a (a)}
    {const r = $derived(reglagesAnnee(d.annees, a, ""))}
    <div class="regle">
      <b class="nombre">{a}</b>
      {#if r.declaree}<span>{r.smicImpose !== null ? `Un seul montant, ${montant(r.smicImpose)}` : r.regleSmic === "jour" ? "SMIC du jour" : "SMIC de janvier"}. <span class="petit doux">Année déclarée : ne change plus.</span></span>
      {:else if r.smicImpose !== null}<span>Un seul montant, repris de l'ancien outil : {montant(r.smicImpose)}. Les montants ci-dessus ne servent pas pour cette année.</span><Bouton onclick={() => regler(a, { smicImpose: null, regleSmic: "jour" })}>Utiliser le SMIC du jour</Bouton>
      {:else}<Segment legende={`Règle du SMIC pour ${a}`} valeur={r.regleSmic} options={[{ valeur: "jour", texte: "SMIC du jour" }, { valeur: "janvier", texte: "SMIC de janvier" }]} onchange={(v) => regler(a, { regleSmic: v })} />{/if}
    </div>
  {/each}
</section>
<FenetreSmic {etat} {demande} {ouverture} onfermer={() => { ouverture = null; }} />

<style>
  ul{ list-style: none; margin: 0; padding: 0; }
  li{ display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr); align-items: center; gap: .3rem 1rem; padding: .5rem 0; border-top: 1px solid var(--trait); }
  .quand, .combien{ display: grid; min-width: 0; }
  .gestes{ display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: .3rem; }
  .note{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .6rem 1rem; padding: .8rem 1rem; border: 1px solid var(--trait-champ); border-radius: var(--r-moyen); background: var(--surface-2); }
  .note p{ flex: 1 1 18rem; min-width: 0; }
  .bloc{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .7rem; padding-top: 1rem; border-top: 1px solid var(--trait); }
  .regle{ display: flex; flex-wrap: wrap; align-items: center; gap: .4rem 1.2rem; }
  summary{ min-height: 44px; padding-block: .55rem; font-weight: 650; cursor: pointer; }
</style>
