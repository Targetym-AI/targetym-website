import { configChatwoot } from '@/lib/site/assistant/chatwoot';
import { assistantActif } from '@/lib/site/assistant/config';
import { CHAMP_PIEGE, EMAIL, texte } from '@/lib/site/assistant/saisie';
import { adresseVisiteur, autoriser } from '@/lib/site/assistant/plafonds';
import { ouvrirAvecFormulaire } from '@/lib/site/assistant/support';
import { isSameOrigin } from '@/lib/site/formValidation';

const refus = (error: string, status = 400) => Response.json({ error }, { status });

/* Formulaire d'accueil du mode support : obligatoire avant de pouvoir écrire. Crée la fiche contact et la conversation
   dans Chatwoot, puis renvoie à la fenêtre de quoi poursuivre. Si Chatwoot ne répond pas, la conversation continue
   sans enregistrement (chatwoot: null) : le visiteur ne reste jamais sans réponse. */
export async function POST(request: Request) {
  const cfg = configChatwoot();
  if (!assistantActif() || !cfg) return refus('Introuvable.', 404);
  if (!isSameOrigin(request.headers)) return refus('Requête refusée.', 403);
  const brut = await request.text().catch(() => '');
  if (brut.length > 10 * 1024) return refus('Requête trop volumineuse.', 413);
  let corps: Record<string, unknown>;
  try { corps = (JSON.parse(brut) ?? {}) as Record<string, unknown>; } catch { return refus('Données invalides.'); }
  if (typeof corps[CHAMP_PIEGE] === 'string' && corps[CHAMP_PIEGE]) return refus('Requête refusée.');
  if (corps.consentement !== true) return refus('Cochez la case pour accepter les conditions.');
  const nom = texte(corps.nom, 120), email = texte(corps.email, 254), telephone = texte(corps.telephone, 40);
  if (nom === null || email === null || telephone === null) return refus('Données invalides.');
  if (!nom) return refus('Indiquez votre nom.');
  // Format seulement : une adresse personnelle est acceptée.
  if (!EMAIL.test(email)) return refus('Adresse e-mail invalide.');
  if (telephone && telephone.replace(/\D/g, '').length < 8) return refus('Numéro de téléphone invalide.');
  if (!autoriser(`accueil:${adresseVisiteur(request.headers)}`, 10, 3_600_000)) {
    return refus('Trop de conversations ouvertes, réessayez dans quelques minutes.', 429);
  }
  try {
    return Response.json({ chatwoot: await ouvrirAvecFormulaire(cfg, { nom, email, telephone }) });
  } catch (err) {
    console.error('[assistant de chat] Chatwoot indisponible, conversation sans enregistrement', err);
    return Response.json({ chatwoot: null });
  }
}
