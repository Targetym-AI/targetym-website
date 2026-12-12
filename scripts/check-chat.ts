/**
 * Route des demandes de l'assistant de chat (/api/chat-demande) : clé partagée, validation,
 * e-mail produit, en-têtes de sécurité. Faux envoi : aucun e-mail n'est envoyé, Resend n'est jamais appelé.
 */
import assert from 'node:assert/strict';
import { buildChat, cleValide, lireConversation, processChat } from '../lib/site/chatDemande';
import type { LeadMail, SendLead } from '../lib/site/leadForms';
import { securityHeaders } from '../lib/site/securityHeaders.mjs';

let total = 0;
let echecs = 0;
async function verifier(libelle: string, fn: () => Promise<void> | void): Promise<void> {
  total += 1;
  try {
    await fn();
    console.log(`✓ ${libelle}`);
  } catch (e) {
    echecs += 1;
    console.error(`✗ ${libelle}\n    ${(e as Error).message.split('\n')[0]}`);
  }
}

function fauxEnvoi(): { send: SendLead; envoyes: LeadMail[] } {
  const envoyes: LeadMail[] = [];
  return { envoyes, send: async (mail) => { envoyes.push(mail); return {}; } };
}

const CHAMPS = { prenom: 'Awa', nom: 'Diop', entreprise: 'Sahel Mines', email: 'awa@exemple.sn', telephone: '', type_demande: 'demo', besoin: 'Je souhaite une démo.' };
const FIL = [{ role: 'user', content: 'Je voudrais une démo' }, { role: 'assistant', content: 'Remplissez le formulaire ci-dessous.' }];

async function main() {
  await verifier('clé : acceptée seulement si identique, refusée si absente côté serveur', () => {
    assert.equal(cleValide('s3cret-long', 's3cret-long'), true);
    assert.equal(cleValide('s3cret-lonG', 's3cret-long'), false);
    assert.equal(cleValide(null, 's3cret-long'), false);
    assert.equal(cleValide('s3cret-long', undefined), false);
  });

  await verifier('demande complète : un e-mail, objet et réponse vers le visiteur', async () => {
    const { send, envoyes } = fauxEnvoi();
    const r = await processChat({ champs: CHAMPS, conversation: FIL }, send);
    assert.equal(r.status, 200);
    assert.equal(envoyes.length, 1);
    assert.equal(envoyes[0].subject, '[Chat Targetym] Démo : Awa Diop (Sahel Mines)');
    assert.equal(envoyes[0].replyTo, 'awa@exemple.sn');
    assert.ok(envoyes[0].html.includes('Je voudrais une démo'));
  });

  await verifier('téléphone seul : accepté, sans adresse de réponse', async () => {
    const { send, envoyes } = fauxEnvoi();
    const r = await processChat({ champs: { ...CHAMPS, email: '', telephone: '+225 07 00 00 00 01' } }, send);
    assert.equal(r.status, 200);
    assert.equal(envoyes[0].replyTo, undefined);
    assert.ok(envoyes[0].html.includes('rappeler au téléphone'));
  });

  await verifier('refus : sans prénom, sans contact, e-mail invalide, type inconnu', async () => {
    const { send, envoyes } = fauxEnvoi();
    for (const champs of [
      { ...CHAMPS, prenom: '' },
      { ...CHAMPS, email: '', telephone: '' },
      { ...CHAMPS, email: 'pas-une-adresse' },
      { ...CHAMPS, type_demande: 'piratage' },
    ]) {
      assert.equal((await processChat({ champs }, send)).status, 400);
    }
    assert.equal((await processChat('n importe quoi', send)).status, 400);
    assert.equal(envoyes.length, 0);
  });

  await verifier('HTML neutralisé dans l\'e-mail et retours à la ligne retirés de l\'objet', () => {
    const mail = buildChat({ ...CHAMPS, prenom: 'Awa\r\nBcc: x@y.z', besoin: '<script>alert(1)</script>' }, [{ role: 'user', content: '<img src=x onerror=1>' }]);
    assert.ok(!mail.subject.includes('\n') && !mail.subject.includes('\r'));
    assert.ok(!mail.html.includes('<script>') && !mail.html.includes('<img'));
  });

  await verifier('conversation mal formée : écartée, la demande part quand même', async () => {
    assert.deepEqual(lireConversation([{ role: 'system', content: 'x' }]), []);
    assert.deepEqual(lireConversation('x'), []);
    const { send, envoyes } = fauxEnvoi();
    assert.equal((await processChat({ champs: CHAMPS, conversation: [{ role: 'hacker' }] }, send)).status, 200);
    assert.equal(envoyes.length, 1);
  });

  await verifier('en-têtes : le service du chat autorisé seulement s\'il est configuré', () => {
    const avec = securityHeaders({ apiUrl: 'https://api.targetym.ai', isDev: false, isPreview: true, enforceFullPolicy: true, chatUrl: 'https://chat.agiltym.com/' });
    const sans = securityHeaders({ apiUrl: 'https://api.targetym.ai', isDev: false, isPreview: true, enforceFullPolicy: true });
    const csp = (h: { key: string; value: string }[]) => h.find((x) => x.key === 'Content-Security-Policy')!.value;
    assert.match(csp(avec), /script-src [^;]*https:\/\/chat\.agiltym\.com/);
    assert.match(csp(avec), /frame-src [^;]*https:\/\/chat\.agiltym\.com/);
    assert.ok(!csp(sans).includes('chat.agiltym.com'));
  });

  console.log(`\n${total - echecs}/${total} vérifications réussies`);
  if (echecs) process.exit(1);
}

main();
