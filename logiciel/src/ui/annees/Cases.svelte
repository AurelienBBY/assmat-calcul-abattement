<script lang="ts">
  /**
   * Les montants à reporter, case par case. Sources : brochure pratique 2026 de l'administration, « Assistants maternels », et notice 2041-GJ pour la case selon l'employeur
   * (en ligne, le montant prérempli ne se corrige pas et l'abattement s'indique à part ; sur papier, le revenu s'écrit après abattement).
   */
  import { reportDe } from "../../core/annee.ts";
  import type { BilanAnnee, Declaration } from "../../core/bilan.ts";
  import { Bouton, Segment } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { montant } from "../formats.ts";
  import { choix } from "./choix.svelte.ts";
  import { changerReglages } from "../parametres/regler.ts";
  import { copier } from "./copier.ts";
  import { preciser } from "./ecrire.ts";
  import { euros, nombre, reglages } from "./lecture.ts";
  import { Voix } from "./voix.svelte.ts";

  const { etat, b, d }: { etat: Etat; b: BilanAnnee; d: Declaration } = $props();
  interface Pas { titre: string; texte: string; code?: string; valeur: number | null }
  const enLigne = $derived(choix.support === "ligne"), avec = $derived(d.choix === "avec"), rev = $derived(d.cases.revenu.case), abt = $derived(d.cases.abattement.case);
  const repas = $derived(b.repas.nombre ? montant(b.repas.montant) : null);
  const revenu = $derived(enLigne ? d.cases.revenu.montant : d.papier.revenu), abattement = $derived(enLigne ? d.cases.abattement.montant : d.papier.abattement);

  const pas = $derived.by((): Pas[] => {
    if (!avec) return [
      { titre: "Corriger le montant prérempli", texte: "Écrire le salaire seul. Les indemnités, souvent comprises dans le montant prérempli, ne se déclarent pas dans ce cas.", code: rev, valeur: revenu },
      { titre: "Ne pas écrire d'abattement", texte: "Cette année, il n'est pas avantageux.", code: abt, valeur: null }
    ];
    if (!enLigne) return [
      { titre: "Écrire le montant après abattement", texte: `Si un montant est déjà imprimé, le remplacer par celui-ci : sur papier, la soustraction n'est pas faite.${repas ? ` Il comprend ${repas} de repas fournis par les parents, moins l'abattement.` : ""}`, code: rev, valeur: revenu },
      { titre: "Écrire l'abattement", texte: "Il s'indique aussi, dans sa propre case.", code: abt, valeur: abattement }
    ];
    return [
      repas ? { titre: "Vérifier le montant prérempli", texte: `Il doit être proche de ${euros(d.avec.recu)}. Ce total comprend ${repas} de repas fournis par les parents, que le montant prérempli peut avoir oubliés : le corriger dans ce cas.`, code: rev, valeur: revenu }
        : { titre: "Vérifier le montant prérempli", texte: `Il doit être proche de ${euros(d.avec.recu)}, salaires et indemnités réunis. S'il est juste, ne pas y toucher. S'il est différent, comparer les fiches de paie avec la partie Mois.`, code: rev, valeur: revenu },
      { titre: "Écrire l'abattement", texte: "Dans le cadre prévu pour l'abattement forfaitaire. Ne pas le retirer du montant prérempli : le site fait la soustraction.", code: abt, valeur: abattement },
      { titre: "Vérifier le résultat", texte: "Montant imposable après abattement, à comparer avec celui du site.", valeur: d.avec.resteImposable }
    ];
  });

  async function prendre(p: Pas): Promise<void> {
    if (p.valeur === null) return;
    const fait = await copier(String(p.valeur));
    etat.message = { texte: fait ? `${nombre(p.valeur)} copié, pour la case ${p.code ?? ""}.` : `Copie impossible sur cet ordinateur. Montant à noter : ${nombre(p.valeur)}.` };
  }

  const report = $derived(reportDe(reglages(etat, b.annee), etat.dossier)), declarant = $derived(report.declarant);
  /** Une année peut réunir les deux : chaque revenu va alors dans sa case. */
  const employeur = $derived(report.employeur === "parents"
    ? `La case ${rev} vaut pour un salaire versé par des parents. Celui d'une crèche, d'une mairie ou d'un CCAS irait en ${declarant === 2 ? "1BJ" : "1AJ"}. L'abattement se note toujours en ${abt}.`
    : `La case ${rev} vaut pour un employeur comme une crèche, une mairie, un CCAS ou une association. Un salaire versé par des parents irait en ${declarant === 2 ? "1BA" : "1AA"}. L'abattement se note toujours en ${abt}.`);
  const voix = new Voix();
  $effect(() => voix.suivre());
  // Un autre choix rend faux ce qui est en train d'être lu.
  $effect(() => { void pas; return () => voix.arreter(); });
  const epeler = (c: string): string => c.split("").join(" ");
  const aLire = $derived(`Revenus de ${b.annee}, déclaration ${enLigne ? "en ligne" : "sur papier"}. ` + pas.map((p, i) => `Étape ${i + 1}. ${p.titre}. ${p.code ? `Case ${epeler(p.code)} : ` : ""}${p.valeur === null ? "laisser vide" : `${p.valeur} euros`}. ${p.texte}`).join(" "));
</script>

<div class="reglages">
  <Segment legende="Déclaration" legendeVisible valeur={choix.support} onchange={(v) => { choix.support = v; }} options={[{ valeur: "ligne", texte: "En ligne" }, { valeur: "papier", texte: "Sur papier" }]} />
  {#if b.declaree}<p>Déclarant {declarant}, comme le jour de la déclaration.</p>
  {:else}<Segment legende="Place de l'assistante maternelle sur la déclaration" legendeVisible valeur={declarant === 2 ? "2" : "1"} onchange={(v) => { const n = v === "2" ? 2 : 1; if (n === declarant) return; if (reglages(etat, b.annee).declarantDeclare === null) changerReglages(etat, { declarant: n }); else void preciser(etat, b.annee, { declarantDeclare: n }); }} options={[{ valeur: "1", texte: "Déclarant 1" }, { valeur: "2", texte: "Déclarant 2" }]} />{/if}
  {#if voix.possible}<div class="ecouter"><Bouton onclick={() => { if (voix.parle) voix.arreter(); else voix.lire(aLire, () => { etat.message = { texte: "La lecture à voix haute n'a pas fonctionné." }; }); }}>{voix.parle ? "Arrêter la lecture" : "Écouter"}</Bouton></div>{/if}
</div>
<ol>
  {#each pas as p, i (`${i}-${p.titre}`)}
    <li>
      <b class="numero" aria-hidden="true">{i + 1}</b>
      <div class="textes"><h3>{p.titre}</h3><p>{p.texte}</p></div>
      {#if p.code}
        <div class="report">
          <span class="case"><span class="code"><span class="lecteur">Case{" "}</span>{p.code}<span class="lecteur">{" : "}</span></span><span class={["valeur nombre", { rien: p.valeur === null }]}>{p.valeur === null ? "laisser vide" : nombre(p.valeur)}</span></span>
          {#if p.valeur !== null}<Bouton aria-label={`Copier le montant de la case ${p.code}`} onclick={() => { void prendre(p); }}>Copier</Bouton>{/if}
        </div>
      {:else if p.valeur !== null}<b class="resultat nombre">{euros(p.valeur)}</b>{/if}
    </li>
  {/each}
</ol>
<p class="petit doux">{employeur} Les montants s'écrivent en euros, sans centimes : chacun est arrondi, d'où parfois 1 € d'écart avec la partie Mois. Si le site ou le formulaire donne une autre consigne, c'est elle qui compte.</p>

<style>
  .reglages { display: flex; flex-wrap: wrap; align-items: end; gap: var(--e-3) var(--e-5); }
  .ecouter { margin-left: auto; }
  ol { list-style: none; margin: 0; padding: 0; }
  li { display: grid; grid-template-columns: 2rem minmax(0, 1fr) auto; gap: var(--e-2) var(--e-4); align-items: center; padding: .95rem 0; border-top: 1px solid var(--trait); }
  .numero { font-family: var(--police-titre); font-size: 1.4rem; }
  .textes { display: grid; gap: .15rem; max-width: 40rem; }
  .report { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-2); }
  .case { display: inline-grid; grid-template-columns: auto minmax(7.5rem, auto); align-items: stretch; border: 2px solid var(--encre); border-radius: .4rem; overflow: hidden; }
  .code { display: grid; place-content: center; padding: .45rem .75rem; background: var(--encre); color: var(--sur-encre); font-weight: 800; }
  .valeur { padding: .45rem .85rem; font-size: 1.2rem; font-weight: 800; text-align: right; }
  .rien { font-size: 1rem; font-weight: 600; }
  .resultat { font-size: 1.4rem; }
  @media (max-width: 58rem) { li { grid-template-columns: 2rem minmax(0, 1fr); } .report, .resultat { grid-column: 2; } .ecouter { margin-left: 0; } }
</style>
