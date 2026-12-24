import localFont from "next/font/local";

import "./globals.css";
import "@/styles/site/chrome.css";
import "@/styles/site/runtime.css";
import SiteChrome from "@/components/SiteChrome";
import Analytics, { CutBootstrap } from "@/components/site/Analytics";
import { rootMetadata } from "@/lib/seo";

/* Polices servies depuis le dépôt : la construction ne dépend pas de Google Fonts. */
const nunito = localFont({
  src: "../fonts/nunito-latin.woff2",
  weight: "400 900",
  variable: "--font-nunito",
  display: "swap",
});

const inter = localFont({
  src: "../fonts/inter-latin.woff2",
  weight: "300 700",
  variable: "--font-inter",
  display: "swap",
});

const lora = localFont({
  src: [
    { path: "../fonts/lora-latin.woff2", weight: "400 700", style: "normal" },
    { path: "../fonts/lora-latin-italic.woff2", weight: "400 700", style: "italic" },
  ],
  variable: "--font-lora",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

/* Police du texte de la nav et du pied de page du nouveau site */
const manrope = localFont({
  src: "../fonts/manrope-latin.woff2",
  weight: "400 700",
  variable: "--font-manrope",
  display: "swap",
});

export const metadata = rootMetadata;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      className={`${nunito.variable} ${inter.variable} ${lora.variable} ${manrope.variable}`}
      suppressHydrationWarning
    >
      <head>
        <CutBootstrap />
        <Analytics />
      </head>
      <body className="font-body antialiased">
        <SiteChrome>{children}</SiteChrome>
      </body>
    </html>
  );
}
