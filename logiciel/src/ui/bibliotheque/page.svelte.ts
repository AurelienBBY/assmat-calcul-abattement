/** Page de module ouverte. Une seule fenêtre pour tout le logiciel : elle s'ouvre par-dessus la page en cours, qui ne bouge pas. */
import { bouleverser } from "../saisie/jour/clics.ts";

class PageModule {
  id = $state<string | null>(null);
  /** Le second clic d'un double clic tomberait dans la fenêtre, ou à côté. */
  ouvrir(id: string): void { bouleverser(); this.id = id; }
}
export const pageModule = new PageModule();
