/* Un tour de conversation : le fil envoyé par la fenêtre de chat, la réponse du modèle et, dès que le visiteur a
   donné ses coordonnées pour être recontacté, l'envoi immédiat de sa demande à l'équipe. L'appel au modèle (`Creer`)
   et l'envoi (`Transmettre`) sont injectés : la route branche l'API Anthropic et Resend, les contrôles des faux. */
import type Anthropic from '@anthropic-ai/sdk';
import { CHAT_SPEC } from '../chatDemande';
import { validateForm, type FieldSpec, type FormSpec } from '../formValidation';
import { CONSIGNES, OUTIL_DEMANDE, TYPES_DEMANDE, contexteOperateur, type TypeDemande } from './consignes';

export type Message = { role: 'user' | 'assistant'; content: string };
/** Coordonnées recueillies dans la conversation (vides si non données) ; aussi le contenu de la carte « Être recontacté ». */
export type Formulaire = { type_demande: TypeDemande; besoin: string; prenom: string; nom: string; entreprise: string; email: string; telephone: string };
/** `formulaire` : la carte à montrer quand l'envoi direct a échoué (le visiteur la renvoie d'un clic). */
export type Resultat = { reponse: string; formulaire: Formulaire | null; demandeTransmise: boolean };
/** Envoie la demande à l'équipe, ou lève une erreur (PlafondAtteint : trop de demandes depuis cette connexion). */
export type Transmettre = (demande: Formulaire, fil: Message[], correction: boolean) => Promise<void>;
export class PlafondAtteint extends Error {}

const normaliser = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ');
const chiffres = (t: string) => t.replace(/\D/g, '');
// Depuis la conversation, un email ou un téléphone suffit : le prénom est facultatif.
const SPEC_CONVERSATION: FormSpec = { ...CHAT_SPEC, prenom: { ...CHAT_SPEC.prenom, required: false } as FieldSpec };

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
  if (!d.email && !d.telephone) return { ok: false, erreur: "Ni e-mail ni téléphone : demande au visiteur l'un des deux." };
  if (d.email && !ecrit(d.email)) return { ok: false, erreur: "Cette adresse e-mail n'a pas été écrite telle quelle par le visiteur : recopie-la exactement ou redemande-la." };
  if (d.telephone && !chiffres(visiteur).includes(chiffres(d.telephone))) return { ok: false, erreur: "Ce numéro n'a pas été écrit tel quel par le visiteur : recopie-le exactement ou redemande-le." };
  // Prénom, nom ou entreprise que le visiteur n'a pas écrits : retirés, jamais envoyés.
  if (d.prenom && !ecrit(d.prenom)) d.prenom = '';
  if (d.nom && !ecrit(d.nom)) d.nom = '';
  if (d.entreprise && !ecrit(d.entreprise)) d.entreprise = '';
  const v = validateForm(SPEC_CONVERSATION, Object.fromEntries(Object.entries(d).filter(([, valeur]) => valeur)));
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

/** Sans `transmettre`, l'outil n'est pas proposé au modèle. `demandeTransmise` : une demande est déjà partie
    dans cette conversation (seul un envoi corrigé peut suivre, marqué comme tel). */
