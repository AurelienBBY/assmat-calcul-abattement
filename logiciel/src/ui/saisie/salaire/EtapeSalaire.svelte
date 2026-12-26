<script lang="ts">
  import { untrack } from "svelte";
  import { saisirSalaire, salaireSaisi } from "../../../core/mois.ts";
  import type { Centimes } from "../../../core/types.ts";
  import { BORNES } from "../../../stockage/contrat.ts";
  import { Bouton, Carte, ChampMontant, peutQuitter } from "../../composants/index.ts";
  import { duree, montant } from "../../formats.ts";
  import FenetreCalcul from "../bilan/FenetreCalcul.svelte";
  import FenetreHeures from "../bilan/FenetreHeures.svelte";
  import { bilanDe, heuresDe, inhabituel, titreAbattement } from "../bilan/lecture.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import ExempleFiche from "./ExempleFiche.svelte";

  const { ouvert }: { ouvert: MoisOuvert } = $props();
  type Champ = "netImposable" | "indemnites";
  const CHAMPS = [
    { champ: "netImposable", rang: 1, titre: "1. Net imposable du mois", aide: "Pas le net payé, ni le cumul. 0 s'il n'y en a pas." },
    { champ: "indemnites", rang: 2, titre: "2. Indemnités (entretien et repas)", aide: "Les deux additionnées. 0 s'il n'y en a pas." }
  ] as const;
  const b = $derived(bilanDe(ouvert)), heures = $derived(heuresDe(ouvert)), saisi = $derived(salaireSaisi(ouvert.mois));
  let actif = $state<1 | 2 | null>(null), calcul = $state(false), detail = $state(false);
  let trop = $state<Record<Champ, string>>({ netImposable: "", indemnites: "" });

  function saisir(champ: Champ, v: Centimes | null): void {
    trop[champ] = v !== null && v > BORNES.montant[1] ? `${montant(v)} : montant trop élevé, non enregistré.` : "";
    if (!trop[champ]) ouvert.changer((m, ctx) => saisirSalaire(m, ctx, { [champ]: v }));
  }

  // Ces textes déplacent la suite de la page : changés entre l'appui et le relâcher, ils feraient manquer le bouton visé.
  let appui = $state(false), signale = $state.raw<Record<Champ, Centimes | null>>({ netImposable: null, indemnites: null }), attente = $state(untrack(() => !saisi));
  const relacher = (): void => { setTimeout(() => { appui = false; }, 0); };
  $effect(() => { const l = { netImposable: inhabituel(ouvert, "netImposable"), indemnites: inhabituel(ouvert, "indemnites") }, reste = !saisi; if (!appui) { signale = l; attente = reste; } });
  const versBilan = (): void => { if (peutQuitter()) ouvert.etape = "bilan"; };
</script>

<svelte:window onpointerdowncapture={() => { appui = true; }} onpointerupcapture={relacher} onpointercancelcapture={relacher} />

<div class="etape">
  <Carte titre={ouvert.verrou ? "Montants de la fiche de paie" : "Deux montants à recopier de la fiche de paie"}>
    {#if ouvert.verrou}
      <p>{ouvert.verrou === "annee-declaree" ? `Année ${ouvert.annee} déclarée : ces montants ne changent plus.` : "Mois clôturé. Pour corriger, rouvrir le mois à l'étape Bilan."}</p>
      <dl>
        {#each CHAMPS as c (c.champ)}{const v = $derived(ouvert.mois[c.champ])}<div><dt>{c.titre.slice(3)}</dt><dd class="nombre">{v === null ? "pas saisi" : montant(v)}</dd></div>{/each}
      </dl>
    {:else}
      <p>Ils disent ce qui a été reçu. L'abattement, calculé avec les présences, en sera retiré à l'étape 3.</p>
      <div class="colonnes">
        <div class="champs">
          {#each CHAMPS as c (c.champ)}
            <div onfocusin={() => { actif = c.rang; }} oninput={() => { trop[c.champ] = ""; }} onfocusout={() => { actif = null; }}>
              <ChampMontant etiquette={c.titre} aide={c.aide} grand valeur={ouvert.mois[c.champ]} erreur={trop[c.champ] || undefined} onchange={(v) => saisir(c.champ, v)} />
              <p class="signale" role="status">{#if signale[c.champ] !== null}Les autres mois : environ {montant(signale[c.champ] as Centimes)}. La virgule est-elle bien placée ? Le montant est enregistré tel quel.{/if}</p>
            </div>
          {/each}
        </div>
        <ExempleFiche {actif} />
      </div>
    {/if}
  </Carte>
  <Carte>
    <div class="pied">
      <dl>
        <div><dt>{titreAbattement(ouvert)}</dt><dd><b class="nombre">{b.smicManquant ? "non calculé" : montant(b.abattement)}</b><Bouton genre="discret" aria-haspopup="dialog" aria-label="Détail de l'abattement" onclick={() => { calcul = true; }}>Détail</Bouton></dd></div>
        <div><dt>Heures sup.</dt><dd><b class="nombre">{heures.duesMinutes ? duree(heures.duesMinutes) : "0 h"}</b>{#if heures.duesMinutes || heures.incomplets.length}<Bouton genre="discret" aria-haspopup="dialog" aria-label="Détail des heures supplémentaires" onclick={() => { detail = true; }}>Détail</Bouton>{/if}</dd></div>
      </dl>
      <div class="suite">
        {#if attente && !ouvert.verrou}<p class="doux">Fiche de paie pas encore reçue ? Rien ne presse : le mois reste enregistré, à compléter plus tard.</p>{/if}
        <Bouton genre={saisi ? "principal" : "simple"} onclick={versBilan}>Étape 3 : voir le bilan</Bouton>
      </div>
    </div>
  </Carte>
</div>
<FenetreCalcul {ouvert} ouverte={calcul} onfermer={() => { calcul = false; }} />
<FenetreHeures {ouvert} ouverte={detail} onfermer={() => { detail = false; }} />

<style>
  .etape { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-4); }
  .colonnes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 21rem), 1fr)); gap: var(--e-5); align-items: start; }
  .champs { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-5); max-width: 27rem; }
  .signale { color: var(--alerte); font-weight: 650; font-size: var(--t-petit); }
  .signale:not(:empty) { margin-top: .4rem; }
  dl { display: flex; flex-wrap: wrap; gap: var(--e-3) var(--e-6); margin: 0; }
  dt { color: var(--doux); font-size: var(--t-petit); }
  dd { display: flex; align-items: center; margin: 0; font-size: 1.45rem; font-weight: 800; }
  .pied { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--e-4); }
  .suite { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: var(--e-3); flex: 1 1 22rem; }
  .suite p { flex: 1 1 14rem; }
</style>
