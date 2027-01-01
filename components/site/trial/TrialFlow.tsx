'use client';

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckIco, LineIco } from '@/components/site/icons';
import TurnstileWidget from '@/components/site/TurnstileWidget';
import { PASSWORD_RULE_FR, passwordMeetsRule } from '@/lib/password-rule';
import { TRIAL_SPEC, validateForm } from '@/lib/site/formValidation';
import { trackLead } from '@/lib/site/googleTag';
import { createTrialAccount, hasCountryCode } from '@/lib/site/trialSignup';
import { TURNSTILE_FIELD } from '@/lib/site/turnstileKeys';
import { challenges, companySizes, countries, countryCodes, nextSteps, objectives, sectors, sources, steps } from './options';

type ListField = 'mainChallenges' | 'mainObjectives';

const VIDEO_ID = 'iucfJrrW1HI';

/* Les étapes du formulaire, et les champs contrôlés avant de passer à la suivante */
const formSteps = [
  { label: 'Coordonnées', title: 'Vos coordonnées', fields: ['firstName', 'lastName', 'email', 'phone', 'jobTitle'] },
  { label: 'Entreprise', title: 'Votre entreprise', fields: ['company', 'sector', 'companySize', 'country', 'city', 'currentTools'] },
  { label: 'Défis RH', title: 'Vos principaux défis RH', fields: ['mainChallenges'] },
  { label: 'Objectifs', title: 'Vos objectifs principaux avec Targetym AI', fields: ['mainObjectives'] },
  { label: 'Compte', title: 'Création de votre compte', fields: ['howDidYouHear', 'message'] },
];
const LAST_STEP = formSteps.length - 1;
// Au-delà, le mail de qualification ne part pas : le compte existe déjà, la personne n'attend pas plus.
const NEXT_TOKEN_TIMEOUT_MS = 8000;

const initialForm = {
  firstName: '', lastName: '', email: '', phone: '', jobTitle: '',
  company: '', sector: '', companySize: '', country: '', city: '',
  currentTools: '',
  mainChallenges: [] as string[],
  mainObjectives: [] as string[],
  howDidYouHear: '',
  message: '',
  info_supp: '',
  consent: false,
};

/* Les étapes déjà remplies sont des boutons : on y revient sans rien perdre */
function Stepper({ current, onBack }: { current: number; onBack: (step: number) => void }) {
  return (
    <ol className="stepper" aria-label="Étapes du formulaire">
      {formSteps.map((s, i) => (
        <li key={s.label} className={i === current ? 'is-on' : i < current ? 'is-done' : undefined} aria-current={i === current ? 'step' : undefined}>
          {i < current ? (
            <button type="button" onClick={() => onBack(i)} aria-label={`Revenir à l'étape ${i + 1} : ${s.label}`}><b><CheckIco /></b><span>{s.label}</span></button>
          ) : (
            <><b>{i + 1}</b><span>{s.label}</span></>
          )}
        </li>
      ))}
    </ol>
  );
}

/* Choix multiples d'une étape : le titre de l'étape leur sert de légende */
function Chips({ name, options, values, onToggle }: { name: ListField; options: string[]; values: string[]; onToggle: (field: ListField, value: string) => void }) {
  return (
    <div className="f-stack">
      <p className="f-hint">Facultatif. Plusieurs choix possibles.</p>
      <div className="f-chips">
        {options.map((option) => {
          const on = values.includes(option);
          return (
            <label key={option} className={on ? 'f-chip is-on' : 'f-chip'}>
              <input type="checkbox" name={name} value={option} checked={on} onChange={() => onToggle(name, option)} />
              <i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></i>
              {option}
            </label>
          );
        })}
      </div>
    </div>
  );
}

/* Essai gratuit : la page s'ouvre sur le formulaire de qualification, en cinq étapes, envoyé
   en une fois à /api/essai-gratuit. Tous les boutons d'essai du site y mènent. La présentation
   (vidéo, étapes, chiffres) reste accessible depuis le formulaire. */
