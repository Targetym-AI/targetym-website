/* Un tour de conversation : le fil envoyé par la fenêtre de chat, la réponse du modèle, l'éventuelle carte
   de demande pré-remplie. L'appel au modèle est injecté (`Creer`) : la route branche l'API Anthropic, les
   contrôles un faux modèle. */
import type Anthropic from '@anthropic-ai/sdk';
import { CHAT_SPEC } from '../chatDemande';
import { validateForm } from '../formValidation';
import { CONSIGNES, OUTIL_DEMANDE, TYPES_DEMANDE, contexteOperateur, type TypeDemande } from './consignes';

export type Message = { role: 'user' | 'assistant'; content: string };
/** La carte que le visiteur vérifie puis envoie : coordonnées recueillies dans la conversation (vides si aucune). */
export type Formulaire = { type_demande: TypeDemande; besoin: string; prenom: string; nom: string; entreprise: string; email: string; telephone: string };
export type Resultat = { reponse: string; formulaire: Formulaire | null };

const normaliser = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ');
const chiffres = (t: string) => t.replace(/\D/g, '');

/** Coordonnées proposées par le modèle : valides, et écrites par le visiteur lui-même (jamais inventées). */
export function verifierDemande(entree: Record<string, unknown>, fil: Message[]): { ok: true; demande: Formulaire } | { ok: false; erreur: string } {
  const champ = (cle: string, max: number) => (typeof entree[cle] === 'string' ? (entree[cle] as string).trim().slice(0, max) : '');
  const d: Formulaire = {
    type_demande: TYPES_DEMANDE.includes(entree.type_demande as TypeDemande) ? (entree.type_demande as TypeDemande) : 'autre',
    besoin: champ('besoin', 1500), prenom: champ('prenom', 80), nom: champ('nom', 80),
    entreprise: champ('entreprise', 120), email: champ('email', 254), telephone: champ('telephone', 40),
  };
  const visiteur = fil.filter((m) => m.role === 'user').map((m) => m.content).join('\n');
  const ecrit = (valeur: string) => normaliser(visiteur).includes(normaliser(valeur));
  if (!d.prenom || !ecrit(d.prenom)) return { ok: false, erreur: "Le prénom n'a pas été écrit par le visiteur : ne l'invente pas, demande-le-lui." };
  if (!d.email && !d.telephone) return { ok: false, erreur: 'Ni e-mail ni téléphone : demande au visiteur l\'un des deux.' };
  if (d.email && !ecrit(d.email)) return { ok: false, erreur: "Cette adresse e-mail n'a pas été écrite telle quelle par le visiteur : recopie-la exactement ou redemande-la." };
  if (d.telephone && !chiffres(visiteur).includes(chiffres(d.telephone))) return { ok: false, erreur: "Ce numéro n'a pas été écrit tel quel par le visiteur : recopie-le exactement ou redemande-le." };
  if (d.nom && !ecrit(d.nom)) d.nom = '';
  if (d.entreprise && !ecrit(d.entreprise)) d.entreprise = '';
  const v = validateForm(CHAT_SPEC, Object.fromEntries(Object.entries(d).filter(([, valeur]) => valeur)));
  if (!v.ok) return { ok: false, erreur: `${v.error} Explique-le au visiteur en une phrase et redemande l'information.` };
  return { ok: true, demande: d };
}

type Bloc = { type: string; text?: string; id?: string; name?: string; input?: unknown };
export type ReponseModele = { content: Bloc[]; stop_reason: string | null };
export type Creer = (params: {
  system: Anthropic.Beta.Messages.BetaTextBlockParam[];
  messages: Anthropic.Beta.Messages.BetaMessageParam[];
  tools: Anthropic.Beta.Messages.BetaTool[];
}) => Promise<ReponseModele>;

export const MESSAGE_INDISPONIBLE =
  "Je ne peux pas répondre pour le moment. Utilisez « Être recontacté » ci-dessous : l'équipe Targetym vous répondra.";
const MAX_TOURS_OUTILS = 3;

