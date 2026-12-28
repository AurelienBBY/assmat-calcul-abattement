<script lang="ts">
  import type { Enfant } from "../../core/modele.ts";
  import { ajouterJours } from "../../core/calendrier.ts";
  import type { DateIso } from "../../core/types.ts";
  import { horairesEnVigueur, interruptions } from "../../core/horaires.ts";
  import { Bouton } from "../composants/index.ts";
  import { dateComplete, de, majuscule } from "../formats.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { JOURS, textePeriode, texteDates, texteHoraire, texteSemaine } from "./enfant.ts";
  import { avecRepas, avecSalaireMajore, avecWeekend } from "../situations.ts";
  import type { Action } from "./FenetreEnfant.svelte";
  import type { Genre } from "./FenetrePeriodes.svelte";
  const { etat, enfant, onaction, onperiodes }: { etat: Etat; enfant: Enfant; onaction: (a: Action) => void; onperiodes: (g: Genre) => void } = $props();
  const aujourdhui = $derived(etat.contexte.aujourdhui), actuel = $derived(horairesEnVigueur(enfant, aujourdhui)), nom = $derived(enfant.prenom), date = $derived(actuel?.du ?? null), parti = $derived(enfant.dernierJour !== null && enfant.dernierJour < aujourdhui);
  /** L'interruption entre un départ et un retour se dit en toutes lettres, pas comme des horaires vides. */
  const coupures = $derived(interruptions(enfant)), estCoupure = (h: Enfant["horaires"][number]): boolean => coupures.some((c) => c.du === h.du), estRetour = (du: DateIso | null): boolean => du !== null && coupures.some((c) => c.au !== null && ajouterJours(c.au, 1) === du);
  const enPause = $derived(actuel !== null && estCoupure(actuel));
  const avant = $derived(enfant.horaires.filter((h) => !estCoupure(h) && h !== actuel && (h.du ?? "") < (actuel?.du ?? ""))), prevus = $derived(enfant.horaires.filter((h) => h.du !== null && h.du > aujourdhui));
  const periodes = $derived([
    { genre: "repasFournis" as const, montre: avecRepas(etat.dossier), titre: "Repas", l: enfant.repasFournis, oui: "fournis par les parents", non: "fournis par l'assistante maternelle" },
    { genre: "salaireMajore" as const, montre: avecSalaireMajore(etat.dossier), titre: "Abattement", l: enfant.salaireMajore, oui: "majoré (4 SMIC)", non: "normal (3 SMIC)" }
  ].filter((p) => p.montre));
  const nombre = $derived(avecWeekend(etat.dossier) ? 7 : 5);
</script>

