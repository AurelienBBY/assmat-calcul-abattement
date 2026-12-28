/** Jours montrés semaine par semaine. Avec le module « week-end », chaque semaine va jusqu'au dimanche : un accueil exceptionnel peut s'y noter. */
import { ajouterJours, bornesMois, datesEntre } from "../../../core/calendrier.ts";
import type { EtatSemaine } from "../../../core/mois.ts";
import { avecWeekend } from "../../situations.ts";
import type { MoisOuvert } from "../ouvert.svelte.ts";

export function semainesAffichees(o: MoisOuvert): readonly EtatSemaine[] {
  if (!avecWeekend(o.etat.dossier)) return o.semaines;
  const { premier, dernier } = bornesMois(o.annee, o.numero);
  return o.semaines.map((s) => { const dimanche = ajouterJours(s.lundi, 6); return { ...s, dates: datesEntre(s.lundi < premier ? premier : s.lundi, dimanche > dernier ? dernier : dimanche) }; });
}
