/* Mesure d'audience par canal : la route /api/attribution relaie chaque visite au collecteur
   H&C (mini-app d'attribution). Module serveur uniquement : les deux variables ne quittent
   jamais le serveur, et sans elles rien n'est chargé ni transmis. */

type LinkTag = { campaign: string; link: string };
type VisitEvent = { type: 'visit'; id: string; source: string } & Partial<LinkTag>;

export const ATTRIBUTION_VISIT_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const ATTRIBUTION_SOURCE = /^[a-z0-9-]{1,40}$/;

export function lienAttribution(campaign: unknown, link: unknown): LinkTag | undefined {
  if (
    typeof campaign === 'string' &&
    /^[a-z0-9-]{1,64}$/.test(campaign) &&
    typeof link === 'string' &&
    /^hc-[0-9a-f]{16}$/.test(link)
  ) {
    return { campaign, link };
  }
  return undefined;
}

export function attributionActive() {
  return Boolean(process.env.ATTRIBUTION_COLLECTOR_URL && process.env.TARGETYM_ATTRIBUTION_KEY);
}

export async function envoyerAttribution(event: VisitEvent): Promise<boolean> {
  const collector = process.env.ATTRIBUTION_COLLECTOR_URL;
  const key = process.env.TARGETYM_ATTRIBUTION_KEY;
  if (!collector || !key) return false;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(new URL('/api/events', collector), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          'X-Attribution-Site': 'targetym',
        },
        body: JSON.stringify(event),
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(2000),
      });
      void response.body?.cancel().catch(() => {});
      if (response.ok) return true;
      if (response.status < 500 && response.status !== 429) break;
    } catch {
      // Un nouvel essai garde le même identifiant : le collecteur dédoublonne.
    }
  }
  console.warn('[attribution] Collecte indisponible', event.type);
  return false;
}
