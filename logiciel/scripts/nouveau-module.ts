/** npm run nouveau-module -- <identifiant> "<Nom>" : copie docs/modele-module, prêt à modifier. */
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const [id, nom] = process.argv.slice(2), racine = fileURLToPath(new URL("..", import.meta.url));
const arreter = (t: string): never => { console.error(t); process.exit(1); };
if (!id || !nom) arreter('Écrire : npm run nouveau-module -- mon-module "Nom du module"');
if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id!)) arreter("Identifiant : minuscules sans accent, chiffres et tirets.");
if (/["`$\\<>{}]/.test(nom!)) arreter("Nom : sans guillemets ni signes spéciaux.");
const cible = join(racine, "src/modules", id!);
if (existsSync(cible)) arreter(`Le module « ${id} » existe déjà.`);
cpSync(join(racine, "docs/modele-module"), cible, { recursive: true });
const remplir = (d: string): void => { for (const f of readdirSync(d)) { const c = join(d, f); if (statSync(c).isDirectory()) remplir(c); else writeFileSync(c, readFileSync(c, "utf8").replaceAll("IDENTIFIANT", id!).replaceAll("NOM", nom!)); } };
remplir(cible);
console.log(`Créé : src/modules/${id}. Suite : docs/contribuer.md, étape 3.`);
