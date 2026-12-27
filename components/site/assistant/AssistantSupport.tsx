'use client';

/* Bulle de chat reliée à Chatwoot : l'assistant répond d'abord, l'équipe peut reprendre la conversation ici même.
   - Fermée : bouton large et quelques questions déjà visibles sur la page (sur petit écran, le bouton seul).
   - La question d'abord, écrite ou choisie ; le formulaire court apparaît ensuite, et la question part dès qu'il est
     rempli. Rien n'est envoyé avant.
   - Les réponses de l'équipe arrivent en direct de Chatwoot, avec le jeton privé du visiteur, qui ne donne accès qu'à sa
     conversation. Elle est retrouvée au retour sur le site : l'appareil garde la session, Chatwoot le contenu.
   Sans Chatwoot, le site garde components/site/assistant/AssistantChat.tsx (choix dans app/(site)/layout.tsx). */
import { FormEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Texte } from './Texte';

type Message = { role: 'user' | 'assistant' | 'humain'; content: string; auteur?: string; id?: number };
/** Renvoyé par le serveur, qui revérifie la session à chaque appel. */
type Lien = { session: { jetonDirect: string; conversationId: number } & Record<string, unknown>; direct: string; humain: string | null; repris: boolean; parEmail: boolean };
type Visiteur = { nom: string; email: string; telephone: string };
/** `visiteur` sans `lien` : Chatwoot ne répondait pas, la conversation continue sans y être enregistrée.
    `vuId` : dernière réponse de l'équipe que le visiteur a eue sous les yeux. */
type Etat = { ouvert: boolean; messages: Message[]; lien: Lien | null; visiteur: Visiteur | null; vuId: number; close: boolean };
type Memoire = Pick<Etat, 'messages' | 'lien' | 'visiteur' | 'vuId'> & { le: number };

const CLE = 'targetym-support';
const CLE_QUESTIONS = 'targetym-questions-fermees';
const CONSERVATION = 7 * 86_400_000;
const PIEGE = 'site_web'; // même nom que CHAMP_PIEGE dans lib/site/assistant/saisie.ts
const MAX = 2000;
/** Conversation confiée sans que personne ne réponde : délai avant de dire au visiteur qu'il peut partir. */
const ATTENTE = 5 * 60_000;
const VIDE: Etat = { ouvert: false, messages: [], lien: null, visiteur: null, vuId: 0, close: false };
const QUESTIONS = [
  'Je voudrais une offre pour mon entreprise',
  'Targetym gère-t-il la paie ?',
  'Je veux voir une démonstration',
  "J'ai un problème sur mon compte",
];

function charger(): Etat {
  try {
    const m = JSON.parse(localStorage.getItem(CLE) || 'null') as Memoire | null;
    if (!m || Date.now() - m.le > CONSERVATION) { localStorage.removeItem(CLE); return VIDE; }
    return { ...VIDE, messages: m.messages, lien: m.lien, visiteur: m.visiteur, vuId: m.vuId };
  } catch {
    return VIDE;
  }
}
function garder({ messages, lien, visiteur, vuId }: Etat) {
  try {
    if (!visiteur) localStorage.removeItem(CLE);
    else localStorage.setItem(CLE, JSON.stringify({ messages, lien, visiteur, vuId, le: Date.now() } satisfies Memoire));
  } catch { /* stockage refusé par le navigateur : la conversation vit le temps de la page */ }
}

/** Fil envoyé au serveur : alterné visiteur / réponses, comme le modèle l'attend. Les messages de l'équipe comptent
    comme des réponses (préfixés de leur auteur) ; deux messages de suite du même côté sont réunis. */
