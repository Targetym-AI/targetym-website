/* Liaison de la bulle du site avec Chatwoot : l'assistant répond d'abord, un humain peut reprendre la conversation.
   La bulle reste celle du site. Chaque conversation est enregistrée dans une boîte « API » de Chatwoot :
   - messages du visiteur : API publique de Chatwoot, identité du visiteur signée (HMAC) avec une clé gardée ici ;
   - réponses de l'assistant, passation, étiquettes, notes : API du compte, avec le jeton du robot de la boîte ;
   - réponses des humains : la fenêtre les reçoit en direct de Chatwoot, avec le jeton privé du visiteur.
   Inactif tant que toutes les variables CHATWOOT_* ne sont pas posées : le site garde alors son fonctionnement actuel.
   Module serveur seulement : clé d'identité et jeton du robot ne quittent jamais le serveur. */
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export type ConfigChatwoot = {
  url: string; urlPublique: string; compte: string; boiteId: number; boite: string;
  cleIdentite: string; jetonRobot: string; cleWebhook: string;
  /** Numéros des équipes Chatwoot qui reprennent la main : clients et prospects. */
  equipes: { support: number; sales: number };
};
/** Ce que la fenêtre garde de la conversation Chatwoot (le serveur la revérifie à chaque message). */
export type Session = { identifiant: string; sourceId: string; conversationId: number; jetonDirect: string };
export type Humain = { id: number; nom: string };
export type EtatConversation = {
  statut: string; boiteId: number; humain: Humain | null; etiquettes: string[];
  contact: { nom: string; email: string; telephone: string }; attributs: Record<string, unknown>;
  /** Dernière fois que le visiteur a eu la fenêtre ouverte sous les yeux (secondes, 0 si jamais). */
  vuLe: number;
};
export type MessageFil = { id: number; source: 'visiteur' | 'assistant' | 'humain'; auteur: string; texte: string; date: Date };

export class ErreurChatwoot extends Error {
  constructor(message: string, readonly statut: number) { super(message); }
}

export function configChatwoot(): ConfigChatwoot | null {
  const e = process.env;
  const boiteId = Number(e.CHATWOOT_BOITE_ID);
  const support = Number(e.CHATWOOT_EQUIPE_SUPPORT), sales = Number(e.CHATWOOT_EQUIPE_SALES);
  if (!e.CHATWOOT_URL || !e.CHATWOOT_COMPTE || !boiteId || !e.CHATWOOT_BOITE || !e.CHATWOOT_CLE_IDENTITE || !e.CHATWOOT_JETON_ROBOT || !e.CHATWOOT_CLE_WEBHOOK || !support || !sales) return null;
  return {
    url: e.CHATWOOT_URL.replace(/\/$/, ''),
    urlPublique: (e.NEXT_PUBLIC_CHATWOOT_URL || e.CHATWOOT_URL).replace(/\/$/, ''),
    compte: e.CHATWOOT_COMPTE, boiteId, boite: e.CHATWOOT_BOITE,
    cleIdentite: e.CHATWOOT_CLE_IDENTITE, jetonRobot: e.CHATWOOT_JETON_ROBOT, cleWebhook: e.CHATWOOT_CLE_WEBHOOK,
    equipes: { support, sales },
  };
}

/** Adresse du direct (ActionCable) que la fenêtre écoute pour recevoir les messages des humains. */
export const adresseDirect = (cfg: ConfigChatwoot) => `${cfg.urlPublique.replace(/^http/, 'ws')}/cable`;

export function cleWebhookValide(cfg: ConfigChatwoot, recue: string | null): boolean {
  if (!recue) return false;
  const a = Buffer.from(recue), b = Buffer.from(cfg.cleWebhook);
  return a.length === b.length && timingSafeEqual(a, b);
}

const empreinte = (cfg: ConfigChatwoot, identifiant: string) => createHmac('sha256', cfg.cleIdentite).update(identifiant).digest('hex');

