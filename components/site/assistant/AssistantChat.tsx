'use client';

/* Assistant de chat du site : bouton, fenêtre, conversation et carte « Être recontacté ».
   La conversation reste dans l'onglet du visiteur (sessionStorage) ; le serveur n'en garde aucune copie.
   L'assistant demande les coordonnées dans la conversation et transmet la demande dès que le visiteur a donné
   un email ou un téléphone : aucune carte à confirmer. La carte sert au visiteur qui préfère la remplir lui-même
   (« Être recontacté »), à la première fermeture après un vrai échange sans demande envoyée (« Avant de partir »,
   une fois), et en secours si l'envoi direct a échoué. */
import { FormEvent, Fragment, KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { HONEYPOT_FIELD } from '@/lib/site/formValidation';

type Message = { role: 'user' | 'assistant'; content: string };
type Formulaire = { type_demande: string; besoin: string; prenom?: string; nom?: string; entreprise?: string; email?: string; telephone?: string };
/** transmisA : nombre de messages au moment où la demande est partie (le repère « Demande transmise » se place après). */
type Etat = { messages: Message[]; formulaire: Formulaire | null; demandeEnvoyee: boolean; transmisA: number | null; ouvert: boolean; rappelMontre: boolean };
type Info = { genre: 'info' | 'erreur'; texte: string };

const CLE = 'targetym-assistant';
const ACCUEIL = "Bonjour, je suis l'assistant virtuel de Targetym. Une question sur la plateforme RH, les offres ou l'essai gratuit ?";
const VIDE: Etat = { messages: [], formulaire: null, demandeEnvoyee: false, transmisA: null, ouvert: false, rappelMontre: false };
const VIERGE: Formulaire = { type_demande: 'autre', besoin: '' };
/** Messages du visiteur à partir desquels la fermeture propose la carte une fois. */
const ECHANGE_MINIMUM = 2;
const MAX = 2000;

function charger(): Etat {
  try {
    return { ...VIDE, ...JSON.parse(sessionStorage.getItem(CLE) || '{}') };
  } catch {
    return VIDE;
  }
}

/* Texte sans HTML : seules les adresses http(s) deviennent des liens. Les restes de Markdown éventuels
   (gras, lien « [texte](adresse) ») sont ramenés au texte et à l'adresse. */
function Texte({ valeur }: { valeur: string }) {
  const propre = valeur
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 : $2');
  const morceaux = propre.split(/(https?:\/\/[^\s<>()"]+[^\s<>()".,;:!?»)])/g);
  return (
    <>
      {morceaux.map((m, i) =>
        i % 2 === 1 ? (
          <a key={i} href={m} target="_blank" rel="noopener noreferrer">{m}</a>
        ) : (
          <span key={i}>{m}</span>
        ),
      )}
    </>
  );
}

function FormulaireContact({ demande, onEnvoye, conversation }: { demande: Formulaire; onEnvoye: () => void; conversation: Message[] }) {
  const [probleme, setProbleme] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [envoye, setEnvoye] = useState(false);
  const prenomRef = useRef<HTMLInputElement>(null);
  const accordRef = useRef<HTMLInputElement>(null);
  const prerempli = Boolean(demande.prenom && (demande.email || demande.telephone));

  useEffect(() => { (prerempli ? accordRef : prenomRef).current?.focus(); }, [prerempli]);

  async function envoyer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const donnees = new FormData(e.currentTarget);
    const champs = {
      prenom: String(donnees.get('prenom') || '').trim(),
      nom: String(donnees.get('nom') || '').trim(),
      entreprise: String(donnees.get('entreprise') || '').trim(),
      email: String(donnees.get('email') || '').trim(),
      telephone: String(donnees.get('telephone') || '').trim(),
      type_demande: demande.type_demande,
      besoin: demande.besoin,
      consentement: donnees.get('consentement') === 'on',
      [HONEYPOT_FIELD]: String(donnees.get(HONEYPOT_FIELD) || ''),
    };
    if (!champs.prenom) return setProbleme('Indiquez votre prénom.');
    if (!champs.email && !champs.telephone) return setProbleme('Indiquez un email ou un téléphone pour être recontacté.');
    if (!champs.consentement) return setProbleme("Cochez la case pour accepter que l'équipe vous recontacte.");
    setProbleme('');
    setEnCours(true);
    try {
      const rep = await fetch('/api/chat-demande', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ champs, conversation }),
      });
      const corps = await rep.json().catch(() => ({}));
      if (!rep.ok) {
        setProbleme(corps.error || "L'envoi a échoué. Réessayez.");
        return;
      }
      setEnvoye(true);
      onEnvoye();
    } catch {
      setProbleme('Connexion impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setEnCours(false);
    }
  }

  return (
    <form className={`tgt-assistant-carte${envoye ? ' envoyee' : ''}`} onSubmit={envoyer} noValidate>
      <p className="tgt-assistant-carte-titre">{prerempli ? 'Vérifiez vos informations' : <>Être recontacté par l&apos;équipe Targetym</>}</p>
      <fieldset disabled={envoye || enCours}>
        <div className="tgt-assistant-ligne">
          <label>Prénom *<input ref={prenomRef} name="prenom" autoComplete="given-name" maxLength={80} required defaultValue={demande.prenom} /></label>
          <label>Nom<input name="nom" autoComplete="family-name" maxLength={80} defaultValue={demande.nom} /></label>
        </div>
        <label>Entreprise<input name="entreprise" autoComplete="organization" maxLength={120} defaultValue={demande.entreprise} /></label>
        <label>Email<input name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} defaultValue={demande.email} /></label>
        <label>Téléphone<input name="telephone" type="tel" autoComplete="tel" inputMode="tel" maxLength={40} defaultValue={demande.telephone} /></label>
        <p className="tgt-assistant-aide">Un email ou un téléphone suffit.</p>
        {/* Champ piège : invisible pour les visiteurs, rempli par les robots */}
        <input className="tgt-assistant-piege" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" aria-hidden="true" />
        <label className="tgt-assistant-accord">
          <input ref={accordRef} type="checkbox" name="consentement" />
          <span>
            J&apos;accepte que ces informations soient transmises à l&apos;équipe Targetym pour être recontacté.{' '}
            <a href="/privacy" target="_blank" rel="noopener noreferrer">Confidentialité</a>
          </span>
        </label>
        {probleme && <p className="tgt-assistant-probleme" role="alert">{probleme}</p>}
        <button type="submit" className="tgt-assistant-valider">{envoye ? 'Demande envoyée' : enCours ? 'Envoi…' : 'Envoyer ma demande'}</button>
      </fieldset>
    </form>
  );
}

