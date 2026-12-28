<script lang="ts">
  /** Reprise de l'ancien outil, en quelques étapes. Rien n'est écrit avant la confirmation. */
  import { tick, untrack } from "svelte";
  import { Bouton, Case, Fenetre } from "../../ui/composants/index.ts";
  import type { Etat } from "../../ui/etat.svelte.ts";
  import { photosManquantes } from "../../bascule/photos.ts";
  import { pluriel } from "../../ui/formats.ts";
  import { lireStockage } from "../../ui/copies/outils.ts";
  import Comparaison from "./reprise/Comparaison.svelte";
  import Ecarts from "./reprise/Ecarts.svelte";
  import Fichiers from "./reprise/Fichiers.svelte";
  import { RepriseEnCours, type EtapeReprise } from "./reprise/reprise.svelte.ts";
  const { etat, ouverte, onfermer }: { etat: Etat; ouverte: boolean; onfermer: () => void } = $props();

  // svelte-ignore state_referenced_locally (l'état partagé ne change jamais d'objet)
  const r = new RepriseEnCours(etat);
  const TITRES: Record<EtapeReprise, string> = { fichiers: "Reprendre l'ancien outil", declarees: "Années déjà déclarées", ecarts: "Données déjà ici", comparaison: "Vérifier avant de reprendre", resultat: "Reprise terminée" };
  /** Pendant l'écriture, la fenêtre reste : son résultat doit être vu. */
  const retenue = $derived(r.travail.startsWith("Enregistrement"));
  const occupee = $derived(r.travail !== "");
  const avecPhotos = $derived(r.resultat?.annees.some((a) => a.photos) || r.resultat?.echecs.length);
  let titre: HTMLElement | undefined = $state();

  $effect(() => { if (ouverte) { untrack(() => { void r.commencer(); }); return () => { untrack(() => { r.recommencer(); }); }; } return undefined; });
  // À chaque étape, la lecture à voix haute et le défilement repartent du haut.
  let vue: EtapeReprise = "fichiers";
  $effect(() => { const e = r.etape; if (e === vue) return; vue = e; void tick().then(() => { titre?.focus({ preventScroll: true }); titre?.closest("dialog")?.scrollTo(0, 0); }); });
  // Un message d'erreur est en haut : il ne doit pas rester hors de vue.
  $effect(() => { if (r.erreur) titre?.closest("dialog")?.scrollTo(0, 0); });
  /** Logiciel arrêté au milieu des photos d'une reprise : le dire à l'ouverture suivante, avec le moyen d'y remédier. */
  let vu = false;
  $effect(() => {
    if (etat.phase !== "pret" || vu) return;
    vu = true;
    if (untrack(() => etat.modules.actif("ancien-outil"))) void lireStockage(etat, (s) => s.lirePhotosReprises()).then((l) => {
      const n = photosManquantes(l).length;
      if (n) etat.message = { genre: "erreur", texte: `La reprise de l'ancien outil s'est arrêtée avant la fin : ${pluriel(n, "photo manque", "photos manquent")}.`, action: { texte: "Reprendre", faire: () => { etat.fenetre = "module:ancien-outil"; } } };
    }, () => undefined);
  });
  const fermer = (): void => { if (!retenue) onfermer(); };
</script>

{#snippet pied()}
  {#if r.exemple}<Bouton genre="principal" onclick={fermer}>Fermer</Bouton>
  {:else if r.etape === "resultat"}
    <Bouton onclick={() => { etat.fenetre = "sauvegarde"; }}>Faire une copie</Bouton>
    <Bouton genre="principal" onclick={fermer}>Terminer</Bouton>
  {:else}
    <Bouton disabled={retenue} onclick={fermer}>Annuler</Bouton>
    {#if r.etape === "comparaison"}
      {#if !r.rienDeNouveau}<Bouton genre="principal" disabled={occupee} onclick={() => { void r.enregistrer(); }}>Reprendre ces données</Bouton>{/if}
    {:else}<Bouton genre="principal" disabled={occupee || (r.etape === "fichiers" && r.sansFichier)} onclick={() => { void r.suivante(); }}>Continuer</Bouton>{/if}
  {/if}
{/snippet}

<!-- Un fichier lâché dans la fenêtre remplacerait la page du logiciel. -->
<svelte:window ondragover={(e) => { if (ouverte) e.preventDefault(); }} ondrop={(e) => { if (ouverte) e.preventDefault(); }} />

<Fenetre {ouverte} large titre={TITRES[r.etape]} onfermer={fermer} onretour={r.etape === "fichiers" || r.etape === "resultat" || occupee ? undefined : () => { r.precedente(); }} {pied}>
  <h3 class="lecteur" tabindex="-1" bind:this={titre}>{TITRES[r.etape]}</h3>
  <p class="travail" role="status">{r.travail}</p>
  <p class="alerte" role="alert">{r.erreur}</p>
  {#if r.exemple}
    <p><b>L'exemple est encore là.</b> Ses données inventées ne doivent pas se mêler aux vraies.</p>
    <p>Fermer cette fenêtre, puis choisir « Quitter l'exemple », en haut de l'écran. La reprise est proposée juste après.</p>
  {:else if r.etape === "fichiers"}<Fichiers {r} />
  {:else if r.etape === "declarees"}
    <p>L'ancien outil ne dit pas dans sa copie quelles années sont déjà déclarées aux impôts. Cocher celles qui le sont : leurs montants ne changeront pas.</p>
    <div>{#each r.aDemander as a (a)}<Case texte={`${a} : déjà déclarée`} cochee={r.declarees.has(a)} desactive={occupee} onchange={(v) => { r.declarer(a, v); }} />{/each}</div>
  {:else if r.etape === "ecarts"}<Ecarts {r} {etat} />
  {:else if r.etape === "comparaison"}<Comparaison {r} />
  {:else if r.resultat}
    <p><b>{pluriel(r.resultat.mois, "mois", "mois")}{#if avecPhotos}{` et ${pluriel(r.resultat.photos, "photo")}`}{/if} : c'est enregistré sur cet ordinateur.</b></p>
    {#if r.resultat.echecs.length}
      <p class="alerte">{pluriel(r.resultat.echecs.length, "photo n'a pas été enregistrée", "photos n'ont pas été enregistrées")}. Refaire la reprise plus tard les ajoutera.</p>
      <ul>{#each r.resultat.echecs as e (e)}<li>{e}</li>{/each}</ul>
    {/if}
    <p>Comparer avec l'ancien outil :</p>
    <table>
      <thead><tr><th scope="col">Année</th><th scope="col">Mois</th>{#if avecPhotos}<th scope="col">Photos</th>{/if}</tr></thead>
      <tbody>{#each r.resultat.annees as a (a.annee)}<tr><th scope="row">{a.annee}</th><td>{a.mois}</td>{#if avecPhotos}<td>{a.photos}</td>{/if}</tr>{/each}</tbody>
    </table>
    <p>S'il manque quelque chose, refaire la reprise : ce qui est saisi ici ne sera pas perdu. L'ancien outil n'a pas changé.</p>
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
