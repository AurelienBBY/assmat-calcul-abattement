<script lang="ts">
  /** Repas fournis par les parents, ou salaire majoré : périodes d'un enfant, sur un brouillon. */
  import { tick, untrack } from "svelte";
  import type { Dossier, Enfant } from "../../core/modele.ts";
  import { tarifRepas } from "../../core/repas.ts";
  import { identique, reglagesAnnee } from "../../core/contexte.ts";
  import { Bouton, Fenetre } from "../composants/index.ts";
  import { de, montant } from "../formats.ts";
  import ChampDate from "../saisie/absences/ChampDate.svelte";
  import { secondClic } from "../saisie/tableau/clic.ts";
  import type { Etat } from "../etat.svelte.ts";
  import type { Demande } from "./demande.svelte.ts";
  import { lirePeriodes, type Faute, type SaisiePeriode } from "./enfant.ts";
  import { retirerAnnulation } from "./regler.ts";
  import { viser } from "./viser.ts";

  export type Genre = "repasFournis" | "salaireMajore";
  const { etat, demande, enfant, genre, onfermer }: { etat: Etat; demande: Demande; enfant: Enfant | null; genre: Genre; onfermer: () => void } = $props();
  const repas = $derived(genre === "repasFournis"), tarif = $derived(tarifRepas(reglagesAnnee(etat.dossier.annees, Number(etat.contexte.aujourdhui.slice(0, 4)), "")));
  let lignes = $state.raw<readonly (SaisiePeriode & { readonly cle: number })[]>([]), faute = $state.raw<Faute | null>(null), zone: HTMLElement | undefined = $state(), suite = 0;
  $effect.pre(() => { const e = enfant, g = genre; if (e) untrack(() => { retirerAnnulation(etat); const l = e[g].map((p) => ({ ...p, cle: suite++ })); lignes = l.length ? l : [{ du: null, au: null, cle: suite++ }]; faute = null; }); });
  const poser = (i: number, x: Partial<SaisiePeriode>): void => { lignes = lignes.map((l, k) => (k === i ? { ...l, ...x } : l)); faute = null; };
  const erreur = (champ: string): string | undefined => (faute?.champ === champ ? faute.texte : undefined);
  async function ajouter(): Promise<void> { lignes = [...lignes, { du: null, au: null, cle: suite++ }]; faute = null; await viser(zone, `du-${lignes.length - 1}`); }
  async function retirer(i: number): Promise<void> { lignes = lignes.filter((_, k) => k !== i); faute = null; await tick(); zone?.querySelector<HTMLElement>("[data-ajouter] button")?.focus(); }

  function enregistrer(): void {
    if (!enfant) return;
    const r = lirePeriodes(lignes); if (r.etat === "faute") { faute = r.faute; void viser(zone, r.faute.champ); return; }
    if (identique(r.periodes, enfant[genre])) { onfermer(); return; }
    const neuf: Enfant = { ...enfant, [genre]: r.periodes, modifieLe: etat.contexte.maintenant }, apres: Dossier = { ...etat.dossier, enfants: etat.dossier.enfants.map((e) => (e.id === neuf.id ? neuf : e)) };
    const phrase = `${neuf.prenom} : ${repas ? "repas fournis par les parents" : "salaire majoré"}, ${r.periodes.length ? "périodes enregistrées" : "aucune période"}.`;
    demande.essayer(apres, () => { onfermer(); etat.saisie.changerEnsemble({ enfants: [neuf] }, phrase); });
  }
</script>

{#snippet boutons()}
  <Bouton onclick={onfermer}>Annuler</Bouton>
  <Bouton genre="principal" onclick={enregistrer}>Enregistrer</Bouton>
{/snippet}

<Fenetre ouverte={enfant !== null} titre={repas ? `Repas ${de(enfant?.prenom ?? "")}` : `Salaire majoré pour ${enfant?.prenom ?? ""}`} {onfermer} pied={boutons}>
  {#if repas}
    <p>À remplir seulement si <b>les parents fournissent les repas</b>. Leur valeur s'ajoute alors au revenu à déclarer : {montant(tarif.montant)} par jour de présence.</p>
    <p class="petit doux">Dans le cas courant, l'assistante maternelle fournit les repas : ne rien indiquer.</p>
  {:else}
    <p>À remplir seulement si l'enfant est <b>malade, handicapé ou inadapté</b> et que le salaire est majoré pour cette raison.</p>
    <p class="petit doux">L'abattement est alors de 4 fois le SMIC horaire pour une journée de 8 h ou plus, au lieu de 3 fois.</p>
  {/if}
  <div class="zone" bind:this={zone} oninput={() => { faute = null; }}>
    {#each lignes as l, i (l.cle)}
      <div class="periode" role="group" aria-label={`Période ${i + 1}`}>
        <div data-champ={`du-${i}`}><ChampDate etiquette="Du" valeur={l.du} onchange={(d) => poser(i, { du: d })} repere={etat.contexte.aujourdhui} erreur={erreur(`du-${i}`)} /></div>
        <div data-champ={`au-${i}`}><ChampDate etiquette="Au (vide : sans fin)" valeur={l.au} onchange={(d) => poser(i, { au: d })} repere={l.du ?? etat.contexte.aujourdhui} erreur={erreur(`au-${i}`)} /></div>
        <Bouton aria-label={`Retirer la période ${i + 1}`} onclick={(e) => { if (!secondClic(e)) void retirer(i); }}>Retirer</Bouton>
      </div>
    {:else}<p>Aucune période : {repas ? "les repas sont fournis par l'assistante maternelle" : "abattement normal, 3 fois le SMIC"}.</p>{/each}
    <div data-ajouter><Bouton icone="plus" onclick={(e) => { if (!secondClic(e)) void ajouter(); }}>Ajouter une période</Bouton></div>
  </div>
</Fenetre>

<style>
  .zone{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .9rem; }
  .periode{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(11rem, 100%), 1fr)); gap: .4rem .9rem; align-items: start; padding-bottom: .9rem; border-bottom: 1px solid var(--trait); }
  .periode > :global(.bouton){ justify-self: start; grid-column: 1 / -1; }
</style>
