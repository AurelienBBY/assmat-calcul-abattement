<script lang="ts">
  /** L'employeur choisi, et la fenêtre pour en changer : choisir, puis lire ce qui change, puis enregistrer. */
  import { identique } from "../../core/contexte.ts";
  import type { DateIso } from "../../core/types.ts";
  import { avecModules, employeurDe, modulesProposes, reponseDe, SANS_REPONSE, type ReponseEmployeur } from "../../employeurs/choix.ts";
  import { ficheDe } from "../../employeurs/liste.ts";
  import { Bouton, Case, Fenetre } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { dateComplete } from "../formats.ts";
  import ChoixEmployeur from "./ChoixEmployeur.svelte";
  import type { Demande } from "./demande.svelte.ts";
  import { changerEmployeur, phrasesEmployeur } from "./employeur.ts";
  import { retirerAnnulation } from "./regler.ts";
  const { etat, demande }: { etat: Etat; demande: Demande } = $props();
  const e = $derived(etat.dossier.ficheEmployeur), fiche = $derived(ficheDe(e.fiche)), choisi = $derived(e.fiche !== null || e.type !== null);
  const nom = $derived(fiche?.nom ?? (e.type === "parents" ? "Autre employeur : des parents" : e.type ? "Autre employeur : un organisme" : "Pas encore indiqué"));

  let etape = $state<"ferme" | "choix" | "effet">("ferme"), r = $state.raw<ReponseEmployeur>(SANS_REPONSE), avec = $state(true), faute = $state(false);
  const apres = $derived(employeurDe(r)), proposes = $derived(modulesProposes(apres.fiche, etat.modules.liste.map((m) => m.id), etat.modules.actifs.map((m) => m.id)));
  const effets = $derived(phrasesEmployeur(etat.dossier, apres)), gardes = $derived((ficheDe(apres.fiche)?.modules ?? []).filter((m) => m.reglages !== undefined && etat.modules.actif(m.id) && !identique(etat.modules.reglages(m.id), etat.modules.liste.find((x) => x.id === m.id)?.reglages.lire(m.reglages))));
  const nomModule = (id: string): string => etat.modules.liste.find((m) => m.id === id)?.nom ?? id;
  function ouvrir(): void { retirerAnnulation(etat); r = reponseDe(e); avec = true; faute = false; etape = "choix"; }
  function continuer(): void {
    if (r.choix === null) { faute = true; return; }
    if (identique(apres, e) && !proposes.length) { etape = "ferme"; return; }
    etape = "effet";
  }
  function enregistrer(): void {
    const d = etat.dossier, ids = avec ? proposes : [], modules = ids.length ? avecModules(d.modules, ids, apres.fiche, (id) => etat.modules.liste.find((m) => m.id === id)?.reglages.depart ?? null) : d.modules, neuf = apres;
    etape = "ferme";
    // Même passage que le SMIC : si un jour une fiche touchait un montant déjà arrêté, ce serait refusé ou à confirmer.
    demande.essayer({ ...d, ficheEmployeur: neuf, modules }, () => { void changerEmployeur(etat, neuf, modules); });
  }
</script>

<section class="bloc" aria-labelledby="titre-employeur">
  <div class="tete"><h3 id="titre-employeur" tabindex="-1">Fiche de l'employeur</h3><Bouton aria-haspopup="dialog" onclick={ouvrir}>{choisi ? "Changer d'employeur" : "Choisir l'employeur"}</Bouton></div>
  <p><b>{nom}</b>{#if choisi}. {e.indemnites === "comprises" ? "Indemnités déjà dans le net imposable." : "Indemnités à part du net imposable."}{/if}</p>
  <p class="petit doux">{#if fiche}{fiche.verifieLe ? `Règles vérifiées le ${dateComplete(fiche.verifieLe as DateIso)}.` : "Règles à vérifier."} {fiche.source.texte}.{:else}Elle donne les mots de la fiche de paie et la case de la déclaration. Elle ne change pas le calcul.{/if}</p>
</section>

<Fenetre ouverte={etape !== "ferme"} titre={etape === "effet" ? "Ce qui va changer" : "Qui vous emploie ?"} large onfermer={() => { etape = "ferme"; }} onretour={etape === "effet" ? () => { etape = "choix"; } : undefined}>
  {#if etape === "choix"}
    <p>Ce choix change les mots et la case de la déclaration, pas le calcul.</p>
    <ChoixEmployeur valeur={r} onchange={(x) => { r = x; faute = false; }} />
    {#if faute}<p class="alerte" role="alert">Choisir une réponse. « Autre » convient toujours.</p>{/if}
  {:else}
    <ul>{#each effets as t (t)}<li>{t}</li>{:else}<li>Les cases et les mots restent les mêmes.</li>{/each}<li><b>Aucun montant déjà saisi ne change.</b></li>{#each gardes as m (m.id)}<li>« {nomModule(m.id)} » garde vos réglages. À vérifier dans la Bibliothèque.</li>{/each}</ul>
    {#if proposes.length}
      <div class="proposes"><p>{ficheDe(apres.fiche)?.nom} : {proposes.length > 1 ? "ces modules sont souvent utiles" : "ce module est souvent utile"}.</p>
        <ul>{#each proposes as id (id)}{const m = $derived(etat.modules.liste.find((x) => x.id === id))}<li><b>{m?.nom}</b> : {m?.presentation.resume}</li>{/each}</ul>
        <Case texte={proposes.length > 1 ? "Les activer" : "L'activer"} cochee={avec} onchange={(v) => { avec = v; }} /></div>
    {/if}
  {/if}
  {#snippet pied()}
    <Bouton onclick={() => { etape = "ferme"; }}>Annuler</Bouton>
    {#if etape === "choix"}<Bouton genre="principal" onclick={continuer}>Continuer</Bouton>{:else}<Bouton genre="principal" onclick={enregistrer}>Enregistrer</Bouton>{/if}
  {/snippet}
</Fenetre>

<style>
  .bloc{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .4rem; padding-top: 1rem; border-top: 1px solid var(--trait); }
  .tete{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .4rem 1rem; }
  h3:focus:not(:focus-visible){ outline: none; }
  ul{ display: grid; gap: .35rem; margin: 0; padding-left: 1.2rem; }
  .proposes{ display: grid; gap: .5rem; padding: .9rem 1.1rem; border-radius: var(--r-moyen); background: var(--surface-2); }
  .alerte{ color: var(--alerte); font-weight: 700; }
</style>
