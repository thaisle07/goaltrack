import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  GradeScaleMode,
  PortalSettings,
  RegisteredAccount,
  StudentProfile,
} from '../types/academic';
import { useAppLanguage } from '../utils/i18n';
import { isAllowedStudentEmail } from '../utils/socialStore';
import { UEH_MEMBER_SCHOOLS } from '../utils/uehGrading';
import { isSupabaseConfigured } from '../lib/supabaseClient';

const LOGO_FULL_SRC = '/assets/aistudio/logo_full_261accff.png';
const LOGO_MARK_SRC = '/assets/aistudio/logo_e9593f3a.png';

type AuthStep = 'google_entry' | 'otp_verify' | 'profile_setup';

function GoogleLogo({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.105-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.225 1.18-3.25 0-6.01-2.19-6.995-5.14H1.01v3.14C3.05 21.22 7.21 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.005 14.03a7.17 7.17 0 0 1 0-4.06V6.83H1.01a11.99 11.99 0 0 0 0 10.34l3.995-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.795 0 3.41.62 4.68 1.83l3.51-3.51C18.075 1.19 15.295 0 12 0 7.21 0 3.05 2.78 1.01 6.83l3.995 3.14C5.99 6.94 8.75 4.75 12 4.75Z"
      />
    </svg>
  );
}

function generateSixDigitOtp(): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

interface OnboardingViewProps {
  initialProfile: StudentProfile;
  initialSettings: PortalSettings;
  existingAccounts: RegisteredAccount[];
  rememberedAccount?: RegisteredAccount | null;
  cloudPendingUser?: { userId: string; email: string } | null;
  cloudAuthError?: string;
  onStartGoogleOAuth?: () => Promise<void>;
  onSignOutCloudPending?: () => Promise<void>;
  onContinueRememberedAccount?: (accountId: string) => void;
  onForgetRememberedAccount?: () => void;
  onRegister: (payload: {
    email: string;
    password?: string;
    profile: StudentProfile;
    settingsPatch: Partial<PortalSettings>;
    loadSampleCourses: boolean;
    rememberMe: boolean;
  }) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
  onLogin: (email: string, rememberMe: boolean) => { ok: boolean; error?: string };
  onLoginLegacyAccount: (accountId: string) => void;
}