<section class="enfant" aria-label={nom} data-enfant={enfant.id}>
  <div class="tete"><h3>{nom}</h3><span class="petit doux">{texteDates(enfant, aujourdhui)}</span></div>
  {#each coupures as c (c.du)}<p class="petit">Accueil interrompu du {dateComplete(c.du)} au {c.au ? dateComplete(c.au) : ""}.</p>{/each}
  {#if enPause}<p class="petit doux">Pas d'accueil en ce moment.</p>
  {:else if actuel}
    <p class="petit">{actuel.du ? `Horaires habituels depuis le ${dateComplete(actuel.du)} :` : "Horaires habituels :"}</p>
    <dl class="semaine nombre">{#each JOURS.slice(0, nombre) as j, i (j)}<div><dt><span aria-hidden="true">{majuscule(j.slice(0, 3))}</span><span class="lecteur">{j}</span></dt><dd>{#if actuel.semaine[i]}{texteHoraire(actuel.semaine[i])}{:else}<span aria-hidden="true">—</span><span class="lecteur">pas d'accueil</span>{/if}</dd></div>{/each}</dl>
  {:else}<p class="petit doux">Pas d'horaires habituels : ses présences s'ajoutent jour par jour.</p>{/if}
  {#each prevus as h (h.du)}<p class="petit suite"><span>À partir du {h.du ? dateComplete(h.du) : ""} : {texteSemaine(h.semaine)}.</span> <Bouton genre="discret" aria-label={estRetour(h.du) && h.du ? `Annuler le retour ${de(nom)}, ${dateComplete(h.du)}` : `Retirer les horaires prévus pour ${nom}`} onclick={() => { if (h.du) onaction({ quoi: "retrait", enfant, du: h.du }); }}>{estRetour(h.du) ? "Annuler le retour" : "Retirer"}</Bouton></p>{/each}
  {#if avant.length || (date && !enPause)}
    <details>
      <summary>Anciens horaires</summary>
      {#each [...avant].reverse() as h (h.du)}<p class="petit">{h.du ? `Depuis le ${dateComplete(h.du)}` : "Au début"} : {texteSemaine(h.semaine)}.</p>{/each}
      {#if date && estRetour(date)}<Bouton aria-label={`Annuler le retour ${de(nom)}, ${dateComplete(date)}`} onclick={() => onaction({ quoi: "retrait", enfant, du: date })}>Annuler le retour du {dateComplete(date)}</Bouton>
      {:else if date && !enPause}<Bouton aria-label={`Retirer le changement d'horaires de ${nom}, ${dateComplete(date)}`} onclick={() => onaction({ quoi: "retrait", enfant, du: date })}>Retirer le changement du {dateComplete(date)}</Bouton>{/if}
    </details>
  {/if}
  {#each periodes as p (p.genre)}
    <div class="reglage">
      <span><b>{p.titre}</b> <span class="petit">{p.l.length ? `${p.oui}, ${p.l.map(textePeriode).join(" ; ")}` : p.non}</span></span>
      <Bouton genre="discret" aria-label={`${p.titre} : modifier pour ${nom}`} onclick={() => onperiodes(p.genre)}>Modifier</Bouton>
    </div>
  {/each}
  <div class="rangee">
    <Bouton aria-label={`${actuel ? "Changer" : "Indiquer"} les horaires de ${nom}`} onclick={() => onaction({ quoi: "horaires", enfant })}>{actuel ? "Changer les horaires" : "Indiquer les horaires"}</Bouton>
    <Bouton genre="discret" aria-label={`Prénom et dates de ${nom}`} onclick={() => onaction({ quoi: "dates", enfant })}>Prénom et dates</Bouton>
    {#if parti}<Bouton genre="discret" aria-label={`Reprendre l'accueil de ${nom}`} onclick={() => onaction({ quoi: "retour", enfant })}>Reprendre l'accueil…</Bouton>
    {:else}<Bouton genre="discret" aria-label={`Fin d'accueil de ${nom}`} onclick={() => onaction({ quoi: "depart", enfant })}>Fin d'accueil…</Bouton>{/if}
    <Bouton genre="discret" aria-label={`Supprimer ${nom}`} onclick={() => onaction({ quoi: "suppression", enfant })}>Supprimer…</Bouton>
  </div>
</section>

<style>
  .enfant{ display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: .6rem; padding: 1rem; border: 1px solid var(--trait); border-radius: var(--r-moyen); }
  .tete{ display: flex; flex-wrap: wrap; align-items: baseline; gap: .1rem .7rem; }
  h3{ font-size: var(--t-carte); }
  .semaine{ display: grid; grid-template-columns: repeat(auto-fit, minmax(5.6rem, 1fr)); gap: .4rem; margin: 0; }
  .semaine div{ padding: .35rem .5rem; border-radius: var(--r-petit); background: var(--surface-2); }
  dt{ color: var(--doux); font-size: var(--t-petit); }
  dd{ margin: 0; font-size: var(--t-petit); font-weight: 700; }
  .suite, .reglage{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 .8rem; }
  .suite span, .reglage > span{ flex: 1 1 12rem; min-width: 0; }
  .reglage{ border-top: 1px solid var(--trait); padding-top: .3rem; }
  details{ display: grid; gap: .3rem; }
  summary{ min-height: 44px; display: list-item; padding-block: .55rem; font-weight: 650; font-size: var(--t-petit); cursor: pointer; }
</style>
