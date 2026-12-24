import { Manrope, Nunito } from 'next/font/google';

import '@/styles/site/styles.css';
import '@/styles/site/pages.css';
import '@/styles/site/plans.css';
import '@/styles/site/runtime.css';
import '@/styles/site/extras.css';
import '@/styles/site/assistant.css';
import SiteNav from '@/components/site/SiteNav';
import SiteFooter from '@/components/site/SiteFooter';
import SiteShell from '@/components/site/SiteShell';
import SiteEffects from '@/components/site/SiteEffects';
import Analytics, { CutBootstrap } from '@/components/site/Analytics';
import Consent from '@/components/site/Consent';
import AssistantChat from '@/components/site/assistant/AssistantChat';
import AssistantSupport from '@/components/site/assistant/AssistantSupport';
import { configChatwoot } from '@/lib/site/assistant/chatwoot';
import { attributionActive } from '@/lib/site/attribution';
import { rootMetadata } from '@/lib/seo';

const nunito = Nunito({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-nunito',
  display: 'swap',
});

const manrope = Manrope({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-manrope',
  display: 'swap',
});

export const metadata = rootMetadata;

/* Pages du prototype v3 : CSS du prototype tel quel, sans Tailwind ni globals.css */
export default function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className={`${nunito.variable} ${manrope.variable}`} suppressHydrationWarning>
      <head>
        <CutBootstrap />
        <Analytics />
      </head>
      <body>
        <SiteShell nav={<SiteNav />} footer={<SiteFooter />}>{children}</SiteShell>
        <SiteEffects />
        {/* Assistant de chat : seulement si NEXT_PUBLIC_ASSISTANT_ACTIF=oui. Relié à Chatwoot si toutes ses variables sont posées. */}
        {process.env.NEXT_PUBLIC_ASSISTANT_ACTIF === 'oui' && (configChatwoot() ? <AssistantSupport /> : <AssistantChat />)}
        {/* Bandeau, panneau de choix et mesures d'audience ; celle des campagnes H&C seulement si son collecteur est configuré */}
        <Consent campaigns={attributionActive()} />
      </body>
    </html>
  );
}
