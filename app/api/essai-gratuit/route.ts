import { NextRequest, NextResponse } from 'next/server';
import { handleProtectedFormRequest, processTrial } from '../../../lib/site/leadForms';
import { sendWithResend } from '../../../lib/site/resendSender';
import { verifyWithCloudflare } from '../../../lib/site/turnstile';

export async function POST(req: NextRequest) {
  const { status, body } = await handleProtectedFormRequest(req, processTrial, sendWithResend, verifyWithCloudflare, "Erreur lors de l'envoi.");
  return NextResponse.json(body, { status });
}
