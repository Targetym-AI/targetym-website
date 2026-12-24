import localFont from 'next/font/local';

import '@/styles/site/styles.css';
import '@/styles/site/pages.css';
import '@/styles/site/runtime.css';
import '@/styles/site/extras.css';
import SiteNav from '@/components/site/SiteNav';
import SiteFooter from '@/components/site/SiteFooter';
import SiteShell from '@/components/site/SiteShell';
import SiteEffects from '@/components/site/SiteEffects';
import Analytics, { CutBootstrap } from '@/components/site/Analytics';
import { rootMetadata } from '@/lib/seo';

/* Polices servies depuis le dépôt : la construction ne dépend pas de Google Fonts. */
const nunito = localFont({
  src: '../fonts/nunito-latin.woff2',
  weight: '500 800',
  variable: '--font-nunito',
  display: 'swap',
});

const manrope = localFont({
  src: '../fonts/manrope-latin.woff2',
  weight: '400 700',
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
      </body>
    </html>
  );
}
