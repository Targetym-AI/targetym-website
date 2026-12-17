/* Mode support : bulle du site reliée à Chatwoot, formulaire d'accueil obligatoire.
   1. Le visiteur remplit le formulaire : fiche contact et conversation sont créées dans Chatwoot (ouvrirAvecFormulaire).
   2. Chaque message est enregistré dans Chatwoot. Tant que la conversation est « en attente », l'assistant répond (au nom
      du robot), comprend la demande, puis la confie à une équipe : Sales pour un prospect, Support Targetym sinon. La
      conversation s'ouvre pour l'équipe et l'assistant se tait (tourAvecChatwoot).
   3. Règles appelées par Chatwoot (app/api/assistant/chatwoot) : première réponse -> assignation ; prise en charge ->
      email au client ; réponse non vue au bout de 10 minutes -> email au client ; clôture -> trace par email.
   Les emails au client ne partent que si une personne de l'équipe a pris la conversation : l'adresse vient d'un
   formulaire sans vérification, elle ne doit pas servir à envoyer à un tiers un texte écrit par n'importe qui. */
import { repondreSupport, type Creer, type Message, type Passation } from './agent';
import {
  ErreurChatwoot, adresseDirect, affecterEquipe, ajouterEtiquettes, assigner, equipeDisponible, lireEtat, lireMessages, lireSession, majAttributs,
  majContact, majPriorite, majStatut, marquerVu, messageRobot, messageVisiteur, ouvrirSession,
  type ConfigChatwoot, type EtatConversation, type MessageFil, type Session,
} from './chatwoot';
import { envoiDisponible } from './config';
import type { MotifReprise, Profil, Urgence } from './consignes';
import { courrielPriseEnCharge, courrielReponseNonVue, courrielTraceClient, courrielTraceEquipe, envoyerCourriel } from './courriels';

const ETIQUETTE_MOTIF: Record<MotifReprise, string | null> = {
  demande_humain: null, incident: 'support', acces_compte: 'acces-compte', configuration_essai: 'support', facturation: 'facturation',
  reclamation: 'reclamation', besoin_commercial: 'essai', sans_reponse: 'support', autre: null,
};
const PRIORITE: Record<Urgence, 'urgent' | 'medium' | 'low'> = { haute: 'urgent', normale: 'medium', basse: 'low' };
const LIBELLE_PROFIL: Record<Profil, string> = { client: 'client', prospect: 'prospect', inconnu: 'non déterminé' };

/** Formulaire d'accueil, déjà validé par la route. Le nom est libre (un ou plusieurs mots). */
export type FormulaireAccueil = { nom: string; email: string; telephone: string };
/** `parEmail` : une réponse arrivée après le départ du visiteur lui sera envoyée par email. */
export type LienChatwoot = { session: Session; direct: string; humain: string | null; repris: boolean; parEmail: boolean };
export type ResultatBulle = { reponse: string | null; chatwoot: LienChatwoot };
/** Conversation relue par la fenêtre au retour du visiteur. */
export type Suite = { messages: { id: number; role: 'user' | 'assistant' | 'humain'; content: string; auteur: string }[]; chatwoot: LienChatwoot; close: boolean };

/** Le visiteur doit (re)passer par le formulaire : pas de session, ou session inconnue de Chatwoot. */
export class FormulaireRequis extends Error {}

/** Prospect, ou demande commerciale d'une personne au profil inconnu : Sales. Tout le reste : Support. */
export const equipePour = (cfg: ConfigChatwoot, { motif, profil }: Pick<Passation, 'motif' | 'profil'>): number =>
  profil === 'prospect' || (profil === 'inconnu' && motif === 'besoin_commercial') ? cfg.equipes.sales : cfg.equipes.support;

/** L'équipe a la conversation : passation faite, ou personne assignée. « Ouverte » ne suffit pas : Chatwoot ouvre de
    lui-même une conversation dont l'appel au robot a échoué, alors que l'assistant y répond toujours. */
const aLEquipe = (etat: EtatConversation) => etat.statut === 'open' && Boolean(etat.humain || etat.attributs.motif_reprise);

const lienVers = (cfg: ConfigChatwoot, session: Session, etat: EtatConversation | null, repris: boolean): LienChatwoot =>
  ({ session, direct: adresseDirect(cfg), humain: etat?.humain?.nom ?? null, repris, parEmail: envoiDisponible() });

export async function ouvrirAvecFormulaire(cfg: ConfigChatwoot, f: FormulaireAccueil): Promise<LienChatwoot> {
  const session = await ouvrirSession(cfg, {
    nom: f.nom,
    attributs: { nom_visiteur: f.nom, email_visiteur: f.email, telephone_visiteur: f.telephone },
  });
  // Un email déjà présent sur un autre contact est refusé par Chatwoot : il reste sur la conversation (email_visiteur).
  await majContact(cfg, session, { nom: f.nom, email: f.email, telephone: f.telephone });
  const lignes = [
    "Formulaire d'accueil rempli par le visiteur (coordonnées non vérifiées) :",
    `- Nom : ${f.nom}`, `- Email : ${f.email}`, ...(f.telephone ? [`- Téléphone : ${f.telephone}`] : []),
  ];
  await messageRobot(cfg, session.conversationId, lignes.join('\n'), { prive: true });
  return lienVers(cfg, session, null, false);
}