export default function AssistantChat() {
  const [etat, setEtat] = useState<Etat>(VIDE);
  const [pret, setPret] = useState(false);
  const [saisie, setSaisie] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [infos, setInfos] = useState<Info[]>([]);
  const [rappel, setRappel] = useState(false);
  const filRef = useRef<HTMLDivElement>(null);
  const zoneRef = useRef<HTMLTextAreaElement>(null);
  const boutonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => { setEtat(charger()); setPret(true); }, []);
  useEffect(() => { if (pret) sessionStorage.setItem(CLE, JSON.stringify(etat)); }, [etat, pret]);
  useEffect(() => { filRef.current?.scrollTo({ top: filRef.current.scrollHeight }); }, [etat.messages, etat.formulaire, infos, enCours]);

  const ouvrir = useCallback((ouvert: boolean) => {
    setEtat((e) => ({ ...e, ouvert }));
    if (ouvert) setTimeout(() => zoneRef.current?.focus(), 30);
    else boutonRef.current?.focus();
  }, []);

  /* Fermeture (croix, Échap, bouton rond) : après un vrai échange sans demande envoyée, la carte est
     proposée une seule fois par session ; « Non merci » ou une seconde fermeture ferment pour de bon. */
  const echange = etat.messages.filter((m) => m.role === 'user').length >= ECHANGE_MINIMUM;
  function fermer() {
    if (!rappel && echange && !etat.demandeEnvoyee && !etat.rappelMontre) {
      setRappel(true);
      setEtat((s) => ({ ...s, rappelMontre: true }));
      return;
    }
    setRappel(false);
    ouvrir(false);
  }

  function demandeEnvoyee() {
    setRappel(false);
    setEtat((s) => ({ ...s, demandeEnvoyee: true, formulaire: null, transmisA: s.messages.length }));
    setInfos([]);
  }

  async function envoyerMessage(e?: FormEvent) {
    e?.preventDefault();
    const texte = saisie.trim().slice(0, MAX);
    if (!texte || enCours) return;
    const messages: Message[] = [...etat.messages, { role: 'user', content: texte }];
    setEtat((s) => ({ ...s, messages }));
    setSaisie('');
    setInfos([]);
    setEnCours(true);
    try {
      const rep = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages, demandeTransmise: etat.demandeEnvoyee }),
      });
      const corps = await rep.json().catch(() => ({}));
      if (!rep.ok || !corps.reponse) {
        setEtat((s) => ({ ...s, messages: s.messages.slice(0, -1) }));
        setSaisie(texte);
        setInfos([{ genre: 'erreur', texte: `${corps.error || 'Une erreur est survenue'}. Votre message n'a pas été envoyé.` }]);
        return;
      }
      setEtat((s) => {
        const suite: Message[] = [...s.messages, { role: 'assistant', content: corps.reponse }];
        return corps.demandeTransmise
          ? { ...s, messages: suite, formulaire: null, demandeEnvoyee: true, transmisA: suite.length }
          : { ...s, messages: suite, formulaire: corps.formulaire ?? s.formulaire };
      });
    } catch {
      setEtat((s) => ({ ...s, messages: s.messages.slice(0, -1) }));
      setSaisie(texte);
      setInfos([{ genre: 'erreur', texte: 'Connexion impossible. Vérifiez votre réseau et réessayez.' }]);
    } finally {
      setEnCours(false);
      zoneRef.current?.focus();
    }
  }

  function toucheZone(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void envoyerMessage();
    }
  }

  if (!pret) return null;

  return (
    <div className="tgt-assistant" onKeyDown={(e) => { if (e.key === 'Escape' && etat.ouvert) fermer(); }}>
      {etat.ouvert && (
        <section className="tgt-assistant-panneau" role="dialog" aria-label="Assistant Targetym">
          <header className="tgt-assistant-tete">
            <div><strong>Targetym</strong><span>Assistant virtuel</span></div>
            <button type="button" className="tgt-assistant-fermer" aria-label="Fermer le chat" onClick={fermer}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
          </header>
          <div className="tgt-assistant-fil" ref={filRef} aria-live="polite">
            <div className="tgt-assistant-msg assistant"><Texte valeur={ACCUEIL} /></div>
            {etat.transmisA === 0 && <div className="tgt-assistant-msg info">Demande transmise à l&apos;équipe Targetym.</div>}
            {etat.messages.map((m, i) => (
              <Fragment key={i}>
                <div className={`tgt-assistant-msg ${m.role}`}><Texte valeur={m.content} /></div>
                {etat.transmisA === i + 1 && <div className="tgt-assistant-msg info">Demande transmise à l&apos;équipe Targetym.</div>}
              </Fragment>
            ))}
            {enCours && <div className="tgt-assistant-ecrit" aria-label="L'assistant écrit"><i /><i /><i /></div>}
            {etat.formulaire && !etat.demandeEnvoyee && (
              <FormulaireContact key={JSON.stringify(etat.formulaire)} demande={etat.formulaire} conversation={etat.messages} onEnvoye={demandeEnvoyee} />
            )}
            {infos.map((info, i) => <div key={`i${i}`} className={`tgt-assistant-msg ${info.genre}`}>{info.texte}</div>)}
          </div>
          <form className="tgt-assistant-saisie" onSubmit={envoyerMessage}>
            <label className="tgt-assistant-masque" htmlFor="tgt-assistant-message">Votre message</label>
            <textarea id="tgt-assistant-message" ref={zoneRef} rows={1} maxLength={MAX} placeholder="Écrivez votre message…"
              value={saisie} onChange={(e) => setSaisie(e.target.value)} onKeyDown={toucheZone} />
            <button type="submit" className="tgt-assistant-envoyer" aria-label="Envoyer" disabled={enCours || !saisie.trim()}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z" /></svg>
            </button>
          </form>
          <footer className="tgt-assistant-pied">
            <button type="button" className="tgt-assistant-lien" onClick={() => setEtat((s) => ({ ...s, formulaire: s.formulaire ?? VIERGE, demandeEnvoyee: false }))}>
              Être recontacté
            </button>
            <span>Assistant IA : vérifiez les informations importantes avec l&apos;équipe.</span>
          </footer>
          {rappel && (
            <div className="tgt-assistant-rappel" role="dialog" aria-modal="true" aria-labelledby="tgt-assistant-rappel-titre">
              <div className="tgt-assistant-rappel-boite">
                <div className="tgt-assistant-rappel-haut">
                  <p id="tgt-assistant-rappel-titre" className="tgt-assistant-rappel-titre">Avant de partir</p>
                  <button type="button" className="tgt-assistant-rappel-fermer" aria-label="Non merci, fermer le chat" onClick={() => { setRappel(false); ouvrir(false); }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
                  </button>
                </div>
                <p className="tgt-assistant-rappel-texte">Voulez-vous que l&apos;équipe Targetym vous recontacte ?</p>
                <FormulaireContact key={`rappel-${JSON.stringify(etat.formulaire)}`} demande={etat.formulaire ?? VIERGE} conversation={etat.messages} onEnvoye={demandeEnvoyee} />
                <button type="button" className="tgt-assistant-non" onClick={() => { setRappel(false); ouvrir(false); }}>Non merci, fermer le chat</button>
              </div>
            </div>
          )}
        </section>
      )}
      <button ref={boutonRef} type="button" className={`tgt-assistant-bouton${etat.ouvert ? ' ouvert' : ''}`}
        aria-label={etat.ouvert ? 'Fermer le chat Targetym' : 'Ouvrir le chat Targetym'} aria-expanded={etat.ouvert} onClick={() => (etat.ouvert ? fermer() : ouvrir(true))}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
      </button>
    </div>
  );
}
