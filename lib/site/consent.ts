/* Choix de cookies du visiteur, gardé dans le navigateur. La mesure d'audience (Google
   Analytics et campagnes H&C) demande un accord : sans choix enregistré, elle reste coupée.
   v: 2 depuis l'ajout de Google : un accord v1 ne portait que sur les campagnes, il est redemandé.
   Le script de mesure lit ce choix par window.hcConsent et suit ses changements par
   l'événement « hc:consent », le même contrat que sur TATEA et OHADY. */

export type ConsentChoice = { v: 2; t: number; audience: boolean };
export type ConsentCategory = 'necessary' | 'audience';

export type ConsentApi = {
  get(): ConsentChoice | null;
  has(category: ConsentCategory): boolean;
  open(): void;
};

declare global {
  interface Window {
    hcConsent?: ConsentApi;
  }
}

export const CONSENT_KEY = 'targetym:consent';
// Six mois, la durée que la CNIL recommande pour conserver un choix avant de le redemander.
export const CONSENT_MAX_AGE = 183 * 24 * 60 * 60 * 1000;

export function readChoice(now = Date.now()): ConsentChoice | null {
  try {
    const saved = JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null');
    if (
      saved?.v === 2 &&
      typeof saved.t === 'number' &&
      typeof saved.audience === 'boolean' &&
      now - saved.t < CONSENT_MAX_AGE
    ) {
      return saved;
    }
    if (saved) localStorage.removeItem(CONSENT_KEY);
  } catch {}
  return null;
}

export function saveChoice(audience: boolean, now = Date.now()): ConsentChoice {
  const choice: ConsentChoice = { v: 2, t: now, audience };
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify(choice));
  } catch {
    // Stockage refusé : le choix vaut pour cette page seulement.
  }
  return choice;
}

export function allows(choice: ConsentChoice | null, category: ConsentCategory) {
  return category === 'necessary' || (category === 'audience' && choice?.audience === true);
}
