<script lang="ts">
  /** Reprise de l'ancien outil, en quelques étapes. Rien n'est écrit avant la confirmation. */
  import { tick, untrack } from "svelte";
  import { Bouton, Case, Fenetre, Segment } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { pluriel } from "../formats.ts";
  import AnneeOubliee from "./reprise/AnneeOubliee.svelte";
  import Comparaison from "./reprise/Comparaison.svelte";
  import Ecarts from "./reprise/Ecarts.svelte";
  import Fichiers from "./reprise/Fichiers.svelte";
  import PhotosLaissees from "./reprise/PhotosLaissees.svelte";
  import { RepriseEnCours, type EtapeReprise, type ReponsePhotos } from "./reprise/reprise.svelte.ts";
  const { etat, ouverte, onfermer }: { etat: Etat; ouverte: boolean; onfermer: () => void } = $props();

  // svelte-ignore state_referenced_locally (l'état partagé ne change jamais d'objet)
  const r = new RepriseEnCours(etat);
  const TITRES: Record<EtapeReprise, string> = { fichiers: "Reprendre l'ancien outil", photos: "Et les photos ?", declarees: "Années déjà déclarées", ecarts: "Données déjà ici", comparaison: "Vérifier avant de reprendre", resultat: "Reprise terminée" };
  const REPONSES: readonly { readonly valeur: ReponsePhotos; readonly texte: string }[] = [{ valeur: "aucune", texte: "Aucune photo" }, { valeur: "sans", texte: "Continuer sans ces photos" }, { valeur: "chercher", texte: "Oui, ou je ne sais pas" }];
  /** Pendant l'écriture, la fenêtre reste : son résultat doit être vu. */
  const retenue = $derived(r.travail.startsWith("Enregistrement"));
  const occupee = $derived(r.travail !== "");
  let titre: HTMLElement | undefined = $state();

  $effect(() => { if (ouverte) { untrack(() => { void r.commencer(); }); return () => { untrack(() => { r.recommencer(); }); }; } return undefined; });
  // À chaque étape, la lecture à voix haute et le défilement repartent du haut.
  let vue: EtapeReprise = "fichiers";
  $effect(() => { const e = r.etape; if (e === vue) return; vue = e; void tick().then(() => { if (r.versAide) { r.versAide = false; amenerAide(); return; } titre?.focus({ preventScroll: true }); titre?.closest("dialog")?.scrollTo(0, 0); }); });
  function amenerAide(): void {
    const aide = titre?.closest("dialog")?.querySelector<HTMLElement>("[data-aide]"), haut = aide?.querySelector("summary"); if (!aide || !haut) return;
    const placer = (): void => { aide.scrollIntoView({ block: "start" }); };
    haut.focus({ preventScroll: true }); placer();
    // L'aide se déplie peu à peu : la place ne suffit qu'à la fin.
    aide.addEventListener("transitionend", placer, { once: true });
  }
  // Un message d'erreur est en haut : il ne doit pas rester hors de vue.
  $effect(() => { if (r.erreur) titre?.closest("dialog")?.scrollTo(0, 0); });
  const fermer = (): void => { if (!retenue) onfermer(); };
</script>