export function filPourServeur(messages: Message[]): { role: 'user' | 'assistant'; content: string }[] {
  const fil: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const m of messages) {
    const role = m.role === 'user' ? 'user' : 'assistant';
    const contenu = m.role === 'humain' ? `${m.auteur ?? "L'équipe"} (équipe Targetym) : ${m.content}` : m.content;
    const dernier = fil[fil.length - 1];
    if (dernier?.role === role) dernier.content = `${dernier.content}\n${contenu}`.slice(-MAX);
    else fil.push({ role, content: contenu.slice(0, MAX) });
  }
  const suite = fil.slice(-39);
  while (suite.length && suite[0].role !== 'user') suite.shift();
  return suite;
}

/** Fil à afficher après une relecture de Chatwoot. Si elle est en retard sur l'écran (message en route, réponse pas encore
    enregistrée), le fil affiché reste : seuls les messages de l'équipe qui lui manquent y sont ajoutés. */
export function reunir(affiche: Message[], lu: Message[], enRoute: boolean): Message[] {
  const horsEquipe = (l: Message[]) => l.filter((m) => m.role !== 'humain').length;
  if (!enRoute && horsEquipe(lu) >= horsEquipe(affiche)) return lu;
  const connus = new Set(affiche.map((m) => m.id));
  return [...affiche, ...lu.filter((m) => m.role === 'humain' && !connus.has(m.id))];
}

/** Viser un champ sur un téléphone ouvrirait le clavier, qui cacherait les questions ou le formulaire. */
const clavierPhysique = () => window.matchMedia?.('(pointer: fine)').matches ?? false;

const poster = (chemin: string, corps: unknown) =>
  fetch(chemin, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
const Croix = ({ taille = 20 }: { taille?: number }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
);

function FormulaireAccueil({ onOuvert }: { onOuvert: (lien: Lien | null, visiteur: Visiteur) => void }) {
  const [probleme, setProbleme] = useState('');
  const [enCours, setEnCours] = useState(false);
  const nomRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (clavierPhysique()) nomRef.current?.focus(); }, []);

  async function envoyer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const champ = (nom: string) => String(d.get(nom) || '').trim();
    const visiteur = { nom: champ('nom'), email: champ('email'), telephone: champ('telephone') };
    if (!visiteur.nom || !visiteur.email) return setProbleme('Indiquez votre nom et votre email.');
    if (d.get('consentement') !== 'on') return setProbleme('Cochez la case pour accepter les conditions.');
    setProbleme('');
    setEnCours(true);
    try {
      const rep = await poster('/api/assistant/accueil', { ...visiteur, consentement: true, [PIEGE]: champ(PIEGE) });
      const corps = await rep.json().catch(() => ({}));
      if (!rep.ok) return setProbleme(corps.error || 'Une erreur est survenue. Réessayez.');
      onOuvert(corps.chatwoot ?? null, visiteur);
    } catch {
      setProbleme('Connexion impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setEnCours(false);
    }
  }

  return (
    <form className="tgt-assistant-carte" onSubmit={envoyer} noValidate>
      <fieldset disabled={enCours}>
        <label>Nom et prénom *<input ref={nomRef} name="nom" autoComplete="name" maxLength={120} required /></label>
        <label>Email professionnel *<input name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} required /></label>
        <label>Téléphone (facultatif)<input name="telephone" type="tel" autoComplete="tel" inputMode="tel" maxLength={40} /></label>
        {/* Champ piège : invisible pour les visiteurs, rempli par les robots */}
        <input className="tgt-assistant-piege" name={PIEGE} tabIndex={-1} autoComplete="off" aria-hidden="true" />
        <label className="tgt-assistant-accord">
          <input type="checkbox" name="consentement" />
          <span>
            J&apos;accepte les <a href="/terms" target="_blank" rel="noopener noreferrer">conditions d&apos;utilisation</a> et la{' '}
            <a href="/privacy" target="_blank" rel="noopener noreferrer">politique de confidentialité</a>.
          </span>
        </label>
        {probleme && <p className="tgt-assistant-probleme" role="alert">{probleme}</p>}
        <button type="submit" className="tgt-assistant-valider">{enCours ? 'Un instant…' : 'Voir la réponse'}</button>
      </fieldset>
    </form>
  );
}

