/* Google Analytics 4, seul service Google de mesure du site. Rien n'est chargé tant que le
   visiteur n'a pas accepté : <Consent /> appelle startGoogle et stopGoogle selon son choix.
   L'accord couvre l'audience et l'efficacité de nos annonces Google Ads (ad_storage,
   ad_user_data). Jamais le ciblage : personnalisation et signaux Google restent refusés. */

import { CONSENT_MAX_AGE } from './consent';

/* La propriété qui reçoit les données. */
export const GA_ID = 'G-V7K9V9VJ9V';
/* La balise Google à charger pour elle, dont GA_ID est la seule destination. Ne pas charger
   GA_ID directement : côté Google, cet identifiant appartient à une balise combinée, qui envoie
   à quatre autres propriétés et à Google Ads (AW-17108802870). Constaté le 24/12/2026. */
const TAG_ID = 'GT-K8K3SHQQ';
const DISABLE_KEY = `ga-disable-${GA_ID}` as const;

const GRANTED = {
  analytics_storage: 'granted',
  ad_storage: 'granted',
  ad_user_data: 'granted',
  ad_personalization: 'denied',
};
const DENIED = {
  analytics_storage: 'denied',
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
};

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    [DISABLE_KEY]?: boolean;
  }
}

export function startGoogle() {
  window[DISABLE_KEY] = false;
  if (window.gtag) {
    // Accord redonné après un retrait, sans rechargement de la page.
    window.gtag('consent', 'update', GRANTED);
    return;
  }

  const layer = (window.dataLayer = window.dataLayer || []);
  // gtag.js n'accepte que l'objet « arguments », pas un tableau.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    layer.push(arguments);
  };
  window.gtag('consent', 'default', GRANTED);
  window.gtag('js', new Date());
  window.gtag('config', TAG_ID, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_expires: CONSENT_MAX_AGE / 1000,
    ...cleanReferrer(),
  });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${TAG_ID}`;
  document.head.append(script);
}

/* Refus, retrait ou absence de choix : plus rien n'est mesuré (un événement antérieur au
   retrait peut encore partir, Google les groupe par 5 s), et les cookies Google sont effacés,
   y compris ceux que les anciens tags déposaient sans accord (_ga_…, _gcl_…). */
export function stopGoogle() {
  window[DISABLE_KEY] = true;
  window.gtag?.('consent', 'update', DENIED);
  try { localStorage.removeItem('_gcl_ls'); } catch {}
  const names = document.cookie.split('; ').map((c) => c.split('=')[0]).filter((n) => /^(_ga|_ga_.+|_gcl_.+)$/.test(n));
  const parts = location.hostname.split('.');
  const domains = ['', ...parts.map((_, i) => `; domain=${parts.slice(i).join('.')}`)];
  for (const name of names) {
    for (const domain of domains) document.cookie = `${name}=; path=/; max-age=0${domain}`;
  }
}

/* Demande confirmée par le serveur. Le type de demande est la seule information transmise :
   ne jamais ajouter ici un champ du formulaire. Sans accord, rien n'est envoyé ni gardé. */
export function trackLead(leadType: 'essai' | 'contact') {
  if (!window.gtag || window[DISABLE_KEY]) return;
  window.gtag('event', 'generate_lead', { lead_type: leadType });
}

/* En venant d'une page de compte, l'adresse précédente peut contenir un jeton
   (/reset-password?token=…) : ses paramètres ne partent pas chez Google. */
function cleanReferrer() {
  try {
    const from = new URL(document.referrer);
    if (from.origin === location.origin && from.search) return { page_referrer: from.origin + from.pathname };
  } catch {}
  return {};
}
