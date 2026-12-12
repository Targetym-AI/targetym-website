/* Un tour de conversation : le fil envoyé par la fenêtre de chat, la réponse du modèle, l'éventuel formulaire.
   L'appel au modèle est injecté (`Creer`) : la route branche l'API Anthropic, les contrôles un faux modèle. */
import type Anthropic from '@anthropic-ai/sdk';
import { CONSIGNES, OUTIL_FORMULAIRE, TYPES_DEMANDE, contexteOperateur, type TypeDemande } from './consignes';

export type Message = { role: 'user' | 'assistant'; content: string };
export type Formulaire = { type_demande: TypeDemande; besoin: string };
export type Resultat = { reponse: string; formulaire: Formulaire | null };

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
    const reponse = await creer({ system, messages, tools: [OUTIL_FORMULAIRE as Anthropic.Beta.Messages.BetaTool] });
    if (reponse.stop_reason === 'refusal') return { reponse: MESSAGE_INDISPONIBLE, formulaire: null };

    textes = reponse.content.filter((b) => b.type === 'text' && b.text?.trim()).map((b) => b.text as string);
    const appels = reponse.content.filter((b) => b.type === 'tool_use');
    if (reponse.stop_reason !== 'tool_use' || appels.length === 0) break;

    messages.push({ role: 'assistant', content: reponse.content as Anthropic.Beta.Messages.BetaContentBlockParam[] });
    const resultats: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = appels.map((appel) => {
      if (appel.name === 'proposer_formulaire') {
        const entree = (appel.input ?? {}) as Record<string, unknown>;
        const type = TYPES_DEMANDE.includes(entree.type_demande as TypeDemande) ? (entree.type_demande as TypeDemande) : 'autre';
        formulaire = { type_demande: type, besoin: String(entree.besoin ?? '').slice(0, 1500) };
        return { type: 'tool_result', tool_use_id: appel.id as string, content: 'Formulaire affiché sous ton message. Invite le visiteur, en une phrase, à le remplir.' };
      }
      return { type: 'tool_result', tool_use_id: appel.id as string, content: 'Outil inconnu.', is_error: true };
    });
    messages.push({ role: 'user', content: resultats });
  }

  const texte = textes.join('\n\n').trim();
  return {
    reponse: texte || (formulaire ? "Remplissez le formulaire ci-dessous : l'équipe vous recontactera." : MESSAGE_INDISPONIBLE),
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

/** Modèle factice, pour essayer la fenêtre en développement sans clé d'API (jamais en production). */
export const creerFactice: Creer = async ({ messages }) => {
  const dernier = messages[messages.length - 1];
  if (Array.isArray(dernier.content)) {
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: "Avec plaisir : remplissez le formulaire ci-dessous, l'équipe vous recontactera." }] };
  }
  const texte = String(dernier.content).toLowerCase();
  if (/(démo|demo|devis|rappel|contact)/.test(texte)) {
    return {
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: 'factice-1', name: 'proposer_formulaire', input: { type_demande: texte.includes('devis') ? 'devis' : 'demo', besoin: 'Je souhaite une démo de Targetym.' } }],
    };
  }
  return { stop_reason: 'end_turn', content: [{ type: 'text', text: "Réponse de test (modèle factice) : je peux vous renseigner sur Targetym et vous proposer d'être recontacté." }] };
};
