<script lang="ts">
  /** « Qui vous emploie ? », et ce que la fiche de l'employeur ne sait pas. Rien n'est enregistré ici. */
  import type { Employeur } from "../../core/modele.ts";
  import type { DateIso } from "../../core/types.ts";
  import { AUTRE, demandeIndemnites, type ReponseEmployeur } from "../../employeurs/choix.ts";
  import { FICHES, ficheDe } from "../../employeurs/liste.ts";
  import { Segment } from "../composants/index.ts";
  import { dateComplete } from "../formats.ts";
  import Option from "./Option.svelte";
  const { valeur, onchange }: { valeur: ReponseEmployeur; onchange: (r: ReponseEmployeur) => void } = $props();
  const groupe = $props.id(), fiche = $derived(ficheDe(valeur.choix));
  const CASES: Record<Exclude<Employeur["type"], null>, string> = { collectivite: "Déclaration : case 1AJ ou 1BJ", parents: "Déclaration : case 1AA ou 1BA" };
  /** Une autre fiche de paie : la réponse d'avant ne vaut plus. */
  const choisir = (choix: string): void => { if (choix !== valeur.choix) onchange({ choix, type: null, indemnites: null }); };
</script>

<div class="options" role="radiogroup" aria-label="Employeur" data-champ="employeur">
  {#each FICHES as f (f.id)}<Option {groupe} titre={f.nom} detail={f.verifieLe ? CASES[f.type] : `${CASES[f.type]}. Règles à vérifier.`} choisi={valeur.choix === f.id} onchange={() => choisir(f.id)} />{/each}
  <Option {groupe} titre="Autre" detail="À régler soi-même" choisi={valeur.choix === AUTRE} onchange={() => choisir(AUTRE)} />
</div>
{#if valeur.choix === AUTRE}
  <Segment legende="Qui paie le salaire ?" legendeVisible valeur={valeur.type ?? "inconnu"} onchange={(v) => onchange({ ...valeur, type: v === "inconnu" ? null : v })}
    options={[{ valeur: "collectivite", texte: "Un organisme" }, { valeur: "parents", texte: "Des parents" }, { valeur: "inconnu", texte: "Je ne sais pas" }]} />
  {#if valeur.type === null}<p class="note petit">En attendant, le logiciel fait comme pour un organisme (crèche, mairie, association).</p>{/if}
{/if}
{#if demandeIndemnites(valeur)}
  <Segment legende="Sur la fiche de paie, les indemnités d'entretien et de repas sont :" legendeVisible valeur={valeur.indemnites ?? "inconnu"} onchange={(v) => onchange({ ...valeur, indemnites: v })}
    options={[{ valeur: "a-part", texte: "À part du net imposable" }, { valeur: "comprises", texte: "Déjà dans le net imposable" }, { valeur: "inconnu", texte: "Je ne sais pas" }]} />
  <p class="note petit" role="status">
    {#if valeur.indemnites === "comprises"}Le logiciel demandera un seul montant par mois : le net imposable.
    {:else if valeur.indemnites === "a-part"}Le logiciel demandera deux montants par mois : le net imposable et les indemnités.
    {:else}Sans réponse, le logiciel fait comme si elles étaient <b>à part</b>, et les demande chaque mois. L'employeur peut le dire. Ce choix se change dans les Paramètres.{/if}
  </p>
{/if}
{#if fiche}
  <p class="petit doux"><b>{fiche.verifieLe ? `Règles vérifiées le ${dateComplete(fiche.verifieLe as DateIso)}.` : "Règles à vérifier."}</b> {fiche.source.texte}.</p>
{/if}

<style>
  .options{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); gap: .7rem; }
  .note{ padding: .7rem 1rem; border-radius: var(--r-petit); background: var(--surface-2); }
</style>
