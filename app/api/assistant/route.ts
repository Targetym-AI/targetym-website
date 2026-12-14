import { NextRequest, NextResponse } from 'next/server';
import { MESSAGE_INDISPONIBLE, lireFil, repondre } from '../../../lib/site/assistant/agent';
import { assistantActif, creerModele } from '../../../lib/site/assistant/config';
import { adresseVisiteur, autoriser } from '../../../lib/site/assistant/plafonds';
import { isSameOrigin, readJsonBody } from '../../../lib/site/formValidation';

/* Une réponse de l'assistant prend quelques secondes : marge pour un ou deux appels au modèle. */
export const maxDuration = 30;

/* Réponses de l'assistant de chat du site. Seules les pages du site l'appellent (même origine). */
export async function POST(req: NextRequest) {
  if (!assistantActif()) return NextResponse.json({ error: 'Introuvable.' }, { status: 404 });
  if (!isSameOrigin(req.headers)) return NextResponse.json({ error: 'Requête refusée.' }, { status: 403 });
  const creer = creerModele();
  if (!creer) return NextResponse.json({ reponse: MESSAGE_INDISPONIBLE, formulaire: null });

  const parsed = await readJsonBody(req, 100 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  const fil = lireFil((parsed.value as Record<string, unknown> | null)?.messages);
  if (!fil) return NextResponse.json({ error: 'Conversation invalide.' }, { status: 400 });
  if (!autoriser(`messages:${adresseVisiteur(req.headers)}`, 60, 3_600_000)) {
    return NextResponse.json({ error: 'Trop de messages, réessayez dans quelques minutes.' }, { status: 429 });
  }
  try {
    return NextResponse.json(await repondre(fil, creer));
  } catch (err) {
    console.error('[assistant de chat]', err);
    return NextResponse.json({ reponse: MESSAGE_INDISPONIBLE, formulaire: null });
  }
}
