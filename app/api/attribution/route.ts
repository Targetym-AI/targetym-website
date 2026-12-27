import {
  ATTRIBUTION_SOURCE,
  ATTRIBUTION_VISIT_ID,
  attributionActive,
  envoyerAttribution,
  lienAttribution,
} from '@/lib/site/attribution';

/* Seules les pages du site envoient des visites. L'origine se compare à l'hôte appelé, pas à
   request.url, que le serveur de développement réécrit en localhost. */
function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return false;
  try {
    const url = new URL(origin);
    return url.host === host && (url.protocol === 'https:' || url.protocol === 'http:');
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!attributionActive()) return new Response(null, { status: 404 });
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return new Response(null, { status: 415 });
  }

  const text = await request.text().catch(() => '');
  if (text.length > 1024) return new Response(null, { status: 413 });
  let data: Record<string, unknown> | null = null;
  try {
    data = JSON.parse(text);
  } catch {}
  if (
    typeof data?.id !== 'string' ||
    !ATTRIBUTION_VISIT_ID.test(data.id) ||
    typeof data.source !== 'string' ||
    !ATTRIBUTION_SOURCE.test(data.source)
  ) {
    return new Response(null, { status: 400 });
  }

  // Seuls ces champs partent au collecteur ; tout le reste du corps est ignoré.
  const tag = lienAttribution(data.campaign, data.link);
  const sent = await envoyerAttribution({ type: 'visit', id: data.id, source: data.source, ...tag });
  return new Response(null, { status: sent ? 204 : 503 });
}
