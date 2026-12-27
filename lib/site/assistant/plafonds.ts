/* Plafonds en mémoire, par instance : sur Vercel, chaque instance de fonction a les siens. C'est un frein,
   pas un mur ; le vrai plafond de dépense est celui de la clé Anthropic (limite mensuelle dans la console). */
const traces = new Map<string, number[]>();

export function autoriser(cle: string, maximum: number, fenetreMs: number, maintenant = Date.now()): boolean {
  const recents = (traces.get(cle) ?? []).filter((t) => t > maintenant - fenetreMs);
  if (recents.length >= maximum) {
    traces.set(cle, recents);
    return false;
  }
  recents.push(maintenant);
  traces.set(cle, recents);
  if (traces.size > 5000) traces.clear(); // borne mémoire : une instance ne garde pas l'historique indéfiniment
  return true;
}

/** Adresse du visiteur derrière le proxy de Vercel. */
export function adresseVisiteur(headers: { get(nom: string): string | null }): string {
  return headers.get('x-forwarded-for')?.split(',')[0]?.trim() || headers.get('x-real-ip') || 'inconnue';
}