async function requete<T = Record<string, unknown>>(cfg: ConfigChatwoot, chemin: string, { methode = 'GET', corps, robot = false }: { methode?: string; corps?: unknown; robot?: boolean } = {}): Promise<T> {
  const rep = await fetch(cfg.url + chemin, {
    method: methode,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(robot ? { api_access_token: cfg.jetonRobot } : {}) },
    body: corps === undefined ? undefined : JSON.stringify(corps),
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  const texte = await rep.text();
  if (!rep.ok) throw new ErreurChatwoot(`Chatwoot ${methode} ${chemin.replace(/contacts\/[^/]+/, 'contacts/…')} : HTTP ${rep.status}`, rep.status);
  return (texte ? JSON.parse(texte) : {}) as T;
}

const publique = (cfg: ConfigChatwoot) => `/public/api/v1/inboxes/${encodeURIComponent(cfg.boite)}`;
const compte = (cfg: ConfigChatwoot, conversationId: number) => `/api/v1/accounts/${cfg.compte}/conversations/${conversationId}`;

/** Nouveau visiteur : contact signé + conversation dans la boîte du site (le robot de la boîte la prend en charge).
    L'identifiant est tiré au hasard à chaque visite, jamais déduit de l'email : un email saisi sans vérification ne
    doit pas rattacher le visiteur au contact (et aux conversations) d'une autre personne. `attributs` : ajoutés à la
    conversation (formulaire d'accueil). */
export async function ouvrirSession(cfg: ConfigChatwoot, { nom, attributs = {} }: { nom: string; attributs?: Record<string, unknown> }): Promise<Session> {
  const identifiant = `visiteur-${randomUUID()}`;
  const identifier_hash = empreinte(cfg, identifiant);
  const contact = await requete<{ source_id: string; pubsub_token: string }>(cfg, `${publique(cfg)}/contacts`, {
    methode: 'POST', corps: { identifier: identifiant, identifier_hash, name: nom },
  });
  const conversation = await requete<{ id: number }>(cfg, `${publique(cfg)}/contacts/${contact.source_id}/conversations`, {
    methode: 'POST', corps: { identifier_hash },
  });
  // Gardé sur la conversation pour la trace de fin (les règles n'ont que le numéro de conversation).
  await requete(cfg, `${compte(cfg, conversation.id)}/custom_attributes`, {
    methode: 'POST', robot: true, corps: { custom_attributes: { ...attributs, session_visiteur: contact.source_id, identifiant_visiteur: identifiant, origine: 'bulle du site' } },
  });
  return { identifiant, sourceId: contact.source_id, conversationId: conversation.id, jetonDirect: contact.pubsub_token };
}

/** Session renvoyée par la fenêtre : forme seulement ; l'appartenance est vérifiée par Chatwoot au premier appel. */
export function lireSession(brut: unknown): Session | null {
  if (typeof brut !== 'object' || brut === null) return null;
  const s = brut as Record<string, unknown>;
  const ok = typeof s.identifiant === 'string' && /^visiteur-[0-9a-f-]{36}$/.test(s.identifiant)
    && typeof s.sourceId === 'string' && /^[\w-]{8,64}$/.test(s.sourceId)
    && Number.isInteger(s.conversationId) && (s.conversationId as number) > 0
    && typeof s.jetonDirect === 'string' && /^[\w-]{8,64}$/.test(s.jetonDirect);
  return ok ? (s as unknown as Session) : null;
}

/** Le visiteur a la fenêtre sous les yeux : sert au relais par email (une réponse déjà vue n'est pas renvoyée). */
export async function marquerVu(cfg: ConfigChatwoot, s: Session): Promise<void> {
  await requete(cfg, `${publique(cfg)}/contacts/${s.sourceId}/conversations/${s.conversationId}/update_last_seen`, {
    methode: 'POST', corps: { identifier_hash: empreinte(cfg, s.identifiant) },
  });
}

/** Message du visiteur, par l'API publique : Chatwoot refuse si la conversation n'est pas la sienne. */
export async function messageVisiteur(cfg: ConfigChatwoot, s: Session, texte: string): Promise<void> {
  await requete(cfg, `${publique(cfg)}/contacts/${s.sourceId}/conversations/${s.conversationId}/messages`, {
    methode: 'POST', corps: { content: texte, identifier_hash: empreinte(cfg, s.identifiant) },
  });
}

type ConversationBrute = {
  status: string; inbox_id: number; labels?: string[]; custom_attributes?: Record<string, unknown>; contact_last_seen_at?: number;
  meta?: {
    assignee?: { id: number; available_name?: string; name?: string } | null; assignee_type?: string;
    sender?: { name?: string; email?: string; phone_number?: string };
  };
};

export async function lireEtat(cfg: ConfigChatwoot, conversationId: number): Promise<EtatConversation> {
  const c = await requete<ConversationBrute>(cfg, compte(cfg, conversationId), { robot: true });
  // Pendant que le robot répond, Chatwoot le donne comme « assigné » : seule une personne compte comme humain.
  const a = c.meta?.assignee_type === 'User' ? c.meta.assignee : null;
  return {
    statut: c.status, boiteId: c.inbox_id, etiquettes: c.labels ?? [], attributs: c.custom_attributes ?? {},
    humain: a ? { id: a.id, nom: a.available_name || a.name || "l'équipe" } : null,
    vuLe: c.contact_last_seen_at ?? 0,
    contact: { nom: c.meta?.sender?.name ?? '', email: c.meta?.sender?.email ?? '', telephone: c.meta?.sender?.phone_number ?? '' },
  };
}

export async function messageRobot(cfg: ConfigChatwoot, conversationId: number, texte: string, { prive = false } = {}): Promise<void> {
  await requete(cfg, `${compte(cfg, conversationId)}/messages`, {
    methode: 'POST', robot: true,
    corps: { content: texte, message_type: 'outgoing', private: prive },
  });
}

export async function ajouterEtiquettes(cfg: ConfigChatwoot, conversationId: number, actuelles: string[], nouvelles: string[]): Promise<void> {
  const toutes = Array.from(new Set([...actuelles, ...nouvelles]));
  if (toutes.length !== actuelles.length) await requete(cfg, `${compte(cfg, conversationId)}/labels`, { methode: 'POST', robot: true, corps: { labels: toutes } });
}

/** Les attributs de conversation sont remplacés en bloc : on repart toujours des actuels. */
export async function majAttributs(cfg: ConfigChatwoot, conversationId: number, actuels: Record<string, unknown>, ajouts: Record<string, unknown>): Promise<void> {
  await requete(cfg, `${compte(cfg, conversationId)}/custom_attributes`, { methode: 'POST', robot: true, corps: { custom_attributes: { ...actuels, ...ajouts } } });
}

export async function assigner(cfg: ConfigChatwoot, conversationId: number, personneId: number): Promise<void> {
  await requete(cfg, `${compte(cfg, conversationId)}/assignments`, { methode: 'POST', robot: true, corps: { assignee_id: personneId } });
}

export async function affecterEquipe(cfg: ConfigChatwoot, conversationId: number, equipeId: number): Promise<void> {
  await requete(cfg, `${compte(cfg, conversationId)}/assignments`, { methode: 'POST', robot: true, corps: { team_id: equipeId } });
}

export async function majPriorite(cfg: ConfigChatwoot, conversationId: number, priorite: 'urgent' | 'high' | 'medium' | 'low'): Promise<void> {
  await requete(cfg, `${compte(cfg, conversationId)}/toggle_priority`, { methode: 'POST', robot: true, corps: { priority: priorite } });
}

/** `open` : la conversation est à l'équipe ; `pending` : elle est à l'assistant. */
export async function majStatut(cfg: ConfigChatwoot, conversationId: number, statut: 'open' | 'pending'): Promise<void> {
  await requete(cfg, `${compte(cfg, conversationId)}/toggle_status`, { methode: 'POST', robot: true, corps: { status: statut } });
}

/** Coordonnées sur la fiche contact (API publique). Un email déjà pris par un autre contact ou un numéro hors
    format international est refusé par Chatwoot : la note interne les garde de toute façon. */
export async function majContact(cfg: ConfigChatwoot, s: Session, champs: { nom?: string; email?: string; telephone?: string }): Promise<boolean> {
  const corps: Record<string, string> = { identifier: s.identifiant, identifier_hash: empreinte(cfg, s.identifiant) };
  if (champs.nom) corps.name = champs.nom;
  if (champs.email) corps.email = champs.email;
  if (champs.telephone && /^\+\d{8,15}$/.test(champs.telephone.replace(/[\s.-]/g, ''))) corps.phone_number = champs.telephone.replace(/[\s.-]/g, '');
  try {
    await requete(cfg, `${publique(cfg)}/contacts/${s.sourceId}`, { methode: 'PATCH', corps });
    return true;
  } catch (err) {
    console.warn('[assistant de chat] fiche contact non mise à jour', err instanceof Error ? err.message : err);
    return false;
  }
}

/** Fil public de la conversation (sans les notes internes) : trace de fin, relais par email, retour du visiteur.
    Chatwoot refuse si la conversation n'appartient pas à ce visiteur. */
export async function lireMessages(cfg: ConfigChatwoot, session: { sourceId: string; identifiant: string }, conversationId: number): Promise<MessageFil[]> {
  const params = new URLSearchParams({ identifier_hash: empreinte(cfg, session.identifiant) });
  const rep = await requete<unknown>(cfg, `${publique(cfg)}/contacts/${session.sourceId}/conversations/${conversationId}/messages?${params}`);
  const brut = (Array.isArray(rep) ? rep : ((rep as { payload?: unknown[] }).payload ?? [])) as Array<{
    id?: number; content?: string; message_type?: number; private?: boolean; created_at?: number; sender?: { type?: string; name?: string; available_name?: string };
  }>;
  return brut
    .filter((m) => (m.message_type === 0 || m.message_type === 1) && !m.private && m.content?.trim())
    .map((m) => {
      const source = m.message_type === 0 ? 'visiteur' : m.sender?.type === 'agent_bot' ? 'assistant' : 'humain';
      return {
        id: m.id ?? 0, source,
        auteur: source === 'visiteur' ? 'Visiteur' : source === 'assistant' ? 'Assistant' : (m.sender?.available_name || m.sender?.name || "L'équipe"),
        texte: m.content as string,
        date: new Date((m.created_at ?? 0) * 1000),
      };
    });
}

/** Horaires de l'équipe : du lundi au vendredi, de 8 h à 18 h, heure d'Abidjan (GMT), comme la boîte dans Chatwoot.
    ASSISTANT_EQUIPE_DISPONIBLE=oui|non force la réponse, hors production seulement (essais). */
export function equipeDisponible(maintenant: Date): boolean {
  const force = process.env.VERCEL_ENV === 'production' ? undefined : process.env.ASSISTANT_EQUIPE_DISPONIBLE;
  if (force === 'oui' || force === 'non') return force === 'oui';
  const jour = maintenant.getUTCDay(), heure = maintenant.getUTCHours();
  return jour >= 1 && jour <= 5 && heure >= 8 && heure < 18;
}