export default function TrialFlow() {
  const router = useRouter();
  const [showIntro, setShowIntro] = useState(false);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(initialForm);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Hors de `form` : le mot de passe ne part qu'à l'API, jamais dans l'e-mail de qualification.
  const [password, setPassword] = useState('');
  const [token, setToken] = useState('');
  const [resetSignal, setResetSignal] = useState(0);
  const tokenWaiter = useRef<((value: string) => void) | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLLegendElement>(null);
  const movedAt = useRef(0);

  type TextField = Exclude<keyof typeof initialForm, ListField | 'consent'>;
  const bind = (field: TextField) => ({
    name: field,
    value: form[field],
    onChange: (e: { target: { value: string } }) => setForm((prev) => ({ ...prev, [field]: e.target.value })),
  });

  const openIntro = (open: boolean) => {
    setShowIntro(open);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goTo = (next: number) => {
    movedAt.current = Date.now();
    setError('');
    setStep(next);
  };

  /* À chaque changement d'étape : le titre reçoit le focus (lecteurs d'écran, clavier) et la
     carte remonte en haut de l'écran si elle n'y tient pas en entier. */
  useEffect(() => {
    if (!movedAt.current) return;
    titleRef.current?.focus({ preventScroll: true });
    const box = cardRef.current?.getBoundingClientRect();
    if (box && (box.top < 0 || box.bottom > window.innerHeight)) cardRef.current?.scrollIntoView({ block: 'start' });
  }, [step]);

  /* Le second clic d'un double-clic tombe sur le bouton de l'étape suivante : on l'ignore */
  const isDoubleClick = () => Date.now() - movedAt.current < 400;

  /* Contrôle du navigateur, puis mêmes règles que l'API : une erreur s'affiche à l'étape du
     champ concerné, pas à l'envoi. */
  const next = () => {
    const el = formRef.current;
    if (!el || isDoubleClick() || !el.reportValidity()) return;
    for (const name of formSteps[step].fields) {
      const checked = validateForm({ [name]: TRIAL_SPEC[name] }, form);
      if (!checked.ok) {
        setError(checked.error);
        const input = el.elements.namedItem(name);
        if (input instanceof HTMLElement) input.focus();
        return;
      }
    }
    if (step === 0 && !hasCountryCode(form.phone)) {
      setError("Indiquez le numéro avec l'indicatif du pays, par exemple +221 77 123 45 67.");
      const input = el.elements.namedItem('phone');
      if (input instanceof HTMLElement) input.focus();
      return;
    }
    goTo(step + 1);
  };

  /* « Continuer » n'est pas un bouton d'envoi : la mesure d'audience compterait un formulaire
     envoyé par étape. La touche Entrée est donc reprise ici. */
  const onKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || step === LAST_STEP || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    next();
  };

  const toggleArray = (field: ListField, value: string) => {
    setForm((prev) => {
      const arr = prev[field];
      return { ...prev, [field]: arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value] };
    });
  };

  const handleToken = (value: string) => {
    setToken(value);
    if (value && tokenWaiter.current) {
      tokenWaiter.current(value);
      tokenWaiter.current = null;
    }
  };

  /** Redemande un jeton au widget ; '' si Cloudflare n'en donne pas à temps. */
  const nextToken = () =>
    new Promise<string>((resolve) => {
      const timer = window.setTimeout(() => {
        tokenWaiter.current = null;
        resolve('');
      }, NEXT_TOKEN_TIMEOUT_MS);
      tokenWaiter.current = (value) => {
        window.clearTimeout(timer);
        resolve(value);
      };
      setResetSignal((n) => n + 1);
    });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (step !== LAST_STEP || isDoubleClick()) return;
    if (!passwordMeetsRule(password)) {
      setError(PASSWORD_RULE_FR);
      return;
    }
    if (!form.consent) {
      setError("Veuillez accepter les conditions d'utilisation et la politique de confidentialité pour continuer.");
      return;
    }
    if (!token) {
      setError('Vérification anti-robot en cours. Réessayez dans un instant.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await createTrialAccount({ ...form, countryCode: countryCodes[form.country] ?? null, password, honeypot: form.info_supp, turnstileToken: token });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'La création du compte a échoué. Veuillez réessayer.';
      // Adresse ou numéro refusés : retour à l'étape où on les corrige.
      if (/e-?mail|téléphone|indicatif/i.test(message)) goTo(0);
      setError(message);
      setLoading(false);
      setResetSignal((n) => n + 1);
      return;
    }
    // Les réponses de qualification restent envoyées à l'équipe commerciale. Leur route demande
    // sa propre preuve anti-robot : celle de l'inscription ne sert qu'une fois. Un échec ici
    // n'empêche rien : le compte existe et l'équipe reçoit aussi l'alerte de l'API.
    if (!form.info_supp) {
      const mailToken = await nextToken();
      if (mailToken) {
        fetch('/api/essai-gratuit', {
          method: 'POST',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...form, [TURNSTILE_FIELD]: mailToken }),
        }).catch(() => {});
      }
      trackLead('essai');
    }
    // Le bouton reste désactivé jusqu'à la page suivante : le compte n'est créé qu'une fois.
    router.push('/essai-gratuit/confirmation');
  };

  if (showIntro) {
    return (
      <>
        <section className="page-head split trial-head">
          <div>
            <p className="pill"><i aria-hidden="true"></i>Essai gratuit accompagné · 15 jours · Aucun abonnement</p>
            <h1>Démarrez votre essai gratuit <span>de 15 jours en 3 étapes&nbsp;!</span></h1>
            <p className="lead">Profitez de la puissance de Targetym AI — jusqu&apos;à 30 agents IA RH — sans engagement. Créez votre compte en quelques minutes, sans carte bancaire. Un guide vous accompagne à la première connexion, et notre équipe reste à votre écoute.</p>
            <ul className="head-checks">
              <li><CheckIco />Accès complet à toutes les fonctionnalités</li>
              <li><CheckIco />Accompagnement personnalisé</li>
              <li><CheckIco />Données sécurisées</li>
            </ul>
            <div className="actions"><button className="btn btn-mint" type="button" onClick={() => openIntro(false)}>Créer mon compte d&apos;essai <span aria-hidden="true">→</span></button> <Link className="btn btn-plain" href="/contact">Parler à un expert</Link></div>
          </div>
          <figure className={videoPlaying ? 'tv is-playing' : 'tv'} data-cut>
            <div className="tv-frame">
              {videoPlaying ? (
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${VIDEO_ID}?autoplay=1`}
                  title="Targetym AI — Présentation"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              ) : (
                <button type="button" className="tv-play" onClick={() => setVideoPlaying(true)} aria-label="Lire la vidéo de présentation Targetym AI">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`https://img.youtube.com/vi/${VIDEO_ID}/maxresdefault.jpg`} alt="Targetym AI — Présentation" loading="lazy" />
                  <span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z" /></svg></span>
                </button>
              )}
            </div>
            <figcaption className="dock dock-tr"><span className="v-live"><i aria-hidden="true"></i>Découvrez Targetym AI en action</span></figcaption>
          </figure>
        </section>

        <section className="section sec-anim" aria-labelledby="steps-title">
          <h2 className="head-duo left" id="steps-title">Trois étapes <span>de l&apos;inscription au démarrage</span></h2>
          <ol className="uc-steps trial-steps">
            {steps.map((s, i) => (
              <li key={s.number} className={i === 1 ? 'uc-step is-module' : 'uc-step'}>
                <p className="uc-step-k"><LineIco name={s.icon} />{s.duration}<b>{s.number}</b></p>
                <h3>{s.title}</h3>
                <p className="trial-d">{s.description}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="section sec-anim" aria-label="Targetym AI en chiffres">
          <div className="fig-band" data-cut>
            <span className="dock dock-tl fig-dock" aria-hidden="true"><span className="fig-tag">En chiffres</span></span>
            <ul className="fig-row is-3">
              <li><b>+30</b> <i>Agents IA intégrés</i></li>
              <li><b>50%</b> <i>Du temps RH automatisé</i></li>
              <li><b>360°</b> <i>Pilotage 360 degrés</i></li>
            </ul>
          </div>
        </section>

        <section className="section sec-anim" aria-labelledby="next-title">
          <div className="next-band">
            <div>
              <h2 id="next-title">Prêt à démarrer&nbsp;? <span>Créez votre compte d&apos;essai</span></h2>
              <p><strong>15 jours</strong> gratuits, sans carte bancaire.</p>
            </div>
            <button className="btn btn-mint" type="button" onClick={() => openIntro(false)}>Créer mon compte d&apos;essai <span aria-hidden="true">→</span></button>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <section className="page-head">
        <h1>Créer mon compte d&apos;essai <span>gratuit, sans carte bancaire</span></h1>
        <p className="lead">Cinq étapes courtes. Vous recevez ensuite un e-mail pour confirmer votre adresse et accéder à votre espace.</p>
      </section>

      <section className="section" aria-label="Formulaire d'inscription">
        <div className="req">
          <div className="form-card" ref={cardRef}>
            <Stepper current={step} onBack={goTo} />
            <form ref={formRef} onSubmit={handleSubmit} onKeyDown={onKeyDown}>
              <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
                <input type="text" tabIndex={-1} autoComplete="off" {...bind('info_supp')} />
              </div>
              <fieldset className="f-set">
                <legend className="f-title" ref={titleRef} tabIndex={-1}><small>Étape {step + 1} sur {formSteps.length} </small>{formSteps[step].title}</legend>
                {step === 0 && (
                  <div className="f-grid">
                    <div className="f-field"><label htmlFor="t-first">Prénom <small>*</small></label><input id="t-first" type="text" autoComplete="given-name" required {...bind('firstName')} /></div>
                    <div className="f-field"><label htmlFor="t-last">Nom <small>*</small></label><input id="t-last" type="text" autoComplete="family-name" required {...bind('lastName')} /></div>
                    <div className="f-field"><label htmlFor="t-mail">Email professionnel <small>*</small></label><input id="t-mail" type="email" autoComplete="email" placeholder="prenom@entreprise.com" required {...bind('email')} /></div>
                    <div className="f-field"><label htmlFor="t-tel">Téléphone avec l&apos;indicatif <small>*</small></label><input id="t-tel" type="tel" autoComplete="tel" placeholder="+221 77 000 00 00" required {...bind('phone')} /></div>
                    <div className="f-field span2"><label htmlFor="t-job">Poste / Fonction <small>*</small></label><input id="t-job" type="text" autoComplete="organization-title" placeholder="DRH, Responsable RH, CEO, DAF…" required {...bind('jobTitle')} /></div>
                  </div>
                )}
                {step === 1 && (
                  <div className="f-grid">
                    <div className="f-field span2"><label htmlFor="t-org">Nom de l&apos;entreprise <small>*</small></label><input id="t-org" type="text" autoComplete="organization" required {...bind('company')} /></div>
                    <div className="f-field"><label htmlFor="t-sector">Secteur d&apos;activité</label><select id="t-sector" {...bind('sector')}><option value="">Sélectionner…</option>{sectors.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
                    <div className="f-field"><label htmlFor="t-size">Taille de l&apos;entreprise</label><select id="t-size" {...bind('companySize')}><option value="">Sélectionner…</option>{companySizes.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
                    <div className="f-field"><label htmlFor="t-country">Pays</label><select id="t-country" {...bind('country')}><option value="">Sélectionner…</option>{countries.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
                    <div className="f-field"><label htmlFor="t-city">Ville</label><input id="t-city" type="text" autoComplete="address-level2" {...bind('city')} /></div>
                    <div className="f-field span2"><label htmlFor="t-tools">Outil(s) RH actuellement utilisé(s)</label><input id="t-tools" type="text" placeholder="Excel, Sage, SAP, Odoo, aucun…" {...bind('currentTools')} /></div>
                  </div>
                )}
                {step === 2 && <Chips name="mainChallenges" options={challenges} values={form.mainChallenges} onToggle={toggleArray} />}
                {step === 3 && <Chips name="mainObjectives" options={objectives} values={form.mainObjectives} onToggle={toggleArray} />}
                {step === LAST_STEP && (
                  <div className="f-stack">
                    <div className="f-field"><label htmlFor="t-source">Comment avez-vous entendu parler de nous&nbsp;?</label><select id="t-source" {...bind('howDidYouHear')}><option value="">Sélectionner…</option>{sources.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
                    <div className="f-field"><label htmlFor="t-msg">Message complémentaire <small>(facultatif)</small></label><textarea id="t-msg" placeholder="Décrivez votre contexte, vos questions, vos contraintes particulières…" {...bind('message')} /></div>
                    <div className="f-field"><label htmlFor="t-pass">Mot de passe <small>*</small></label><input id="t-pass" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(e) => setPassword(e.target.value)} /><p className="f-hint">{PASSWORD_RULE_FR}</p></div>
                    <label className="f-consent">
                      <input type="checkbox" checked={form.consent} onChange={(e) => setForm((prev) => ({ ...prev, consent: e.target.checked }))} />
                      <span>J&apos;accepte les <Link href="/terms">conditions d&apos;utilisation</Link> et la <Link href="/privacy">politique de confidentialité</Link>, et que mes données soient utilisées pour me recontacter dans le cadre de mon essai gratuit Targetym AI. Conformément au RGPD, vous pouvez exercer vos droits à tout moment en écrivant à <a href="mailto:sales@agiltym.com">sales@agiltym.com</a>. *</span>
                    </label>
                  </div>
                )}
              </fieldset>

              <TurnstileWidget onToken={handleToken} resetSignal={resetSignal} />

              {error && <p className="f-error" role="alert">{error}</p>}

              <div className="f-nav">
                {step > 0 && <button className="btn btn-plain" type="button" onClick={() => goTo(step - 1)} disabled={loading}><span aria-hidden="true">←</span> Retour</button>}
                {step < LAST_STEP ? (
                  <button key="next" className="btn btn-mint" type="button" onClick={next}>Continuer <span aria-hidden="true">→</span></button>
                ) : (
                  <button key="send" className="btn btn-mint" type="submit" disabled={loading}>
                    {loading ? <><span className="spin" aria-hidden="true"></span>Création en cours…</> : <>Créer mon compte d&apos;essai <span aria-hidden="true">→</span></>}
                  </button>
                )}
              </div>
              {step === LAST_STEP && <p className="f-note">Vous recevrez ensuite un e-mail pour confirmer votre adresse.</p>}
            </form>
          </div>

          <aside className="req-side">
            <div className="req-card">
              <p className="uc-kicker"><span className="live-dot" aria-hidden="true"></span>Après votre inscription</p>
              <h2>La suite en 3 étapes</h2>
              <ol className="req-list">
                {nextSteps.map((s) => (
                  <li key={s.title}><span><LineIco name={s.icon} /></span><div><b>{s.title}</b><i>{s.detail}</i></div></li>
                ))}
              </ol>
            </div>
            <button className="btn btn-plain req-back" type="button" onClick={() => openIntro(true)}><span aria-hidden="true">←</span> Voir la présentation</button>
            <p className="f-note">Une question&nbsp;? <Link href="/contact">Écrivez-nous</Link>.</p>
          </aside>
        </div>
      </section>
    </>
  );
}