export async function repondre(conversation: Message[], creer: Creer, maintenant = new Date()): Promise<Resultat> {
  const system: Anthropic.Beta.Messages.BetaTextBlockParam[] = [
    { type: 'text', text: CONSIGNES, cache_control: { type: 'ephemeral' } },
    { type: 'text', text: contexteOperateur(maintenant) },
  ];
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = conversation.map((m) => ({ role: m.role, content: m.content }));
  let textes: string[] = [];
  let formulaire: Formulaire | null = null;

  for (let tour = 0; tour < MAX_TOURS_OUTILS; tour += 1) {
    const reponse = await creer({ system, messages, tools: [OUTIL_DEMANDE as Anthropic.Beta.Messages.BetaTool] });
    if (reponse.stop_reason === 'refusal') return { reponse: MESSAGE_INDISPONIBLE, formulaire: null };

    textes = reponse.content.filter((b) => b.type === 'text' && b.text?.trim()).map((b) => b.text as string);
    const appels = reponse.content.filter((b) => b.type === 'tool_use');
    if (reponse.stop_reason !== 'tool_use' || appels.length === 0) break;

    messages.push({ role: 'assistant', content: reponse.content as Anthropic.Beta.Messages.BetaContentBlockParam[] });
    const resultats: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = appels.map((appel) => {
      if (appel.name === 'preparer_demande') {
        const v = verifierDemande((appel.input ?? {}) as Record<string, unknown>, conversation);
        if (!v.ok) return { type: 'tool_result', tool_use_id: appel.id as string, content: v.erreur, is_error: true };
        formulaire = v.demande;
        return { type: 'tool_result', tool_use_id: appel.id as string, content: 'Carte affichée sous ton message, pré-remplie. Invite le visiteur, en une phrase, à vérifier ses informations puis à cliquer sur « Envoyer ma demande ».' };
      }
      return { type: 'tool_result', tool_use_id: appel.id as string, content: 'Outil inconnu.', is_error: true };
    });
    messages.push({ role: 'user', content: resultats });
  }

  const texte = textes.join('\n\n').trim();
  return {
    reponse: texte || (formulaire ? 'Vérifiez vos informations ci-dessous, puis cliquez sur « Envoyer ma demande ».' : MESSAGE_INDISPONIBLE),
    formulaire,
  };
}

/** Fil reçu de la fenêtre : alterné, commençant et finissant par le visiteur, borné. */
export function lireFil(raw: unknown, maxMessages = 40, maxContenu = 2000): Message[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > maxMessages) return null;
  const fil: Message[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const m: unknown = raw[i];
    if (typeof m !== 'object' || m === null) return null;
    const { role, content } = m as Record<string, unknown>;
    const attendu = i % 2 === 0 ? 'user' : 'assistant';
    if (role !== attendu || typeof content !== 'string' || !content.trim() || content.length > maxContenu) return null;
    fil.push({ role: attendu, content });
  }
  return fil[fil.length - 1].role === 'user' ? fil : null;
}

/** Modèle factice, pour essayer la fenêtre en développement sans clé d'API (jamais en production).
    Il demande les coordonnées pour une démo, puis prépare la carte dès qu'un email ou un numéro est écrit. */
export const creerFactice: Creer = async ({ messages }) => {
  const dernier = messages[messages.length - 1];
  if (Array.isArray(dernier.content)) {
    const erreur = dernier.content.some((b) => typeof b === 'object' && 'is_error' in b && b.is_error);
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: erreur ? 'Pouvez-vous vérifier vos coordonnées ?' : 'Vérifiez vos informations ci-dessous, puis cliquez sur « Envoyer ma demande ».' }] };
  }
  const texte = String(dernier.content);
  const email = texte.match(/[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}/i)?.[0];
  const telephone = texte.match(/\+?\d[\d .-]{7,}\d/)?.[0];
  if (email || telephone) {
    const prenom = texte.match(/(?:je suis|je m'appelle|moi c'est)\s+([A-Za-zÀ-ÿ-]+)/i)?.[1] ?? texte.match(/[A-ZÀ-Ý][a-zà-ÿ]+/)?.[0] ?? '';
    return {
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: 'factice-1', name: 'preparer_demande', input: { type_demande: 'demo', besoin: 'Je souhaite une démo de Targetym.', prenom, email: email ?? '', telephone: telephone ?? '' } }],
    };
  }
  if (/(démo|demo|devis|rappel|contact)/i.test(texte)) {
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: "Avec plaisir. Quel est votre prénom, et votre email ou votre numéro de téléphone ?" }] };
  }
  return { stop_reason: 'end_turn', content: [{ type: 'text', text: "Réponse de test (modèle factice) : je peux vous renseigner sur Targetym et vous proposer d'être recontacté." }] };
};