/** Ce que le visiteur a déclaré dans le formulaire, donné à l'assistant comme un message du visiteur (jamais dans ses
    consignes : ce sont des données saisies par un tiers). */
export function declaration({ nom, email, telephone }: Record<keyof FormulaireAccueil, unknown>): string {
  const champs = [['nom', nom], ['email', email], ['téléphone', telephone]]
    .filter(([, v]) => typeof v === 'string' && v).map(([k, v]) => `${k} : ${String(v).slice(0, 200)}`);
  return `[Formulaire d'accueil rempli par le visiteur : ${champs.join(' ; ')}]`;
}
export const avecDeclaration = (fil: Message[], f: Record<keyof FormulaireAccueil, unknown>): Message[] =>
  fil.map((m, i) => (i === 0 ? { ...m, content: `${declaration(f)}\n\n${m.content}` } : m));

/** Session inconnue de Chatwoot (supprimée, autre boîte) : le visiteur repasse par le formulaire. */
async function appartenance<T>(appel: Promise<T>): Promise<T> {
  try {
    return await appel;
  } catch (err) {
    if (err instanceof ErreurChatwoot && [401, 403, 404].includes(err.statut)) throw new FormulaireRequis();
    throw err;
  }
}

export async function tourAvecChatwoot({ cfg, fil, sessionBrute, creer, maintenant = new Date() }: {
  cfg: ConfigChatwoot; fil: Message[]; sessionBrute: unknown; creer: Creer; maintenant?: Date;
}): Promise<ResultatBulle> {
  const session = lireSession(sessionBrute);
  if (!session) throw new FormulaireRequis();
  await appartenance(messageVisiteur(cfg, session, fil[fil.length - 1].content));
  const etat = await lireEtat(cfg, session.conversationId);
  if (etat.boiteId !== cfg.boiteId) throw new FormulaireRequis();
  const lien = (repris: boolean) => lienVers(cfg, session, etat, repris);

  if (aLEquipe(etat)) return { reponse: null, chatwoot: lien(true) };
  if (etat.statut !== 'pending') await majStatut(cfg, session.conversationId, 'pending');

  const passerLaMain = async (passation: Passation) => {
    const { motif, urgence, profil, resume, informationManquante } = passation;
    await messageRobot(cfg, session.conversationId, `Passation par l'assistant (profil : ${LIBELLE_PROFIL[profil]}, motif : ${motif}, urgence : ${urgence}).\n${resume}${informationManquante ? `\n\nÀ documenter : ${informationManquante}` : ''}`, { prive: true });
    const etiquette = ETIQUETTE_MOTIF[motif];
    await ajouterEtiquettes(cfg, session.conversationId, etat.etiquettes, [...(etiquette ? [etiquette] : []), ...(profil === 'inconnu' ? [] : [profil]), ...(informationManquante ? ['a-documenter'] : [])]);
    await majAttributs(cfg, session.conversationId, etat.attributs, { resume_assistant: resume, motif_reprise: motif, urgence, profil_visiteur: profil, ...(informationManquante ? { information_manquante: informationManquante } : {}) });
    await majPriorite(cfg, session.conversationId, PRIORITE[urgence]);
    await affecterEquipe(cfg, session.conversationId, equipePour(cfg, passation));
  };
  const a = etat.attributs;
  const pourModele = avecDeclaration(fil, { nom: a.nom_visiteur, email: a.email_visiteur, telephone: a.telephone_visiteur });
  const r = await repondreSupport(pourModele, creer, { passerLaMain, equipeDisponible: equipeDisponible(maintenant), maintenant });
  await messageRobot(cfg, session.conversationId, r.reponse);
  if (r.repris) await majStatut(cfg, session.conversationId, 'open');
  return { reponse: r.reponse, chatwoot: lien(r.repris) };
}

const ROLES = { visiteur: 'user', assistant: 'assistant', humain: 'humain' } as const;

/** Retour du visiteur (page rouverte, liaison rétablie) : fil à jour depuis Chatwoot. `vu` : il a la fenêtre sous les yeux. */
export async function suiteConversation(cfg: ConfigChatwoot, sessionBrute: unknown, vu: boolean): Promise<Suite> {
  const session = lireSession(sessionBrute);
  if (!session) throw new FormulaireRequis();
  const messages = await appartenance(lireMessages(cfg, session, session.conversationId));
  const etat = await lireEtat(cfg, session.conversationId);
  if (etat.boiteId !== cfg.boiteId) throw new FormulaireRequis();
  if (vu) await marquerVu(cfg, session);
  return {
    messages: messages.map((m) => ({ id: m.id, role: ROLES[m.source], content: m.texte, auteur: m.auteur })),
    chatwoot: lienVers(cfg, session, etat, aLEquipe(etat)),
    close: etat.statut === 'resolved',
  };
}

/* ---------- Règles appelées par Chatwoot ---------- */

