'use client';

/* « Gérer mes cookies », annoncé sur /privacy : rouvre le panneau de choix de <Consent />. */
export default function ConsentLink() {
  return (
    <button type="button" className="foot-link" onClick={() => window.hcConsent?.open()}>
      Gérer mes cookies
    </button>
  );
}
