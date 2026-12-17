/* Emails des règles du support (bulle reliée à Chatwoot), envoyés par Resend comme les autres demandes du site :
   - « votre demande est prise en charge » au client, quand une personne de l'équipe prend la conversation ;
   - réponse de l'équipe au client qui a quitté la page sans la voir ;
   - trace de fin de conversation à l'équipe, et récapitulatif au client.
   Répondre à l'un de ces emails écrit à customer.success@agiltym.com. */
import { Resend } from 'resend';
import { escapeHtml } from '../../sanitize';
import { envoiDisponible, envoiSimule } from './config';
import type { MessageFil } from './chatwoot';

export type Courriel = { a: string[]; sujet: string; titre: string; corps: string };
export const ADRESSE_EQUIPE = process.env.CHAT_EMAIL_REPONSE || 'customer.success@agiltym.com';
/** Jamais une boîte reliée à Chatwoot : chaque trace y reviendrait comme une nouvelle demande. */
const destinatairesTrace = () => (process.env.CHAT_EMAIL_TRACE || 'sales@agiltym.com').split(',').map((s) => s.trim()).filter(Boolean);

/** Vrai si l'email est parti (ou écrit au journal, sur une préversion). Faux sans clé Resend : rien ne part. */
export async function envoyerCourriel(c: Courriel): Promise<boolean> {
  if (!envoiDisponible()) return false;
  if (envoiSimule()) {
    console.info('[support] e-mail simulé :', c.sujet, '->', c.a.join(', '));
    return true;
  }
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: 'Équipe Targetym <noreply@targetym.ai>', to: c.a, replyTo: ADRESSE_EQUIPE, subject: c.sujet, html: gabarit(c.titre, c.corps),
  });
  if (error) throw new Error('Resend', { cause: error });
  return true;
}

const heure = (d: Date) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Abidjan' }).format(d);
const p = (texte: string) => `<p style="margin:0 0 14px;line-height:1.5">${texte.split('\n').map((l) => escapeHtml(l)).join('<br>')}</p>`;
const objet = (t: string) => t.replace(/\s+/g, ' ').trim().slice(0, 80);
const gabarit = (titre: string, corps: string) =>
  `<!doctype html><html lang="fr"><body style="font-family:Arial,Helvetica,sans-serif;color:#111827;max-width:640px;margin:0 auto;padding:20px">`
  + `<h2 style="font-size:18px;margin:0 0 16px;color:#0c7a70">${escapeHtml(titre)}</h2>${corps}`
  + `<p style="color:#6b7280;font-size:12px;margin-top:28px">Targetym, édité par Agiltym.</p></body></html>`;

function fil(messages: MessageFil[]): string {
  if (messages.length === 0) return '<p><em>Conversation vide.</em></p>';
  return '<table style="border-collapse:collapse;width:100%;font-size:14px">' + messages.map((m) =>
    `<tr><td style="vertical-align:top;padding:6px 8px;color:#6b7280;white-space:nowrap">${escapeHtml(heure(m.date))}</td>`
    + `<td style="vertical-align:top;padding:6px 8px;font-weight:bold">${escapeHtml(m.auteur)}</td>`
    + `<td style="vertical-align:top;padding:6px 8px">${m.texte.split('\n').map((l) => escapeHtml(l)).join('<br>')}</td></tr>`).join('') + '</table>';
}
const bonjour = (nom: string) => (nom ? `Bonjour ${nom},` : 'Bonjour,');

export const courrielPriseEnCharge = ({ email, nom, numero }: { email: string; nom: string; numero: number }): Courriel => ({
  a: [email],
  sujet: 'Votre demande est prise en charge par Targetym',
  titre: 'Votre demande est prise en charge',
  corps: p(`${bonjour(nom)}\n\nUn membre de l'équipe Targetym prend en charge votre demande et vous répond dans le chat du site.\nSi vous avez quitté la page, répondez simplement à cet email.`)
    + p(`L'équipe Targetym\n(conversation n° ${numero})`),
});

export const courrielReponseNonVue = ({ email, nom, numero, messages }: { email: string; nom: string; numero: number; messages: MessageFil[] }): Courriel => ({
  a: [email],
  sujet: "L'équipe Targetym vous a répondu",
  titre: "L'équipe Targetym vous a répondu",
  corps: p(`${bonjour(nom)}\n\nVous aviez quitté le chat d'targetym.ai quand notre réponse est arrivée. La voici :`)
    + messages.map((m) => `<div style="border-left:3px solid #097c6f;padding:4px 0 4px 14px;margin:0 0 14px">${p(m.texte)}</div>`).join('')
    + p(`Pour continuer, répondez à cet email ou rouvrez le chat sur targetym.ai depuis le même appareil.\n\nL'équipe Targetym\n(conversation n° ${numero})`),
});

export function courrielTraceEquipe(d: {
  numero: number; contact: { nom: string; email: string; telephone: string; profil: string }; agent: string | null; resume: string; messages: MessageFil[]; lien: string;
}): Courriel {
  const traitee = d.agent ? `traitée par ${d.agent}` : "traitée par l'assistant";
  const lignes = [
    `Conversation n° ${d.numero}, ${traitee}.`,
    `Contact : ${[d.contact.nom || 'Visiteur', d.contact.email, d.contact.telephone].filter(Boolean).join(', ')}`,
    ...(d.contact.profil ? [`Profil (selon l'assistant) : ${d.contact.profil}`] : []),
    ...(d.resume ? [`Résumé de l'assistant : ${d.resume}`] : []),
    `Dans Chatwoot : ${d.lien}`,
  ];
  return { a: destinatairesTrace(), sujet: objet(`[Trace chat Targetym n° ${d.numero}] ${d.contact.nom || 'Visiteur'}, ${traitee}`), titre: `Chat Targetym n° ${d.numero}`, corps: p(lignes.join('\n')) + fil(d.messages) };
}

export const courrielTraceClient = ({ email, nom, numero, messages }: { email: string; nom: string; numero: number; messages: MessageFil[] }): Courriel => ({
  a: [email],
  sujet: 'Récapitulatif de votre conversation avec Targetym',
  titre: 'Récapitulatif de votre conversation',
  corps: p(`${bonjour(nom)}\n\nVoici le récapitulatif de votre conversation avec Targetym. Pour toute précision, répondez simplement à cet email.`)
    + fil(messages) + p(`L'équipe Targetym\n(conversation n° ${numero})`),
});
