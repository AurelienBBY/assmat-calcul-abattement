<script lang="ts">
  /** Ce qui manque encore, avec un bouton qui y mène, puis la clôture. */
  import { facesManquantes } from "../../../core/accueil.ts";
  import type { PointHoraire } from "../../../core/controles.ts";
  import { accueilsRestants, cloturer, manquePourCloturer, type Point } from "../../../core/mois.ts";
  import type { DateIso } from "../../../core/types.ts";
  import { Bouton, Carte, Icone } from "../../composants/index.ts";
  import { dateLongue, montant, nomMois, pluriel } from "../../formats.ts";
  import FenetreFiche from "../fiche/FenetreFiche.svelte";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import { aVenir, bilanDe, inhabituel, nomDe, smicDouteux } from "./lecture.ts";

  const { ouvert, onenregistrer }: { ouvert: MoisOuvert; onenregistrer: (faire: () => boolean) => void } = $props();
  interface Ligne { cle: string; ton: "fait" | "manque" | "conseil"; titre: string; detail: string; bouton?: string; aller?: () => void }
  /** Au-delà, le bouton « Ouvrir » suffit : les jours sont signalés dans les présences. */
  const JOURS_MAX = 4;
  let fiche = $state(false);

  const vers = (jour: DateIso | null) => (): void => { ouvert.jour = jour; ouvert.etape = "presences"; };
  const salaire = (): void => { ouvert.etape = "salaire"; };
  const DEFAUTS: Record<PointHoraire["defaut"], string> = { "horaire-vide": "horaire à saisir", "arrivee-manquante": "arrivée manquante", "depart-manquant": "départ manquant", "depart-avant-arrivee": "départ avant l'arrivée", chevauchement: "horaires qui se chevauchent" };
  const dire = (p: Point): string => p.type === "jour-vide" ? "rien de noté" : `${p.ou === "reunion" ? "réunion" : nomDe(ouvert, p.qui)}, ${p.ou === "reunion" && p.defaut === "depart-avant-arrivee" ? "fin avant le début" : DEFAUTS[p.defaut]}`;

  const manque = $derived(manquePourCloturer(ouvert.mois, ouvert.ctx)), enCours = $derived(manque.some((m) => m.type === "mois-en-cours"));
  const restants = $derived(accueilsRestants(ouvert.mois, ouvert.ctx));
  const faces = $derived(facesManquantes(ouvert.etat.photos, ouvert.annee, ouvert.numero));
  const lignes = $derived.by((): Ligne[] => {
    const l: Ligne[] = [], a = (t: string) => manque.some((m) => m.type === t);
    const presences = (detail: string, jour: DateIso | null = null) => l.push({ cle: "presences", ton: "manque", titre: "Présences", detail, bouton: "Ouvrir", aller: vers(jour) });
    for (const m of manque) {
      if (m.type === "mois-en-cours") presences(restants.length && !aVenir(ouvert) ? `dernier accueil prévu ${dateLongue(restants.at(-1)!)}` : aVenir(ouvert) ? "à valider une fois le mois commencé" : "à valider à la fin du mois", restants.at(-1) ?? null);
      else if (m.type === "aucune-saisie") presences("rien n'est encore noté");
      else if (m.type === "presences-a-valider") presences("à relire avec la fiche papier", ouvert.semaines.find((s) => !s.relue)?.dates[0] ?? null);
      else if (m.type === "a-completer") {
        const par = new Map<DateIso, Point[]>(); for (const p of m.points) par.set(p.date, [...(par.get(p.date) ?? []), p]);
        const jours = [...par];
        const detail = `${pluriel(jours.length, "jour")} à compléter`;
        if (jours.length > JOURS_MAX) { presences(detail, jours[0]?.[0] ?? null); continue; }
        l.push({ cle: "presences", ton: "manque", titre: "Présences", detail });
        for (const [date, points] of jours) l.push({ cle: date, ton: "manque", titre: dateLongue(date), detail: points.map(dire).join(" ; "), bouton: "Compléter", aller: vers(date) });
      }
    }
    if (!l.length) l.push({ cle: "presences", ton: "fait", titre: "Présences", detail: "validées" });
    for (const [champ, titre] of [["netImposable", "Net imposable"], ["indemnites", "Indemnités"]] as const) {
      const v = ouvert.mois[champ], habituel = inhabituel(ouvert, champ), demande = a(champ === "netImposable" ? "net-imposable" : "indemnites");
      if (v === null && !demande) l.push({ cle: champ, ton: "fait", titre, detail: "comprises dans le net imposable" });
      else if (v === null) l.push({ cle: champ, ton: "manque", titre, detail: champ === "indemnites" ? "à saisir, 0 s'il n'y en a pas" : "à saisir", bouton: "Saisir", aller: salaire });
      else if (habituel !== null) l.push({ cle: champ, ton: "conseil", titre, detail: `${montant(v)}, contre environ ${montant(habituel)} les autres mois. La virgule est-elle bien placée ?`, bouton: "Vérifier", aller: salaire });
      else l.push({ cle: champ, ton: "fait", titre, detail: montant(v) });
    }
    const inconnu = bilanDe(ouvert).smicManquant;
    if (inconnu || smicDouteux(ouvert)) l.push({ cle: "smic", ton: "conseil", titre: `SMIC ${ouvert.annee}`, detail: inconnu ? "non connu : l'abattement n'est pas calculé. Le mois peut être clôturé, mais il faudra l'ajouter avant la déclaration" : "à vérifier : l'abattement reste provisoire. Le mois peut être clôturé", bouton: "Ouvrir les Paramètres", aller: () => ouvert.etat.versParametres("smic") });
    l.push(faces.length ? { cle: "fiche", ton: "conseil", titre: "Fiche de présence", detail: `${faces.length === 2 ? "photo" : `photo du ${faces[0]}`} à ajouter, facultative`, bouton: "Ajouter", aller: () => { fiche = true; } } : { cle: "fiche", ton: "fait", titre: "Fiche de présence", detail: "photo enregistrée" });
    return l;
  });
  function clore(): void {
    onenregistrer(() => ouvert.changer((m, ctx) => { const r = cloturer(m, ctx); return r.etat === "cloture" ? r.mois : m; }));
  }
