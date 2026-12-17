import { cleWebhookValide, configChatwoot, lireEtat } from '@/lib/site/assistant/chatwoot';
import { regleCloture, reglePremiereReponse, reglePriseEnCharge, regleReponseNonVue } from '@/lib/site/assistant/support';

export const maxDuration = 30;

const REGLES = {
  'prise-en-charge': reglePriseEnCharge, 'reponse-non-vue': regleReponseNonVue, cloture: regleCloture,
} as const;

type Corps = {
  id?: unknown; event?: string; message_type?: unknown; private?: boolean;
  sender?: { id?: unknown; type?: string }; conversation?: { id?: unknown; display_id?: unknown };
};

/* Appelée par Chatwoot : règles (automatisations « Envoyer un événement Webhook ») et événements du robot.
   Accès : clé secrète dans l'adresse (?cle=…), comparée en temps constant. Le contenu reçu ne sert qu'à connaître le
   numéro de conversation : son état est relu dans Chatwoot avec le jeton du robot avant toute action. */
export async function POST(request: Request) {
  const cfg = configChatwoot();
  if (!cfg) return Response.json({ error: 'Introuvable.' }, { status: 404 });
  const url = new URL(request.url);
  if (!cleWebhookValide(cfg, url.searchParams.get('cle'))) return Response.json({ error: 'Refusé.' }, { status: 401 });
  const regle = url.searchParams.get('regle') ?? '';
  const corps = (await request.json().catch(() => null)) as Corps | null;
  const numero = Number(corps?.conversation?.display_id ?? corps?.conversation?.id ?? corps?.id);

  // Événements du robot : seule la première réponse d'une personne de l'équipe compte (elle vaut prise en charge).
  if (regle === 'robot') {
    const reponseEquipe = corps?.event === 'message_created' && (corps.message_type === 'outgoing' || corps.message_type === 1)
      && !corps.private && corps.sender?.type === 'user' && Number.isInteger(corps.sender.id);
    if (!reponseEquipe) return Response.json({ ok: true });
  } else if (!Object.hasOwn(REGLES, regle)) return Response.json({ error: 'Règle inconnue.' }, { status: 400 });
  if (!Number.isInteger(numero) || numero <= 0) return Response.json({ error: 'Conversation absente.' }, { status: 400 });

  try {
    const etat = await lireEtat(cfg, numero);
    if (etat.boiteId !== cfg.boiteId) return Response.json({ ok: true, ignore: 'autre boîte' });
    const resultat = regle === 'robot'
      ? await reglePremiereReponse(cfg, numero, etat, Number(corps?.sender?.id))
      : await REGLES[regle as keyof typeof REGLES](cfg, numero, etat);
    return Response.json({ ok: true, resultat });
  } catch (err) {
    console.error(`[support] règle ${regle} sur la conversation ${numero}`, err);
    // Un échec signalé à Chatwoot sur un événement du robot lui ferait retirer la conversation à l'assistant.
    return Response.json({ error: 'Échec.' }, { status: regle === 'robot' ? 200 : 500 });
  }
}
