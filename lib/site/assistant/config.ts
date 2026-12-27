/* Activation de l'assistant de chat.
   - NEXT_PUBLIC_ASSISTANT_ACTIF=oui : affiche la fenêtre et ouvre les routes. Sinon, rien n'existe pour le visiteur.
   - ANTHROPIC_API_KEY : clé dédiée à l'assistant (avec une limite de dépense dans la console Anthropic).
   - ASSISTANT_MODELE_IA : claude-sonnet-5-5 (par défaut) ou claude-haiku-5-5.
   - En développement seulement : ASSISTANT_MODELE=factice (réponses scriptées, sans clé) et
     ASSISTANT_ENVOI_FACTICE=oui (la demande est écrite dans le journal au lieu d'être envoyée).
   - Sur une préversion Vercel seulement : CHAT_ENVOI_SIMULE=oui (même chose, avec le vrai modèle). */
import Anthropic from '@anthropic-ai/sdk';
import { creerFactice, type Creer } from './agent';

/** Modèles permis pour l'assistant ; ASSISTANT_MODELE_IA en choisit un, Sonnet par défaut. `repli` : l'API sait refaire la
    réponse sur un autre modèle quand un filtre de sécurité la refuse (Haiku 5.5 ne le propose pas ; le refus reçoit
    alors le message d'indisponibilité, voir agent.ts). */
const MODELES = {
  'claude-sonnet-5-5': { repli: true },
  'claude-haiku-5-5': { repli: false },
} as const;
type NomModele = keyof typeof MODELES;
const choisi = process.env.ASSISTANT_MODELE_IA;
export const MODELE: NomModele = choisi && choisi in MODELES ? (choisi as NomModele) : 'claude-sonnet-5-5';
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

/** Les emails du support peuvent partir : clé Resend posée, ou envoi simulé. */
export function envoiDisponible(): boolean {
  return Boolean(process.env.RESEND_API_KEY) || envoiSimule();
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
      ...(MODELES[MODELE].repli ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    });
}