export function OnboardingView({
  initialSettings,
  existingAccounts,
  rememberedAccount = null,
  cloudPendingUser = null,
  cloudAuthError = '',
  onStartGoogleOAuth,
  onSignOutCloudPending,
  onContinueRememberedAccount,
  onForgetRememberedAccount,
  onRegister,
  onLogin,
  onLoginLegacyAccount,
}: OnboardingViewProps) {
  const { lang, setLang, tr } = useAppLanguage();
  const [step, setStep] = useState<AuthStep>(cloudPendingUser ? 'profile_setup' : 'google_entry');
  const [showQuickContinue, setShowQuickContinue] = useState<boolean>(Boolean(rememberedAccount));
  const [showAccountManager, setShowAccountManager] = useState<boolean>(false);
  const [useAnotherGoogleAccount, setUseAnotherGoogleAccount] = useState<boolean>(false);
  const [logoImgFailed, setLogoImgFailed] = useState<boolean>(false);
  const [oauthRedirecting, setOauthRedirecting] = useState<boolean>(false);

  useEffect(() => {
    setShowQuickContinue(Boolean(rememberedAccount));
  }, [rememberedAccount?.accountId]);

  // Step 1: Google Email Entry
  const [googleEmailInput, setGoogleEmailInput] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [loginError, setLoginError] = useState(cloudAuthError);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  // Step 2: 6-digit OTP Verification
  const [pendingEmail, setPendingEmail] = useState(cloudPendingUser?.email || '');
  const [generatedOtp, setGeneratedOtp] = useState('');

  useEffect(() => {
    if (cloudAuthError) {
      setLoginError(cloudAuthError);
    }
  }, [cloudAuthError]);

  useEffect(() => {
    if (cloudPendingUser?.email) {
      setPendingEmail(cloudPendingUser.email);
      setShowQuickContinue(false);
      setStep('profile_setup');
    }
  }, [cloudPendingUser?.userId, cloudPendingUser?.email]);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpError, setOtpError] = useState('');
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const orbStreamRef = useRef<HTMLDivElement | null>(null);
  const orbCoreRef = useRef<HTMLDivElement | null>(null);
  const waveParallaxRef = useRef<SVGSVGElement | null>(null);
  const pointerStateRef = useRef<{
    targetX: number;
    targetY: number;
    curX: number;
    curY: number;
    trailX: number;
    trailY: number;
    width: number;
    height: number;
    rafId: number;
    reducedMotion: boolean;
  }>({
    targetX: 720,
    targetY: 414,
    curX: 720,
    curY: 414,
    trailX: 720,
    trailY: 414,
    width: 1440,
    height: 900,
    rafId: 0,
    reducedMotion: false,
  });

  const applyLightTransforms = () => {
    const s = pointerStateRef.current;
    if (orbCoreRef.current) {
      orbCoreRef.current.style.transform = `translate3d(${s.curX.toFixed(1)}px, ${s.curY.toFixed(1)}px, 0)`;
    }
    if (orbStreamRef.current) {
      orbStreamRef.current.style.transform = `translate3d(${s.trailX.toFixed(1)}px, ${s.trailY.toFixed(1)}px, 0)`;
    }
    if (waveParallaxRef.current && s.width > 0 && s.height > 0) {
      const px = ((s.curX / s.width - 0.5) * -22).toFixed(1);
      const py = ((s.curY / s.height - 0.46) * -16).toFixed(1);
      waveParallaxRef.current.style.transform = `translate3d(${px}px, ${py}px, 0) scale(1.04)`;
    }
  };

  const scheduleLightLoop = () => {
    const s = pointerStateRef.current;
    if (s.reducedMotion || s.rafId) return;

    const tick = () => {
      s.curX += (s.targetX - s.curX) * 0.14;
      s.curY += (s.targetY - s.curY) * 0.14;
      s.trailX += (s.targetX - s.trailX) * 0.06;
      s.trailY += (s.targetY - s.trailY) * 0.06;

      applyLightTransforms();

      const settled =
        Math.abs(s.targetX - s.curX) < 0.25 &&
        Math.abs(s.targetY - s.curY) < 0.25 &&
        Math.abs(s.targetX - s.trailX) < 0.25 &&
        Math.abs(s.targetY - s.trailY) < 0.25;

      if (settled) {
        s.curX = s.targetX;
        s.curY = s.targetY;
        s.trailX = s.targetX;
        s.trailY = s.targetY;
        applyLightTransforms();
        s.rafId = 0;
        return;
      }

      s.rafId = window.requestAnimationFrame(tick);
    };

    s.rafId = window.requestAnimationFrame(tick);
  };

  useEffect(() => {
    const s = pointerStateRef.current;
    s.reducedMotion = Boolean(
      typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );

    const syncBounds = () => {
      const el = backdropRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      s.width = rect.width || window.innerWidth;
      s.height = rect.height || window.innerHeight;
      if (!s.rafId) {
        s.targetX = s.width * 0.5;
        s.targetY = s.height * 0.46;
        s.curX = s.targetX;
        s.curY = s.targetY;
        s.trailX = s.targetX;
        s.trailY = s.targetY;
        applyLightTransforms();
      }
    };

    syncBounds();
    window.addEventListener('resize', syncBounds, { passive: true });
    return () => {
      window.removeEventListener('resize', syncBounds);
      if (s.rafId) {
        window.cancelAnimationFrame(s.rafId);
        s.rafId = 0;
      }
    };
  }, []);

  const handleBackdropPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = pointerStateRef.current;
    s.targetX = e.clientX;
    s.targetY = e.clientY;
    if (s.reducedMotion) {
      s.curX = s.targetX;
      s.curY = s.targetY;
      s.trailX = s.targetX;
      s.trailY = s.targetY;
      applyLightTransforms();
      return;
    }
    scheduleLightLoop();
  };

  const handleBackdropPointerLeave = () => {
    const s = pointerStateRef.current;
    s.targetX = s.width * 0.5;
    s.targetY = s.height * 0.46;
    if (!s.reducedMotion) {
      scheduleLightLoop();
    }
  };

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  // Step 3: Profile Setup (Cập nhật thông tin)
  const [fullName, setFullName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [major, setMajor] = useState('');
  const [className, setClassName] = useState('');
  const [cohort, setCohort] = useState('');
  const [faculty, setFaculty] = useState('');
  const [scale, setScale] = useState<GradeScaleMode>(initialSettings.Default_Scale);
  const [gradTarget, setGradTarget] = useState<number>(
    initialSettings.Grad_Target_GPA4 >= 2.5 ? initialSettings.Grad_Target_GPA4 : 3.6
  );
  const [totalCredits, setTotalCredits] = useState<number>(
    initialSettings.Total_Program_Credits || 120
  );
  const [loadSampleCourses, setLoadSampleCourses] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<'terms' | 'privacy'>('terms');
  const [profileError, setProfileError] = useState('');
  const [submitPhase, setSubmitPhase] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [submitErrorMsg, setSubmitErrorMsg] = useState('');
  const submitTimersRef = useRef<number[]>([]);
  const hasCommittedRegisterRef = useRef<boolean>(false);

  const clearSubmitTimers = () => {
    submitTimersRef.current.forEach((id) => window.clearTimeout(id));
    submitTimersRef.current = [];
  };

  useEffect(() => () => clearSubmitTimers(), []);

  const linkedEmailAccounts = existingAccounts.filter((a) => Boolean(a.email?.trim()));
  const legacyAccounts = existingAccounts.filter((a) => !a.email?.trim());
  const isQuickVerifyMode = Boolean(
    showQuickContinue && rememberedAccount && onContinueRememberedAccount
  );

  const startOtpForNewEmail = (normalizedEmail: string) => {
    const code = generateSixDigitOtp();
    setPendingEmail(normalizedEmail);
    setGeneratedOtp(code);
    setOtpDigits(['', '', '', '', '', '']);
    setOtpError('');
    setResendCooldown(60);
    setStep('otp_verify');
    window.setTimeout(() => otpRefs.current[0]?.focus(), 40);
  };

  const handleDirectGoogleLogin = (accEmail: string) => {
    setLoginError('');
    const res = onLogin(accEmail, rememberMe);
    if (!res.ok && res.error) {
      setLoginError(res.error);
    }
  };

  const handleGoogleEntrySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');

    // If user already has saved Google account(s) and is not typing a new one, enter immediately
    if (linkedEmailAccounts.length > 0 && !useAnotherGoogleAccount) {
      handleDirectGoogleLogin(linkedEmailAccounts[0].email);
      return;
    }

    const cleanEmail = googleEmailInput.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLoginError(
        tr(
          'Vui lòng nhập đúng địa chỉ Email (ví dụ: ten@gmail.com hoặc ten@st.ueh.edu.vn).',
          'Please enter a valid email address (e.g., name@gmail.com or name@st.ueh.edu.vn).'
        )
      );
      emailInputRef.current?.focus();
      return;
    }

    if (!isAllowedStudentEmail(cleanEmail)) {
      setLoginError(
        tr(
          'Hệ thống chỉ chấp nhận Email Gmail (@gmail.com) hoặc Email giáo dục (.edu / .edu.vn).',
          'Only Gmail (@gmail.com) or educational (.edu / .edu.vn) emails are accepted.'
        )
      );
      emailInputRef.current?.focus();
      return;
    }

    // Existing linked email -> sign right in without OTP or profile setup
    const matched = existingAccounts.find(
      (a) => a.email?.trim().toLowerCase() === cleanEmail
    );
    if (matched) {
      handleDirectGoogleLogin(matched.email);
      return;
    }

    // New email -> send 6-digit OTP to email first
    startOtpForNewEmail(cleanEmail);
  };

  const handleOtpDigitChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
    setOtpError('');
    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    setOtpError('');
    const focusIdx = Math.min(pasted.length, 5);
    otpRefs.current[focusIdx]?.focus();
  };

  const handleResendOtp = () => {
    if (resendCooldown > 0) return;
    const code = generateSixDigitOtp();
    setGeneratedOtp(code);
    setOtpDigits(['', '', '', '', '', '']);
    setOtpError('');
    setResendCooldown(60);
    otpRefs.current[0]?.focus();
  };

  const handleVerifyOtpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError('');
    const entered = otpDigits.join('');
    if (entered.length < 6) {
      setOtpError(
        tr('Vui lòng nhập đủ 6 chữ số OTP.', 'Please enter all 6 OTP digits.')
      );
      return;
    }
    if (entered !== generatedOtp) {
      setOtpError(
        tr(
          'Mã OTP chưa chính xác. Vui lòng kiểm tra lại mã 6 số.',
          'Incorrect OTP code. Please check the 6-digit code.'
        )
      );
      return;
    }

    // OTP verified -> reset profile setup form & move to Profile Update step
    clearSubmitTimers();
    hasCommittedRegisterRef.current = false;
    setFullName('');
    setStudentId('');
    setMajor('');
    setClassName('');
    setCohort('');
    setFaculty('');
    setAcceptedTerms(false);
    setShowTermsModal(false);
    setProfileError('');
    setSubmitPhase('idle');
    setSubmitErrorMsg('');
    setStep('profile_setup');
  };

  const commitRegistration = async () => {
    if (hasCommittedRegisterRef.current) return;
    hasCommittedRegisterRef.current = true;
    clearSubmitTimers();

    try {
      const res = await onRegister({
        email: pendingEmail,
        profile: {
          fullName: fullName.trim(),
          studentId: studentId.trim(),
          major: major.trim(),
          className: className.trim(),
          cohort: cohort.trim(),
          email: pendingEmail,
          faculty: faculty.trim(),
        },
        settingsPatch: {
          Default_Scale: scale,
          Grad_Target_GPA4: gradTarget,
          Total_Program_Credits: Math.max(30, Math.min(250, Number(totalCredits) || 120)),
        },
        loadSampleCourses,
        rememberMe: true,
      });
      if (!res.ok) {
        hasCommittedRegisterRef.current = false;
        setSubmitErrorMsg(
          res.error ||
            tr(
              'Không thể hoàn tất đăng ký. Vui lòng kiểm tra lại thông tin và thử lại.',
              'Could not complete registration. Please check your details and try again.'
            )
        );
        setSubmitPhase('error');
      }
    } catch {
      hasCommittedRegisterRef.current = false;
      setSubmitErrorMsg(
        tr(
          'Không thể kết nối máy chủ để hoàn tất đăng ký. Vui lòng thử lại.',
          'Could not connect to server to complete registration. Please try again.'
        )
      );
      setSubmitPhase('error');
    }
  };

  const handleProfileSetupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptedTerms || submitPhase === 'loading' || submitPhase === 'success') {
      return;
    }

    setProfileError('');
    setSubmitErrorMsg('');
    clearSubmitTimers();
    hasCommittedRegisterRef.current = false;
    setSubmitPhase('loading');

    const verifyTimer = window.setTimeout(() => {
      if (!fullName.trim() || !studentId.trim() || !major.trim()) {
        setSubmitErrorMsg(
          tr(
            'Vui lòng nhập đầy đủ Họ và tên, MSSV và Ngành học bắt buộc trước khi hoàn tất.',
            'Please fill in the required Full Name, Student ID, and Major fields.'
          )
        );
        setSubmitPhase('error');
        return;
      }

      const cleanMssv = studentId.trim().toUpperCase();
      const isDuplicateMssv = existingAccounts.some(
        (acc) => acc.profile.studentId.trim().toUpperCase() === cleanMssv
      );
      if (isDuplicateMssv) {
        setSubmitErrorMsg(
          tr(
            `MSSV ${cleanMssv} đã tồn tại trên hệ thống. Vui lòng kiểm tra lại đúng MSSV của bạn.`,
            `Student ID ${cleanMssv} already exists. Please enter your own unique Student ID.`
          )
        );
        setSubmitPhase('error');
        return;
      }

      const cleanPendingEmail = pendingEmail.trim().toLowerCase();
      const isDuplicateEmail = existingAccounts.some(
        (acc) => acc.email?.trim().toLowerCase() === cleanPendingEmail
      );
      if (isDuplicateEmail) {
        setSubmitErrorMsg(
          tr(
            'Email này đã được đăng ký trước đó. Vui lòng quay lại màn hình đăng nhập.',
            'This email is already registered. Please return to the sign-in screen.'
          )
        );
        setSubmitPhase('error');
        return;
      }

      setSubmitPhase('success');
    }, 950);

    submitTimersRef.current.push(verifyTimer);
  };

  const inputClass =
    'w-full rounded-lg border border-[#005F69]/75 bg-white px-3.5 py-2.5 text-[13.5px] font-normal text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#005F69] focus:outline-none focus:ring-2 focus:ring-[#005F69]/15 transition-colors';
  const compactInputClass =
    'w-full rounded-lg border border-[#005F69]/70 bg-white px-3 py-2 text-[12.5px] font-normal text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#005F69] focus:outline-none focus:ring-2 focus:ring-[#005F69]/15 transition-colors';

  return (
    <div
      ref={backdropRef}
      onPointerMove={handleBackdropPointerMove}
      onPointerLeave={handleBackdropPointerLeave}
      className="relative min-h-screen overflow-hidden bg-[#001115] text-[#333333] px-4 sm:px-6 py-4 flex flex-col items-center justify-center font-['Plus_Jakarta_Sans','Open_Sans',sans-serif]"
    >
      {/* Ultra-Fast Filterless Mysterious Deep-Teal Light & Flowing Wave Backdrop */}
      <svg
        ref={waveParallaxRef}
        aria-hidden="true"
        className="pointer-events-none select-none fixed inset-0 w-full h-full login-gpu-layer"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          {/* Deep nocturnal teal gradient base */}
          <linearGradient id="gt-bg-void" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#000E12" />
            <stop offset="44%" stopColor="#00252B" />
            <stop offset="78%" stopColor="#00454E" />
            <stop offset="100%" stopColor="#001014" />
          </linearGradient>

          {/* Luminous deep-emerald focal aura behind the card */}
          <radialGradient id="gt-mystery-core" cx="50%" cy="46%" r="50%">
            <stop offset="0%" stopColor="#0F7E8A" stopOpacity="0.42" />
            <stop offset="52%" stopColor="#00525B" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#001115" stopOpacity="0" />
          </radialGradient>

          {/* Quiet distant warm ember glow */}
          <radialGradient id="gt-ember-aura" cx="84%" cy="18%" r="40%">
            <stop offset="0%" stopColor="#F26522" stopOpacity="0.15" />
            <stop offset="48%" stopColor="#0A5C66" stopOpacity="0.11" />
            <stop offset="100%" stopColor="#001519" stopOpacity="0" />
          </radialGradient>

          {/* Smooth edge-fading silk wave fills (no GPU blur filter needed) */}
          <linearGradient id="gt-silk-wave-a" x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="#005F69" stopOpacity="0" />
            <stop offset="35%" stopColor="#0D8591" stopOpacity="0.24" />
            <stop offset="65%" stopColor="#14B8A6" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#002328" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="gt-silk-wave-b" x1="0%" y1="80%" x2="100%" y2="20%">
            <stop offset="0%" stopColor="#00181C" stopOpacity="0" />
            <stop offset="38%" stopColor="#00444D" stopOpacity="0.42" />
            <stop offset="72%" stopColor="#0D8591" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#001216" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="gt-silk-shadow" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#00090B" stopOpacity="0.68" />
            <stop offset="60%" stopColor="#001A1F" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#001115" stopOpacity="0" />
          </linearGradient>

          {/* Whisper-soft undulating light ribbon strokes */}
          <linearGradient id="gt-whisper-sheen" x1="5%" y1="75%" x2="95%" y2="25%">
            <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0" />
            <stop offset="38%" stopColor="#5EEAD4" stopOpacity="0.7" />
            <stop offset="70%" stopColor="#99F6E4" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#FDBA74" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="gt-whisper-sheen-2" x1="0%" y1="30%" x2="100%" y2="70%">
            <stop offset="0%" stopColor="#14B8A6" stopOpacity="0" />
            <stop offset="45%" stopColor="#5EEAD4" stopOpacity="0.55" />
            <stop offset="80%" stopColor="#F26522" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#F26522" stopOpacity="0" />
          </linearGradient>

          {/* Subtle dark vignette around outer edges */}
          <radialGradient id="gt-vignette" cx="50%" cy="50%" r="74%">
            <stop offset="56%" stopColor="#000B0D" stopOpacity="0" />
            <stop offset="100%" stopColor="#000608" stopOpacity="0.66" />
          </radialGradient>
        </defs>

        {/* Deep nocturnal base & calm breathing aura */}
        <rect width="1440" height="900" fill="url(#gt-bg-void)" />
        <rect width="1440" height="900" fill="url(#gt-mystery-core)" className="login-aurora-core" />
        <rect width="1440" height="900" fill="url(#gt-ember-aura)" />

        {/* Flowing volumetric silk waves using edge-fading gradients (zero blur cost) */}
        <path
          className="login-aurora-a"
          d="M-320 790 C 100 530, 440 850, 790 535 C 1100 250, 1380 435, 1760 125 L 1760 475 C 1360 705, 1020 525, 710 795 C 400 1055, 60 835, -320 995 Z"
          fill="url(#gt-silk-wave-a)"
        />
        <path
          className="login-aurora-b"
          d="M-280 340 C 160 80, 510 390, 860 185 C 1180 0, 1460 190, 1740 30 L 1740 -180 L -280 -180 Z"
          fill="url(#gt-silk-shadow)"
        />
        <path
          className="login-aurora-b"
          d="M-280 940 C 180 760, 490 600, 840 650 C 1150 695, 1420 420, 1740 290 L 1740 1080 L -280 1080 Z"
          fill="url(#gt-silk-wave-b)"
        />

        {/* Multi-pass velvety light waves (simulates soft glow at 120 FPS with 0 filters) */}
        <g className="login-aurora-a" strokeLinecap="round" fill="none">
          <path
            d="M-240 740 C 180 545, 470 755, 790 525 C 1090 315, 1360 415, 1680 180"
            stroke="url(#gt-whisper-sheen)"
            strokeWidth="76"
            strokeOpacity="0.04"
          />
          <path
            d="M-240 740 C 180 545, 470 755, 790 525 C 1090 315, 1360 415, 1680 180"
            stroke="url(#gt-whisper-sheen)"
            strokeWidth="32"
            strokeOpacity="0.065"
          />
          <path
            d="M-240 740 C 180 545, 470 755, 790 525 C 1090 315, 1360 415, 1680 180"
            stroke="url(#gt-whisper-sheen)"
            strokeWidth="10"
            strokeOpacity="0.1"
          />
          <path
            d="M-240 740 C 180 545, 470 755, 790 525 C 1090 315, 1360 415, 1680 180"
            stroke="url(#gt-whisper-sheen)"
            strokeWidth="1.2"
            strokeOpacity="0.22"
          />
        </g>

        <g className="login-aurora-b" strokeLinecap="round" fill="none">
          <path
            d="M-220 300 C 190 130, 510 385, 860 195 C 1180 25, 1420 190, 1680 55"
            stroke="url(#gt-whisper-sheen-2)"
            strokeWidth="62"
            strokeOpacity="0.035"
          />
          <path
            d="M-220 300 C 190 130, 510 385, 860 195 C 1180 25, 1420 190, 1680 55"
            stroke="url(#gt-whisper-sheen-2)"
            strokeWidth="20"
            strokeOpacity="0.06"
          />
          <path
            d="M-220 300 C 190 130, 510 385, 860 195 C 1180 25, 1420 190, 1680 55"
            stroke="url(#gt-whisper-sheen-2)"
            strokeWidth="1"
            strokeOpacity="0.18"
          />
        </g>

        {/* Outer dark vignette for calm focal contrast */}
        <rect width="1440" height="900" fill="url(#gt-vignette)" />
      </svg>

      {/* Pre-baked GPU Cursor Light Orbs (moved strictly via translate3d = zero lag) */}
      <div
        ref={orbStreamRef}
        aria-hidden="true"
        className="pointer-events-none select-none fixed top-0 left-0 w-[960px] h-[960px] -ml-[480px] -mt-[480px] login-orb-stream"
      />
      <div
        ref={orbCoreRef}
        aria-hidden="true"
        className="pointer-events-none select-none fixed top-0 left-0 w-[520px] h-[520px] -ml-[260px] -mt-[260px] login-orb-core"
      />

      <div
        className={`relative z-10 w-full mx-auto view-enter ${
          step === 'profile_setup' && !isQuickVerifyMode ? 'max-w-[700px]' : 'max-w-[500px]'
        }`}
      >
        {/* Centered Gently Rounded Card */}
        <div
          className={`rounded-xl border border-white/20 bg-white shadow-[0_14px_38px_rgba(0,30,36,0.28)] ${
            step === 'profile_setup' && !isQuickVerifyMode
              ? 'p-5 sm:px-8 sm:py-5 space-y-3'
              : 'p-6 sm:px-8 sm:py-7 space-y-4'
          }`}
        >
          {/* Top Language Switcher (VI / EN) */}
          <div className="flex justify-end -mt-1 sm:-mt-1.5 -mb-2">
            <div
              role="group"
              aria-label={tr('Chuyển đổi ngôn ngữ', 'Switch language')}
              className="inline-flex items-center rounded-lg border border-[#D4DFE3] bg-[#F8FAFB] p-0.5 text-[11.5px] font-semibold"
            >
              <button
                type="button"
                onClick={() => setLang('vi')}
                aria-pressed={lang === 'vi'}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  lang === 'vi'
                    ? 'bg-[#005F69] text-white'
                    : 'text-[#4B5563] hover:text-[#005F69]'
                }`}
              >
                VI
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  lang === 'en'
                    ? 'bg-[#005F69] text-white'
                    : 'text-[#4B5563] hover:text-[#005F69]'
                }`}
              >
                EN
              </button>
            </div>
          </div>

          {/* Brand Lockup */}
          <div className="text-center space-y-1">
            {!logoImgFailed ? (
              <img
                src={LOGO_FULL_SRC}
                alt="GoalTrack — Learning Goal Tracker"
                referrerPolicy="no-referrer"
                onError={() => setLogoImgFailed(true)}
                className={`${
                  step === 'profile_setup' && !isQuickVerifyMode ? 'h-11 sm:h-12' : 'h-14 sm:h-16'
                } w-auto mx-auto object-contain`}
              />
            ) : (
              <div className="inline-flex items-center gap-2 mx-auto">
                <img
                  src={LOGO_MARK_SRC}
                  alt="GoalTrack"
                  className="h-10 w-10 object-contain"
                />
                <span className="text-2xl font-bold text-[#005F69]">
                  Goal<span className="text-[#F26522]">Track</span>
                </span>
              </div>
            )}

            {!isQuickVerifyMode && (
              <p className="text-[12px] text-[#6B7280] font-normal">
                {tr(
                  'Hệ thống quản lý và lên kế hoạch học tập',
                  'Learning Management and Study Planning System'
                )}
              </p>
            )}

            {isQuickVerifyMode && (
              <div className="space-y-1 text-[13px] text-[#333333] leading-relaxed pt-1">
                <p>
                  {tr('Xác minh tài khoản GoalTrack', 'Verify your GoalTrack account')}
                  <br />
                  {tr(
                    'để sử dụng các ứng dụng học tập của hệ thống',
                    'to access the learning applications of the system'
                  )}
                </p>
                <p className="text-[11.5px] font-semibold text-[#333333] uppercase tracking-wide pt-0.5">
                  {tr('DÀNH CHO NGƯỜI HỌC UEH', 'FOR UEH LEARNERS')}
                </p>
              </div>
            )}
          </div>

          {/* MODE A: SAVED ACCOUNT QUICK-CONTINUE (when session expired / remembered account) */}
          {isQuickVerifyMode && rememberedAccount && onContinueRememberedAccount ? (
            <div className="text-center space-y-4 pt-1">
              <div className="space-y-1">
                <div className="text-[13px] font-medium text-[#D12C38]">
                  {tr(
                    'Quý Anh/Chị đang đăng nhập bằng tài khoản',
                    'You are signing in with the account'
                  )}
                </div>

                <div className="pt-1 text-[20px] sm:text-[22px] font-bold text-[#D12C38] tracking-wide uppercase">
                  {rememberedAccount.profile.fullName}
                </div>
                <div className="text-[12.5px] font-medium text-[#3E556B] break-all">
                  {rememberedAccount.email ||
                    `${tr('MSSV', 'Student ID')} ${rememberedAccount.profile.studentId}`}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 max-w-[320px] mx-auto pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickContinue(false);
                    setStep('google_entry');
                    setUseAnotherGoogleAccount(false);
                    onForgetRememberedAccount?.();
                  }}
                  className="px-4 py-2 rounded-lg border border-[#B5BCC4] bg-white hover:border-[#C9302C] hover:text-[#C9302C] text-[13px] font-medium text-[#333333] transition-colors whitespace-nowrap cursor-pointer"
                >
                  {tr('Đăng xuất', 'Log out')}
                </button>
                <button
                  type="button"
                  onClick={() => onContinueRememberedAccount(rememberedAccount.accountId)}
                  className="px-4 py-2 rounded-lg border border-[#005F69] bg-[#005F69] hover:bg-[#004c54] text-white text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {tr('Tiếp tục', 'Continue')}
                </button>
              </div>

              <div className="space-y-2.5 pt-1">
                <div>
                  <button
                    type="button"
                    onClick={() => setShowAccountManager((v) => !v)}
                    className="text-[11.5px] font-semibold text-[#1A6FB3] hover:underline uppercase tracking-wide cursor-pointer"
                  >
                    {tr('QUẢN LÝ TÀI KHOẢN', 'ACCOUNT MANAGEMENT')}
                  </button>
                </div>

                {showAccountManager && (
                  <div className="text-left rounded-lg border border-[#D4DAE0] bg-white divide-y divide-[#EAEAEA] max-h-44 overflow-y-auto">
                    {existingAccounts.map((acc) => (
                      <div
                        key={acc.accountId}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#333333] truncate">
                            {acc.profile.fullName}
                          </div>
                          <div className="text-[11px] text-[#666666] truncate">
                            {acc.email || `${acc.profile.studentId} · ${acc.profile.major}`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (acc.accountId === rememberedAccount.accountId) {
                              onContinueRememberedAccount(acc.accountId);
                            } else if (acc.email) {
                              handleDirectGoogleLogin(acc.email);
                            } else {
                              onLoginLegacyAccount(acc.accountId);
                            }
                          }}
                          className="px-2.5 py-1 rounded-md bg-[#005F69] hover:bg-[#004c54] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                        >
                          {tr('Vào', 'Enter')}
                        </button>
                      </div>
                    ))}
                    <div className="px-3 py-2 bg-[#FAFAFA] text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setShowQuickContinue(false);
                          setStep('google_entry');
                          setUseAnotherGoogleAccount(true);
                          setGoogleEmailInput('');
                        }}
                        className="text-[11.5px] font-semibold text-[#005F69] hover:underline cursor-pointer"
                      >
                        {tr('+ Dùng tài khoản Google khác', '+ Use another Google account')}
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickContinue(false);
                      setStep('google_entry');
                    }}
                    className="px-4 py-1.5 rounded-lg border border-[#B5BCC4] bg-white hover:border-[#005F69] text-[12.5px] font-medium text-[#333333] hover:text-[#005F69] transition-colors cursor-pointer"
                  >
                    {tr('Quay lại', 'Back')}
                  </button>
                </div>
              </div>
            </div>
          ) : step === 'google_entry' ? (
            /* STEP 1: GOOGLE SIGN-IN ONLY */
            <div className="space-y-4">
              <h1 className="text-[26px] sm:text-[28px] font-bold tracking-tight text-[#005F69] text-center uppercase">
                {tr('ĐĂNG NHẬP', 'SIGN IN')}
              </h1>

              {loginError && (
                <div className="rounded-lg p-2.5 bg-red-50 border border-red-200 text-[12.5px] font-medium text-ueh-danger">
                  {loginError}
                </div>
              )}

              {isSupabaseConfigured && onStartGoogleOAuth ? (
                <div className="space-y-3.5">
                  <p className="text-[12.5px] text-[#4B5563] text-center leading-relaxed">
                    {tr(
                      'Đăng nhập trực tiếp bằng tài khoản Google (@gmail.com) hoặc Email giáo dục (.edu / .edu.vn) để đồng bộ dữ liệu và tự động lưu tài liệu lên Google Drive cá nhân.',
                      'Sign in directly with Google (@gmail.com) or an educational email (.edu / .edu.vn) to sync data and auto-save documents to your Google Drive.'
                    )}
                  </p>

                  <button
                    type="button"
                    disabled={oauthRedirecting}
                    onClick={() => {
                      setLoginError('');
                      setOauthRedirecting(true);
                      void onStartGoogleOAuth().finally(() => {
                        setOauthRedirecting(false);
                      });
                    }}
                    className="w-full py-2.5 px-4 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#005F69] disabled:opacity-60 text-[#1F2937] hover:text-[#005F69] text-[14px] font-semibold flex items-center justify-center gap-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-colors cursor-pointer"
                  >
                    <GoogleLogo className="w-5 h-5 shrink-0" />
                    <span>
                      {oauthRedirecting
                        ? tr('Đang chuyển hướng tới Google...', 'Redirecting to Google...')
                        : tr('Đăng nhập bằng Google', 'Sign in with Google')}
                    </span>
                  </button>
                </div>
              ) : linkedEmailAccounts.length > 0 && !useAnotherGoogleAccount ? (
                <div className="space-y-3">
                  {linkedEmailAccounts.length === 1 ? (
                    <div className="space-y-3">
                      <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFB] px-3.5 py-2.5 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg border border-[#E5E7EB] bg-white flex items-center justify-center shrink-0">
                          <GoogleLogo className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-semibold text-[#111827] truncate">
                            {linkedEmailAccounts[0].profile.fullName}
                          </div>
                          <div className="text-[12px] text-[#6B7280] truncate">
                            {linkedEmailAccounts[0].email}
                          </div>
                        </div>
                      </div>

                      <label
                        htmlFor="onboarding-remember-single"
                        className="flex items-center gap-2 text-[12.5px] text-[#374151] font-normal cursor-pointer select-none"
                      >
                        <input
                          id="onboarding-remember-single"
                          name="rememberMe"
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="w-4 h-4 cursor-pointer"
                        />
                        <span>{tr('Lưu đăng nhập', 'Keep me signed in')}</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => handleDirectGoogleLogin(linkedEmailAccounts[0].email)}
                        className="w-full py-2.5 px-4 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#005F69] text-[#1F2937] hover:text-[#005F69] text-[14px] font-semibold flex items-center justify-center gap-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-colors cursor-pointer"
                      >
                        <GoogleLogo className="w-5 h-5 shrink-0" />
                        <span>{tr('Đăng nhập bằng Google', 'Sign in with Google')}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="text-[12.5px] font-medium text-[#4B5563]">
                        {tr(
                          'Chọn tài khoản Google để vào hệ thống ngay:',
                          'Select a Google account to sign in immediately:'
                        )}
                      </div>
                      <div className="space-y-2 max-h-52 overflow-y-auto">
                        {linkedEmailAccounts.map((acc) => (
                          <button
                            key={acc.accountId}
                            type="button"
                            onClick={() => handleDirectGoogleLogin(acc.email)}
                            className="group w-full text-left px-3.5 py-2.5 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#005F69] transition-colors cursor-pointer flex items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg border border-[#E5E7EB] bg-white flex items-center justify-center shrink-0">
                                <GoogleLogo className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-[13px] font-semibold text-[#111827] truncate">
                                  {acc.profile.fullName}
                                </div>
                                <div className="text-[11.5px] text-[#6B7280] truncate">
                                  {acc.email}
                                </div>
                              </div>
                            </div>
                            <span className="text-[12px] font-semibold text-[#005F69] shrink-0">
                              {tr('Vào', 'Sign in')}
                            </span>
                          </button>
                        ))}
                      </div>

                      <label
                        htmlFor="onboarding-remember-multi"
                        className="flex items-center gap-2 text-[12.5px] text-[#374151] font-normal cursor-pointer select-none pt-0.5"
                      >
                        <input
                          id="onboarding-remember-multi"
                          name="rememberMe"
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="w-4 h-4 cursor-pointer"
                        />
                        <span>{tr('Lưu đăng nhập', 'Keep me signed in')}</span>
                      </label>
                    </div>
                  )}

                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setUseAnotherGoogleAccount(true);
                        setGoogleEmailInput('');
                        setLoginError('');
                        window.setTimeout(() => emailInputRef.current?.focus(), 40);
                      }}
                      className="text-[12.5px] font-medium text-[#005F69] hover:underline cursor-pointer"
                    >
                      {tr('Sử dụng tài khoản Google khác', 'Use another Google account')}
                    </button>
                  </div>
                </div>
              ) : (
                /* First-time or Adding another Google Account -> enter Email & click Sign in with Google */
                <form onSubmit={handleGoogleEntrySubmit} className="space-y-3.5" noValidate>
                  <div>
                    <label
                      htmlFor="onboarding-google-email"
                      className="block text-[13px] font-medium text-[#374151] mb-1"
                    >
                      {tr('Email tài khoản Google', 'Google Account Email')}
                    </label>
                    <input
                      ref={emailInputRef}
                      id="onboarding-google-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      value={googleEmailInput}
                      onChange={(e) => setGoogleEmailInput(e.target.value)}
                      placeholder="name@gmail.com / ten.mssv@st.ueh.edu.vn"
                      className={inputClass}
                    />
                    <p className="mt-1.5 text-[11.5px] text-[#6B7280] leading-relaxed">
                      {tr(
                        'Chỉ hỗ trợ Gmail (@gmail.com) hoặc Email giáo dục (.edu / .edu.vn). Nếu là email mới, hệ thống sẽ gửi mã OTP 6 số để xác thực và cập nhật thông tin.',
                        'Only Gmail (@gmail.com) or educational (.edu / .edu.vn) emails are supported. New emails will verify via a 6-digit OTP.'
                      )}
                    </p>
                  </div>

                  <label
                    htmlFor="onboarding-remember-entry"
                    className="flex items-center gap-2 text-[12.5px] text-[#374151] font-normal cursor-pointer select-none"
                  >
                    <input
                      id="onboarding-remember-entry"
                      name="rememberMe"
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 cursor-pointer"
                    />
                    <span>{tr('Lưu đăng nhập', 'Keep me signed in')}</span>
                  </label>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#005F69] text-[#1F2937] hover:text-[#005F69] text-[14px] font-semibold flex items-center justify-center gap-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-colors cursor-pointer"
                  >
                    <GoogleLogo className="w-5 h-5 shrink-0" />
                    <span>{tr('Đăng nhập bằng Google', 'Sign in with Google')}</span>
                  </button>

                  {linkedEmailAccounts.length > 0 && (
                    <div className="text-center pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setUseAnotherGoogleAccount(false);
                          setLoginError('');
                        }}
                        className="text-[12.5px] font-medium text-[#4B5563] hover:text-[#005F69] cursor-pointer"
                      >
                        {tr('Quay lại tài khoản đã lưu', 'Back to saved Google account')}
                      </button>
                    </div>
                  )}
                </form>
              )}

              {!isSupabaseConfigured && legacyAccounts.length > 0 && (
                <div className="pt-2 border-t border-[#E5E7EB] space-y-1.5">
                  <div className="text-[11.5px] font-medium text-[#6B7280]">
                    {tr('Hồ sơ cũ chưa liên kết Google:', 'Legacy profiles without linked Google:')}
                  </div>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {legacyAccounts.map((acc) => (
                      <div
                        key={acc.accountId}
                        className="px-3 py-1.5 rounded-lg border border-[#DCE3E8] bg-[#FAFAFA] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-[#333333] truncate">
                            {acc.profile.fullName}
                          </div>
                          <div className="text-[11px] text-[#666666] truncate">
                            {acc.profile.major}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onLoginLegacyAccount(acc.accountId)}
                          className="px-2.5 py-1 rounded-md bg-[#005F69] hover:bg-[#004c54] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                        >
                          {tr('Mở hồ sơ', 'Open')}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {rememberedAccount && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setShowQuickContinue(true)}
                    className="text-[12px] font-semibold text-[#1A6FB3] hover:underline cursor-pointer"
                  >
                    ← {tr('Quay lại xác minh nhanh', 'Back to quick verification')} (
                    {rememberedAccount.profile.fullName})
                  </button>
                </div>
              )}
            </div>
          ) : step === 'otp_verify' ? (
            /* STEP 2: 6-DIGIT EMAIL OTP VERIFICATION */
            <div className="space-y-4">
              <div className="text-center space-y-1.5">
                <h1 className="text-[24px] sm:text-[26px] font-bold tracking-tight text-[#005F69] uppercase">
                  {tr('NHẬP MÃ OTP', 'ENTER OTP CODE')}
                </h1>
                <p className="text-[12.5px] text-[#4B5563] leading-relaxed">
                  {tr(
                    'Hệ thống đã gửi mã xác thực 6 chữ số tới email:',
                    'A 6-digit verification code has been sent to:'
                  )}
                  <br />
                  <span className="font-semibold text-[#D12C38] break-all">{pendingEmail}</span>
                </p>
              </div>

              {/* Transparent local verification notice so user can test 6-digit OTP without external SMTP */}
              <div className="rounded-lg border border-[#BCE0DC] bg-[#F2F9F8] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]">
                <div className="text-[#264E53]">
                  <span className="font-medium">
                    {tr('Mã OTP (hộp thư cục bộ): ', 'Local verification OTP: ')}
                  </span>
                  <span className="font-bold tracking-widest tabular-nums text-[#005F69]">
                    {generatedOtp}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOtpDigits(generatedOtp.split(''));
                    setOtpError('');
                  }}
                  className="px-2.5 py-1 rounded-md bg-white border border-[#005F69]/40 hover:border-[#005F69] text-[#005F69] text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  {tr('Điền nhanh', 'Auto-fill')}
                </button>
              </div>

              <form onSubmit={handleVerifyOtpSubmit} className="space-y-4">
                {otpError && (
                  <div className="rounded-lg p-2.5 bg-red-50 border border-red-200 text-[12.5px] font-medium text-ueh-danger text-center">
                    {otpError}
                  </div>
                )}

                <div className="flex items-center justify-center gap-2 sm:gap-2.5">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      id={`onboarding-otp-${idx}`}
                      name={`otpDigit${idx}`}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      onPaste={handleOtpPaste}
                      aria-label={`${tr('Chữ số OTP', 'OTP digit')} ${idx + 1}`}
                      className="w-11 h-12 rounded-lg border-[1.5px] border-[#005F69]/75 bg-white text-center text-lg font-bold text-[#111827] tabular-nums focus:border-[#005F69] focus:outline-none focus:ring-2 focus:ring-[#005F69]/20 transition-colors"
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between text-[12px] text-[#6B7280]">
                  <span>{tr('Chưa nhận được mã?', "Didn't receive the code?")}</span>
                  <button
                    type="button"
                    disabled={resendCooldown > 0}
                    onClick={handleResendOtp}
                    className={`font-semibold ${
                      resendCooldown > 0
                        ? 'text-[#9CA3AF] cursor-not-allowed'
                        : 'text-[#005F69] hover:underline cursor-pointer'
                    }`}
                  >
                    {resendCooldown > 0
                      ? tr(`Gửi lại sau ${resendCooldown}s`, `Resend in ${resendCooldown}s`)
                      : tr('Gửi lại mã OTP', 'Resend OTP')}
                  </button>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-[#005F69] hover:bg-[#004c54] text-white text-[14px] font-semibold flex items-center justify-center transition-colors cursor-pointer"
                >
                  {tr('Xác nhận OTP', 'Verify OTP')}
                </button>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('google_entry');
                      setUseAnotherGoogleAccount(true);
                      setOtpError('');
                    }}
                    className="text-[12.5px] font-medium text-[#4B5563] hover:text-[#005F69] cursor-pointer"
                  >
                    {tr('Đổi tài khoản Google khác', 'Use another Google account')}
                  </button>
                </div>
              </form>
            </div>
          ) : step === 'profile_setup' && submitPhase !== 'idle' ? (
            /* STEP 3B: SUBMISSION STATUS (LOADING -> SUCCESS / ERROR WITH RETRY) */
            <div className="py-5 sm:py-7 px-2 text-center space-y-5">
              {submitPhase === 'loading' ? (
                <div
                  className="py-12 flex items-center justify-center"
                  role="status"
                  aria-label={tr('Đang tải', 'Loading')}
                >
                  <div
                    className="w-12 h-12 rounded-full border-[3.5px] border-[#005F69]/15 border-t-[#005F69] border-r-[#F26522] animate-spin"
                    aria-hidden="true"
                  />
                </div>
              ) : submitPhase === 'success' ? (
                <>
                  <div className="relative w-24 h-24 mx-auto gt-pop-in flex items-center justify-center">
                    <svg
                      viewBox="0 0 96 96"
                      className="w-24 h-24 drop-shadow-[0_6px_16px_rgba(0,193,132,0.22)]"
                      fill="none"
                      aria-hidden="true"
                    >
                      {/* 8 tiny emerald burst particles matching verified rosette seal */}
                      <circle cx="48" cy="6" r="1.6" fill="#00C184" opacity="0.85" />
                      <circle cx="48" cy="90" r="1.6" fill="#00C184" opacity="0.85" />
                      <circle cx="6" cy="48" r="1.6" fill="#00C184" opacity="0.85" />
                      <circle cx="90" cy="48" r="1.6" fill="#00C184" opacity="0.85" />
                      <path d="M17.5 17.5L20 20" stroke="#00C184" strokeWidth="2.2" strokeLinecap="round" opacity="0.75" />
                      <path d="M78.5 17.5L76 20" stroke="#00C184" strokeWidth="2.2" strokeLinecap="round" opacity="0.75" />
                      <path d="M17.5 78.5L20 76" stroke="#00C184" strokeWidth="2.2" strokeLinecap="round" opacity="0.75" />
                      <path d="M78.5 78.5L76 76" stroke="#00C184" strokeWidth="2.2" strokeLinecap="round" opacity="0.75" />

                      {/* 12-lobe scalloped emerald rosette seal */}
                      <g fill="#00C184">
                        <circle cx="48" cy="48" r="26" />
                        <circle cx="68.5" cy="48" r="11.5" />
                        <circle cx="65.75" cy="58.25" r="11.5" />
                        <circle cx="58.25" cy="65.75" r="11.5" />
                        <circle cx="48" cy="68.5" r="11.5" />
                        <circle cx="37.75" cy="65.75" r="11.5" />
                        <circle cx="30.25" cy="58.25" r="11.5" />
                        <circle cx="27.5" cy="48" r="11.5" />
                        <circle cx="30.25" cy="37.75" r="11.5" />
                        <circle cx="37.75" cy="30.25" r="11.5" />
                        <circle cx="48" cy="27.5" r="11.5" />
                        <circle cx="58.25" cy="30.25" r="11.5" />
                        <circle cx="65.75" cy="37.75" r="11.5" />
                      </g>

                      {/* Crisp white checkmark */}
                      <path
                        d="M36.5 48.5L44.2 56.2L60.2 40.2"
                        stroke="#FFFFFF"
                        strokeWidth="4.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="gt-stroke-draw"
                      />
                    </svg>
                  </div>
                  <div className="space-y-2.5 max-w-full mx-auto">
                    <h2 className="text-[21px] font-bold text-[#009968]">
                      {tr('Cập nhật thông tin thành công', 'Profile Updated Successfully')}
                    </h2>
                    <div className="inline-flex flex-wrap items-center justify-center gap-1.5 px-3 py-1 rounded-lg bg-[#F2FAF6] border border-[#C6E8D6] text-[12px] font-medium text-[#0F5132]">
                      <span className="font-bold">{fullName.trim()}</span>
                      <span>·</span>
                      <span className="tabular-nums">{studentId.trim().toUpperCase()}</span>
                      <span>·</span>
                      <span className="truncate max-w-[220px]">{pendingEmail}</span>
                    </div>
                    <p className="text-[12.5px] text-[#6B7280] leading-relaxed sm:whitespace-nowrap">
                      {tr(
                        'Hồ sơ sinh viên và tài khoản GoalTrack của bạn đã sẵn sàng. Nhấn Tiếp tục để vào hệ thống.',
                        'Your student profile and GoalTrack account are ready. Click Continue to enter the portal.'
                      )}
                    </p>
                  </div>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={commitRegistration}
                      className="px-7 py-2.5 rounded-lg bg-[#005F69] hover:bg-[#004c54] text-white text-[14px] font-semibold transition-colors cursor-pointer shadow-sm"
                    >
                      {tr('Tiếp tục', 'Continue')}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="relative w-24 h-24 mx-auto gt-pop-in flex items-center justify-center">
                    <svg
                      viewBox="0 0 96 96"
                      className="w-24 h-24 drop-shadow-[0_6px_16px_rgba(220,38,38,0.22)]"
                      fill="none"
                      aria-hidden="true"
                    >
                      {/* 8 tiny crimson burst particles matching rosette seal */}
                      <circle cx="48" cy="6" r="1.6" fill="#EF4444" opacity="0.85" />
                      <circle cx="48" cy="90" r="1.6" fill="#EF4444" opacity="0.85" />
                      <circle cx="6" cy="48" r="1.6" fill="#EF4444" opacity="0.85" />
                      <circle cx="90" cy="48" r="1.6" fill="#EF4444" opacity="0.85" />
                      <path d="M17.5 17.5L20 20" stroke="#EF4444" strokeWidth="2.2" strokeLinecap="round" opacity="0.75" />
                      <path d="M78.5 17.5L76 20" stroke="#EF4444" strokeWidth="2.2" strokeLinecap="round" opacity="0.75" />
                      <path d="M17.5 78.5L20 76" stroke="#EF4444" strokeWidth="2.2" strokeLinecap="round" opacity="0.75" />
                      <path d="M78.5 78.5L76 76" stroke="#EF4444" strokeWidth="2.2" strokeLinecap="round" opacity="0.75" />

                      {/* 12-lobe scalloped crimson rosette seal */}
                      <g fill="#EF4444">
                        <circle cx="48" cy="48" r="26" />
                        <circle cx="68.5" cy="48" r="11.5" />
                        <circle cx="65.75" cy="58.25" r="11.5" />
                        <circle cx="58.25" cy="65.75" r="11.5" />
                        <circle cx="48" cy="68.5" r="11.5" />
                        <circle cx="37.75" cy="65.75" r="11.5" />
                        <circle cx="30.25" cy="58.25" r="11.5" />
                        <circle cx="27.5" cy="48" r="11.5" />
                        <circle cx="30.25" cy="37.75" r="11.5" />
                        <circle cx="37.75" cy="30.25" r="11.5" />
                        <circle cx="48" cy="27.5" r="11.5" />
                        <circle cx="58.25" cy="30.25" r="11.5" />
                        <circle cx="65.75" cy="37.75" r="11.5" />
                      </g>

                      {/* Crisp white cross */}
                      <path
                        d="M37 37L59 59M59 37L37 59"
                        stroke="#FFFFFF"
                        strokeWidth="4.4"
                        strokeLinecap="round"
                        className="gt-stroke-draw"
                      />
                    </svg>
                  </div>
                  <div className="space-y-2 max-w-full mx-auto">
                    <h2 className="text-[21px] font-bold text-[#DC2626]">
                      {tr('Cập nhật thông tin thất bại', 'Profile Update Failed')}
                    </h2>
                    <p className="text-[12.5px] font-medium text-[#DC2626] leading-relaxed sm:whitespace-nowrap">
                      {submitErrorMsg ||
                        tr(
                          'Đã xảy ra lỗi khi kiểm tra thông tin. Vui lòng kiểm tra lại và thử lại.',
                          'An error occurred while verifying your details. Please check and try again.'
                        )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        clearSubmitTimers();
                        setSubmitPhase('idle');
                        setSubmitErrorMsg('');
                        setAcceptedTerms(false);
                        setStep('google_entry');
                        setUseAnotherGoogleAccount(true);
                        if (cloudPendingUser && onSignOutCloudPending) {
                          void onSignOutCloudPending();
                        }
                      }}
                      className="px-4 py-2 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#005F69] text-[13px] font-medium text-[#374151] hover:text-[#005F69] transition-colors cursor-pointer"
                    >
                      {tr('Quay lại đăng nhập', 'Back to sign in')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearSubmitTimers();
                        setSubmitPhase('idle');
                        setSubmitErrorMsg('');
                      }}
                      className="px-5 py-2 rounded-lg bg-[#F26522] hover:bg-[#d95314] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>{tr('Thử lại', 'Try again')}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            /* STEP 3: PROFILE SETUP (CẬP NHẬT THÔNG TIN AFTER OTP VERIFIED) */
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-center sm:text-left">
                <h1 className="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#005F69] uppercase">
                  {tr('CẬP NHẬT THÔNG TIN', 'UPDATE PROFILE')}
                </h1>
                <div className="inline-flex items-center justify-center gap-2 px-3 py-1 rounded-lg border border-[#D1E7DD] bg-[#F2FAF6] text-[12px] text-[#0F5132] mx-auto sm:mx-0">
                  <GoogleLogo className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-semibold truncate max-w-[230px]">{pendingEmail}</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#198754] shrink-0" />
                </div>
              </div>

              <form noValidate onSubmit={handleProfileSetupSubmit} className="space-y-2.5 text-[12.5px]">
                {profileError && (
                  <div className="rounded-lg p-2.5 bg-red-50 border border-red-200 font-medium text-ueh-danger text-[12px]">
                    {profileError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="onboarding-full-name"
                      className="block font-medium text-[#374151] mb-1"
                    >
                      {tr('Họ và tên', 'Full name')} <span className="text-ueh-danger">*</span>
                    </label>
                    <input
                      id="onboarding-full-name"
                      name="fullName"
                      type="text"
                      autoComplete="name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nguyễn Văn An"
                      className={compactInputClass}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label
                      htmlFor="onboarding-student-id"
                      className="block font-medium text-[#374151] mb-1"
                    >
                      {tr('MSSV', 'Student ID')} <span className="text-ueh-danger">*</span>
                    </label>
                    <input
                      id="onboarding-student-id"
                      name="studentId"
                      type="text"
                      autoComplete="off"
                      required
                      value={studentId}
                      onChange={(e) => {
                        setStudentId(e.target.value);
                        setProfileError('');
                      }}
                      placeholder="31251234567"
                      className={`${compactInputClass} tabular-nums`}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="onboarding-class-name"
                      className="block font-medium text-[#374151] mb-1"
                    >
                      {tr('Lớp / Khóa', 'Class / Cohort')}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        id="onboarding-class-name"
                        name="className"
                        type="text"
                        autoComplete="off"
                        value={className}
                        onChange={(e) => setClassName(e.target.value)}
                        placeholder="IS0002"
                        aria-label={tr('Lớp', 'Class')}
                        className={compactInputClass}
                      />
                      <input
                        id="onboarding-cohort"
                        name="cohort"
                        type="text"
                        autoComplete="off"
                        value={cohort}
                        onChange={(e) => setCohort(e.target.value)}
                        placeholder="K51"
                        aria-label={tr('Khóa', 'Cohort')}
                        className={compactInputClass}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-6">
                    <label
                      htmlFor="onboarding-major"
                      className="block font-medium text-[#374151] mb-1"
                    >
                      {tr('Ngành học', 'Major')} <span className="text-ueh-danger">*</span>
                    </label>
                    <input
                      id="onboarding-major"
                      name="major"
                      type="text"
                      autoComplete="off"
                      required
                      value={major}
                      onChange={(e) => setMajor(e.target.value)}
                      placeholder={tr(
                        'Hệ thống thông tin quản lý',
                        'Management Information Systems'
                      )}
                      className={compactInputClass}
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <label
                      htmlFor="onboarding-faculty"
                      className="block font-medium text-[#374151] mb-1"
                    >
                      {tr('Thuộc Trường thành viên / Phân hiệu', 'Member School / Branch Campus')}
                    </label>
                    <select
                      id="onboarding-faculty"
                      name="faculty"
                      value={faculty}
                      onChange={(e) => setFaculty(e.target.value)}
                      className={compactInputClass}
                    >
                      <option value="">
                        {tr(
                          '-- Chọn Trường thành viên / Phân hiệu --',
                          '-- Select Member School / Branch Campus --'
                        )}
                      </option>
                      {UEH_MEMBER_SCHOOLS.map((item) => (
                        <option key={item.value} value={item.value}>
                          {lang === 'en' ? item.en : item.vi}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="onboarding-scale"
                      className="block font-medium text-[#374151] mb-1"
                    >
                      {tr('Thang điểm', 'Grade scale')}
                    </label>
                    <select
                      id="onboarding-scale"
                      name="gradeScale"
                      value={scale}
                      onChange={(e) => setScale(e.target.value as GradeScaleMode)}
                      className={compactInputClass}
                    >
                      <option value="4">{tr('Hệ 4.0', '4.0 Scale')}</option>
                      <option value="10">{tr('Hệ 10.0', '10.0 Scale')}</option>
                    </select>
                  </div>
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="onboarding-grad-target"
                      className="block font-medium text-[#374151] mb-1"
                    >
                      {tr('Mục tiêu', 'Goal')}
                    </label>
                    <select
                      id="onboarding-grad-target"
                      name="gradTarget"
                      value={gradTarget}
                      onChange={(e) => setGradTarget(Number(e.target.value))}
                      className={compactInputClass}
                    >
                      <option value={3.6}>{tr('Xuất sắc', 'Excellent')}</option>
                      <option value={3.2}>{tr('Giỏi', 'Very Good')}</option>
                      <option value={2.5}>{tr('Khá', 'Good')}</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label
                      htmlFor="onboarding-total-credits"
                      className="block font-medium text-[#374151] mb-1"
                    >
                      {tr('Tổng TC', 'Total credits')}
                    </label>
                    <input
                      id="onboarding-total-credits"
                      name="totalCredits"
                      type="number"
                      min={30}
                      max={250}
                      value={totalCredits}
                      onChange={(e) => setTotalCredits(Number(e.target.value))}
                      className={`${compactInputClass} tabular-nums`}
                    />
                  </div>
                </div>

                <div className="space-y-1.5 pt-0.5">
                  <label
                    htmlFor="onboarding-load-sample"
                    className="flex items-center gap-2 text-[12px] text-[#4B5563] font-normal cursor-pointer select-none"
                  >
                    <input
                      id="onboarding-load-sample"
                      name="loadSampleCourses"
                      type="checkbox"
                      checked={loadSampleCourses}
                      onChange={(e) => setLoadSampleCourses(e.target.checked)}
                      className="w-4 h-4 cursor-pointer accent-[#005F69]"
                    />
                    <span>
                      {tr(
                        'Tạo kèm dữ liệu mẫu gồm học phần và đề thi thử',
                        'Include sample data with courses and mock exams'
                      )}
                    </span>
                  </label>

                  <div className="flex items-start gap-2 text-[12px] text-[#4B5563]">
                    <input
                      id="onboarding-accept-terms"
                      name="acceptedTerms"
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="w-4 h-4 mt-0.5 shrink-0 cursor-pointer accent-[#005F69]"
                    />
                    <label htmlFor="onboarding-accept-terms" className="leading-snug cursor-pointer select-none">
                      {tr('Tôi đã đọc và đồng ý với ', 'I have read and agree to the ')}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setLegalModalTab('terms');
                          setShowTermsModal(true);
                        }}
                        className="font-semibold text-[#005F69] hover:text-[#F26522] underline underline-offset-2 transition-colors cursor-pointer"
                      >
                        {tr('Điều khoản sử dụng', 'Terms of Service')}
                      </button>
                      {tr(' và ', ' and ')}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setLegalModalTab('privacy');
                          setShowTermsModal(true);
                        }}
                        className="font-semibold text-[#005F69] hover:text-[#F26522] underline underline-offset-2 transition-colors cursor-pointer"
                      >
                        {tr('Chính sách bảo mật', 'Privacy Policy')}
                      </button>
                      {tr(' của GoalTrack', ' of GoalTrack')}{' '}
                      <span className="text-ueh-danger">*</span>
                    </label>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!acceptedTerms}
                  className={`w-full py-2.5 px-4 rounded-lg text-[14px] font-semibold flex items-center justify-center transition-all ${
                    acceptedTerms
                      ? 'bg-[#005F69] hover:bg-[#004c54] text-white cursor-pointer shadow-sm'
                      : 'bg-[#CBD5E1] text-[#64748B] cursor-not-allowed'
                  }`}
                >
                  {tr('Hoàn tất', 'Complete')}
                </button>
              </form>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setAcceptedTerms(false);
                    setShowTermsModal(false);
                    setStep('google_entry');
                    setUseAnotherGoogleAccount(true);
                    if (cloudPendingUser && onSignOutCloudPending) {
                      void onSignOutCloudPending();
                    }
                  }}
                  className="text-[12.5px] font-medium text-[#4B5563] hover:text-[#005F69] cursor-pointer"
                >
                  {tr('Quay lại đăng nhập', 'Back to sign in')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Web Footer Disclaimer & Legal Links */}
        <footer className="mt-4 text-center text-[11.5px] leading-relaxed text-white/80 font-normal space-y-1">
          <p>
            {tr(
              'Website học tập và luyện thi độc lập, không phải hệ thống LMSE chính thức của UEH.',
              'Independent study and quiz preparation platform, not an official UEH LMSE system.'
            )}
          </p>
          <div className="flex items-center justify-center gap-3 text-[11.5px] text-white/85">
            <a
              href="/privacy.html"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-white transition-colors"
            >
              {tr('Chính sách bảo mật', 'Privacy Policy')}
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="/terms.html"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-white transition-colors"
            >
              {tr('Điều khoản sử dụng', 'Terms of Service')}
            </a>
          </div>
        </footer>
      </div>

      {/* Terms & Privacy Policy Modal */}
      {showTermsModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowTermsModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboarding-terms-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#CCCCCC] rounded-xl w-full max-w-xl shadow-2xl overflow-hidden max-h-[86vh] flex flex-col text-left"
          >
            <div className="px-4 py-3 bg-[#F2F2F2] border-b border-[#DCDCDC] flex items-center justify-between gap-3 shrink-0">
              <h2 id="onboarding-terms-title" className="text-sm font-bold text-[#333333]">
                {legalModalTab === 'terms'
                  ? tr('Điều khoản sử dụng GoalTrack', 'GoalTrack Terms of Service')
                  : tr('Chính sách bảo mật GoalTrack', 'GoalTrack Privacy Policy')}
              </h2>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="p-1 text-slate-400 hover:text-slate-900 transition-colors cursor-pointer"
                aria-label={tr('Đóng', 'Close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 pt-2.5 bg-[#F8FAFB] border-b border-[#E5E7EB] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={legalModalTab === 'terms'}
                  onClick={() => setLegalModalTab('terms')}
                  className={`px-3 py-1.5 text-[12px] font-semibold border-b-2 transition-colors cursor-pointer ${
                    legalModalTab === 'terms'
                      ? 'border-[#005F69] text-[#005F69]'
                      : 'border-transparent text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {tr('Điều khoản sử dụng', 'Terms of Service')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={legalModalTab === 'privacy'}
                  onClick={() => setLegalModalTab('privacy')}
                  className={`px-3 py-1.5 text-[12px] font-semibold border-b-2 transition-colors cursor-pointer ${
                    legalModalTab === 'privacy'
                      ? 'border-[#005F69] text-[#005F69]'
                      : 'border-transparent text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {tr('Chính sách bảo mật', 'Privacy Policy')}
                </button>
              </div>
              <a
                href={legalModalTab === 'terms' ? '/terms.html' : '/privacy.html'}
                target="_blank"
                rel="noopener noreferrer"
                className="pb-1.5 text-[11.5px] font-medium text-[#005F69] hover:text-[#F26522] underline underline-offset-2"
              >
                {tr('Mở trang riêng', 'Open full page')}
              </a>
            </div>

            {legalModalTab === 'terms' ? (
              <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 text-[12.5px] leading-relaxed text-[#374151]">
                <p className="text-[12px] text-[#6B7280]">
                  {tr(
                    'Cập nhật lần cuối: 01/01/2027 · Áp dụng cho tất cả người dùng đăng ký và sử dụng hệ thống GoalTrack.',
                    'Last updated: Jan 1, 2027 · Applies to all users registering and using GoalTrack.'
                  )}
                </p>

                <section className="space-y-1">
                  <h3 className="font-bold text-[#005F69]">
                    {tr('1. Mục đích và Phạm vi nền tảng', '1. Purpose and Platform Scope')}
                  </h3>
                  <p>
                    {tr(
                      'GoalTrack là hệ thống hỗ trợ quản lý học tập, theo dõi điểm số GPA, lập lịch ôn thi, quản lý tài liệu và luyện thi trắc nghiệm độc lập dành cho sinh viên. GoalTrack không phải hệ thống LMSE hoặc cổng đào tạo chính thức của UEH; mọi dữ liệu điểm số và lịch học do người học tự quản lý để phục vụ mục đích học tập cá nhân.',
                      'GoalTrack is an independent learning management, GPA tracking, study planning, document organization, and quiz practice platform for students. GoalTrack is not an official UEH LMSE or university portal.'
                    )}
                  </p>
                </section>

                <section className="space-y-1">
                  <h3 className="font-bold text-[#005F69]">
                    {tr('2. Điều kiện tài khoản & Email hợp lệ', '2. Account Eligibility & Valid Email')}
                  </h3>
                  <p>
                    {tr(
                      'Hệ thống chỉ chấp nhận đăng ký và đăng nhập bằng địa chỉ Gmail cá nhân (@gmail.com) hoặc Email giáo dục (.edu / .edu.vn). Người dùng cam kết cung cấp trung thực Họ và tên, MSSV và thông tin ngành học ở lần cập nhật đầu tiên; không mạo danh hoặc sử dụng MSSV của sinh viên khác.',
                      'Registration and sign-in only accept personal Gmail (@gmail.com) or educational (.edu / .edu.vn) email addresses. Users agree to provide accurate profile details and must not impersonate another student.'
                    )}
                  </p>
                </section>

                <section className="space-y-1">
                  <h3 className="font-bold text-[#005F69]">
                    {tr('3. Quyền và Trách nhiệm khi sử dụng', '3. User Rights and Responsibilities')}
                  </h3>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>
                      {tr(
                        'Người dùng được toàn quyền tạo học phần, ghi chú, bộ đề thi thử, tài liệu ôn tập và chia sẻ học liệu hợp pháp với bạn bè.',
                        'Users may create courses, notes, practice quizzes, study materials, and share lawful resources with friends.'
                      )}
                    </li>
                    <li>
                      {tr(
                        'Không tải lên, chia sẻ nội dung vi phạm bản quyền, đề thi mật của nhà trường, mã độc hoặc nội dung phản cảm, quấy rối cộng đồng.',
                        'Do not upload or share copyrighted leaks, confidential exam papers, malware, or abusive content.'
                      )}
                    </li>
                    <li>
                      {tr(
                        'Chịu trách nhiệm tự sao lưu và bảo vệ thiết bị cá nhân khi lưu phiên đăng nhập.',
                        'You are responsible for backing up your data and securing your personal device when keeping a session signed in.'
                      )}
                    </li>
                  </ul>
                </section>

                <section className="space-y-1">
                  <h3 className="font-bold text-[#005F69]">
                    {tr('4. Tích hợp Google Drive & Lưu trữ dữ liệu', '4. Google Drive & Data Storage')}
                  </h3>
                  <p>
                    {tr(
                      'Dữ liệu học phần, điểm môn học và lịch học được đồng bộ an toàn theo tài khoản của bạn. Tài liệu bạn tải lên được lưu trực tiếp vào thư mục GoalTrack Documents trên Google Drive cá nhân của chính bạn và tuân theo dung lượng, điều khoản của Google Drive.',
                      'Course records, grades, and study schedules sync securely to your account. Uploaded files are stored directly inside the GoalTrack Documents folder in your own Google Drive.'
                    )}
                  </p>
                </section>

                <section className="space-y-1">
                  <h3 className="font-bold text-[#005F69]">
                    {tr('5. Hiệu lực và Thay đổi điều khoản', '5. Effective Date and Updates')}
                  </h3>
                  <p>
                    {tr(
                      'Khi tích vào ô đồng ý và hoàn tất cập nhật thông tin lần đầu, bạn xác nhận đã đọc, hiểu và chấp thuận toàn bộ điều khoản này cùng Chính sách bảo mật. Nếu không đồng ý, bạn có thể dừng đăng ký và thoát khỏi quy trình đăng nhập.',
                      'By checking the agreement box and completing your first-time profile setup, you confirm that you have read and accept these Terms and the Privacy Policy.'
                    )}
                  </p>
                </section>
              </div>
            ) : (
              <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 text-[12.5px] leading-relaxed text-[#374151]">
                <p className="text-[12px] text-[#6B7280]">
                  {tr(
                    'Cập nhật lần cuối: 01/01/2027 · Cam kết bảo vệ dữ liệu sinh viên và tuân thủ Chính sách dữ liệu người dùng Google API (Limited Use).',
                    'Last updated: Jan 1, 2027 · Committed to student privacy and Google API Services User Data Policy (Limited Use).'
                  )}
                </p>

                <section className="space-y-1">
                  <h3 className="font-bold text-[#005F69]">
                    {tr('1. Thông tin thu thập', '1. Information We Collect')}
                  </h3>
                  <p>
                    {tr(
                      'GoalTrack chỉ thu thập email Google, tên tài khoản cơ bản để xác thực đăng nhập, cùng thông tin học tập bạn tự nhập (Họ tên, MSSV, ngành học, điểm số, lịch ôn tập) nhằm vận hành các tính năng học tập và chia sẻ bạn bè trong hệ thống.',
                      'GoalTrack collects only your Google email and basic profile to authenticate sign-in, plus academic data you enter voluntarily (name, Student ID, major, grades, study plans).'
                    )}
                  </p>
                </section>

                <section className="space-y-1">
                  <h3 className="font-bold text-[#005F69]">
                    {tr('2. Quyền Google Drive (drive.file)', '2. Google Drive Scope (drive.file)')}
                  </h3>
                  <p>
                    {tr(
                      'Ứng dụng chỉ xin quyền ở mức tệp do chính GoalTrack tạo ra (drive.file). Khi bạn tải tài liệu lên, tệp được lưu thẳng vào thư mục GoalTrack Documents trên Google Drive cá nhân của bạn. GoalTrack không bao giờ xem, đọc, sửa hoặc xóa bất kỳ tệp nào khác trong Drive của bạn.',
                      'GoalTrack requests only per-file drive.file access. Uploaded files go directly into a dedicated GoalTrack Documents folder on your Google Drive; unrelated Drive files are never accessed.'
                    )}
                  </p>
                </section>

                <section className="space-y-1">
                  <h3 className="font-bold text-[#005F69]">
                    {tr('3. Cam kết Limited Use & Bảo mật', '3. Limited Use & Security')}
                  </h3>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>
                      {tr(
                        'Không bán, cho thuê hoặc chia sẻ dữ liệu Google hay tài liệu của bạn cho bên thứ ba, quảng cáo hoặc huấn luyện AI.',
                        'We never sell, rent, or share your Google data or uploaded files with third parties, ads, or AI model training.'
                      )}
                    </li>
                    <li>
                      {tr(
                        'Token truy cập Google Drive chỉ giữ tạm thời trong bộ nhớ RAM của phiên duyệt web hiện tại, không lưu lên máy chủ.',
                        'Google Drive access tokens remain strictly in active browser memory and are never stored on servers.'
                      )}
                    </li>
                  </ul>
                </section>

                <section className="space-y-1">
                  <h3 className="font-bold text-[#005F69]">
                    {tr('4. Quyền thu hồi & Liên hệ xóa dữ liệu', '4. Revocation & Data Deletion')}
                  </h3>
                  <p>
                    {tr(
                      'Bạn có thể thu hồi quyền truy cập bất kỳ lúc nào trong trang Quyền của Tài khoản Google hoặc xóa tệp trực tiếp trong thư mục GoalTrack Documents. Yêu cầu xóa tài khoản vui lòng gửi về email: lequocthai0307@gmail.com.',
                      'You may revoke access anytime in Google Account Permissions or request full account deletion by emailing lequocthai0307@gmail.com.'
                    )}
                  </p>
                </section>
              </div>
            )}

            <div className="px-4 py-3 bg-[#F8FAFB] border-t border-[#DCDCDC] flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="px-3.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#005F69] text-[12.5px] font-medium text-[#374151] hover:text-[#005F69] transition-colors cursor-pointer"
              >
                {tr('Đóng', 'Close')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAcceptedTerms(true);
                  setProfileError('');
                  setShowTermsModal(false);
                }}
                className="px-4 py-1.5 rounded-lg bg-[#005F69] hover:bg-[#004c54] text-white text-[12.5px] font-semibold transition-colors cursor-pointer"
              >
                {tr('Tôi đồng ý', 'I agree')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
