<script lang="ts">
  /** La déclaration expliquée : ce qui manque, puis les montants à reporter, puis l'année figée une fois déclarée. */
  import { tick } from "svelte";
  import { employeurAPreciser, reportDe } from "../../core/annee.ts";
  import { declaration, estPrete, estProvisoire, type Montants } from "../../core/bilan.ts";
  import { tarifRepas } from "../../core/repas.ts";
  import { BarreAnnee, Bouton, Carte, Etiquette, Fenetre } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { montant, pluriel } from "../formats.ts";
  import { bouleverser } from "../saisie/jour/clics.ts";
  import Cases from "./Cases.svelte";
  import { choix } from "./choix.svelte.ts";
  import { declarer, preciser, rouvrir } from "./ecrire.ts";
  import { anneeEnCours, barre, bilanDe, euros, lignes, nombre, manque as manqueDe, reglages } from "./lecture.ts";
  import Manques from "./Manques.svelte";
  import SmicsUtilises from "./SmicsUtilises.svelte";

  const { etat, annee }: { etat: Etat; annee: number } = $props();
  const manque = $derived(manqueDe(etat, annee)), pret = $derived(estPrete(bilanDe(etat, annee, false)));
  /** Pas prête : seuls les mois clôturés comptent. */
  const report = $derived(reportDe(reglages(etat, annee), etat.dossier));
  const b = $derived(bilanDe(etat, annee, !pret)), d = $derived(declaration(b, report.declarant, report.employeur)), n = $derived(b.clotures.length);
  const finie = $derived(annee < anneeEnCours(etat)), avec = $derived(d?.choix === "avec"), provisoire = $derived(estProvisoire(b)), repas = $derived(!b.declaree && b.repas.aVerifier);
  /** Le détail des SMIC ne sert que si l'abattement compte dans la comparaison. */
  const smics = $derived(pret && !b.declaree && b.calcul.abattement > 0);
  const dire = (m: Montants): string => (m.abattement ? `abattement ${montant(m.abattement)}, ` : "sans abattement, ") + `imposable ${montant(m.resteImposable)}`;
  const reports = $derived(!d ? [] : choix.support === "ligne" ? [[d.cases.revenu.case, d.cases.revenu.montant], [d.cases.abattement.case, d.cases.abattement.montant]] as const : [[d.cases.revenu.case, d.papier.revenu], [d.cases.abattement.case, d.papier.abattement]] as const);
  // --- Employeur de cette année-là, s'il a pu changer depuis : demandé une fois par séance, avant de montrer les cases et de déclarer.
  const cle = $derived(`${annee} ${report.employeur ?? ""} ${etat.dossier.ficheEmployeur.type ?? ""}`), precisee = $derived(choix.precisees.includes(cle)), question = $derived(pret && !b.declaree && (choix.redemander === annee || (!precisee && employeurAPreciser(reglages(etat, annee), etat.dossier))));
  async function repondre(e: "collectivite" | "parents"): Promise<void> {
    if (attente) return;
    attente = true; bouleverser(); const fait = await preciser(etat, annee, { employeurDeclare: e }); attente = false;
    if (fait) { choix.precisees = [...choix.precisees, cle]; choix.redemander = null; }
    await reprendre(fait);
  }
  let demande = $state<"declarer" | "rouvrir" | null>(null), attente = $state(false), zone: HTMLElement | undefined = $state();

  function demander(e: "declarer" | "rouvrir"): void { bouleverser(); demande = e; }
  async function confirmer(): Promise<void> {
    if (attente || !demande) return;
    const quoi = demande; attente = true; bouleverser();
    const fait = await (quoi === "declarer" ? declarer(etat, annee) : rouvrir(etat, annee));
    attente = false; demande = null;
    if (fait) etat.message = { texte: quoi === "declarer" ? `Année ${annee} déclarée : ses montants sont gardés et ne changent plus.` : `Année ${annee} rouverte. Une correction ici est aussi à faire sur la déclaration.` };
    await reprendre(fait);
  }
  /** Le bouton pressé a disparu : le clavier et la lecture reprennent au titre. Après un échec, sur le bouton à presser de nouveau. */
  async function reprendre(reussi: boolean): Promise<void> {
    await tick(); await tick();
    const bouton = reussi ? null : zone?.querySelector<HTMLElement>("[data-geste]"), titre = zone?.querySelector("h2");
    if (bouton) { bouton.focus(); return; }
    if (titre) { titre.tabIndex = -1; titre.focus({ preventScroll: true }); titre.scrollIntoView({ block: "center" }); }
  }
