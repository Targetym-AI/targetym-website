/* Champs du formulaire d'accueil de la bulle : mêmes règles que sur ohady.net. */
export const CHAMP_PIEGE = 'site_web';
const CONTROLE = /[\u0000-\u001f\u007f\u2028\u2029]/;
export const EMAIL = /^[^\s@<>(),;:"\\[\]]{1,64}@[^\s@<>(),;:"\\[\]]+\.[^\s@<>(),;:"\\[\]]+$/;

export function texte(brut: unknown, max: number): string | null {
  if (brut === undefined || brut === null) return '';
  if (typeof brut !== 'string') return null;
  const v = brut.trim();
  return v.length > max || CONTROLE.test(v) ? null : v;
}
