'use client';

import '@ui-sdk/core/layer.css';
import '@ui-sdk/web/dialog';
import '@ui-sdk/web/field';
import '@ui-sdk/web/switch';
import type { UiDialogElement } from '@ui-sdk/web/dialog';
import type { UiSwitchElement } from '@ui-sdk/web/switch';
import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { allows, CONSENT_KEY, readChoice, saveChoice, type ConsentChoice } from '@/lib/site/consent';
import { startGoogle, stopGoogle } from '@/lib/site/googleTag';

/* Les éléments ui-* sont promus (data-slot, ARIA) avant l'hydratation : React ne doit pas s'en plaindre. */
const upgraded = { suppressHydrationWarning: true } as const;

/* Copie versionnée du script de mesure d'OHADY : changer ?v= à chaque modification du fichier. */
const ATTRIBUTION_SCRIPT = '/assets/js/site-attribution.js?v=1';
/* Clé de session du script (« attribution:<data-site> »), pour purger une visite sans accord. */
const ATTRIBUTION_SESSION_KEY = 'attribution:targetym';

/* Bandeau de choix, panneau de préférences et chargement des mesures d'audience : Google
   Analytics, seulement après accord, et le script H&C si le collecteur est configuré
   (`campaigns`, voir le layout). */
export default function Consent({ campaigns }: { campaigns: boolean }) {
  const dialogRef = useRef<HTMLElement>(null);
  const switchRef = useRef<HTMLElement>(null);
  const current = useRef<ConsentChoice | null>(null);
  const [mounted, setMounted] = useState(false);
  const [choice, setChoice] = useState<ConsentChoice | null>(null);
  const titleId = useId();

  const decide = useCallback((audience: boolean) => {
    current.current = saveChoice(audience);
    setChoice(current.current);
    document.dispatchEvent(new CustomEvent('hc:consent', { detail: { audience } }));
  }, []);

  useEffect(() => {
    current.current = readChoice();
    setChoice(current.current);
    setMounted(true);

    // Sans accord, aucune visite ne doit rester en session (onglet restauré, retrait décidé ailleurs).
    if (!allows(current.current, 'audience')) {
      try { sessionStorage.removeItem(ATTRIBUTION_SESSION_KEY); } catch {}
    }

    window.hcConsent = {
      get: () => current.current,
      has: (category) => allows(current.current, category),
      open: () => {
        void customElements
          .whenDefined('ui-dialog')
          .then(() => (dialogRef.current as UiDialogElement | null)?.api.open());
      },
    };

    // Le script lit window.hcConsent dès son exécution et document.currentScript pour ses
    // attributs : il est inséré une fois l'API prête, en script classique non différé.
    if (campaigns && !document.querySelector('script[data-site="targetym"]')) {
      const script = document.createElement('script');
      script.src = ATTRIBUTION_SCRIPT;
      script.async = false;
      script.dataset.site = 'targetym';
      script.dataset.endpoint = '/api/attribution';
      document.body.append(script);
    }

    return () => {
      delete window.hcConsent;
    };
  }, [campaigns]);

  // Google suit le choix, d'où qu'il vienne : bandeau, panneau, autre onglet ou visite passée.
  useEffect(() => {
    if (!mounted) return;
    if (allows(choice, 'audience')) startGoogle();
    else stopGoogle();
  }, [choice, mounted]);

  // Un choix fait dans un autre onglet vaut ici aussi : le retrait coupe la mesure partout.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== CONSENT_KEY) return;
      current.current = readChoice();
      setChoice(current.current);
      document.dispatchEvent(
        new CustomEvent('hc:consent', { detail: { audience: allows(current.current, 'audience') } }),
      );
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // L'interrupteur du panneau suit le choix enregistré et le modifie à son tour.
  useEffect(() => {
    const el = switchRef.current as UiSwitchElement | null;
    if (!el) return;
    const onChange = (event: Event) => {
      const { value } = (event as CustomEvent<{ value: boolean }>).detail;
      if (value !== (current.current?.audience === true)) decide(value);
    };
    el.addEventListener('checkedchange', onChange);
    return () => el.removeEventListener('checkedchange', onChange);
  }, [decide]);

  useEffect(() => {
    const el = switchRef.current as UiSwitchElement | null;
    const audience = choice?.audience === true;
    if (el && el.checked !== audience) el.checked = audience;
  }, [choice, mounted]);

  return (
    <>
      {mounted && choice === null && (
        <section className="consent" aria-labelledby={titleId}>
          <h2 id={titleId} className="consent__title">Mesure d&apos;audience</h2>
          <p className="consent__text">
            Avec votre accord, Google Analytics dépose des cookies pour mesurer les visites, les pages
            vues, les demandes envoyées et l&apos;efficacité de nos publicités.{' '}
            {campaigns && <>Nous comptons aussi le lien qui vous a amené ici (LinkedIn, brochure, e-mail).{' '}</>}
            Sans votre accord, Google Analytics n&apos;est pas chargé. Ces mesures ne servent pas à vous
            cibler avec de la publicité.{' '}
            <Link href="/privacy#article-8">En savoir plus</Link>
          </p>
          <div className="consent__actions">
            <button type="button" className="btn btn-plain consent__btn" onClick={() => decide(false)}>
              Refuser
            </button>
            <button type="button" className="btn btn-mint consent__btn" onClick={() => decide(true)}>
              Accepter
            </button>
          </div>
        </section>
      )}

      <ui-dialog {...upgraded} ref={dialogRef}>
        <ui-dialog-backdrop {...upgraded} class="consent-backdrop" hidden />
        <ui-dialog-content {...upgraded} class="consent-dialog" hidden>
          <ui-dialog-title {...upgraded} class="consent-dialog__title">Vos choix de cookies</ui-dialog-title>
          <ui-dialog-description {...upgraded} class="consent-dialog__lead">
            Votre choix est conservé six mois sur cet appareil. Vous pouvez le changer ici à tout moment.
          </ui-dialog-description>

          <div className="consent-dialog__item">
            <div>
              <p className="consent-dialog__name">Nécessaires</p>
              <p className="consent-dialog__hint">Mémorisent votre choix et font fonctionner le site.</p>
            </div>
            <p className="consent-dialog__state">Toujours actifs</p>
          </div>

          <ui-field {...upgraded} class="consent-dialog__item">
            <div>
              <ui-field-label {...upgraded} class="consent-dialog__name">Mesure d&apos;audience</ui-field-label>
              <ui-field-description {...upgraded} class="consent-dialog__hint">
                Google Analytics mesure les visites, les pages vues, les demandes envoyées et
                l&apos;efficacité de nos publicités, avec des cookies.{campaigns && <> Nous comptons aussi le lien qui vous a amené ici.</>}
              </ui-field-description>
            </div>
            <ui-switch {...upgraded} ref={switchRef} class="consent-switch">
              <ui-switch-thumb {...upgraded} class="consent-switch__thumb" />
            </ui-switch>
          </ui-field>

          <p className="consent-dialog__note">
            Si vous désactivez la mesure, Google Analytics s&apos;arrête aussitôt et ses cookies sont
            effacés. Détails dans la <Link href="/privacy#article-8">politique de confidentialité</Link>.
          </p>

          <div className="consent-dialog__actions">
            <ui-dialog-close {...upgraded}>
              <button type="button" className="btn btn-mint consent__btn">Fermer</button>
            </ui-dialog-close>
          </div>
        </ui-dialog-content>
      </ui-dialog>
    </>
  );
}
