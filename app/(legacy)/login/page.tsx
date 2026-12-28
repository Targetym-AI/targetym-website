'use client';

import { useState, useRef, Suspense, useEffect, useCallback, type PointerEvent as ReactPointerEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { Lock, Mail, Eye, EyeOff, Loader2, Building2, Phone, CheckCircle, Clock, Users, ArrowLeft, ArrowRight, Sparkles, BarChart3, Download, Bot, ShieldCheck, CalendarCheck, ClipboardCheck, UserPlus, Handshake, Star, GraduationCap, Target, ScanLine, CalendarDays, Banknote, Scale, Copy, KeyRound } from 'lucide-react';
import { getAuthErrorMessage } from '@/lib/error-messages';
import { PASSWORD_RULE_FR } from '@/lib/password-rule';
import TurnstileWidget from '@/components/site/TurnstileWidget';

// URL de ton API Railway
// TLS forcé partout, SAUF pour un hôte local — même règle que
// targetym-dashboard/lib/apiUrl.ts (resolveApiUrl).
const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'https://api.targetym.ai')
  .replace(/^http:\/\/(?!localhost|127\.0\.0\.1|\[::1\])/, 'https://');
const DASHBOARD_URL = process.env.NEXT_PUBLIC_DASHBOARD_URL || 'https://dashboard.targetym.ai';

