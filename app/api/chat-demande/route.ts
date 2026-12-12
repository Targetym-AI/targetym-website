import { NextRequest, NextResponse } from 'next/server';
import { processChat } from '../../../lib/site/chatDemande';
import { assistantActif, envoiFactice } from '../../../lib/site/assistant/config';
import { adresseVisiteur, autoriser } from '../../../lib/site/assistant/plafonds';
import { handleFormRequest, type SendLead } from '../../../lib/site/leadForms';
import { sendWithResend } from '../../../lib/site/resendSender';

/* En développement, avec ASSISTANT_ENVOI_FACTICE=oui : la demande va au journal au lieu de partir. */
const envoiAuJournal: SendLead = async (mail) => {
  console.info('[assistant de chat] e-mail non envoyé (développement) :', mail.subject, mail.replyTo ?? '(sans réponse)');
  return {};
};

/* Formulaire « Être recontacté » de l'assistant de chat : mêmes contrôles et même envoi que les autres formulaires. */
export async function POST(req: NextRequest) {
  if (!assistantActif()) return NextResponse.json({ error: 'Introuvable.' }, { status: 404 });
  if (!autoriser(`demandes:${adresseVisiteur(req.headers)}`, 5, 86_400_000)) {
    return NextResponse.json({ error: "Trop de demandes envoyées aujourd'hui depuis cette connexion." }, { status: 429 });
  }
  const { status, body } = await handleFormRequest(
    req, processChat, envoiFactice() ? envoiAuJournal : sendWithResend, "Erreur lors de l'envoi de la demande.",
  );
  return NextResponse.json(body, { status });
}
