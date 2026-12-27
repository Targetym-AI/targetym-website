import { configChatwoot } from '@/lib/site/assistant/chatwoot';
import { assistantActif } from '@/lib/site/assistant/config';
import { adresseVisiteur, autoriser } from '@/lib/site/assistant/plafonds';
import { FormulaireRequis, suiteConversation } from '@/lib/site/assistant/support';
import { isSameOrigin } from '@/lib/site/formValidation';

/* Retour du visiteur : la fenêtre relit sa conversation (réponses de l'équipe arrivées pendant son absence) et signale
   ce qu'il a sous les yeux. Chatwoot vérifie que la conversation est bien la sienne. */
export async function POST(request: Request) {
  const cfg = configChatwoot();
  if (!assistantActif() || !cfg) return Response.json({ error: 'Introuvable.' }, { status: 404 });
  if (!isSameOrigin(request.headers)) return Response.json({ error: 'Requête refusée.' }, { status: 403 });
  if (!autoriser(`suite:${adresseVisiteur(request.headers)}`, 240, 3_600_000)) return Response.json({ error: 'Trop de requêtes.' }, { status: 429 });
  const corps = (await request.json().catch(() => null)) as { chatwoot?: unknown; vu?: unknown } | null;
  try {
    return Response.json(await suiteConversation(cfg, corps?.chatwoot, corps?.vu === true));
  } catch (err) {
    if (err instanceof FormulaireRequis) return Response.json({ formulaireRequis: true }, { status: 409 });
    console.error('[assistant de chat] relecture de la conversation', err);
    return Response.json({ error: 'Conversation momentanément indisponible.' }, { status: 502 });
  }
}
