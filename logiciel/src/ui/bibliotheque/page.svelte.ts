/** Page de module ouverte. Une seule fenêtre pour tout le logiciel : elle s'ouvre par-dessus la page en cours, qui ne bouge pas. */
class PageModule { id = $state<string | null>(null); }
export const pageModule = new PageModule();