</script>

{#snippet forfait()}
  <div class="avis"><p><b>Forfait repas {annee} à vérifier.</b> Le dernier connu, {montant(tarifRepas(reglages(etat, annee)).montant)} par enfant et par jour, a servi. Le comparer avec celui de {annee} sur impots.gouv.fr, et l'indiquer dans les Paramètres avant de déclarer.</p>
    <div><Bouton onclick={() => { demande = null; etat.versParametres("repas"); }}>Vérifier le forfait repas</Bouton></div></div>
{/snippet}
{#snippet reportes()}
  <dl class="nombre">{#each reports as [code, valeur] (code)}<div><dt>Case {code}</dt><dd>{valeur === null ? "laissée vide" : `${nombre(valeur)}\u00a0€`}</dd></div>{/each}{#if avec && d}<div><dt>Imposable après abattement</dt><dd>{euros(d.avec.resteImposable)}</dd></div>{/if}</dl>
{/snippet}
<div class="partie" bind:this={zone}>
  <Carte titre={`Déclaration ${annee + 1}, revenus de ${annee}`}>
    {#snippet actions()}{#if b.declaree}<Etiquette etat="declare" />{:else if !pret}<Etiquette etat="info" texte={finie ? "Pas encore prête" : "Année en cours"} />{/if}{/snippet}
    {#if b.declaree}<p>La déclaration est faite. Les montants gardés ce jour-là ne changent plus.</p>
    {:else if pret}<p>Les 12 mois sont clôturés. {b.sansInconnu ? "Les montants sont calculés avec l'abattement." : avec ? "Avec l'abattement, le montant imposable est le plus bas." : "Cette année, déclarer sans l'abattement donne le montant imposable le plus bas."} Les montants viennent des saisies : ils se vérifient avant d'être reportés.</p>
    {:else}
      <BarreAnnee {annee} mois={barre(lignes(etat, annee))} />
      <p>{pluriel(n, "mois clôturé", "mois clôturés")} sur 12. {finie ? "Les montants à reporter s'afficheront quand rien ne manquera plus." : `Rien à déclarer pour l'instant : la déclaration se fait une seule fois, au printemps ${annee + 1}.`}</p>
    {/if}

    {#if !pret && !n}<!-- aucun montant à montrer -->
    {:else if !d}<p class="alerte">Aucun montant ne peut être donné : un SMIC manque.</p>
    {:else if avec}
      <div class="equation" role="group" aria-label={!provisoire ? "Le calcul de l'année" : "Le calcul de l'année, provisoire"}>
        <div class="part"><span>Reçu{!provisoire ? "" : ", provisoire"}</span><b class="nombre">{euros(d.avec.recu)}</b><small>Salaires et indemnités{b.repas.nombre ? ", repas des parents compris" : ""}</small></div>
        <i role="img" aria-label="moins">−</i>
        <div class="part abattement"><span>Abattement{!provisoire || pret ? "" : " provisoire"}</span><b class="nombre">{euros(d.avec.abattement)}</b><small>Calculé avec les présences</small></div>
        <i role="img" aria-label="égale">=</i>
        <div class="part reste"><span>{!provisoire ? "Montant imposable" : "Imposable, provisoire"}</span><b class="nombre">{euros(d.avec.resteImposable)}</b><small>{pret ? "Ce qui compte pour l'impôt" : n > 1 ? `Pour les ${n} mois clôturés` : "Pour le mois clôturé"}</small></div>
      </div>
    {/if}

    {#if b.recalcul}
      <div class="avis">
        <p><b>Écart avec le calcul d'aujourd'hui.</b> Déclaré : {dire(b)}. Le même calcul donne maintenant : {dire(b.recalcul)}.</p>
        <p>Un SMIC corrigé ou une règle plus précise peut l'expliquer. Rien n'a été changé ici. Pour corriger, rouvrir l'année, puis corriger aussi la déclaration.</p>
      </div>
    {/if}
    {#if repas}{@render forfait()}{/if}
    {#if smics}
      <div class="smics"><div><h3>SMIC utilisés en {annee}</h3><SmicsUtilises {etat} {annee} /><p class="petit doux">À comparer d'un coup d'œil : le SMIC a-t-il changé à une autre date ?</p></div><Bouton onclick={() => etat.versParametres("smic")}>Ajouter un SMIC</Bouton></div>
    {/if}
    {#if question}
      <div class="avis question" role="group" aria-labelledby="qui-payait"><h3 id="qui-payait">En {annee}, qui payait le salaire ?</h3>
        <p>L'employeur a changé. La case de la déclaration dépend de celui de {annee}. Si les deux ont payé cette année-là, choisir celui dont les fiches de paie sont saisies ici : l'autre salaire va dans l'autre case.</p>
        <div class="rangee"><Bouton data-geste disabled={attente} onclick={() => { void repondre("collectivite"); }}>Une crèche, une mairie, un CCAS ou une association</Bouton><Bouton disabled={attente} onclick={() => { void repondre("parents"); }}>Des parents</Bouton></div></div>
    {:else if precisee && !b.declaree}
      <p>Salaire de {annee} payé par {report.employeur === "parents" ? "des parents" : "un organisme (crèche, mairie, CCAS ou association)"}. <Bouton genre="discret" aria-label={`Changer l'employeur de ${annee}`} onclick={() => { choix.redemander = annee; void reprendre(false); }}>Changer</Bouton></p>
    {/if}
    {#if d && pret && report.employeur === null}
      <div class="avis"><p><b>Employeur pas indiqué.</b> La case {d.cases.revenu.case} vaut pour une crèche, une mairie ou une association. Pour des parents, ce serait la case {report.declarant === 2 ? "1BA" : "1AA"}.</p>
        <div><Bouton onclick={() => etat.versParametres("personne")}>Indiquer l'employeur</Bouton></div></div>
    {/if}
    {#if d && pret && !question}<Cases {etat} {b} {d} />{/if}
  </Carte>

  {#if !pret}<Manques {etat} {annee} {manque} onfini={(reussi) => { void reprendre(reussi); }} />{/if}

  {#if d && (pret || n > 0)}
    <Carte titre={pret ? "Avec ou sans l'abattement" : "Avec ou sans l'abattement, provisoire"}>
      <div class="deux">
        {#each [{ nom: "Avec l'abattement", v: d.avec.resteImposable, bas: avec, texte: "Salaires et indemnités, moins l'abattement." }, { nom: "Sans l'abattement", v: d.sans?.resteImposable ?? null, bas: !avec, texte: d.sans ? "Salaires seuls : les indemnités ne se déclarent pas." : "Les indemnités seraient à retirer du net imposable." }] as c (c.nom)}
          <div class={["regime", { bas: c.bas && d.sans }]}><h3>{c.nom}</h3>{#if c.v === null}<b class="inconnu">Montant pas connu</b>{:else}<b class="nombre">{euros(c.v)}</b>{/if}<small>{c.texte}</small>{#if d.sans && c.bas && d.avec.resteImposable !== d.sans.resteImposable}<small class="choix">Montant imposable le plus bas</small>{/if}</div>
        {/each}
      </div>
      {#if d.sans}<p class="petit doux">Le choix se fait chaque année. {pret ? "Les montants à reporter correspondent au plus bas des deux." : "Il se décide une fois l'année complète."}</p>
      {:else}<p>Pour comparer, il faut la part des indemnités comprise dans le net imposable. Elle est écrite sur les fiches de paie. Sans elle, le logiciel ne peut pas dire quel choix est le meilleur : les montants à reporter sont ceux avec l'abattement.</p>{/if}
    </Carte>
  {/if}

  {#if pret && !question}
    <Carte titre="Heures supplémentaires exonérées">
      <p>Si la fiche de paie de décembre montre un cumul d'heures supplémentaires exonérées, son montant se déclare à part, case <b>{report.declarant === 2 ? "1HH" : "1GH"}</b>. Vérifier qu'il est prérempli, et qu'il n'est pas compté aussi dans la case {d?.cases.revenu.case ?? "1AJ"}.</p>
      <p class="petit doux">Ce logiciel ne connaît pas ce montant : il se lit sur la fiche de paie.</p>
    </Carte>
    <Carte titre={b.declaree ? "Corriger une année déclarée" : "Une fois la déclaration envoyée"}>
      {#if b.declaree}
        <p>L'année peut être rouverte. Toute correction faite ici est alors aussi à faire sur la déclaration, auprès des impôts.</p>
        <div><Bouton data-geste aria-haspopup="dialog" onclick={() => demander("rouvrir")}>Rouvrir l'année {annee}</Bouton></div>
      {:else if question}<p>Indiquer d'abord, plus haut, qui payait le salaire en {annee}.</p>
      {:else if finie}
        <p>La déclaration se fait au printemps {annee + 1}. Ce bouton n'envoie rien : il garde les montants et protège l'année contre les changements.</p>
        <div><Bouton genre="principal" gros data-geste aria-haspopup="dialog" onclick={() => demander("declarer")}>J'ai fait ma déclaration</Bouton></div>
      {:else}<p>La déclaration des revenus de {annee} se fera au printemps {annee + 1}.</p>{/if}
    </Carte>
  {/if}
  <p class="petit doux">Aide au calcul, à partir des présences et des fiches de paie saisies. L'assistante maternelle reste responsable de sa déclaration.</p>
</div>

<Fenetre ouverte={demande === "declarer"} titre={`Déclaration ${annee + 1} envoyée ?`} onfermer={() => { demande = null; }}>
  <p>L'année {annee} sera gardée avec ces montants, et ne pourra plus être modifiée :</p>
  {@render reportes()}
  {#if repas}{@render forfait()}{/if}
  {#if smics}<div><h3>SMIC utilisés</h3><SmicsUtilises {etat} {annee} /></div>{/if}
  <p class="doux">Rien n'est envoyé aux impôts par ce logiciel. L'année pourra être rouverte en cas de besoin.</p>
  {#snippet pied()}
    <Bouton onclick={() => { demande = null; }}>Pas encore</Bouton>
    <Bouton genre="principal" disabled={attente} onclick={() => { void confirmer(); }}>Oui, elle est envoyée</Bouton>
  {/snippet}
</Fenetre>
<Fenetre ouverte={demande === "rouvrir"} titre={`Rouvrir l'année ${annee} ?`} onfermer={() => { demande = null; }}>
  <p>Les montants déclarés ne seront plus gardés à part, et l'année redevient modifiable.</p>
  <p><b>Toute correction devra aussi être faite sur la déclaration.</b></p>
  {@render reportes()}
  {#snippet pied()}
    <Bouton onclick={() => { demande = null; }}>Annuler</Bouton>
    <Bouton genre="principal" disabled={attente} onclick={() => { void confirmer(); }}>Rouvrir l'année</Bouton>
  {/snippet}
</Fenetre>

<style>
  .partie { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-4); }
  .partie :global(h2:focus) { outline: none; }
  .equation { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr); gap: var(--e-3); align-items: center; }
  .part { display: grid; align-content: start; gap: .15rem; height: 100%; padding: .95rem 1.05rem; border: 0 solid; border-radius: var(--r-moyen); background: var(--surface-2); }
  .part > span { font-weight: 700; }
  .part > b, .regime > b { font-size: 1.7rem; line-height: 1.2; }
  .regime > .inconnu { font-size: 1.2rem; }
  .abattement { background: var(--encre); color: var(--sur-encre); }
  .reste { background: var(--ok-fond); }
  small { font-size: var(--t-petit); }
  i { font-style: normal; font-size: 2rem; font-weight: 700; line-height: 1; text-align: center; }
  .avis { display: grid; gap: var(--e-2); padding: .8rem 1rem; border: 2px solid var(--alerte); border-radius: var(--r-moyen); }
  .smics { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--e-3); padding: .8rem 1rem; border-radius: var(--r-moyen); background: var(--surface-2); }
  .alerte { color: var(--alerte); font-weight: 700; }
  .deux { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); gap: var(--e-3); }
  .regime { display: grid; align-content: start; gap: .15rem; padding: .95rem 1.05rem; border: 2px solid var(--trait); border-radius: var(--r-moyen); }
  .bas { border-color: var(--ok); background: var(--ok-fond); }
  .choix { color: var(--ok); font-weight: 700; }
  dl { margin: 0; display: grid; gap: var(--e-1); }
  dl div { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 0 var(--e-4); }
  dd { margin: 0; font-weight: 700; }
  @media (max-width: 58rem) { .equation { grid-template-columns: minmax(0, 1fr); } i { line-height: .7; } }
  @media (forced-colors: active) { .part { border-width: 1px; } }
</style>
