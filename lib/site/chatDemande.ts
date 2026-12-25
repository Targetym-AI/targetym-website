/* Demandes venues de l'assistant de chat du site.
   Quand le visiteur veut être recontacté, l'assistant lui demande ses coordonnées dans la conversation et transmet
   sa demande dès qu'il a un email ou un téléphone (app/api/assistant). Le visiteur peut aussi remplir lui-même la
   carte « Être recontacté » (app/api/chat-demande, accord coché). L'e-mail part par le même chemin que les
   autres formulaires publics : même envoi Resend, mêmes destinataires (lib/lead-recipients.ts), même
   échappement, même champ piège. Module pur : scripts/check-chat.ts le teste avec un faux envoi. */
import { escapeHtml } from '../sanitize';
import { isHoneypotFilled, validateForm, type FormSpec } from './formValidation';
import type { FormResult, LeadMail, SendLead } from './leadForms';

export const CHAT_TYPES = ['demo', 'devis', 'essai', 'rappel', 'question', 'compte_existant', 'autre'] as const;

const LIBELLES: Record<string, string> = {
  demo: 'Démo',
  devis: 'Devis',
  essai: 'Essai',
  rappel: 'Rappel',
  question: 'Question',
  compte_existant: 'Client existant',
  autre: 'Demande',
};

export const CHAT_SPEC: FormSpec = {
  prenom: { kind: 'text', label: 'Prénom', required: true, max: 80 },
  nom: { kind: 'text', label: 'Nom', required: false, max: 80 },
  entreprise: { kind: 'text', label: 'Entreprise', required: false, max: 120 },
  email: { kind: 'email', label: 'E-mail', required: false, max: 254 },
  telephone: { kind: 'phone', label: 'Téléphone', required: false, max: 40 },
  type_demande: { kind: 'enum', label: 'Type de demande', required: true, max: 20, values: CHAT_TYPES },
  besoin: { kind: 'multiline', label: 'Besoin', required: false, max: 1500 },
};

const MAX_MESSAGES = 60;
const MAX_CONTENU = 2000;
type Message = { role: 'user' | 'assistant'; content: string };

/** Le fil de la conversation, borné ; tout élément mal formé l'écarte entièrement (la demande part quand même). */
export function lireConversation(raw: unknown): Message[] {
  if (!Array.isArray(raw) || raw.length > MAX_MESSAGES) return [];
  const fil: Message[] = [];
  for (const m of raw) {
    if (typeof m !== 'object' || m === null) return [];
    const { role, content } = m as Record<string, unknown>;
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') return [];
    fil.push({ role, content: content.slice(0, MAX_CONTENU) });
  }
  return fil;
}

function ligne(texte: string, longueur = 60): string {
  return texte.replace(/\s+/g, ' ').trim().slice(0, longueur);
}

export function buildChat(
  d: Record<string, string>,
  fil: Message[],
  { origine = 'formulaire', correction = false }: { origine?: 'formulaire' | 'conversation'; correction?: boolean } = {},
): LeadMail {
  const qui = ligne([d.prenom, d.nom].filter(Boolean).join(' ')) || 'visiteur';
  const societe = ligne(d.entreprise || '', 40);
  const type = LIBELLES[d.type_demande] ?? 'Demande';
  const lignes = (libelle: string, valeur: string, fond: boolean) =>
    `<tr${fond ? ' style="background:#f9fafb;"' : ''}><td style="padding:8px;font-weight:bold;width:140px;">${libelle}</td><td style="padding:8px;">${escapeHtml(valeur || '—')}</td></tr>`;
  const conversation = fil
    .map((m) => `<p style="margin:0 0 10px;"><strong style="color:${m.role === 'user' ? '#111827' : '#066C6C'};">${m.role === 'user' ? 'Visiteur' : 'Assistant'} :</strong> <span style="white-space:pre-wrap;">${escapeHtml(m.content)}</span></p>`)
    .join('');
  return {
    replyTo: d.email || undefined,
    subject: `[Chat Targetym] ${correction ? 'Correction, ' : ''}${type} : ${qui}${societe ? ` (${societe})` : ''}`,
    html: `
        <div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
          <h2 style="color:#066C6C;">Nouvelle demande via l'assistant du site Targetym</h2>
          <p style="color:#6b7280;margin-top:0;">Type : ${escapeHtml(type)}. ${d.email ? 'Pour répondre au visiteur, utilisez « Répondre ».' : "Pas d'e-mail laissé : rappeler au téléphone."}</p>
          <table style="width:100%;border-collapse:collapse;">
            ${lignes('Nom', [d.prenom, d.nom].filter(Boolean).join(' '), false)}
            ${lignes('E-mail', d.email, true)}
            ${lignes('Téléphone', d.telephone, false)}
            ${lignes('Entreprise', d.entreprise, true)}
            ${lignes('Besoin', d.besoin || 'Voir la conversation ci-dessous.', false)}
          </table>
          ${conversation ? `<h3 style="color:#066C6C;font-size:16px;margin:20px 0 10px;">Conversation</h3><div style="background:#f9fafb;border-radius:8px;padding:16px;">${conversation}</div>` : ''}
          <p style="color:#6b7280;font-size:12px;margin-top:16px;">${origine === 'conversation' ? 'Coordonnées données par le visiteur dans la conversation, pour être recontacté.' : 'Coordonnées saisies par le visiteur dans le formulaire du chat, avec son accord.'}${correction ? ' Corrige une demande déjà envoyée dans la même conversation.' : ''} Non vérifiées.</p>
        </div>
      `,
  };
}

/** Valide puis envoie. Les champs vides sont retirés avant validation (un e-mail vide n'est pas une adresse invalide). */
export async function processChat(input: unknown, send: SendLead): Promise<FormResult> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { status: 400, body: { error: 'Données invalides.' } };
  }
  const { champs, conversation } = input as Record<string, unknown>;
  if (typeof champs !== 'object' || champs === null || Array.isArray(champs)) {
    return { status: 400, body: { error: 'Données invalides.' } };
  }
  // Un robot qui remplit le champ piège reçoit un succès, sans aucun envoi.
  if (isHoneypotFilled(champs)) return { status: 200, body: { success: true } };
  if ((champs as Record<string, unknown>).consentement !== true) {
    return { status: 400, body: { error: "Cochez la case pour accepter que l'équipe vous recontacte." } };
  }
  const nonVides = Object.fromEntries(
    Object.entries(champs as Record<string, unknown>).filter(([k, v]) => v !== '' && v !== null && k !== 'consentement'),
  );
  const checked = validateForm(CHAT_SPEC, nonVides);
  if (!checked.ok) return { status: 400, body: { error: checked.error } };
  const d = checked.data as Record<string, string>;
  if (!d.email && !d.telephone) return { status: 400, body: { error: 'Un e-mail ou un téléphone est requis.' } };
  const { error } = await send(buildChat(d, lireConversation(conversation)));
  if (error) throw new Error('send failed', { cause: error });
  return { status: 200, body: { success: true } };
}
