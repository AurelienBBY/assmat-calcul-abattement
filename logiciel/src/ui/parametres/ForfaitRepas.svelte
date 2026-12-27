<script lang="ts">
  /** Forfait des repas fournis par les parents, une ligne par année concernée. Rien n'est affiché pour les autres personnes. */
  import { untrack } from "svelte";
  import { reglerAnnee } from "../../core/annee.ts";
  import { reglagesAnnee, vivants } from "../../core/contexte.ts";
  import type { Annee } from "../../core/modele.ts";
  import { repasDuMois, tarifRepas } from "../../core/repas.ts";
  import type { Centimes } from "../../core/types.ts";
  import { Bouton, ChampMontant, Fenetre } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { montant as euros } from "../formats.ts";
  import type { Demande } from "./demande.svelte.ts";
  import type { Faute } from "./enfant.ts";
  import { retirerAnnulation } from "./regler.ts";
  import { viser } from "./viser.ts";
  const { etat, demande }: { etat: Etat; demande: Demande } = $props();
  /** Hors de ces bornes, c'est une faute de frappe. */
  const MIN = 100, MAX = 3000;
  const d = $derived(etat.dossier), cetteAnnee = $derived(Number(etat.contexte.aujourdhui.slice(0, 4)));
  /** Années où des repas sont comptés ou prévus, et celles dont le forfait a été saisi. */
  const annees = $derived.by((): Annee[] => {
    const l = new Set<number>(vivants(d.annees).filter((a) => a.forfaitRepas !== null).map((a) => a.annee)), mois = vivants(d.mois), premiere = Math.min(cetteAnnee, ...mois.map((m) => m.annee));
    for (const e of vivants(d.enfants)) for (const p of e.repasFournis) {
      const du = Number(p.du.slice(0, 4)), au = Math.min(cetteAnnee, p.au ? Number(p.au.slice(0, 4)) : cetteAnnee);
      if (du > cetteAnnee) l.add(du);
      for (let a = Math.max(du, premiere); a <= au; a++) l.add(a);
    }
    // Un enfant retiré de la liste, dont les repas comptent encore.
    for (const m of mois) if (!l.has(m.annee) && repasDuMois(m, reglagesAnnee(d.annees, m.annee, ""), d.enfants).nombre) l.add(m.annee);
    return [...l].sort((a, b) => b - a).map((a) => reglagesAnnee(d.annees, a, ""));
  });

  let choisie = $state<number | null>(null), saisi = $state.raw<Centimes | null>(null), faute = $state.raw<Faute | null>(null), zone: HTMLElement | undefined = $state();
  $effect.pre(() => { const a = choisie; if (a !== null) untrack(() => { retirerAnnulation(etat); faute = null; const r = reglagesAnnee(d.annees, a, ""); saisi = tarifRepas(r).aVerifier ? null : tarifRepas(r).montant; }); });
  const reference = $derived(choisie === null ? null : tarifRepas({ annee: choisie, forfaitRepas: null }));

  function regler(annee: number, forfaitRepas: Centimes | null, phrase: string): void {
    const maintenant = etat.contexte.maintenant, neuve = reglerAnnee(reglagesAnnee(d.annees, annee, maintenant), { forfaitRepas }, maintenant);
    demande.essayer({ ...d, annees: d.annees.some((a) => a.annee === annee) ? d.annees.map((a) => (a.annee === annee ? neuve : a)) : [...d.annees, neuve] }, () => { choisie = null; etat.saisie.changerEnsemble({ annees: [neuve] }, phrase); });
  }
  function enregistrer(): void {
    if (choisie === null) return;
    if (saisi === null || saisi < MIN || saisi > MAX) { faute = { champ: "forfait", texte: "Indiquer le forfait pour un repas, par exemple 5,50." }; void viser(zone, "forfait"); return; }
    regler(choisie, saisi, `Forfait repas ${choisie} : ${euros(saisi)} par jour.`);
  }
</script>

{#snippet boutons()}
  <Bouton onclick={() => { choisie = null; }}>Annuler</Bouton>
  <Bouton genre="principal" onclick={enregistrer}>Enregistrer</Bouton>
{/snippet}

{#if annees.length}
  <section aria-labelledby="titre-forfait" data-partie="repas">
    <h3 id="titre-forfait" tabindex="-1">Forfait des repas</h3>
    <p>Quand les parents fournissent les repas, un forfait par enfant et par jour de présence s'ajoute au revenu à déclarer. Il change chaque année.</p>
    <ul>
      {#each annees as r (r.annee)}
        {const t = $derived(tarifRepas(r))}
        <li>
          <b class="nombre">{r.annee}</b>
          <span class="combien"><b class="nombre">{euros(t.montant)} par jour</b>
            {#if r.forfaitRepas !== null}<span class="petit doux">Saisi à la main</span>
            {:else if !t.aVerifier}<span class="petit doux">Fourni par le logiciel</span>
            {:else if !r.declaree}<span class="petit alerte">À vérifier : dernier forfait connu, en attendant celui de {r.annee}</span>{/if}</span>
          <span class="gestes">
            {#if r.declaree}<span class="petit doux">Année déclarée</span>{:else}
              {#if r.forfaitRepas !== null}<Bouton genre="discret" aria-label={`Revenir au forfait du logiciel pour ${r.annee}`} onclick={() => regler(r.annee, null, `Forfait repas ${r.annee} : celui du logiciel.`)}>Revenir au forfait du logiciel</Bouton>{/if}
              <Bouton aria-label={`${t.aVerifier ? "Indiquer" : "Corriger"} le forfait repas ${r.annee}`} onclick={() => { choisie = r.annee; }}>{t.aVerifier ? "Indiquer" : "Corriger"}</Bouton>
            {/if}
          </span>
        </li>
      {/each}
    </ul>
  </section>
{/if}
<Fenetre ouverte={choisie !== null} titre={`Forfait repas ${choisie ?? ""}`} onfermer={() => { choisie = null; }} pied={boutons}>
  <div class="zone" bind:this={zone} oninput={() => { faute = null; }}>
    <p>Le forfait de l'année est publié sur impots.gouv.fr, à la page « Je suis assistante maternelle », et sur urssaf.fr : avantage en nature nourriture, pour un repas.</p>
    {#if reference?.aVerifier}<p>Le dernier connu, <b class="nombre">{euros(reference.montant)}</b>, sert en attendant. S'il n'a pas changé, l'indiquer aussi.</p>{/if}
    <div data-champ="forfait"><ChampMontant etiquette="Forfait pour un repas" valeur={saisi} onchange={(m) => { saisi = m; faute = null; }} erreur={faute?.texte} /></div>
  </div>
</Fenetre>

<style>
  section, .zone{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .7rem; }
  section{ padding-top: 1rem; border-top: 1px solid var(--trait); }
  h3:focus:not(:focus-visible){ outline: none; }
  ul{ list-style: none; margin: 0; padding: 0; }
  li{ display: flex; flex-wrap: wrap; align-items: center; gap: .3rem 1.2rem; padding: .5rem 0; border-top: 1px solid var(--trait); }
  .combien{ display: grid; flex: 1 1 14rem; min-width: 0; }
  .gestes{ display: flex; flex-wrap: wrap; align-items: center; gap: .3rem; }
  .alerte{ color: var(--alerte); font-weight: 700; }
</style>