{#snippet pied()}
  {#if r.etape === "resultat"}
    <Bouton onclick={() => { etat.fenetre = "sauvegarde"; }}>Faire une copie</Bouton>
    <Bouton genre="principal" onclick={fermer}>Terminer</Bouton>
  {:else}
    <Bouton disabled={retenue} onclick={fermer}>Annuler</Bouton>
    {#if r.etape === "comparaison"}
      {#if !r.rienDeNouveau}<Bouton genre="principal" disabled={occupee} onclick={() => { void r.enregistrer(); }}>Reprendre ces données</Bouton>{/if}
    {:else}<Bouton genre="principal" disabled={occupee || (r.etape === "fichiers" && r.empechement !== "") || (r.etape === "photos" && r.photosARepondre)} onclick={() => { void r.suivante(); }}>Continuer</Bouton>{/if}
  {/if}
{/snippet}

<!-- Un fichier lâché dans la fenêtre remplacerait la page du logiciel. -->
<svelte:window ondragover={(e) => { if (ouverte) e.preventDefault(); }} ondrop={(e) => { if (ouverte) e.preventDefault(); }} />

<Fenetre {ouverte} large titre={TITRES[r.etape]} onfermer={fermer} onretour={r.etape === "fichiers" || r.etape === "resultat" || occupee ? undefined : () => { r.precedente(); }} {pied}>
  <h3 class="lecteur" tabindex="-1" bind:this={titre}>{TITRES[r.etape]}</h3>
  <p class="travail" role="status">{r.travail}</p>
  <p class="alerte" role="alert">{r.erreur}</p>
  {#if r.etape === "fichiers"}<Fichiers {r} annee={etat.instant.getFullYear()} />
  {:else if r.etape === "photos"}
    <p><b>Y a-t-il des photos de fiches dans l'ancien outil ?</b></p>
    <p>Les fichiers choisis n'en contiennent aucune pour {r.tri.sansPhotos.join(", ")}. Pour vérifier : dans l'ancien outil, ouvrir un mois et regarder « Fiche de présence ».</p>
    {#each r.tri.sansPhotos as a (a)}<Segment legende={`Photos de ${a}`} legendeVisible options={REPONSES} valeur={r.reponsesPhotos.get(a) ?? ""} desactive={occupee} onchange={(v) => { if (v) r.repondrePhotos(a, v); }} />{/each}
    <p class="doux">« Continuer sans ces photos » : elles seront à ajouter plus tard. « Oui, ou je ne sais pas » : montre comment les obtenir.</p>
  {:else if r.etape === "declarees"}
    <p>L'ancien outil ne dit pas dans sa copie quelles années sont déjà déclarées aux impôts. Cocher celles qui le sont : leurs montants ne changeront pas.</p>
    <div>{#each r.aDemander as a (a)}<Case texte={`${a} : déjà déclarée`} cochee={r.declarees.has(a)} desactive={occupee} onchange={(v) => { r.declarer(a, v); }} />{/each}</div>
  {:else if r.etape === "ecarts"}<Ecarts {r} {etat} />
  {:else if r.etape === "comparaison"}<Comparaison {r} />
  {:else if r.resultat}
    <p><b>{pluriel(r.resultat.mois, "mois", "mois")} et {pluriel(r.resultat.photos, "photo")} : c'est enregistré sur cet ordinateur.</b></p>
    {#if r.resultat.echecs.length}
      <p class="alerte">{pluriel(r.resultat.echecs.length, "photo n'a pas été enregistrée", "photos n'ont pas été enregistrées")}. Refaire la reprise plus tard les ajoutera.</p>
      <ul>{#each r.resultat.echecs as e (e)}<li>{e}</li>{/each}</ul>
    {/if}
    <p>Comparer avec l'ancien outil :</p>
    <table>
      <thead><tr><th scope="col">Année</th><th scope="col">Mois</th><th scope="col">Photos</th></tr></thead>
      <tbody>{#each r.resultat.annees as a (a.annee)}<tr><th scope="row">{a.annee}</th><td>{a.mois}</td><td>{a.photos}</td></tr>{/each}</tbody>
    </table>
    <PhotosLaissees {r} />
    <p>{r.premiereDemandee === null ? `Première année reprise : ${r.resultat.annees[0]?.annee ?? "aucune"}.` : `Première année demandée à l'ancien outil : ${r.premiereDemandee}.`} S'il contient des années plus anciennes, refaire la reprise en indiquant la première.</p>
    <AnneeOubliee {r} premiere={r.premiereDemandee} />
    <p>S'il en manque, refaire la reprise, ou ajouter les photos à la main dans la page Saisie.</p>
    <p>L'ancien outil n'a pas changé. Une nouvelle reprise reste possible : ce qui est saisi ici ne sera pas perdu.</p>
  {/if}
</Fenetre>

<style>
  .travail:empty, .alerte:empty { display: none; }
  .travail { font-weight: 700; }
  .alerte { color: var(--alerte); font-weight: 700; }
  ul { margin: 0; padding-left: 1.2rem; }
  table { border-collapse: collapse; justify-self: start; }
  th, td { padding: .3rem 1rem .3rem 0; border-bottom: 1px solid var(--trait); text-align: left; }
  .lecteur:focus { outline: none; }
</style>
