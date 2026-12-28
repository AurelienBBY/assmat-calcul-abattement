<script lang="ts">
  /** Une règle prête, ou la sienne. Chaque choix s'applique tout de suite. */
  import { Case, ChampTexte, Segment } from "../../ui/composants/index.ts";
  import type { Etat } from "../../ui/etat.svelte.ts";
  import { dateComplete, duree } from "../../ui/formats.ts";
  import type { DateIso } from "../../core/types.ts";
  import type { Regle } from "./calcul.ts";
  import { reglagesDe } from "./lecture.ts";
  import { ARRONDIS, enPhrases, enReglage, lireSeuil, MA_REGLE, NEUVE, regleDe, REGLES, SEUILS } from "./regles.ts";

  const { etat }: { etat: Etat } = $props();
  const id = $props.id();
  const r = $derived(reglagesDe(etat)), mienne = $derived<Regle>(r.mienne ?? NEUVE), appliquee = $derived(regleDe(r));
  let faute = $state<"seuilJour" | "seuilSemaine" | null>(null);
  const ecrire = (x: { readonly regle?: string; readonly mienne?: ReturnType<typeof enReglage> }): void => { void etat.modules.regler("heures-sup", { regle: x.regle ?? r.regle, mienne: x.mienne ?? r.mienne }); };
  /** « Ma règle » part de la règle affichée : il reste à changer ce qui diffère. */
  const choisir = (regle: string): void => { faute = null; ecrire(regle === MA_REGLE ? { regle, mienne: r.mienne ?? enReglage(appliquee ?? NEUVE) } : { regle }); };
  const changer = (x: Partial<Regle>): void => { const n = { ...mienne, ...x }; ecrire({ mienne: enReglage({ ...n, reunions: n.reunions && n.par === "ensemble" }) }); };
  function seuil(champ: "seuilJour" | "seuilSemaine", texte: string, max: number): void {
    const v = texte ? lireSeuil(texte, max) : null;
    if (texte && v === null) { faute = champ; return; }
    faute = null; changer({ [champ]: v });
  }
  const ecrit = (n: number | null): string => (n === null ? "" : duree(n));
</script>

<fieldset data-module="heures-sup">
  <legend>Règle de l'employeur</legend>
  {#each REGLES as x (x.id)}
    <label><input type="radio" name={id} checked={r.regle === x.id} onchange={() => choisir(x.id)} /><span><b>{x.nom}</b><span class="petit doux">{enPhrases(x.regle, duree)}</span></span></label>
    {#if r.regle === x.id}
      <div class="note petit">
        {#if x.aVerifier}<p>{x.aVerifier}</p>{/if}
        <p class="doux">Source : {x.source.texte}{x.source.adresse ? `, ${x.source.adresse}` : ""}{x.source.verifieLe ? `, vérifiée le ${dateComplete(x.source.verifieLe as DateIso)}` : ""}.</p>
      </div>
    {/if}
  {/each}
  <label><input type="radio" name={id} checked={r.regle === MA_REGLE} onchange={() => choisir(MA_REGLE)} /><span><b>Ma règle</b><span class="petit doux">Choisir soi-même le seuil, par jour ou par semaine, et l'arrondi.</span></span></label>
</fieldset>
{#if r.regle === MA_REGLE}
  <div class="mienne">
    <div class="seuils">
      <ChampTexte etiquette="Seuil par jour" aide="Vide : pas de seuil par jour." exemple="10h" valeur={ecrit(mienne.seuilJour)} onchange={(v) => seuil("seuilJour", v, SEUILS.jour)} erreur={faute === "seuilJour" ? "Écrire une durée jusqu'à 24 h, comme 10h ou 7h30." : undefined} />
      <ChampTexte etiquette="Seuil par semaine" aide="Vide : pas de seuil par semaine." exemple="45h" valeur={ecrit(mienne.seuilSemaine)} onchange={(v) => seuil("seuilSemaine", v, SEUILS.semaine)} erreur={faute === "seuilSemaine" ? "Écrire une durée jusqu'à 168 h, comme 45h." : undefined} />
    </div>
    <Segment legende="Arrondi" legendeVisible valeur={String(mienne.arrondi.minutes)} onchange={(v) => changer({ arrondi: { ...mienne.arrondi, minutes: Number(v) } })} options={ARRONDIS.map((n) => ({ valeur: String(n), texte: n === 1 ? "Aucun" : duree(n) }))} />
    {#if mienne.arrondi.minutes > 1}<Segment legende="Une tranche pas finie" legendeVisible valeur={mienne.arrondi.sens} onchange={(v) => changer({ arrondi: { ...mienne.arrondi, sens: v } })} options={[{ valeur: "commence", texte: "Compte en entier" }, { valeur: "plein", texte: "Ne compte pas" }]} />{/if}
    <Segment legende="Temps compté" legendeVisible valeur={mienne.duree} onchange={(v) => changer({ duree: v })} options={[{ valeur: "amplitude", texte: "De la première arrivée au dernier départ" }, { valeur: "presence", texte: "Seulement quand un enfant est là" }]} />
    <Segment legende="Compte" legendeVisible valeur={mienne.par} onchange={(v) => changer({ par: v })} options={[{ valeur: "ensemble", texte: "Tous les enfants ensemble" }, { valeur: "enfant", texte: "Chaque enfant à part" }]} />
    {#if mienne.par === "ensemble"}<Case texte="Compter les réunions" cochee={mienne.reunions} onchange={(v) => changer({ reunions: v })} />{/if}
    <p role="status"><b>{appliquee ? enPhrases(appliquee, duree) : "Indiquer au moins un seuil : sans lui, rien n'est compté."}</b></p>
  </div>
{/if}

<style>
  fieldset{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .5rem; margin: 0; padding: 0; border: 0; min-width: 0; }
  legend{ padding: 0 0 .4rem; font-weight: 700; }
  label{ display: flex; align-items: center; gap: .9rem; min-height: var(--cible); padding: .6rem 1rem; border: 1px solid var(--trait-champ); border-radius: var(--r-moyen); cursor: pointer; }
  label:hover{ background: var(--survol); }
  label:has(input:checked){ border-color: var(--encre); box-shadow: inset 0 0 0 1px var(--encre); }
  label > span{ display: grid; min-width: 0; }
  input{ flex: none; width: 1.35rem; height: 1.35rem; margin: 0; accent-color: var(--encre); }
  .note{ display: grid; gap: .3rem; padding: 0 1rem .3rem; overflow-wrap: anywhere; }
  .mienne{ display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; padding-top: .8rem; }
  .seuils{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(12rem, 100%), 1fr)); gap: 1rem; max-width: 30rem; }
</style>
