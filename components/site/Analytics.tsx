import { organizationJsonLd } from '@/lib/seo';

/* Balises communes aux deux layouts racines : favicon et JSON-LD.
   Google Analytics est chargé par <Consent />, après accord (lib/site/googleTag.ts). */
export default function Analytics() {
  return (
    <>
      <link rel="icon" href="/favicon.png" type="image/png" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
      />
    </>
  );
}

/* Masque dès le premier rendu les encoches que SiteEffects découpera ; filet de sécurité si le JS ne démarre pas */
export function CutBootstrap() {
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: "(function(d){d.classList.add('js-cut');setTimeout(function(){if(!d.classList.contains('cut-ready'))d.classList.remove('js-cut')},4000)})(document.documentElement)",
      }}
    />
  );
}