const emailClient = (etat: EtatConversation) => etat.contact.email || String(etat.attributs.email_visiteur ?? '');
const nomClient = (etat: EtatConversation) => String(etat.attributs.nom_visiteur ?? '') || etat.contact.nom;
/** Fil relu avec l'identité du visiteur, gardée sur la conversation. */
async function filDe(cfg: ConfigChatwoot, numero: number, etat: EtatConversation): Promise<MessageFil[]> {
  const sourceId = String(etat.attributs.session_visiteur ?? ''), identifiant = String(etat.attributs.identifiant_visiteur ?? '');
  return sourceId && identifiant ? lireMessages(cfg, { sourceId, identifiant }, numero) : [];
}

/** Première réponse d'une personne de l'équipe sur une conversation sans personne assignée : elle lui est assignée, ce
    qui vaut prise en charge (et déclenche la règle suivante). */
export async function reglePremiereReponse(cfg: ConfigChatwoot, numero: number, etat: EtatConversation, personneId: number): Promise<string> {
  if (etat.statut !== 'open' || etat.humain) return 'rien à faire';
  await assigner(cfg, numero, personneId);
  return 'assignée à la personne qui a répondu';
}

/** Une personne est assignée : le client reçoit une fois l'email « prise en charge ». */
export async function reglePriseEnCharge(cfg: ConfigChatwoot, numero: number, etat: EtatConversation): Promise<string> {
  if (!etat.humain || etat.statut !== 'open') return 'aucune personne assignée sur une conversation ouverte';
  if (etat.attributs.prise_en_charge) return 'déjà signalée';
  await majAttributs(cfg, numero, etat.attributs, { prise_en_charge: new Date().toISOString() });
  const email = emailClient(etat);
  const parti = email ? await envoyerCourriel(courrielPriseEnCharge({ email, nom: nomClient(etat), numero })) : false;
  await messageRobot(cfg, numero, parti ? `Email « demande prise en charge » envoyé à ${email}.` : "Email « demande prise en charge » non envoyé : envoi d'emails pas encore branché.", { prive: true });
  return parti ? 'email envoyé' : 'email non envoyé';
}

/** Réponse de l'équipe que le visiteur n'a pas vue au bout de quelques minutes (page quittée) : elle lui est envoyée par email. */
export async function regleReponseNonVue(cfg: ConfigChatwoot, numero: number, etat: EtatConversation): Promise<string> {
  const email = emailClient(etat);
  if (!etat.humain || !email) return 'rien à faire';
  const dejaEnvoye = Number(etat.attributs.relais_jusqua ?? 0);
  const nonVus = (await filDe(cfg, numero, etat)).filter((m) => m.source === 'humain' && m.id > dejaEnvoye && m.date.getTime() / 1000 > etat.vuLe);
  if (nonVus.length === 0) return 'déjà vue';
  if (!(await envoyerCourriel(courrielReponseNonVue({ email, nom: nomClient(etat), numero, messages: nonVus })))) return "aucun envoi d'email branché";
  await majAttributs(cfg, numero, etat.attributs, { relais_jusqua: nonVus[nonVus.length - 1].id });
  await messageRobot(cfg, numero, `Le visiteur avait quitté la page : réponse envoyée par email à ${email}.`, { prive: true });
  return 'email envoyé';
}

/** Conversation close : trace complète à l'équipe ; récapitulatif au client si une personne de l'équipe l'a traitée.
    Une fois par clôture ; rien pour une conversation où le visiteur n'a pas écrit. */
export async function regleCloture(cfg: ConfigChatwoot, numero: number, etat: EtatConversation): Promise<string> {
  if (etat.statut !== 'resolved') return 'conversation non close';
  const a = etat.attributs;
  const messages = await filDe(cfg, numero, etat);
  if (!messages.some((m) => m.source === 'visiteur')) return 'conversation vide';
  if (a.trace_messages === messages.length) return 'trace déjà envoyée';
  await majAttributs(cfg, numero, a, { trace_messages: messages.length });
  const email = emailClient(etat), nom = nomClient(etat);
  const profil = LIBELLE_PROFIL[a.profil_visiteur as Profil] ?? '';
  const telephone = etat.contact.telephone || String(a.telephone_visiteur ?? '');
  const equipe = await envoyerCourriel(courrielTraceEquipe({
    numero, contact: { nom, email, telephone, profil }, agent: etat.humain?.nom ?? null, resume: String(a.resume_assistant ?? ''), messages,
    lien: `${cfg.urlPublique}/app/accounts/${cfg.compte}/conversations/${numero}`,
  }));
  const client = email && etat.humain ? await envoyerCourriel(courrielTraceClient({ email, nom, numero, messages })) : false;
  const envoyes = [equipe ? "l'équipe" : null, client ? email : null].filter(Boolean).join(' et ');
  await messageRobot(cfg, numero, envoyes ? `Trace de la conversation envoyée à ${envoyes}.` : "Trace non envoyée : envoi d'emails pas encore branché.", { prive: true });
  return envoyes ? `trace envoyée à ${envoyes}` : 'trace non envoyée';
}
