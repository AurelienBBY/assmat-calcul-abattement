/** Lecture à voix haute, seulement avec une voix française installée sur l'ordinateur : les autres passent par internet. */
export class Voix {
  #voix = $state.raw<SpeechSynthesisVoice | null>(null);
  parle = $state(false);
  get possible(): boolean { return this.#voix !== null; }

  /** À lancer dans un effet : rend de quoi tout arrêter en quittant l'écran. */
  suivre(): () => void {
    if (!("speechSynthesis" in window)) return () => {};
    // La liste arrive souvent après l'ouverture de la page.
    const chercher = (): void => { this.#voix = speechSynthesis.getVoices().find((v) => v.localService && /^fr\b/i.test(v.lang)) ?? null; };
    chercher();
    speechSynthesis.addEventListener("voiceschanged", chercher);
    return () => { speechSynthesis.removeEventListener("voiceschanged", chercher); this.arreter(); };
  }
  arreter(): void { if (this.parle) speechSynthesis.cancel(); this.parle = false; }
  lire(texte: string, onechec: () => void): void {
    if (!this.#voix) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texte);
    u.voice = this.#voix; u.lang = this.#voix.lang; u.rate = 0.92;
    u.onend = () => { this.parle = false; };
    u.onerror = (e) => { this.parle = false; if (e.error !== "canceled" && e.error !== "interrupted") onechec(); };
    this.parle = true;
    speechSynthesis.speak(u);
  }
}
