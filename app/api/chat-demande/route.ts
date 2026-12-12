import { NextRequest, NextResponse } from 'next/server';
import { cleValide, processChat } from '../../../lib/site/chatDemande';
import { readJsonBody } from '../../../lib/site/formValidation';
import { sendWithResend } from '../../../lib/site/resendSender';

/* Demandes de l'assistant de chat, appelées par son service (serveur à serveur), jamais par un navigateur.
   Inactive tant que CHAT_DEMANDE_SECRET n'est pas défini : la route répond alors 404. */
export async function POST(req: NextRequest) {
  const secret = process.env.CHAT_DEMANDE_SECRET;
  if (!secret) return NextResponse.json({ error: 'Introuvable.' }, { status: 404 });
  if (!cleValide(req.headers.get('x-chat-secret'), secret)) {
    return NextResponse.json({ error: 'Requête refusée.' }, { status: 401 });
  }
  const parsed = await readJsonBody(req, 64 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  try {
    const { status, body } = await processChat(parsed.value, sendWithResend);
    return NextResponse.json(body, { status });
  } catch (err) {
    console.error('[assistant de chat]', err);
    return NextResponse.json({ error: "Erreur lors de l'envoi de la demande." }, { status: 500 });
  }
}
