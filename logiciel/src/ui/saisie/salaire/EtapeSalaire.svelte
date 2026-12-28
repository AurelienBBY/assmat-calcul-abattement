<script lang="ts">
  import { untrack } from "svelte";
  import { indemnitesDans, motsPaie } from "../../../employeurs/choix.ts";
  import { saisirSalaire, salaireSaisi } from "../../../core/mois.ts";
  import type { Centimes } from "../../../core/types.ts";
  import { Bouton, Carte, peutQuitter } from "../../composants/index.ts";
  import { montant } from "../../formats.ts";
  import FenetreCalcul from "../bilan/FenetreCalcul.svelte";
  import { bilanDe, inhabituel, titreAbattement } from "../bilan/lecture.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import { garder } from "../bilan/garder.ts";
  import ChampSalaire from "./ChampSalaire.svelte";
  import ExempleFiche from "./ExempleFiche.svelte";

  const { ouvert }: { ouvert: MoisOuvert } = $props();
  type Champ = "netImposable" | "indemnites";
  /** Les mots de la fiche de paie de l'employeur choisi : « IRF » au CCAS de Grenoble. */
  const mots = $derived(motsPaie(ouvert.etat.dossier.ficheEmployeur));
  const CHAMPS = $derived([
    { champ: "netImposable", rang: 1, titre: `1. ${mots.netImposable.nom} du mois`, aide: `${mots.netImposable.aide} Pas le net payé, ni le cumul. 0 s'il n'y en a pas.` },
    { champ: "indemnites", rang: 2, titre: `2. ${mots.indemnites.nom} du mois`, aide: `${mots.indemnites.aide} 0 s'il n'y en a pas.` }
  ] as const);
  const comprises = $derived(ouvert.etat.dossier.ficheEmployeur.indemnites === "comprises");
  /** Indemnités déjà dans le net imposable : rien à demander. Un montant saisi reste montré, même si on vient de le vider. */
  const demandees = $derived.by(() => { void ouvert.cle; const c = comprises; return untrack(() => !c || ouvert.mois.indemnites !== null); });
  const champs = $derived(CHAMPS.filter((c) => c.champ !== "indemnites" || demandees)), seul = $derived(champs.length === 1);
  const titreDe = (titre: string): string => (seul ? titre.slice(3) : titre);
  const b = $derived(bilanDe(ouvert)), saisi = $derived(salaireSaisi(ouvert.mois, ouvert.ctx));
  let actif = $state<1 | 2 | null>(null), calcul = $state(false);
  const saisir = (champ: Champ, v: Centimes | null): void => { void garder(ouvert, champ, () => ouvert.changer((m, ctx) => saisirSalaire(m, ctx, { [champ]: v }))); };

  // Ces textes déplacent la suite de la page : changés entre l'appui et le relâcher, ils feraient manquer le bouton visé.
  let appui = $state(false), signale = $state.raw<Record<Champ, Centimes | null>>({ netImposable: null, indemnites: null }), attente = $state(untrack(() => !saisi));
  const relacher = (): void => { setTimeout(() => { appui = false; }, 0); };
  $effect(() => { const l = { netImposable: inhabituel(ouvert, "netImposable"), indemnites: inhabituel(ouvert, "indemnites") }, reste = !saisi; if (!appui) { signale = l; attente = reste; } });
  const versBilan = (): void => { if (peutQuitter()) ouvert.etape = "bilan"; };
</script>

<svelte:window onpointerdowncapture={() => { appui = true; }} onpointerupcapture={relacher} onpointercancelcapture={relacher} />

<div class="etape">
  <Carte titre={ouvert.verrou ? "Montants de la fiche de paie" : seul ? "Un montant à recopier de la fiche de paie" : "Deux montants à recopier de la fiche de paie"}>
    {#if ouvert.verrou}
      <p>{ouvert.verrou === "annee-declaree" ? `Année ${ouvert.annee} déclarée : ces montants ne changent plus.` : "Mois clôturé. Pour corriger, rouvrir le mois à l'étape Bilan."}</p>
      <dl>
        {#each champs as c (c.champ)}{const v = $derived(ouvert.mois[c.champ])}<div><dt>{c.titre.slice(3)}</dt><dd class="nombre">{v === null ? "pas saisi" : montant(v)}</dd></div>{/each}
      </dl>
    {:else}
      <p>{seul ? "Il dit ce qui a été reçu, indemnités comprises." : "Ils disent ce qui a été reçu."} L'abattement, calculé avec les présences, en sera retiré à l'étape 3.</p>
      {#if ouvert.etat.dossier.ficheEmployeur.indemnites === "inconnu" && !seul}
        <div class="avis"><p><b>À vérifier une fois.</b> Regarder sur une fiche de paie si le montant des {indemnitesDans(ouvert.etat.dossier.ficheEmployeur)} est déjà dans le net imposable. Si oui, l'indiquer : il serait sinon compté deux fois.</p><Bouton onclick={() => { if (peutQuitter()) ouvert.etat.versParametres("personne"); }}>Indiquer la réponse</Bouton></div>
      {/if}
      <div class="colonnes">
        <div class="champs">
          {#each champs as c (c.champ)}
            <div onfocusin={() => { actif = c.rang; }} onfocusout={() => { actif = null; }}>
              <ChampSalaire etiquette={titreDe(c.titre)} aide={c.aide} valeur={ouvert.mois[c.champ]} onchange={(v) => saisir(c.champ, v)} />
              <p class="signale" role="status">{#if signale[c.champ] !== null}Les autres mois : environ {montant(signale[c.champ] as Centimes)}. La virgule est-elle bien placée ? Le montant est enregistré tel quel.{/if}</p>
            </div>
          {/each}
        </div>
        <ExempleFiche {actif} net={mots.netImposable.nom} indemnites={seul ? [] : mots.indemnites.surLaFiche} />
      </div>
    {/if}
  </Carte>
  <Carte>
    <div class="pied">
      <dl>
        <div><dt>{titreAbattement(ouvert)}</dt><dd><b class="nombre">{b.smicManquant ? "non calculé" : montant(b.abattement)}</b><Bouton genre="discret" aria-haspopup="dialog" aria-label="Détail de l'abattement" onclick={() => { calcul = true; }}>Détail</Bouton></dd></div>
      </dl>
      <div class="suite">
        {#if attente && !ouvert.verrou}<p class="doux">Fiche de paie pas encore reçue ? Rien ne presse : le mois reste enregistré, à compléter plus tard.</p>{/if}
        <Bouton genre={saisi ? "principal" : "simple"} onclick={versBilan}>Étape 3 : voir le bilan</Bouton>
      </div>
    </div>
  </Carte>
</div>
<FenetreCalcul {ouvert} ouverte={calcul} onfermer={() => { calcul = false; }} />

<style>
  .etape { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-4); }
  .colonnes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 21rem), 1fr)); gap: var(--e-5); align-items: start; }
  .avis { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-3); padding: .9rem 1.05rem; border-radius: var(--r-moyen); background: var(--surface-2); }
  .avis p { flex: 1 1 20rem; }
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
