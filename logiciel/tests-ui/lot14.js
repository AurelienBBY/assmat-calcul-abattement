/** Le vrai App sur l'exemple, avec de quoi faire planter un module : `planter("totaux")`. */
import "./lot8.js"; // d'abord le logiciel : c'est lui qui charge les modules
import heures from "../src/modules/heures-sup/ecrans.ts";
import fiches from "../src/modules/fiches/ecrans.ts";
import semaine from "../src/modules/semaine/ecrans.ts";

const boum = () => { throw new Error("Panne voulue"); };
window.planter = (quoi) => { if (quoi === "notes") heures.notes.du = boum; else if (quoi === "points") fiches.points = boum; else if (quoi === "vue") semaine.vue.Ecran = boum; else heures[quoi] = boum; };