</script>

<Carte titre={aVenir(ouvert) ? "Mois à venir" : enCours ? "Mois en cours" : "Avant de clôturer"}>
  <ul>
    {#each lignes as l (l.cle)}
      <li class={{ jour: l.cle.startsWith("20") }}>
        <span class={["marque", l.ton]} aria-hidden="true">{#if l.ton === "fait"}<Icone nom="valide" />{:else}{l.ton === "manque" ? "!" : "?"}{/if}</span>
        <span class="textes"><b>{l.titre}</b> <span class="doux">{l.detail}</span></span>
        {#if l.aller}<Bouton aria-label={`${l.bouton} : ${l.titre}`} onclick={l.aller}>{l.bouton}</Bouton>{/if}
      </li>
    {/each}
  </ul>
  {#if !manque.length}
    <div class="fin"><Bouton genre="principal" gros onclick={clore}>Clôturer {nomMois(ouvert.numero)}</Bouton><span class="petit doux">Le mois pourra être rouvert.</span></div>
  {:else if enCours}<p class="doux">{aVenir(ouvert) ? "La clôture sera possible une fois le mois commencé." : restants.length ? "La clôture sera possible dès qu'il ne restera plus d'accueil prévu." : "La clôture sera possible à la fin du mois."}</p>{/if}
</Carte>
<FenetreFiche {ouvert} ouverte={fiche} onfermer={() => { fiche = false; }} />

<style>
  ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: .6rem; }
  li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--e-3); align-items: center; min-height: var(--cible); }
  .jour { padding-left: 1.2rem; }
  .textes { display: grid; line-height: 1.35; }
  .textes b::first-letter { text-transform: uppercase; }
  .marque { display: grid; place-content: center; width: 1.9rem; height: 1.9rem; border-radius: 50%; border: 1px solid transparent; font-weight: 800; }
  .fait { background: var(--ok-fond); color: var(--ok); }
  .manque { background: var(--alerte); color: var(--surface); }
  .conseil { background: var(--surface-2); border-color: var(--trait-champ); }
  .fin { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-2) var(--e-4); }
  @media (forced-colors: active) { .marque { border-color: CanvasText; background: Canvas; color: CanvasText; } }
</style>