export default function AssistantSupport() {
  const [etat, setEtat] = useState<Etat>(VIDE);
  const [pret, setPret] = useState(false);
  const [question, setQuestion] = useState<string | null>(null);
  const [questionsFermees, setQuestionsFermees] = useState(true);
  const [saisie, setSaisie] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');
  const [ecrit, setEcrit] = useState<string | null>(null);
  const [longueAttente, setLongueAttente] = useState(false);
  const filRef = useRef<HTMLDivElement>(null);
  const zoneRef = useRef<HTMLTextAreaElement>(null);
  const boutonRef = useRef<HTMLButtonElement>(null);
  const etatRef = useRef(etat);
  const enCoursRef = useRef(false);
  etatRef.current = etat;

  const { ouvert, messages, lien, visiteur } = etat;
  const pretAEcrire = Boolean(visiteur);
  /** Question posée, visiteur pas encore présenté : le formulaire est affiché et la saisie attend. */
  const sePresente = !pretAEcrire && question !== null;
  const nonLus = messages.filter((m) => m.role === 'humain' && (m.id ?? 0) > etat.vuId).length;

  useEffect(() => {
    setEtat(charger());
    try { setQuestionsFermees(sessionStorage.getItem(CLE_QUESTIONS) === '1'); } catch { setQuestionsFermees(false); }
    setPret(true);
  }, []);
  useEffect(() => { if (pret) garder(etat); }, [etat, pret]);
  useEffect(() => { filRef.current?.scrollTo({ top: filRef.current.scrollHeight }); }, [messages, question, ouvert, enCours, ecrit, erreur]);

  /** Relit la conversation dans Chatwoot ; si la fenêtre est sous les yeux du visiteur, les réponses comptent comme vues. */
  const relire = useCallback(async () => {
    const { lien: l, ouvert: o } = etatRef.current;
    if (!l) return;
    const vu = o && document.visibilityState === 'visible';
    try {
      const rep = await poster('/api/assistant/suite', { chatwoot: l.session, vu });
      const corps = await rep.json().catch(() => ({}));
      if (corps.formulaireRequis) { setEtat((s) => ({ ...VIDE, ouvert: s.ouvert })); return; }
      if (!rep.ok || !Array.isArray(corps.messages)) return;
      setEtat((s) => {
        if (s.lien?.session.conversationId !== l.session.conversationId) return s; // conversation recommencée entre-temps
        const suite = reunir(s.messages, corps.messages, enCoursRef.current);
        const dernier = Math.max(s.vuId, ...suite.filter((m) => m.role === 'humain').map((m) => m.id ?? 0));
        // L'attribution suit la première réponse de quelques secondes : le nom reçu en direct reste en attendant.
        const humain = corps.chatwoot.humain ?? (corps.chatwoot.repris ? s.lien?.humain ?? null : null);
        return { ...s, messages: suite, lien: { ...corps.chatwoot, humain }, close: corps.close === true, vuId: vu ? dernier : s.vuId };
      });
    } catch { /* hors ligne : la liaison en direct se rétablira */ }
  }, []);

  /* Direct Chatwoot : messages de l'équipe, « en train d'écrire », et présence du visiteur. Reconnexion progressive. */
  const direct = lien?.direct, jeton = lien?.session.jetonDirect, conversationId = lien?.session.conversationId;
  useEffect(() => {
    if (!pret || !direct || !jeton) return undefined;
    const identifier = JSON.stringify({ channel: 'RoomChannel', pubsub_token: jeton });
    let ws: WebSocket | null = null;
    let arret = false;
    let essai = 0;
    let minuteur: ReturnType<typeof setTimeout> | undefined;
    const connecter = () => {
      ws = new WebSocket(direct);
      ws.onopen = () => ws?.send(JSON.stringify({ command: 'subscribe', identifier }));
      ws.onmessage = (ev) => {
        let trame: { type?: string; message?: { event?: string; data?: Record<string, unknown> } };
        try { trame = JSON.parse(String(ev.data)); } catch { return; }
        if (trame.type === 'confirm_subscription') { essai = 0; void relire(); return; }
        const evt = trame.message;
        if (!evt || typeof evt !== 'object' || typeof evt.event !== 'string') return;
        const d = evt.data ?? {};
        const qui = (d.sender ?? d.user) as { type?: string; name?: string; available_name?: string } | undefined;
        const nom = qui?.available_name || qui?.name || "L'équipe";
        // Les réponses de l'assistant arrivent par la réponse du serveur : seules celles de l'équipe comptent ici.
        if (evt.event === 'message.created' && d.message_type === 1 && !d.private && qui?.type === 'user'
          && d.conversation_id === conversationId && typeof d.content === 'string' && d.content.trim()) {
          const recu: Message = { role: 'humain', content: d.content, auteur: nom, id: Number(d.id) };
          setEcrit(null);
          setEtat((s) => (s.messages.some((m) => m.id === recu.id) ? s : {
            ...s, messages: [...s.messages, recu], close: false,
            lien: s.lien ? { ...s.lien, humain: nom, repris: true } : null,
          }));
          if (etatRef.current.ouvert) void relire();
        } else if (evt.event === 'conversation.typing_on' && qui?.type === 'user' && !d.is_private) setEcrit(nom);
        else if (evt.event === 'conversation.typing_off') setEcrit(null);
      };
      ws.onclose = () => {
        if (arret) return;
        essai += 1;
        minuteur = setTimeout(connecter, Math.min(30_000, 1000 * 2 ** essai));
      };
    };
    connecter();
    // L'équipe voit dans Chatwoot si le visiteur est encore sur le site.
    const presence = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ command: 'message', identifier, data: JSON.stringify({ action: 'update_presence' }) }));
    }, 20_000);
    const retour = () => { if (document.visibilityState === 'visible' && etatRef.current.ouvert) void relire(); };
    document.addEventListener('visibilitychange', retour);
    return () => { arret = true; clearTimeout(minuteur); clearInterval(presence); document.removeEventListener('visibilitychange', retour); ws?.close(); };
  }, [pret, direct, jeton, conversationId, relire]);

  const attente = Boolean(lien?.repris && !lien.humain);
  useEffect(() => {
    if (!attente) return undefined;
    const t = setTimeout(() => setLongueAttente(true), ATTENTE);
    return () => { clearTimeout(t); setLongueAttente(false); };
  }, [attente]);

  const viser = () => setTimeout(() => zoneRef.current?.focus(), 30);
  function ouvrir() {
    etatRef.current = { ...etatRef.current, ouvert: true };
    setEtat((s) => ({ ...s, ouvert: true }));
    void relire();
    if (pretAEcrire || clavierPhysique()) viser();
  }
  function fermer() {
    setEtat((s) => ({ ...s, ouvert: false }));
    setTimeout(() => boutonRef.current?.focus(), 30);
  }
  function fermerQuestions() {
    setQuestionsFermees(true);
    try { sessionStorage.setItem(CLE_QUESTIONS, '1'); } catch { /* sans stockage : fermées le temps de la page */ }
  }
  function poser(brut: string) {
    const q = brut.trim().slice(0, MAX);
    if (!q) return;
    if (pretAEcrire) void envoyer(q);
    else { setQuestion(q); setSaisie(''); setErreur(''); }
  }
  function choisir(q: string) {
    poser(q);
    if (!ouvert) ouvrir();
  }
  function modifierQuestion() {
    setSaisie(question ?? '');
    setQuestion(null);
    setErreur('');
    viser();
  }
  function recommencer() {
    setEtat({ ...VIDE, ouvert: true });
    setQuestion(null);
    setErreur('');
    setEcrit(null);
  }

  async function envoyer(brut: string, base: Etat = etatRef.current) {
    const texte = brut.trim().slice(0, MAX);
    if (!texte || enCoursRef.current) return;
    const fil: Message[] = [...base.messages, { role: 'user', content: texte }];
    enCoursRef.current = true;
    setEnCours(true);
    setErreur('');
    setSaisie('');
    setEtat((s) => ({ ...s, messages: fil, close: false }));
    const annuler = (message: string) => {
      setEtat((s) => ({ ...s, messages: s.messages.filter((m) => m !== fil[fil.length - 1]) }));
      setSaisie(texte);
      setErreur(message);
    };
    try {
      const rep = await poster('/api/assistant', { messages: filPourServeur(fil), chatwoot: base.lien?.session, ...(base.lien ? {} : { visiteur: base.visiteur }) });
      const corps = await rep.json().catch(() => ({}));
      if (corps.formulaireRequis) {
        setEtat({ ...VIDE, ouvert: true });
        setQuestion(texte);
        setErreur('Merci de remplir le formulaire pour continuer.');
        return;
      }
      // Conversation confiée à l'équipe : le message est enregistré, sans réponse de l'assistant (reponse: null).
      const silence = corps.reponse === null && Boolean(corps.chatwoot);
      if (!rep.ok || (!corps.reponse && !silence)) return annuler(`${corps.error || 'Une erreur est survenue'}. Votre message n'a pas été envoyé.`);
      setEtat((s) => ({
        ...s,
        messages: corps.reponse ? [...s.messages, { role: 'assistant', content: corps.reponse }] : s.messages,
        lien: corps.chatwoot ? { ...corps.chatwoot, humain: corps.chatwoot.humain ?? s.lien?.humain ?? null } : s.lien,
      }));
    } catch {
      annuler('Connexion impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      enCoursRef.current = false;
      setEnCours(false);
      viser();
    }
  }

  function accueilRempli(nouveau: Lien | null, v: Visiteur) {
    const base: Etat = { ...VIDE, ouvert: true, lien: nouveau, visiteur: v };
    etatRef.current = base;
    setEtat(base);
    setErreur('');
    const q = question;
    setQuestion(null);
    if (q) void envoyer(q, base);
  }
  function touche(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); poser(saisie); }
  }

  if (!pret) return null;

  return (
    <div className="tgt-assistant" onKeyDown={(e) => { if (e.key === 'Escape' && ouvert) fermer(); }}>
      {ouvert && (
        <section className="tgt-assistant-panneau grand" role="dialog" aria-label="Chat Targetym">
          <header className="tgt-assistant-tete">
            <div><strong>Targetym</strong><span>{lien?.humain ? `${lien.humain}, équipe Targetym` : "L'assistant répond, l'équipe peut prendre le relais"}</span></div>
            <button type="button" className="tgt-assistant-fermer" aria-label="Fermer le chat" onClick={fermer}><Croix /></button>
          </header>
          <div className="tgt-assistant-fil" ref={filRef} aria-live="polite">
            {pretAEcrire ? (
              <div className="tgt-assistant-msg assistant">
                <Texte valeur={`Bonjour ${visiteur?.nom}, je suis l'assistant virtuel de Targetym. Je vous réponds tout de suite, et un membre de l'équipe peut prendre le relais si besoin.`} />
              </div>
            ) : sePresente ? (
              <>
                <div className="tgt-assistant-msg user">{question}</div>
                <div className="tgt-assistant-msg assistant">Je vous réponds tout de suite. Dites-moi d&apos;abord à qui je m&apos;adresse.</div>
              </>
            ) : (
              <>
                <div className="tgt-assistant-msg assistant">Bonjour, je suis l&apos;assistant virtuel de Targetym. Écrivez votre question, ou choisissez-en une.</div>
                <div className="tgt-assistant-questions" role="group" aria-label="Questions fréquentes">
                  {QUESTIONS.map((q) => <button key={q} type="button" onClick={() => choisir(q)}>{q}</button>)}
                </div>
              </>
            )}
            {sePresente && <FormulaireAccueil onOuvert={accueilRempli} />}
            {messages.map((m, i) => (
              <div key={m.id ?? `l${i}`} className={`tgt-assistant-msg ${m.role}`}>
                {m.role === 'humain' && <span className="tgt-assistant-auteur">{m.auteur}, équipe Targetym</span>}
                <Texte valeur={m.content} />
              </div>
            ))}
            {enCours && !lien?.repris && <div className="tgt-assistant-ecrit" aria-label="L'assistant écrit"><i /><i /><i /></div>}
            {attente && (
              <div className="tgt-assistant-msg info">
                {!longueAttente ? "Conversation confiée à l'équipe Targetym."
                  : lien?.parEmail ? `L'équipe est occupée. Vous pouvez quitter la page : sa réponse arrivera ici, et par email à ${visiteur?.email}.`
                    : "L'équipe est occupée. Vous pouvez quitter la page : vous retrouverez sa réponse en rouvrant ce chat sur cet appareil."}
              </div>
            )}
            {etat.close && <div className="tgt-assistant-msg info">Conversation terminée. Écrivez pour la reprendre.</div>}
            {ecrit && <div className="tgt-assistant-msg info">{ecrit} écrit…</div>}
            {erreur && <div className="tgt-assistant-msg erreur" role="alert">{erreur}</div>}
          </div>
          <form className="tgt-assistant-saisie" onSubmit={(e) => { e.preventDefault(); poser(saisie); }}>
            <label className="tgt-assistant-masque" htmlFor="tgt-support-message">Votre message</label>
            <textarea id="tgt-support-message" ref={zoneRef} rows={1} maxLength={MAX} disabled={sePresente}
              placeholder={pretAEcrire ? 'Écrivez votre message…' : sePresente ? 'Présentez-vous pour continuer' : 'Écrivez votre question…'}
              value={saisie} onChange={(e) => setSaisie(e.target.value)} onKeyDown={touche} />
            <button type="submit" className="tgt-assistant-envoyer" aria-label="Envoyer" disabled={enCours || !saisie.trim() || sePresente}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z" /></svg>
            </button>
          </form>
          <footer className="tgt-assistant-pied">
            {pretAEcrire && <button type="button" className="tgt-assistant-lien" onClick={recommencer}>Nouvelle conversation</button>}
            {sePresente && <button type="button" className="tgt-assistant-lien" onClick={modifierQuestion}>Modifier ma question</button>}
            <span>Assistant IA : vérifiez les informations importantes avec l&apos;équipe.</span>
          </footer>
        </section>
      )}
      {!ouvert && !questionsFermees && !pretAEcrire && (
        <div className="tgt-assistant-invite" role="group" aria-label="Questions fréquentes">
          <div className="tgt-assistant-invite-titre">
            <span>Bonjour, une question sur Targetym&nbsp;?</span>
            <button type="button" aria-label="Masquer les questions" onClick={fermerQuestions}><Croix taille={16} /></button>
          </div>
          <div className="tgt-assistant-questions">
            {QUESTIONS.map((q) => <button key={q} type="button" onClick={() => choisir(q)}>{q}</button>)}
          </div>
        </div>
      )}
      <button ref={boutonRef} type="button" className={`tgt-assistant-bouton large${ouvert ? ' ouvert' : ''}`} aria-expanded={ouvert}
        aria-label={ouvert ? 'Fermer le chat Targetym' : nonLus ? `Ouvrir le chat Targetym, ${nonLus} nouvelle(s) réponse(s)` : undefined} onClick={() => (ouvert ? fermer() : ouvrir())}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
        <span>{pretAEcrire ? 'Reprendre la conversation' : 'Poser une question'}</span>
        {nonLus > 0 && !ouvert && <b aria-hidden="true">{nonLus}</b>}
      </button>
    </div>
  );
}
