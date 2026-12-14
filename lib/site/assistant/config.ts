/* Activation de l'assistant de chat.
   - NEXT_PUBLIC_ASSISTANT_ACTIF=oui : affiche la fenêtre et ouvre les routes. Sinon, rien n'existe pour le visiteur.
   - ANTHROPIC_API_KEY : clé dédiée à l'assistant (avec une limite de dépense dans la console Anthropic).
   - En développement seulement : ASSISTANT_MODELE=factice (réponses scriptées, sans clé) et
     ASSISTANT_ENVOI_FACTICE=oui (la demande est écrite dans le journal au lieu d'être envoyée).
   - Sur une préversion Vercel seulement : CHAT_ENVOI_SIMULE=oui (même chose, avec le vrai modèle). */
import Anthropic from '@anthropic-ai/sdk';
import { creerFactice, type Creer } from './agent';

export const MODELE = 'claude-opus-5-5';
const enDeveloppement = () => process.env.NODE_ENV !== 'production';

export function assistantActif(): boolean {
  return process.env.NEXT_PUBLIC_ASSISTANT_ACTIF === 'oui';
}

export function envoiFactice(): boolean {
  return enDeveloppement() && process.env.ASSISTANT_ENVOI_FACTICE === 'oui';
}

/** La demande est écrite dans le journal au lieu de partir : en développement (ASSISTANT_ENVOI_FACTICE=oui) ou sur
    une préversion Vercel (CHAT_ENVOI_SIMULE=oui, pour essayer le vrai modèle sans écrire à l'équipe). Jamais en production. */
export function envoiSimule(): boolean {
  return envoiFactice() || (process.env.VERCEL_ENV === 'preview' && process.env.CHAT_ENVOI_SIMULE === 'oui');
}

/** L'appel au modèle, ou null si l'assistant n'a pas de quoi répondre (pas de clé). */
export function creerModele(): Creer | null {
  if (enDeveloppement() && process.env.ASSISTANT_MODELE === 'factice') return creerFactice;
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const client = new Anthropic({ maxRetries: 1, timeout: 25_000 });
  return async ({ system, messages, tools }) =>
    client.beta.messages.create({
      model: MODELE,
      max_tokens: 4000,
      system,
      messages,
      tools,
      output_config: { effort: 'low' },
      // Si un filtre de sécurité refuse la réponse, l'API la refait sur le modèle de repli recommandé.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
}
