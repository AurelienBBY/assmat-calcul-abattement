<script lang="ts">
  /** L'employeur choisi, et la fenêtre pour en changer : choisir, puis lire ce qui change, puis enregistrer. */
  import { identique } from "../../core/contexte.ts";
  import type { Json } from "../../core/modele.ts";
  import type { DateIso } from "../../core/types.ts";
  import { avecModules, employeurDe, modulesProposes, reponseDe, SANS_REPONSE, type ReponseEmployeur } from "../../employeurs/choix.ts";
  import { ficheDe } from "../../employeurs/liste.ts";
  import { Bouton, Case, Fenetre } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { dateComplete } from "../formats.ts";
  import { pageModule } from "../bibliotheque/page.svelte.ts";
  import ChoixEmployeur from "./ChoixEmployeur.svelte";
  import type { Demande } from "./demande.svelte.ts";
  import { changerEmployeur } from "./employeur.ts";
  import { phrasesEmployeur } from "./phrases-employeur.ts";
  import { retirerAnnulation } from "./regler.ts";
  const { etat, demande }: { etat: Etat; demande: Demande } = $props();
  const e = $derived(etat.dossier.ficheEmployeur), fiche = $derived(ficheDe(e.fiche)), choisi = $derived(e.fiche !== null || e.type !== null);
  const nom = $derived(fiche?.nom ?? (e.type === "parents" ? "Autre employeur : des parents" : e.type ? "Autre employeur : un organisme" : "Pas encore indiqué"));

  let etape = $state<"ferme" | "choix" | "effet">("ferme"), r = $state.raw<ReponseEmployeur>(SANS_REPONSE), avec = $state(true), revoir = $state(true), faute = $state(false);
  const apres = $derived(employeurDe(r)), proposes = $derived(modulesProposes(apres.fiche, etat.modules.liste.map((m) => m.id), etat.modules.actifs.map((m) => m.id)));
  const effets = $derived(phrasesEmployeur(etat.dossier, apres)), reglesDe = (f: string | null) => (ficheDe(f)?.modules ?? []).filter((m) => m.reglages !== undefined && etat.modules.actif(m.id));
  /** Le module reste réglé comme le prévoit cette fiche. */
  const suit = (m: { readonly id: string; readonly reglages?: Json }): boolean => identique(etat.modules.reglages(m.id), etat.modules.liste.find((x) => x.id === m.id)?.reglages.lire(m.reglages ?? null));
  /** Modules actifs dont les réglages venaient de l'ancien employeur, ou ne sont pas ceux du nouveau. */
  const gardes = $derived(apres.fiche === e.fiche ? [] : [...new Set([...reglesDe(e.fiche).filter(suit).filter((m) => !reglesDe(apres.fiche).some((x) => x.id === m.id && suit(x))), ...reglesDe(apres.fiche).filter((m) => !suit(m))].map((m) => m.id))]);
  const venus = $derived(new Set(reglesDe(e.fiche).filter(suit).map((m) => m.id)));
  const nomModule = (id: string): string => etat.modules.liste.find((m) => m.id === id)?.nom ?? id;
  function ouvrir(): void { retirerAnnulation(etat); r = reponseDe(e); avec = true; revoir = true; faute = false; etape = "choix"; }
  function continuer(): void {
    if (r.choix === null) { faute = true; return; }
    if (identique(apres, e) && !proposes.length) { etape = "ferme"; return; }
    etape = "effet";
  }
  function enregistrer(): void {
    const d = etat.dossier, ids = avec ? proposes : [], modules = ids.length ? avecModules(d.modules, ids, apres.fiche, (id) => etat.modules.liste.find((m) => m.id === id)?.reglages.depart ?? null) : d.modules, neuf = apres, suite = revoir ? gardes[0] ?? null : null;
    etape = "ferme";
    // Même passage que le SMIC : si un jour une fiche touchait un montant déjà arrêté, ce serait refusé ou à confirmer.
    demande.essayer({ ...d, ficheEmployeur: neuf, modules }, () => { void changerEmployeur(etat, neuf, modules).then((fait) => { if (fait && suite) pageModule.id = suite; }); });
  }
</script>

<section class="bloc" aria-labelledby="titre-employeur">
  <div class="tete"><h3 id="titre-employeur" tabindex="-1">Fiche de l'employeur</h3><Bouton aria-haspopup="dialog" onclick={ouvrir}>{choisi ? "Changer d'employeur" : "Choisir l'employeur"}</Bouton></div>
  <p><b>{nom}</b>{#if choisi}. {e.indemnites === "comprises" ? "Indemnités déjà dans le net imposable." : e.indemnites === "a-part" ? "Indemnités à part du net imposable." : ""}{/if}</p>
  {#if e.indemnites === "inconnu"}<p class="averifier"><b>Indemnités à vérifier.</b> Regarder sur une fiche de paie si leur montant est déjà dans le net imposable, puis l'indiquer avec « Changer d'employeur ». En attendant, le logiciel les compte à part.</p>{/if}
  <p class="petit doux">{#if fiche}{fiche.verifieLe ? `Règles vérifiées le ${dateComplete(fiche.verifieLe as DateIso)}.` : "Règles à vérifier."} {fiche.source.texte}.{:else}Elle donne les mots de la fiche de paie et la case de la déclaration. Elle ne change pas le calcul.{/if}</p>
</section>

<Fenetre ouverte={etape !== "ferme"} titre={etape === "effet" ? "Ce qui va changer" : "Qui vous emploie ?"} large onfermer={() => { etape = "ferme"; }} onretour={etape === "effet" ? () => { etape = "choix"; } : undefined}>
  {#if etape === "choix"}
    <p>Ce choix change les mots et la case de la déclaration, pas le calcul.</p>
    <ChoixEmployeur valeur={r} onchange={(x) => { r = x; faute = false; }} />
    {#if faute}<p class="alerte" role="alert">Choisir une réponse. « Autre » convient toujours.</p>{/if}
  {:else}
    <ul>{#each effets as t (t)}<li>{t}</li>{:else}<li>Les cases et les mots restent les mêmes.</li>{/each}<li><b>Aucun montant déjà saisi ne change.</b></li>{#each gardes as id (id)}<li>« {nomModule(id)} » garde {venus.has(id) ? `les réglages de ${fiche?.nom ?? ""}` : "ses réglages actuels"}.</li>{/each}</ul>
    {#if gardes.length}<Case texte="Les revoir juste après" cochee={revoir} onchange={(v) => { revoir = v; }} />{/if}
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
  .averifier{ padding: .7rem 1rem; border-radius: var(--r-petit); background: var(--surface-2); }
  .proposes{ display: grid; gap: .5rem; padding: .9rem 1.1rem; border-radius: var(--r-moyen); background: var(--surface-2); }
  .alerte{ color: var(--alerte); font-weight: 700; }
</style>
