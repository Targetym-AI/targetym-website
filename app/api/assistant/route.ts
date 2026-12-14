import { NextRequest, NextResponse } from 'next/server';
import { MESSAGE_INDISPONIBLE, PlafondAtteint, lireFil, repondre, type Transmettre } from '../../../lib/site/assistant/agent';
import { assistantActif, creerModele, envoiSimule } from '../../../lib/site/assistant/config';
import { adresseVisiteur, autoriser } from '../../../lib/site/assistant/plafonds';
import { buildChat } from '../../../lib/site/chatDemande';
import { isSameOrigin, readJsonBody } from '../../../lib/site/formValidation';
import { sendWithResend } from '../../../lib/site/resendSender';

/* Une réponse de l'assistant prend quelques secondes : marge pour un ou deux appels au modèle et l'envoi. */
export const maxDuration = 30;

/* Réponses de l'assistant de chat du site. Seules les pages du site l'appellent (même origine).
   Quand le visiteur a donné un email ou un téléphone pour être recontacté, sa demande part d'ici, aussitôt :
   même envoi Resend et mêmes destinataires que les autres formulaires (lib/lead-recipients.ts). */
export async function POST(req: NextRequest) {
  if (!assistantActif()) return NextResponse.json({ error: 'Introuvable.' }, { status: 404 });
  if (!isSameOrigin(req.headers)) return NextResponse.json({ error: 'Requête refusée.' }, { status: 403 });
  const creer = creerModele();
  if (!creer) return NextResponse.json({ reponse: MESSAGE_INDISPONIBLE, formulaire: null, demandeTransmise: false });

  const parsed = await readJsonBody(req, 100 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  const corps = parsed.value as Record<string, unknown> | null;
  const fil = lireFil(corps?.messages);
  if (!fil) return NextResponse.json({ error: 'Conversation invalide.' }, { status: 400 });
  const ip = adresseVisiteur(req.headers);
  if (!autoriser(`messages:${ip}`, 60, 3_600_000)) {
    return NextResponse.json({ error: 'Trop de messages, réessayez dans quelques minutes.' }, { status: 429 });
  }
  const transmettre: Transmettre = async (demande, conversation, correction) => {
    // Plafond des vrais envois seulement : un envoi simulé (essais sur préversion) n'écrit à personne.
    if (!envoiSimule() && !autoriser(`demandes:${ip}`, 5, 86_400_000)) throw new PlafondAtteint();
    const mail = buildChat(demande, conversation, { origine: 'conversation', correction });
    if (envoiSimule()) {
      console.info('[assistant de chat] e-mail simulé :', mail.subject, mail.replyTo ?? '(sans réponse)');
      return;
    }
    const { error } = await sendWithResend(mail);
    if (error) throw new Error('Resend', { cause: error });
  };
  try {
    return NextResponse.json(await repondre(fil, creer, new Date(), { transmettre, demandeTransmise: corps?.demandeTransmise === true }));
  } catch (err) {
    console.error('[assistant de chat]', err);
    return NextResponse.json({ reponse: MESSAGE_INDISPONIBLE, formulaire: null, demandeTransmise: false });
  }
}