export async function repondre(
  conversation: Message[],
  creer: Creer,
  maintenant = new Date(),
  { transmettre, demandeTransmise = false }: { transmettre?: Transmettre; demandeTransmise?: boolean } = {},
): Promise<Resultat> {
  const outils = transmettre ? [OUTIL_DEMANDE as Anthropic.Beta.Messages.BetaTool] : [];
  const system: Anthropic.Beta.Messages.BetaTextBlockParam[] = [
    { type: 'text', text: CONSIGNES, cache_control: { type: 'ephemeral' } },
    { type: 'text', text: contexteOperateur(maintenant, { demandeTransmise }) },
  ];
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = conversation.map((m) => ({ role: m.role, content: m.content }));
  let textes: string[] = [];
  let formulaire: Formulaire | null = null;
  let transmise = false;

  for (let tour = 0; tour < MAX_TOURS_OUTILS; tour += 1) {
    let reponse: ReponseModele;
    try {
      reponse = await creer({ system, messages, tools: outils });
    } catch (err) {
      // Demande déjà partie : le visiteur doit le savoir, même si la phrase de confirmation n'a pas pu être écrite.
      if (transmise) return { reponse: "Votre demande est transmise à l'équipe Targetym, qui vous recontactera.", formulaire: null, demandeTransmise: true };
      throw err;
    }
    if (reponse.stop_reason === 'refusal') return { reponse: MESSAGE_INDISPONIBLE, formulaire: null, demandeTransmise: transmise };

    textes = reponse.content.filter((b) => b.type === 'text' && b.text?.trim()).map((b) => b.text as string);
    const appels = reponse.content.filter((b) => b.type === 'tool_use');
    if (reponse.stop_reason !== 'tool_use' || appels.length === 0) break;

    messages.push({ role: 'assistant', content: reponse.content as Anthropic.Beta.Messages.BetaContentBlockParam[] });
    const resultats: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
    for (const appel of appels) {
      const repondreOutil = (content: string, is_error = false) =>
        resultats.push({ type: 'tool_result', tool_use_id: appel.id as string, content, ...(is_error ? { is_error } : {}) });
      if (appel.name !== 'transmettre_demande' || !transmettre) { repondreOutil('Outil inconnu.', true); continue; }
      if (transmise) { repondreOutil('La demande vient déjà de partir : ne la renvoie pas.', true); continue; }
      const v = verifierDemande((appel.input ?? {}) as Record<string, unknown>, conversation);
      if (!v.ok) { repondreOutil(v.erreur, true); continue; }
      try {
        await transmettre(v.demande, conversation, demandeTransmise);
        transmise = true;
        formulaire = null;
        repondreOutil("Demande transmise à l'équipe. Confirme-le au visiteur en une phrase, en rappelant l'e-mail ou le numéro où l'équipe le recontactera.");
      } catch (err) {
        if (err instanceof PlafondAtteint) {
          repondreOutil("Trop de demandes envoyées aujourd'hui depuis cette connexion : rien n'a été transmis. Dis-le au visiteur en une phrase et invite-le à réessayer plus tard.", true);
        } else {
          console.error('[assistant de chat] envoi de la demande', err);
          formulaire = v.demande;
          repondreOutil("L'envoi a échoué : rien n'a été transmis. Dis au visiteur, en une phrase, de réessayer avec la carte affichée sous ton message (« Envoyer ma demande »).", true);
        }
      }
    }
    messages.push({ role: 'user', content: resultats });
  }

  const texte = textes.join('\n\n').trim();
  const repli = transmise
    ? "Votre demande est transmise à l'équipe Targetym, qui vous recontactera."
    : formulaire ? "L'envoi a échoué. Réessayez avec la carte ci-dessous." : MESSAGE_INDISPONIBLE;
  return { reponse: texte || repli, formulaire, demandeTransmise: transmise };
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
    Il demande les coordonnées pour une démo, puis transmet la demande dès qu'un email ou un numéro est écrit. */
export const creerFactice: Creer = async ({ messages }) => {
  const dernier = messages[messages.length - 1];
  if (Array.isArray(dernier.content)) {
    const erreur = dernier.content.some((b) => typeof b === 'object' && 'is_error' in b && b.is_error);
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: erreur ? 'Pouvez-vous vérifier vos coordonnées ?' : "Merci, votre demande est transmise : l'équipe vous recontactera." }] };
  }
  const texte = String(dernier.content);
  const email = texte.match(/[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}/i)?.[0];
  const telephone = texte.match(/\+?\d[\d .-]{7,}\d/)?.[0];
  if (email || telephone) {
    const prenom = texte.match(/(?:je suis|je m'appelle|moi c'est)\s+([A-Za-zÀ-ÿ-]+)/i)?.[1] ?? texte.match(/[A-ZÀ-Ý][a-zà-ÿ]+/)?.[0] ?? '';
    return {
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: 'factice-1', name: 'transmettre_demande', input: { type_demande: 'demo', besoin: 'Je souhaite une démo de Targetym.', prenom, email: email ?? '', telephone: telephone ?? '' } }],
    };
  }
  if (/(démo|demo|devis|rappel|contact)/i.test(texte)) {
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: "Avec plaisir. Quel est votre prénom, et votre email ou votre numéro de téléphone ?" }] };
  }
  return { stop_reason: 'end_turn', content: [{ type: 'text', text: "Réponse de test (modèle factice) : je peux vous renseigner sur Targetym et vous proposer d'être recontacté." }] };
};