function getRequestedDashboardDestination(requestedPath: string | null): string | null {
  if (!requestedPath || requestedPath.startsWith('//')) {
    return null;
  }

  try {
    const destination = new URL(requestedPath, DASHBOARD_URL);
    const dashboardOrigin = new URL(DASHBOARD_URL).origin;
    const isDashboardPath =
      destination.pathname === '/dashboard' ||
      destination.pathname.startsWith('/dashboard/');

    if (destination.origin !== dashboardOrigin || !isDashboardPath) {
      return null;
    }

    return `${DASHBOARD_URL}${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return null;
  }
}

function getDashboardDestination(role?: string, requestedPath?: string | null): string {
  const requestedDestination = getRequestedDashboardDestination(requestedPath ?? null);
  if (requestedDestination) {
    return requestedDestination;
  }

  const normalized = (role || '').toLowerCase().replace(/[^a-z_]/g, '');
  if (['superadmin', 'super_admin', 'superadmintech', 'platform_admin'].includes(normalized)) {
    return `${DASHBOARD_URL}/dashboard/platform-admin`;
  }
  if (normalized === 'cabinet') {
    return `${DASHBOARD_URL}/dashboard/cabinet`;
  }
  return `${DASHBOARD_URL}/dashboard`;
}

// Domaines emails personnels bloqués
const BLOCKED_EMAIL_DOMAINS = [
  'gmail.com', 'googlemail.com',
  'yahoo.com', 'yahoo.fr', 'yahoo.co.uk', 'ymail.com',
  'hotmail.com', 'hotmail.fr', 'hotmail.co.uk',
  'outlook.com', 'outlook.fr',
  'live.com', 'live.fr',
  'msn.com',
  'icloud.com', 'me.com', 'mac.com',
  'aol.com', 'aol.fr',
  'protonmail.com', 'proton.me',
  'mail.com', 'email.com',
  'gmx.com', 'gmx.fr',
  'zoho.com',
  'yandex.com', 'yandex.ru',
  'mail.ru',
  'orange.fr', 'wanadoo.fr', 'free.fr', 'sfr.fr', 'laposte.net',
];

// Affiché à l'agent que le dashboard renvoie ici après la coupure de la connexion par numéro.
const PHONE_LOGIN_CLOSED_MESSAGE =
  "La connexion par numéro n'est plus ouverte pour votre compte. Reconnectez-vous avec votre e-mail.";

const PHONE_LOGIN_UNAVAILABLE_MESSAGE =
  "La connexion par numéro n'est pas disponible pour le moment.";

// Indicatifs proposés pour la connexion par numéro ; le premier est choisi par défaut.
const PHONE_COUNTRY_CODES = [
  { code: '+221', label: 'Sénégal (+221)' },
  { code: '+225', label: "Côte d'Ivoire (+225)" },
  { code: '+223', label: 'Mali (+223)' },
  { code: '+226', label: 'Burkina Faso (+226)' },
  { code: '+224', label: 'Guinée (+224)' },
  { code: '+229', label: 'Bénin (+229)' },
  { code: '+228', label: 'Togo (+228)' },
  { code: '+227', label: 'Niger (+227)' },
  { code: '+222', label: 'Mauritanie (+222)' },
  { code: '+237', label: 'Cameroun (+237)' },
  { code: '+241', label: 'Gabon (+241)' },
  { code: '+33', label: 'France (+33)' },
];

function isPersonalEmail(email: string): boolean {
  const domain = email.split('@')[1]?.toLowerCase();
  return domain ? BLOCKED_EMAIL_DOMAINS.includes(domain) : false;
}

const BACKGROUND_MODULES = [
  { label: 'Collaborateurs', icon: Users, className: 'module-avatar-01 module-avatar-near' },
  { label: 'Recrutement', icon: UserPlus, className: 'module-avatar-02 module-avatar-mid' },
  { label: 'Onboarding', icon: Handshake, className: 'module-avatar-03 module-avatar-far' },
  { label: 'Talents et carrière', icon: Star, className: 'module-avatar-04 module-avatar-mid' },
  { label: 'Formation', icon: GraduationCap, className: 'module-avatar-05 module-avatar-near' },
  { label: 'Objectifs et OKR', icon: Target, className: 'module-avatar-06 module-avatar-far' },
  { label: 'Présence', icon: ScanLine, className: 'module-avatar-07 module-avatar-mid' },
  { label: 'Congés', icon: CalendarDays, className: 'module-avatar-08 module-avatar-near' },
  { label: 'Paie et rémunération', icon: Banknote, className: 'module-avatar-09 module-avatar-far' },
  { label: 'Analytics', icon: BarChart3, className: 'module-avatar-10 module-avatar-mid' },
  { label: 'Conformité', icon: Scale, className: 'module-avatar-11 module-avatar-near' },
  { label: 'Copilote AI', icon: Sparkles, className: 'module-avatar-12 module-avatar-far' },
] as const;

function ModuleAvatarCloud() {
  return (
    <div className="targetym-module-cloud" aria-hidden="true">
      {BACKGROUND_MODULES.map(({ label, icon: Icon, className }) => (
        <span key={label} className={`targetym-module-avatar ${className}`}>
          <span><Icon /></span>
        </span>
      ))}
    </div>
  );
}

function AgentScene() {
  const sceneRef = useRef<HTMLDivElement | null>(null);

  const handleSceneMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch' || !sceneRef.current) return;

    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;

    sceneRef.current.style.setProperty('--agent-rotate-x', `${6 - y * 10}deg`);
    sceneRef.current.style.setProperty('--agent-rotate-y', `${-12 + x * 16}deg`);
  };

  const resetScene = () => {
    sceneRef.current?.style.setProperty('--agent-rotate-x', '6deg');
    sceneRef.current?.style.setProperty('--agent-rotate-y', '-12deg');
  };

  return (
    <div
      className="agent-stage"
      aria-hidden="true"
      onPointerMove={handleSceneMove}
      onPointerLeave={resetScene}
    >
      <div ref={sceneRef} className="agent-scene">
        <div className="agent-depth-sheet agent-depth-sheet-one" />
        <div className="agent-depth-sheet agent-depth-sheet-two" />

        <svg className="agent-flow-map" viewBox="0 0 780 520" fill="none">
          <defs>
            <linearGradient id="agent-flow-gradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#8DE7D0" stopOpacity="0" />
              <stop offset="0.48" stopColor="#18AE8D" stopOpacity="0.8" />
              <stop offset="1" stopColor="#0C6D6C" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M386 252 C486 177 575 136 681 126" />
          <path d="M380 272 C277 320 192 355 104 380" />
          <path d="M388 284 C282 363 205 414 116 438" />
          <path d="M408 284 C512 354 594 400 690 429" />
        </svg>

        <div className="agent-layer agent-command-layer">
          <div className="agent-float agent-float-slow">
            <div className="agent-liquid-card agent-command-card">
              <div className="agent-command-head">
                <div className="agent-command-brand">
                  <span className="agent-command-icon"><BarChart3 /></span>
                  <span>
                    <strong>Tableau de bord</strong>
                    <small>Vue RH globale</small>
                  </span>
                </div>
                <span className="agent-beta">Aujourd&apos;hui</span>
              </div>

              <div className="agent-dashboard-intro">
                <strong>Bonjour !</strong>
                <span>Voici l&apos;essentiel aujourd&apos;hui.</span>
              </div>

              <div className="agent-dashboard-grid">
                <div className="agent-dashboard-kpi">
                  <div className="agent-dashboard-kpi-label"><Users /> Équipe active</div>
                  <strong>128</strong>
                  <small>+8 ce mois</small>
                </div>
                <div className="agent-dashboard-kpi agent-dashboard-kpi-right">
                  <div className="agent-dashboard-kpi-label"><ClipboardCheck /> Tâches</div>
                  <strong>24</strong>
                  <small>−12 % cette semaine</small>
                </div>
              </div>

              <div className="agent-dashboard-feed">
                <div className="agent-dashboard-feed-head">
                  <strong>Activité récente</strong>
                  <span>Voir tout</span>
                </div>
                <div className="agent-dashboard-row">
                  <i>AD</i><span>Demande de congé approuvée</span><small>15 min</small>
                </div>
                <div className="agent-dashboard-row">
                  <i>MF</i><span>Onboarding terminé</span><small>1 h</small>
                </div>
                <div className="agent-dashboard-row">
                  <i className="agent-ai-avatar"><Sparkles /></i><span>Rapport préparé par le Copilote</span><small>2 h</small>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="agent-layer agent-orb-layer">
          <div className="agent-orb-halo">
            <span className="agent-orb-ring agent-orb-ring-one" />
            <span className="agent-orb-ring agent-orb-ring-two" />
            <span className="agent-orb-core">
              <Sparkles />
            </span>
            <span className="agent-orb-tag">Copilote AI</span>
          </div>
        </div>

        <div className="agent-layer agent-understanding-layer">
          <div className="agent-float agent-float-one">
            <div className="agent-liquid-card agent-number-card">
              <div className="agent-number-card-head">
                <span className="agent-card-icon"><CalendarCheck /></span>
                <strong>Congés approuvés</strong>
              </div>
              <div className="agent-number-card-value"><strong>16</strong><span>ce mois</span></div>
              <svg className="agent-sparkline" viewBox="0 0 100 30" preserveAspectRatio="none">
                <path d="M2 25 C17 24 23 17 36 20 S55 8 68 12 S87 3 98 5" />
              </svg>
            </div>
          </div>
        </div>

        <div className="agent-layer agent-data-layer">
          <div className="agent-float agent-float-two">
            <div className="agent-liquid-card agent-number-card">
              <div className="agent-number-card-head">
                <span className="agent-card-icon agent-card-icon-blue"><Users /></span>
                <strong>Équipe active</strong>
              </div>
              <div className="agent-number-card-value"><strong>128</strong><span>collaborateurs</span></div>
              <svg className="agent-sparkline" viewBox="0 0 100 30" preserveAspectRatio="none">
                <path d="M2 22 C14 20 21 9 34 12 S53 22 67 16 S88 5 98 8" />
              </svg>
            </div>
          </div>
        </div>

        <div className="agent-layer agent-report-layer">
          <div className="agent-float agent-float-three">
            <div className="agent-liquid-card agent-mini-card agent-copilot-card">
              <span className="agent-card-icon agent-copilot-icon"><Bot /></span>
              <div><small>Copilote AI</small><strong>Rapport RH prêt</strong><p>Généré et vérifié · PDF</p></div>
              <span className="agent-download"><Download /></span>
            </div>
          </div>
        </div>

        <div className="agent-layer agent-security-layer">
          <div className="agent-float agent-float-four">
            <div className="agent-liquid-card agent-mini-card agent-security-card">
              <span className="agent-card-icon agent-card-icon-amber"><ShieldCheck /></span>
              <div><small>Sécurité</small><strong>Données protégées</strong><p>Chiffrées · Hébergées en Europe</p></div>
              <CheckCircle className="agent-card-check" />
            </div>
          </div>
        </div>

        <div className="agent-insight-chip">
          <ClipboardCheck />
          <span><strong>Tâches à traiter</strong><small>24 · 3 prioritaires</small></span>
        </div>
      </div>
    </div>
  );
}

function LoginForm() {
  const searchParams = useSearchParams();
  const defaultTab = searchParams.get('tab') === 'register' ? 'register' : 'login';
  const requestedDashboardPath = searchParams.get('next');

  const [activeTab, setActiveTab] = useState(defaultTab);
  // Agents de terrain sans e-mail : numéro de la fiche + mot de passe à 4 chiffres.
  const [chosenLoginMethod, setLoginMethod] = useState<'email' | 'phone'>(
    searchParams.get('method') === 'phone' ? 'phone' : 'email'
  );
  // Tant que l'API ne dit pas qu'un fournisseur de SMS est branché, la page ne propose pas le numéro.
  const [phoneLoginAvailable, setPhoneLoginAvailable] = useState(false);
  const [phoneLoginUnavailable, setPhoneLoginUnavailable] = useState(false);
  const loginMethod = phoneLoginAvailable ? chosenLoginMethod : 'email';
  const [phoneCountry, setPhoneCountry] = useState(PHONE_COUNTRY_CODES[0].code);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [phoneCodeSent, setPhoneCodeSent] = useState(false);
  const [phoneCode, setPhoneCode] = useState('');
  const [phoneInfo, setPhoneInfo] = useState('');
  // Le SMS ne sert qu'à la première connexion et à l'oubli : il fait choisir le
  // mot de passe à 4 chiffres, demandé ensuite à chaque connexion.
  const [phoneStep, setPhoneStep] = useState<'password' | 'sms' | 'choose'>('password');
  const [phonePin, setPhonePin] = useState('');
  const [phoneSetupToken, setPhoneSetupToken] = useState('');
  const [newPhonePin, setNewPhonePin] = useState('');
  const [newPhonePinConfirm, setNewPhonePinConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(
    searchParams.get('reason') === 'phone_login_closed' ? PHONE_LOGIN_CLOSED_MESSAGE : ''
  );
  const [emailError, setEmailError] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    company: '',
    phone: '',
    jobTitle: ''
  });

  // 2FA state
  const [twoFactorStep, setTwoFactorStep] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [tempToken, setTempToken] = useState('');
  const [qrCode, setQrCode] = useState('');
  const [manualSecret, setManualSecret] = useState('');
  const [otpCode, setOtpCode] = useState(['', '', '', '', '', '']);
  const [verifying2FA, setVerifying2FA] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [generatedRecoveryCodes, setGeneratedRecoveryCodes] = useState<string[]>([]);
  const [recoveryCodesSaved, setRecoveryCodesSaved] = useState(false);
  const [completedUserRole, setCompletedUserRole] = useState<string | undefined>();
  const [copied2FAValue, setCopied2FAValue] = useState<'secret' | 'codes' | null>(null);
  const [emailCodeAvailable, setEmailCodeAvailable] = useState(false);
  // Pendant l'essai, le code arrive par e-mail à la place de l'application.
  const [emailOnly, setEmailOnly] = useState(false);
  const emailCodeSentFor = useRef('');
  const [emailHint, setEmailHint] = useState('');
  const [sendingEmailCode, setSendingEmailCode] = useState(false);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Setup 2FA (fetch QR code)
  const setup2FA = useCallback(async (token: string) => {
    try {
      const res = await fetch(`${API_URL}/api/auth/2fa/setup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        setQrCode(data.qr_code_base64);
        setManualSecret(data.secret);
      } else {
        setError('Erreur lors de la configuration 2FA');
      }
    } catch (err) {
      setError(getAuthErrorMessage(err));
    }
  }, []);

  const copy2FAValue = async (value: string, target: 'secret' | 'codes') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied2FAValue(target);
      window.setTimeout(() => setCopied2FAValue(null), 2000);
    } catch {
      setError('Copie impossible. Sélectionnez le texte manuellement.');
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_URL}/api/auth/phone/availability`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setPhoneLoginAvailable(data?.available === true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-setup when entering 2FA step with needs_setup
  useEffect(() => {
    if (twoFactorStep && needsSetup && tempToken && !qrCode) {
      setup2FA(tempToken);
    }
  }, [twoFactorStep, needsSetup, tempToken, qrCode, setup2FA]);

  const handleOtpChange = (index: number, value: string) => {
    if (value.length > 1) value = value.slice(-1);
    if (value && !/^\d$/.test(value)) return;

    const newCode = [...otpCode];
    newCode[index] = value;
    setOtpCode(newCode);

    // Auto-focus next input
    if (value && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otpCode[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    const newCode = [...otpCode];
    for (let i = 0; i < pasted.length; i++) {
      newCode[i] = pasted[i];
    }
    setOtpCode(newCode);
    if (pasted.length > 0) {
      const focusIndex = Math.min(pasted.length, 5);
      otpRefs.current[focusIndex]?.focus();
    }
  };

  const verify2FA = async () => {
    const code = otpCode.join('');
    if (code.length !== 6) {
      setError('Veuillez entrer les 6 chiffres');
      return;
    }

    setVerifying2FA(true);
    setError('');

    let responseStatus: number | undefined;

    try {
      const verifyPath = emailHint || emailOnly ? '/api/auth/2fa/email/verify' : '/api/auth/2fa/verify';
      const res = await fetch(`${API_URL}${verifyPath}`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tempToken}`,
        },
        body: JSON.stringify({ code }),
      });

      responseStatus = res.status;
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.detail || 'Code invalide');
      }

      if (data.recovery_codes?.length) {
        setGeneratedRecoveryCodes(data.recovery_codes);
        setCompletedUserRole(data.user?.role);
        return;
      }

      // Le refresh token reste dans le cookie HTTP-only de l'API. Aucun JWT
      // ne transite dans l'URL ou dans le stockage JavaScript.
      window.location.href = getDashboardDestination(data.user?.role, requestedDashboardPath);
    } catch (err) {
      setError(getAuthErrorMessage(err, responseStatus));
      setOtpCode(['', '', '', '', '', '']);
      otpRefs.current[0]?.focus();
    } finally {
      setVerifying2FA(false);
    }
  };

  const sendEmailCode = useCallback(async () => {
    setSendingEmailCode(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/api/auth/2fa/email/send`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${tempToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Envoi de l'e-mail impossible");
      }
      setEmailHint(data.email_hint);
      setOtpCode(['', '', '', '', '', '']);
      otpRefs.current[0]?.focus();
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setSendingEmailCode(false);
    }
  }, [tempToken]);

  // Un seul envoi par connexion : chaque envoi compte dans la limite de 3 par quart d'heure.
  useEffect(() => {
    if (twoFactorStep && emailOnly && tempToken && emailCodeSentFor.current !== tempToken) {
      emailCodeSentFor.current = tempToken;
      void sendEmailCode();
    }
  }, [twoFactorStep, emailOnly, tempToken, sendEmailCode]);

  const recover2FA = async () => {
    if (recoveryCode.replace(/[^A-Za-z2-7]/g, '').length !== 12) {
      setError('Saisissez un code de récupération complet.');
      return;
    }

    setVerifying2FA(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/api/auth/2fa/recover`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tempToken}`,
        },
        body: JSON.stringify({ code: recoveryCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Code de récupération invalide');
      }

      setTempToken(data.temp_token);
      setNeedsSetup(true);
      setRecoveryMode(false);
      setRecoveryCode('');
      setQrCode('');
      setManualSecret('');
      setOtpCode(['', '', '', '', '', '']);
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setVerifying2FA(false);
    }
  };

  const fullPhoneNumber = () => {
    const typed = phoneNumber.trim();
    return typed.startsWith('+') ? typed : `${phoneCountry} ${typed}`;
  };

  const resetPhoneCode = () => {
    setPhoneCodeSent(false);
    setPhoneCode('');
    setPhoneInfo('');
    setError('');
  };

  const showPhoneStep = (step: 'password' | 'sms' | 'choose') => {
    resetPhoneCode();
    setPhonePin('');
    setNewPhonePin('');
    setNewPhonePinConfirm('');
    if (step !== 'choose') setPhoneSetupToken('');
    setPhoneStep(step);
  };

  // L'API répond par un texte, ou par { code, message } pour un blocage.
  const phoneErrorMessage = (detail: unknown, fallback: string) => {
    if (typeof detail === 'string') return detail;
    const message = (detail as { message?: unknown } | null)?.message;
    return typeof message === 'string' ? message : fallback;
  };

  const loginWithPhonePin = async () => {
    let responseStatus: number | undefined;
    setIsLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_URL}/api/auth/phone/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: fullPhoneNumber(), pin: phonePin }),
      });
      responseStatus = response.status;
      const data = await response.json();
      if (!response.ok) {
        throw new Error(phoneErrorMessage(data.detail, 'Numéro ou mot de passe incorrect'));
      }
      // Le refresh token reste dans le cookie HTTP-only de l'API, comme pour l'e-mail.
      window.location.href = getDashboardDestination(data.user?.role, requestedDashboardPath);
    } catch (err) {
      setError(getAuthErrorMessage(err, responseStatus));
      setPhonePin('');
    } finally {
      setIsLoading(false);
    }
  };

  const choosePhonePin = async () => {
    if (newPhonePin !== newPhonePinConfirm) {
      setError('Les deux mots de passe ne sont pas identiques.');
      return;
    }
    let responseStatus: number | undefined;
    setIsLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_URL}/api/auth/phone/set-pin`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ setup_token: phoneSetupToken, pin: newPhonePin }),
      });
      responseStatus = response.status;
      const data = await response.json();
      if (!response.ok) {
        const message = phoneErrorMessage(data.detail, 'Mot de passe refusé');
        // 401 : l'étape a expiré, il faut un nouveau code.
        if (response.status === 401) showPhoneStep('sms');
        throw new Error(message);
      }
      window.location.href = getDashboardDestination(data.user?.role, requestedDashboardPath);
    } catch (err) {
      setError(getAuthErrorMessage(err, responseStatus));
      setNewPhonePin('');
      setNewPhonePinConfirm('');
    } finally {
      setIsLoading(false);
    }
  };

  const sendPhoneCode = async () => {
    let responseStatus: number | undefined;
    setIsLoading(true);
    setError('');
    setPhoneLoginUnavailable(false);
    try {
      const response = await fetch(`${API_URL}/api/auth/phone/send-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: fullPhoneNumber() }),
      });
      responseStatus = response.status;
      const data = await response.json();
      if (!response.ok) {
        // 503 : le fournisseur de SMS a été débranché depuis l'ouverture de la page.
        if (response.status === 503) {
          setPhoneLoginUnavailable(true);
          return;
        }
        throw new Error(typeof data.detail === 'string' ? data.detail : "Envoi du code impossible");
      }
      setPhoneCodeSent(true);
      setPhoneCode('');
      setPhoneInfo(data.message || 'Si ce numéro est enregistré, un code vient de lui être envoyé par SMS.');
    } catch (err) {
      setError(getAuthErrorMessage(err, responseStatus));
    } finally {
      setIsLoading(false);
    }
  };

  const verifyPhoneCode = async () => {
    let responseStatus: number | undefined;
    setIsLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_URL}/api/auth/phone/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: fullPhoneNumber(), code: phoneCode.trim() }),
      });
      responseStatus = response.status;
      const data = await response.json();
      if (!response.ok) {
        throw new Error(typeof data.detail === 'string' ? data.detail : 'Code invalide ou expiré');
      }
      showPhoneStep('choose');
      setPhoneSetupToken(data.setup_token);
    } catch (err) {
      setError(getAuthErrorMessage(err, responseStatus));
      setPhoneCode('');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === 'login' && loginMethod === 'phone') {
      if (phoneStep === 'password') await loginWithPhonePin();
      else if (phoneStep === 'choose') await choosePhonePin();
      else await (phoneCodeSent ? verifyPhoneCode() : sendPhoneCode());
      return;
    }
    setIsLoading(true);
    setError('');
    setEmailError('');

    // Validation email professionnel pour inscription
    if (activeTab === 'register' && isPersonalEmail(formData.email)) {
      setEmailError('Les emails personnels ne sont pas acceptés. Utilisez votre email professionnel.');
      setIsLoading(false);
      return;
    }
    if (activeTab === 'register' && !turnstileToken) {
      setError('Vérification anti-robot en cours. Réessayez dans un instant.');
      setIsLoading(false);
      return;
    }

    let responseStatus: number | undefined;

    try {
      if (activeTab === 'login') {
        // LOGIN
        const response = await fetch(`${API_URL}/api/auth/login`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: formData.email,
            password: formData.password,
          }),
        });

        responseStatus = response.status;
        const data = await response.json();

        if (!response.ok) {
          const detail = typeof data.detail === 'string' ? data.detail : 'Erreur de connexion';
          // Rediriger vers pending-activation si compte en attente de validation
          if (response.status === 403 && detail.includes('en cours de validation')) {
            window.location.href = '/pending-activation';
            return;
          }
          throw new Error(detail);
        }

        // Vérifier si 2FA est requis
        if (data.requires_2fa) {
          setTempToken(data.temp_token);
          setNeedsSetup(data.needs_setup);
          setEmailCodeAvailable(data.email_code_available === true);
          setEmailOnly(data.mfa_method === 'email');
          setEmailHint('');
          setTwoFactorStep(true);
          return;
        }

        // Le Dashboard restaurera l'access token via le cookie HTTP-only.
        window.location.href = getDashboardDestination(data.user?.role, requestedDashboardPath);

      } else {
        // REGISTER TENANT (nouvelle entreprise)
        const response = await fetch(`${API_URL}/api/auth/register-tenant`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            company_name: formData.company,
            email: formData.email,
            password: formData.password,
            first_name: formData.firstName,
            last_name: formData.lastName,
            phone: formData.phone || null,
            job_title: formData.jobTitle || null,
            turnstile_token: turnstileToken,
          }),
        });

        responseStatus = response.status;
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.detail || "Erreur lors de l'inscription");
        }

        // Compte en attente de validation → page d'attente
        window.location.href = '/pending-activation';
      }
    } catch (err) {
      // Si c'est un 403 "en cours de validation", rediriger
      if (err instanceof Error && err.message.includes('en cours de validation')) {
        window.location.href = '/pending-activation';
        return;
      }

      if (activeTab === 'register') {
        // Un jeton ne sert qu'une fois : en redemander un pour le prochain essai.
        setTurnstileReset((n) => n + 1);
        if (responseStatus === 429) {
          setError('Trop de tentatives. Veuillez patienter quelques minutes avant de réessayer.');
        } else {
          setError(getAuthErrorMessage(err, responseStatus));
        }
      } else {
        setError(getAuthErrorMessage(err, responseStatus));
      }
    } finally {
      setIsLoading(false);
    }
  };

  // ============================================
  // RENDU PRINCIPAL — split layout (gauche + droite)
  // ============================================
  return (
    <div className="targetym-login-page">
      <div className="targetym-login-atmosphere" aria-hidden="true" />
      <ModuleAvatarCloud />

      <Link href="/" className="targetym-login-brand" aria-label="Targetym AI">
        <Image src="/logo-targetym-dark.png" alt="Targetym AI" width={176} height={47} priority />
      </Link>

      <div className="targetym-login-layout">
        <section className="targetym-agent-hero" aria-labelledby="agent-login-title">
          <div className="targetym-agent-copy">
            <span className="targetym-agent-kicker"><Sparkles /> La plateforme RH intelligente</span>
            <h1 id="agent-login-title">Votre espace RH,<br />simplement.</h1>
            <p>
              Gérez vos collaborateurs, vos absences, la paie et la performance
              dans un seul espace, avec un agent IA directement intégré.
            </p>
            <div className="targetym-agent-trust">
              <span><ShieldCheck /> Accès selon vos droits</span>
              <i aria-hidden="true" />
              <span>Données sécurisées · RGPD</span>
            </div>
          </div>

          <AgentScene />
        </section>

        <aside className="targetym-auth-side" aria-label="Accès à Targetym">
          <div className="targetym-auth-content">

          {twoFactorStep ? (
            /* ── ÉCRAN 2FA ── */
            <>
              <div className="targetym-auth-card p-6 sm:p-8">
                <div className="targetym-auth-heading mb-8">
                  <h2 className="text-3xl font-bold text-slate-900 mb-2">
                    {generatedRecoveryCodes.length > 0
                      ? 'Conservez vos codes de récupération'
                      : recoveryMode
                        ? 'Récupérer votre accès'
                        : 'Vérification en deux étapes'}
                  </h2>
                  <p className="text-slate-600">
                    {generatedRecoveryCodes.length > 0
                      ? 'Ils permettront de remplacer un téléphone perdu.'
                      : recoveryMode
                        ? 'Utilisez un des codes enregistrés lors de l’activation.'
                        : needsSetup
                          ? "Configurez votre application d'authentification"
                          : emailHint
                            ? `Entrez le code envoyé à ${emailHint}. Il est valable 5 minutes.`
                            : emailOnly
                              ? 'Envoi du code à votre adresse e-mail...'
                              : "Entrez le code de votre application d'authentification"}
                  </p>
                </div>

                {/* Erreur */}
                {error && (
                  <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                    {error}
                  </div>
                )}

                {generatedRecoveryCodes.length > 0 ? (
                  <>
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <p className="text-sm text-amber-900">
                        Stockez ces codes hors de votre téléphone. Un code utilisé invalidera
                        toute la liste et vous demandera d&apos;enrôler un nouveau téléphone.
                      </p>
                      <div className="mt-4 grid grid-cols-2 gap-2">
                        {generatedRecoveryCodes.map((code) => (
                          <code key={code} className="rounded-md border border-amber-200 bg-white px-2 py-2 text-center text-xs font-semibold text-slate-900">
                            {code}
                          </code>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => copy2FAValue(generatedRecoveryCodes.join('\n'), 'codes')}
                        className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-amber-300 bg-white py-2 text-sm font-medium text-amber-900 hover:bg-amber-100"
                      >
                        {copied2FAValue === 'codes' ? <CheckCircle className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        {copied2FAValue === 'codes' ? 'Codes copiés' : 'Copier tous les codes'}
                      </button>
                    </div>
                    <label className="mt-4 flex items-start gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={recoveryCodesSaved}
                        onChange={(event) => setRecoveryCodesSaved(event.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-600"
                      />
                      J&apos;ai enregistré ces codes dans un endroit sûr.
                    </label>
                    <button
                      type="button"
                      disabled={!recoveryCodesSaved}
                      onClick={() => {
                        window.location.href = getDashboardDestination(
                          completedUserRole,
                          requestedDashboardPath,
                        );
                      }}
                      className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary-500 font-semibold text-white hover:bg-primary-600 disabled:opacity-50"
                    >
                      Continuer vers mon espace
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </>
                ) : (
                  <>
                    {/* QR Code setup */}
                    {needsSetup && !recoveryMode && (
                      <div className="mb-6">
                        <div className="bg-slate-50 rounded-xl p-4 mb-4">
                          <h3 className="text-sm font-semibold text-slate-900 mb-2">Instructions :</h3>
                          <ol className="text-sm text-slate-600 space-y-1.5 list-decimal list-inside">
                            <li>Ouvrez <strong>Google Authenticator</strong>, <strong>Authy</strong> ou une autre app TOTP</li>
                            <li>Scannez le QR code ou saisissez la clé manuelle</li>
                            <li>Entrez le code à 6 chiffres affiché</li>
                          </ol>
                        </div>
                        <div className="flex justify-center p-4 bg-white border-2 border-slate-200 rounded-xl">
                          {qrCode ? (
                            <img src={qrCode} alt="QR Code 2FA" className="w-48 h-48" />
                          ) : (
                            <div className="w-48 h-48 flex items-center justify-center">
                              <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
                            </div>
                          )}
                        </div>
                        {manualSecret && (
                          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                            <p className="mb-2 text-xs font-medium text-slate-700">
                              Impossible de scanner ? Dans l&apos;application, choisissez
                              « Saisir une clé de configuration » puis « Basé sur l&apos;heure ».
                            </p>
                            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-2">
                              <code className="min-w-0 flex-1 break-all text-xs font-semibold tracking-wider text-slate-900">
                                {manualSecret.match(/.{1,4}/g)?.join(' ')}
                              </code>
                              <button
                                type="button"
                                onClick={() => copy2FAValue(manualSecret, 'secret')}
                                className="shrink-0 rounded-md p-2 text-primary-600 hover:bg-primary-50"
                                title="Copier la clé manuelle"
                              >
                                {copied2FAValue === 'secret' ? <CheckCircle className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {recoveryMode ? (
                      <div className="mb-6">
                        <label className="mb-2 block text-sm font-semibold text-slate-900">
                          Code de récupération
                        </label>
                        <input
                          type="text"
                          value={recoveryCode}
                          onChange={(event) => setRecoveryCode(event.target.value.toUpperCase())}
                          placeholder="XXXX-XXXX-XXXX"
                          autoComplete="one-time-code"
                          className="w-full rounded-xl border-2 border-slate-300 bg-slate-50 px-4 py-3 text-center font-mono text-lg tracking-wider outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500"
                        />
                        <p className="mt-2 text-xs text-slate-500">
                          Après validation, vous devrez immédiatement configurer le nouveau téléphone.
                        </p>
                      </div>
                    ) : (
                      <div className="mb-6">
                        <label className="block text-sm font-semibold text-slate-900 mb-3 text-center">
                          Code à 6 chiffres
                        </label>
                        <div className="flex justify-center gap-2" onPaste={handleOtpPaste}>
                          {otpCode.map((digit, i) => (
                            <input
                              key={i}
                              ref={(el) => { otpRefs.current[i] = el; }}
                              type="text"
                              inputMode="numeric"
                              maxLength={1}
                              value={digit}
                              onChange={(e) => handleOtpChange(i, e.target.value)}
                              onKeyDown={(e) => handleOtpKeyDown(i, e)}
                              className="w-11 h-14 text-center text-xl font-bold bg-slate-50 border-2 border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all"
                              autoFocus={i === 0}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    <button
                      onClick={recoveryMode ? recover2FA : verify2FA}
                      disabled={verifying2FA || (
                        recoveryMode
                          ? recoveryCode.replace(/[^A-Za-z2-7]/g, '').length !== 12
                          : otpCode.join('').length !== 6
                      )}
                      className="w-full h-11 sm:h-12 bg-primary-500 hover:bg-primary-600 text-white font-semibold rounded-lg sm:rounded-xl transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 group shadow-lg hover:shadow-xl"
                    >
                      {verifying2FA ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          Vérification...
                        </>
                      ) : (
                        <>
                          {recoveryMode ? 'Valider et changer de téléphone' : 'Vérifier'}
                          <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                        </>
                      )}
                    </button>

                    {!needsSetup && !recoveryMode && emailCodeAvailable && (
                      <div className="mt-4 flex flex-col items-center gap-1 text-sm">
                        <button
                          type="button"
                          onClick={sendEmailCode}
                          disabled={sendingEmailCode}
                          className="font-medium text-primary-600 hover:text-primary-700 disabled:opacity-50"
                        >
                          {sendingEmailCode
                            ? 'Envoi...'
                            : emailHint ? 'Renvoyer le code' : 'Recevoir le code par e-mail'}
                        </button>
                        {emailHint && !emailOnly && (
                          <button
                            type="button"
                            onClick={() => {
                              setEmailHint('');
                              setError('');
                              setOtpCode(['', '', '', '', '', '']);
                            }}
                            className="text-slate-500 hover:text-slate-700"
                          >
                            Utiliser mon application
                          </button>
                        )}
                      </div>
                    )}

                    {!needsSetup && !emailOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          setRecoveryMode(!recoveryMode);
                          setEmailHint('');
                          setError('');
                        }}
                        className="mt-4 flex w-full items-center justify-center gap-2 py-2 text-sm font-medium text-primary-600 hover:text-primary-700"
                      >
                        <KeyRound className="h-4 w-4" />
                        {recoveryMode ? 'Utiliser mon application' : 'Téléphone perdu ? Utiliser un code de récupération'}
                      </button>
                    )}

                    <button
                      onClick={() => {
                        setTwoFactorStep(false);
                        setTempToken('');
                        setQrCode('');
                        setManualSecret('');
                        setOtpCode(['', '', '', '', '', '']);
                        setRecoveryMode(false);
                        setRecoveryCode('');
                        setEmailCodeAvailable(false);
                        setEmailOnly(false);
                        setEmailHint('');
                        setError('');
                      }}
                      className="w-full mt-2 py-2 text-sm text-slate-500 hover:text-slate-700 flex items-center justify-center gap-1 transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Retour à la connexion
                    </button>
                  </>
                )}
              </div>
            </>
          ) : (
            /* ── FORMULAIRE LOGIN / REGISTER ── */
            <>
              <div key={`form-${activeTab}`} className="targetym-auth-card p-6 sm:p-8 animate-form-enter">
                <div className="targetym-auth-heading mb-8">
                  <h2 className="text-3xl sm:text-4xl font-bold text-slate-900 mb-2">
                    {activeTab === 'login' ? 'Bienvenue !' : "Démarrer l'essai gratuit"}
                  </h2>
                  <p className="text-slate-600 text-base sm:text-lg">
                    {activeTab === 'login'
                      ? 'Accédez à votre espace RH'
                      : "15 jours d'accès complet à toutes les fonctionnalités"}
                  </p>
                </div>

                {/* Onglets */}
                <div className="flex bg-slate-100 rounded-lg p-1 mb-6">
                  <button
                    type="button"
                    onClick={() => setActiveTab('login')}
                    className={`flex-1 py-2.5 text-sm font-semibold rounded-md transition-all duration-200 ${
                      activeTab === 'login'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    Connexion
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('register')}
                    className={`flex-1 py-2.5 text-sm font-semibold rounded-md transition-all duration-200 ${
                      activeTab === 'register'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    Essai gratuit
                  </button>
                </div>

                {/* Avantages essai */}
                {activeTab === 'register' && (
                  <div className="mb-6 p-4 bg-primary-50 rounded-xl border border-primary-100">
                    <h3 className="font-semibold text-slate-900 mb-3 flex items-center gap-2">
                      <CheckCircle className="w-5 h-5 text-primary-500 flex-shrink-0" />
                      Essai gratuit - 15 jours
                    </h3>
                    <ul className="space-y-2 text-sm text-slate-600">
                      <li className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-primary-500 flex-shrink-0" />
                        15 jours d&apos;accès complet aux fonctionnalités Premium
                      </li>
                      <li className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-primary-500 flex-shrink-0" />
                        Jusqu&apos;à 100 collaborateurs
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle className="w-4 h-4 text-primary-500 flex-shrink-0" />
                        Frais d&apos;installation et de formation : 197 000 FCFA
                      </li>
                    </ul>
                  </div>
                )}

                {/* Erreur */}
                {error && (
                  <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                    {error}
                  </div>
                )}

                {/* Formulaire */}
                <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
                  {activeTab === 'register' && (
                    <>
                      {/* Entreprise */}
                      <div>
                        <label htmlFor="company" className="block text-sm font-semibold text-slate-900 mb-1.5">
                          Nom de l&apos;entreprise *
                        </label>
                        <div className="relative">
                          <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-slate-400" />
                          <input
                            type="text"
                            id="company"
                            value={formData.company}
                            onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                            placeholder="Nom de votre entreprise"
                            className="w-full pl-10 sm:pl-12 pr-4 py-2.5 sm:py-3 bg-slate-50 border border-slate-300 rounded-lg sm:rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all text-sm sm:text-base"
                            required
                          />
                        </div>
                      </div>

                      {/* Prénom / Nom */}
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="firstName" className="block text-sm font-semibold text-slate-900 mb-1.5">
                            Prénom *
                          </label>
                          <input
                            type="text"
                            id="firstName"
                            value={formData.firstName}
                            onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                            placeholder="Prénom"
                            className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-slate-50 border border-slate-300 rounded-lg sm:rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all text-sm sm:text-base"
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="lastName" className="block text-sm font-semibold text-slate-900 mb-1.5">
                            Nom *
                          </label>
                          <input
                            type="text"
                            id="lastName"
                            value={formData.lastName}
                            onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                            placeholder="Nom"
                            className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-slate-50 border border-slate-300 rounded-lg sm:rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all text-sm sm:text-base"
                            required
                          />
                        </div>
                      </div>

                      {/* Téléphone */}
                      <div>
                        <label htmlFor="phone" className="block text-sm font-semibold text-slate-900 mb-1.5">
                          Téléphone{' '}
                          <span className="font-normal text-slate-400">(optionnel)</span>
                        </label>
                        <div className="relative">
                          <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-slate-400" />
                          <input
                            type="tel"
                            id="phone"
                            value={formData.phone}
                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                            placeholder="+221 77 123 45 67"
                            className="w-full pl-10 sm:pl-12 pr-4 py-2.5 sm:py-3 bg-slate-50 border border-slate-300 rounded-lg sm:rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all text-sm sm:text-base"
                          />
                        </div>
                      </div>

                      {/* Poste */}
                      <div>
                        <label htmlFor="jobTitle" className="block text-sm font-semibold text-slate-900 mb-1.5">
                          Votre poste{' '}
                          <span className="font-normal text-slate-400">(optionnel)</span>
                        </label>
                        <input
                          type="text"
                          id="jobTitle"
                          value={formData.jobTitle}
                          onChange={(e) => setFormData({ ...formData, jobTitle: e.target.value })}
                          placeholder="Ex: Directeur Général, DRH, Fondateur..."
                          className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-slate-50 border border-slate-300 rounded-lg sm:rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all text-sm sm:text-base"
                        />
                      </div>
                    </>
                  )}

                  {activeTab === 'login' && loginMethod === 'phone' ? (
                    <>
                      <div>
                        <label htmlFor="loginPhone" className="block text-sm font-semibold text-slate-900 mb-1.5">
                          Numéro de téléphone
                        </label>
                        <div className="flex gap-2">
                          <select
                            aria-label="Indicatif du pays"
                            value={phoneCountry}
                            onChange={(e) => { setPhoneCountry(e.target.value); resetPhoneCode(); }}
                            className="w-32 sm:w-40 px-2 sm:px-3 py-2.5 sm:py-3 bg-slate-50 border border-slate-300 rounded-lg sm:rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all text-sm sm:text-base"
                          >
                            {PHONE_COUNTRY_CODES.map((country) => (
                              <option key={country.code} value={country.code}>{country.label}</option>
                            ))}
                          </select>
                          <div className="relative flex-1">
                            <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-slate-400" />
                            <input
                              type="tel"
                              id="loginPhone"
                              inputMode="tel"
                              autoComplete="tel-national"
                              value={phoneNumber}
                              onChange={(e) => { setPhoneNumber(e.target.value); if (phoneCodeSent) resetPhoneCode(); }}
                              readOnly={phoneStep === 'choose'}
                              placeholder="77 123 45 67"
                              className="w-full pl-10 sm:pl-12 pr-4 py-2.5 sm:py-3 bg-slate-50 border border-slate-300 rounded-lg sm:rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all text-sm sm:text-base"
                              required
                            />
                          </div>
                        </div>
                        {phoneLoginUnavailable ? (
                          <p className="mt-2 text-sm text-slate-600">
                            {PHONE_LOGIN_UNAVAILABLE_MESSAGE}{' '}
                            <button
                              type="button"
                              onClick={() => { setLoginMethod('email'); showPhoneStep('password'); setPhoneLoginUnavailable(false); }}
                              className="font-medium text-primary-600 hover:text-primary-700 transition-colors"
                            >
                              Se connecter avec mon e-mail
                            </button>
                          </p>
                        ) : (
                          <p className="mt-1 text-xs text-slate-500">
                            Le numéro enregistré par votre RH sur votre fiche.
                          </p>
                        )}
                      </div>

                      {phoneStep === 'password' && (
                        <div>
                          <label htmlFor="loginPhonePin" className="block text-sm font-semibold text-slate-900 mb-1.5">
                            Mot de passe à 4 chiffres
                          </label>
                          <input
                            type="password"
                            id="loginPhonePin"
                            inputMode="numeric"
                            autoComplete="current-password"
                            maxLength={4}
                            value={phonePin}
                            onChange={(e) => setPhonePin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                            className="w-full px-4 py-2.5 sm:py-3 bg-slate-50 border border-slate-300 rounded-lg sm:rounded-xl text-center font-mono text-lg tracking-widest text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all"
                            required
                          />
                          <div className="mt-2 text-right">
                            <button
                              type="button"
                              onClick={() => showPhoneStep('sms')}
                              className="text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors"
                            >
                              Première connexion ou mot de passe oublié ?
                            </button>
                          </div>
                        </div>
                      )}

                      {phoneStep === 'sms' && !phoneCodeSent && (
                        <p className="text-sm text-slate-600">
                          Vous allez recevoir un code par SMS, puis choisir votre mot de passe à 4 chiffres.
                        </p>
                      )}

                      {phoneStep === 'choose' && (
                        <>
                          <div>
                            <label htmlFor="newPhonePin" className="block text-sm font-semibold text-slate-900 mb-1.5">
                              Choisissez votre mot de passe à 4 chiffres
                            </label>
                            <input
                              type="password"
                              id="newPhonePin"
                              inputMode="numeric"
                              autoComplete="new-password"
                              maxLength={4}
                              value={newPhonePin}
                              onChange={(e) => setNewPhonePin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                              className="w-full px-4 py-2.5 sm:py-3 bg-slate-50 border border-slate-300 rounded-lg sm:rounded-xl text-center font-mono text-lg tracking-widest text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all"
                              autoFocus
                              required
                            />
                            <p className="mt-1 text-xs text-slate-500">
                              Il vous sera demandé à chaque connexion, avec votre numéro.
                            </p>
                          </div>
                          <div>
                            <label htmlFor="newPhonePinConfirm" className="block text-sm font-semibold text-slate-900 mb-1.5">
                              Retapez-le
                            </label>
                            <input
                              type="password"
                              id="newPhonePinConfirm"
                              inputMode="numeric"
                              autoComplete="new-password"
                              maxLength={4}
                              value={newPhonePinConfirm}
                              onChange={(e) => setNewPhonePinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
                              className="w-full px-4 py-2.5 sm:py-3 bg-slate-50 border border-slate-300 rounded-lg sm:rounded-xl text-center font-mono text-lg tracking-widest text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all"
                              required
                            />
                          </div>
                        </>
                      )}

                      {phoneStep === 'sms' && phoneCodeSent && (
                        <div>
                          {phoneInfo && (
                            <p className="mb-3 text-sm text-slate-600">{phoneInfo}</p>
                          )}
                          <label htmlFor="loginPhoneCode" className="block text-sm font-semibold text-slate-900 mb-1.5">
                            Code reçu par SMS
                          </label>
                          <input
                            type="text"
                            id="loginPhoneCode"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            value={phoneCode}
                            onChange={(e) => setPhoneCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="123456"
                            className="w-full px-4 py-2.5 sm:py-3 bg-slate-50 border border-slate-300 rounded-lg sm:rounded-xl text-center font-mono text-lg tracking-widest text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all"
                            autoFocus
                            required
                          />
                          <div className="mt-2 flex items-center justify-between text-sm">
                            <button
                              type="button"
                              onClick={sendPhoneCode}
                              disabled={isLoading}
                              className="font-medium text-primary-600 hover:text-primary-700 disabled:opacity-50"
                            >
                              Renvoyer le code
                            </button>
                            <button
                              type="button"
                              onClick={resetPhoneCode}
                              className="text-slate-500 hover:text-slate-700"
                            >
                              Changer de numéro
                            </button>
                          </div>
                        </div>
                      )}

                      {!phoneLoginUnavailable && (
                        <div className="pt-1 flex items-center justify-between gap-3">
                          {phoneStep === 'password' ? <span /> : (
                            <button
                              type="button"
                              onClick={() => showPhoneStep('password')}
                              className="text-sm text-slate-500 hover:text-slate-700"
                            >
                              J&apos;ai déjà un mot de passe
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => { setLoginMethod('email'); showPhoneStep('password'); }}
                            className="text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors"
                          >
                            Se connecter avec mon e-mail
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                  <>
                  {/* Email */}
                  <div>
                    <label htmlFor="email" className="block text-sm font-semibold text-slate-900 mb-1.5">
                      Email{' '}
                      {activeTab === 'register' && <span className="text-red-500">*</span>}
                      {activeTab === 'register' && (
                        <span className="font-normal text-slate-400 text-xs ml-1">(professionnel uniquement)</span>
                      )}
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-slate-400" />
                      <input
                        type="email"
                        id="email"
                        value={formData.email}
                        onChange={(e) => {
                          const email = e.target.value;
                          setFormData({ ...formData, email });
                          if (activeTab === 'register' && email.includes('@')) {
                            if (isPersonalEmail(email)) {
                              setEmailError('Les emails personnels (Gmail, Yahoo, etc.) ne sont pas acceptés.');
                            } else {
                              setEmailError('');
                            }
                          } else {
                            setEmailError('');
                          }
                        }}
                        placeholder={activeTab === 'register' ? 'votre@entreprise.com' : 'votre@email.com'}
                        className={`w-full pl-10 sm:pl-12 pr-4 py-2.5 sm:py-3 bg-slate-50 border rounded-lg sm:rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all text-sm sm:text-base ${
                          emailError ? 'border-red-300 bg-red-50' : 'border-slate-300'
                        }`}
                        required
                      />
                    </div>
                    {emailError && (
                      <p className="mt-1 text-sm text-red-600">{emailError}</p>
                    )}
                  </div>

                  {/* Mot de passe */}
                  <div>
                    <label htmlFor="password" className="block text-sm font-semibold text-slate-900 mb-1.5">
                      Mot de passe{' '}
                      {activeTab === 'register' && (
                        <span className="font-normal text-slate-400 text-xs">(min. 12 caractères)</span>
                      )}
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        id="password"
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        placeholder="••••••••"
                        minLength={activeTab === 'register' ? 12 : undefined}
                        className="w-full pl-10 sm:pl-12 pr-12 py-2.5 sm:py-3 bg-slate-50 border border-slate-300 rounded-lg sm:rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all text-sm sm:text-base"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                        aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                        aria-pressed={showPassword}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4 sm:w-5 sm:h-5" /> : <Eye className="w-4 h-4 sm:w-5 sm:h-5" />}
                      </button>
                    </div>
                    {activeTab === 'register' && (
                      <p className="mt-1.5 text-xs text-slate-400">{PASSWORD_RULE_FR}</p>
                    )}
                  </div>

                  {/* Mémoriser / mot de passe oublié (login) */}
                  {activeTab === 'login' && (
                    <div className="flex items-center justify-between pt-1">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          className="w-4 h-4 rounded border-2 border-slate-300 accent-primary-500 focus:ring-2 focus:ring-primary-500/50"
                        />
                        <span className="text-sm text-slate-600">Se souvenir de moi</span>
                      </label>
                      <Link
                        href="/forgot-password"
                        className="text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors"
                      >
                        Mot de passe oublié ?
                      </Link>
                    </div>
                  )}

                  {activeTab === 'login' && phoneLoginAvailable && (
                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() => { setLoginMethod('phone'); setError(''); }}
                        className="text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors"
                      >
                        Se connecter avec mon numéro de téléphone
                      </button>
                    </div>
                  )}
                  </>
                  )}

                  {activeTab === 'register' && (
                    <TurnstileWidget onToken={setTurnstileToken} resetSignal={turnstileReset} />
                  )}

                  {/* CGU (register) */}
                  {activeTab === 'register' && (
                    <p className="text-xs text-slate-500">
                      En créant un compte, vous acceptez nos{' '}
                      <Link href="/terms" className="text-primary-600 hover:underline">
                        conditions d&apos;utilisation
                      </Link>{' '}
                      et notre{' '}
                      <Link href="/privacy" className="text-primary-600 hover:underline">
                        politique de confidentialité
                      </Link>.
                    </p>
                  )}

                  {/* Bouton soumettre */}
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-11 sm:h-12 mt-2 bg-primary-500 hover:bg-primary-600 text-white font-semibold rounded-lg sm:rounded-xl transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 group shadow-lg hover:shadow-xl text-sm sm:text-base"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Chargement...
                      </>
                    ) : (
                      <>
                        <span>
                          {activeTab !== 'login'
                            ? 'Démarrer mon essai gratuit'
                            : loginMethod === 'phone' && phoneStep === 'sms'
                              ? (phoneCodeSent ? 'Valider le code' : 'Recevoir le code par SMS')
                              : loginMethod === 'phone' && phoneStep === 'choose'
                                ? 'Enregistrer et me connecter'
                                : 'Se connecter'}
                        </span>
                        <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 group-hover:translate-x-1 transition-transform" />
                      </>
                    )}
                  </button>
                </form>

                {/* Lien bas de formulaire */}
                <div className="mt-6 pt-5 border-t border-slate-200 text-center">
                  <p className="text-sm text-slate-600">
                    {activeTab === 'login' ? (
                      <>
                        Pas encore de compte ?{' '}
                        <button
                          type="button"
                          onClick={() => setActiveTab('register')}
                          className="font-semibold text-primary-600 hover:text-primary-700 transition-colors"
                        >
                          Essai gratuit 15 jours
                        </button>
                      </>
                    ) : (
                      <>
                        Déjà un compte ?{' '}
                        <button
                          type="button"
                          onClick={() => setActiveTab('login')}
                          className="font-semibold text-primary-600 hover:text-primary-700 transition-colors"
                        >
                          Se connecter
                        </button>
                      </>
                    )}
                  </p>
                </div>
              </div>
            </>
          )}

          </div>
        </aside>
      </div>

      <footer className="targetym-login-footer">
        <Link href="/privacy">Confidentialité</Link>
        <span aria-hidden="true">•</span>
        <Link href="/terms">Conditions</Link>
        <span aria-hidden="true">•</span>
        <span>© 2026 Targetym AI</span>
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
