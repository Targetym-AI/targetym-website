'use client';

/* « Gérer mes cookies », annoncé sur /privacy : rouvre le panneau de choix de <Consent />.
   Les pages de compte n'ont ni mesure ni panneau : le lien y mène à la politique. */
export default function ConsentLink() {
  return (
    <button type="button" className="foot-link" onClick={() => (window.hcConsent ? window.hcConsent.open() : window.location.assign('/privacy#article-8'))}>
      Gérer mes cookies
    </button>
  );
}
