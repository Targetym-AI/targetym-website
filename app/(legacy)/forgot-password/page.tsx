'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Mail, Loader2, ArrowLeft, CheckCircle } from 'lucide-react';
import { getAuthErrorMessage } from '@/lib/error-messages';
import TurnstileWidget from '@/components/site/TurnstileWidget';

// TLS force partout, SAUF pour un hote local - meme regle que
// targetym-dashboard/lib/apiUrl.ts (resolveApiUrl).
const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'https://api.targetym.ai')
  .replace(/^http:\/\/(?!localhost|127\.0\.0\.1|\[::1\])/, 'https://');

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!turnstileToken) {
      setError('Vérification anti-robot en cours. Réessayez dans un instant.');
      return;
    }
    setIsLoading(true);
    setError('');

    let responseStatus: number | undefined;

    try {
      const response = await fetch(`${API_URL}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, turnstile_token: turnstileToken }),
      });

      responseStatus = response.status;

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || 'Une erreur est survenue');
      }

      setSent(true);
    } catch (err) {
      setError(getAuthErrorMessage(err, responseStatus));
      // Un jeton ne sert qu'une fois : en redemander un pour le prochain essai.
      setTurnstileReset((n) => n + 1);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-200px)] bg-gradient-to-br from-primary-50 via-white to-secondary-50 flex items-center justify-center py-12 px-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl shadow-xl p-8">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="w-14 h-14 bg-primary-500 rounded-xl flex items-center justify-center mx-auto mb-4">
              <Mail className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">Mot de passe oublié</h1>
            <p className="text-gray-500 mt-1">
              Entrez votre adresse email pour recevoir un lien de réinitialisation
            </p>
          </div>

          {sent ? (
            /* Success state */
            <div className="text-center">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="w-8 h-8 text-green-600" />
              </div>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">Email envoyé !</h2>
              <p className="text-gray-600 text-sm mb-6">
                Si un compte existe avec l&apos;adresse <strong>{email}</strong>, vous recevrez un email avec les instructions de réinitialisation.
              </p>
              <p className="text-gray-500 text-xs mb-6">
                Le lien expirera dans 24 heures. Vérifiez également votre dossier spam.
              </p>
              <Link
                href="/login"
                className="inline-flex items-center text-sm text-primary-600 hover:text-primary-700 font-medium"
              >
                <ArrowLeft className="w-4 h-4 mr-1" />
                Retour à la connexion
              </Link>
            </div>
          ) : (
            /* Form */
            <>
              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">
                    Adresse email
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="email"
                      id="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="votre@email.com"
                      className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all"
                      required
                    />
                  </div>
                </div>

                <TurnstileWidget onToken={setTurnstileToken} resetSignal={turnstileReset} />

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3 px-4 bg-dark text-white font-medium rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                      Envoi en cours...
                    </>
                  ) : (
                    'Envoyer le lien de réinitialisation'
                  )}
                </button>
              </form>

              <div className="mt-6 text-center">
                <Link
                  href="/login"
                  className="inline-flex items-center text-sm text-primary-600 hover:text-primary-700 font-medium"
                >
                  <ArrowLeft className="w-4 h-4 mr-1" />
                  Retour à la connexion
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
