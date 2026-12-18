import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarRange,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  MailCheck,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { COUNTRIES, LANGUAGES, SUGGESTED_INTERESTS } from '../lib/constants';
import { processAndUploadImage } from '../lib/imageUpload';
import { Avatar } from './Avatar';

const ACADEMIC_DRAFT_KEY = 'dcustranger_signup_academic_v1';

function loadAcademicDraft(): { campusName: string; subject: string; session: string } {
  try {
    const raw = localStorage.getItem(ACADEMIC_DRAFT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { campusName?: string; subject?: string; session?: string };
      return {
        campusName: parsed.campusName || '',
        subject: parsed.subject || '',
        session: parsed.session || '',
      };
    }
  } catch {
    // ignore
  }
  return { campusName: '', subject: '', session: '' };
}

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register' | 'reset';
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = 'login',
  onClose,
}) => {
  const {
    firebaseUser,
    userProfile,
    siteSettings,
    needsVerification,
    needsOnboarding,
    needsAcademicDetails,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshAuthUser,
    logout,
    checkUsernameAvailable,
    completeOnboarding,
    updateMyProfile,
    pushToast,
  } = useApp();

  const initialDraft = loadAcademicDraft();

  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [signupCampus, setSignupCampus] = useState(initialDraft.campusName);
  const [signupSubject, setSignupSubject] = useState(initialDraft.subject);
  const [signupSession, setSignupSession] = useState(initialDraft.session);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  // Onboarding state
  const [obDisplayName, setObDisplayName] = useState('');
  const [obUsername, setObUsername] = useState('');
  const [obCampusName, setObCampusName] = useState(initialDraft.campusName);
  const [obSubject, setObSubject] = useState(initialDraft.subject);
  const [obSession, setObSession] = useState(initialDraft.session);
  const [obBirthYear, setObBirthYear] = useState('2002');
  const [obCountry, setObCountry] = useState('Bangladesh');
  const [obLanguage, setObLanguage] = useState('Bengali & English');
  const [obBio, setObBio] = useState('');
  const [obInterests, setObInterests] = useState<string[]>(['Technology', 'Coffee & Adda']);
  const [obIsPublic, setObIsPublic] = useState(true);
  const [obAvatarUrl, setObAvatarUrl] = useState('');
  const [obCoverUrl, setObCoverUrl] = useState('');
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState<'avatar' | 'cover' | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg('');
    setInfoMsg('');
  }, [initialMode, open]);

  useEffect(() => {
    if (firebaseUser) {
      const fallbackName = firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Member';
      setObDisplayName((prev) => prev || fallbackName);
      if (!obUsername) {
        const clean = fallbackName
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, '_')
          .replace(/_+/g, '_')
          .slice(0, 18);
        setObUsername(clean.length >= 3 ? clean : `user_${Math.floor(100 + Math.random() * 900)}`);
      }
    }
  }, [firebaseUser, obUsername]);

  useEffect(() => {
    if (userProfile) {
      setObCampusName((prev) => prev || userProfile.campusName || '');
      setObSubject((prev) => prev || userProfile.subject || '');
      setObSession((prev) => prev || userProfile.session || '');
    }
  }, [userProfile]);

  useEffect(() => {
    if (!needsOnboarding || !obUsername) return;
    const clean = obUsername.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(clean)) {
      setUsernameAvailable(false);
      return;
    }
    const t = setTimeout(async () => {
      setCheckingUsername(true);
      try {
        const ok = await checkUsernameAvailable(clean);
        setUsernameAvailable(ok);
      } catch {
        setUsernameAvailable(null);
      } finally {
        setCheckingUsername(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [obUsername, needsOnboarding, checkUsernameAvailable]);

  if (!open && !needsVerification && !needsOnboarding && !needsAcademicDetails) return null;

  const formatAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    const msg = (err as Error)?.message || 'Authentication failed.';
    if (code === 'auth/operation-not-allowed') {
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). You can use Google Sign-In immediately or enable Email/Password in Firebase Console.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
      return 'Incorrect email or password.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Try signing in.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 6 characters.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Sign-in popup was closed before completing.';
    }
    return msg;
  };

  const handleGoogle = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      await signInWithGoogle();
      pushToast('Signed in with Google.', 'success');
      onClose();
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        pushToast('Welcome back to dcustranger.', 'success');
        onClose();
      } else if (mode === 'register') {
        if (!displayName.trim()) {
          throw new Error('Please enter your display name.');
        }
        if (!signupCampus.trim() || !signupSubject.trim() || !signupSession.trim()) {
          throw new Error('Please enter your Campus Name, Subject, and Session.');
        }
        try {
          localStorage.setItem(
            ACADEMIC_DRAFT_KEY,
            JSON.stringify({
              campusName: signupCampus.trim(),
              subject: signupSubject.trim(),
              session: signupSession.trim(),
            })
          );
        } catch {
          // ignore storage error
        }
        setObDisplayName(displayName.trim());
        setObCampusName(signupCampus.trim());
        setObSubject(signupSubject.trim());
        setObSession(signupSession.trim());
        await registerWithEmail(email, password, displayName);
        pushToast('Account created. Please check your inbox to verify your email.', 'info');
      } else {
        await sendPasswordReset(email);
        setInfoMsg('Password reset link sent to your email address.');
      }
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleUploadMedia = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    if (!file || !firebaseUser) return;
    setUploadingMedia(kind);
    setErrorMsg('');
    try {
      const url = await processAndUploadImage(file, firebaseUser.uid, kind);
      if (kind === 'avatar') setObAvatarUrl(url);
      else setObCoverUrl(url);
      pushToast(`${kind === 'avatar' ? 'Profile picture' : 'Cover photo'} ready.`, 'success');
    } catch (err) {
      setErrorMsg((err as Error).message || 'Image upload failed.');
    } finally {
      setUploadingMedia(null);
    }
  };

  const toggleInterest = (tag: string) => {
    setObInterests((prev) =>
      prev.includes(tag)
        ? prev.filter((item) => item !== tag)
        : prev.length < 10
        ? [...prev, tag]
        : prev
    );
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      const birthYearNum = parseInt(obBirthYear, 10);
      if (isNaN(birthYearNum) || birthYearNum < 1920 || birthYearNum > new Date().getFullYear()) {
        throw new Error('Please enter a valid birth year.');
      }
      if (!obCampusName.trim() || !obSubject.trim() || !obSession.trim()) {
        throw new Error('Please enter your Campus Name, Subject, and Session.');
      }
      await completeOnboarding({
        displayName: obDisplayName,
        username: obUsername,
        birthYear: birthYearNum,
        campusName: obCampusName.trim(),
        subject: obSubject.trim(),
        session: obSession.trim(),
        country: obCountry,
        preferredLanguage: obLanguage,
        bio: obBio,
        interests: obInterests,
        isPublic: obIsPublic,
        avatarUrl: obAvatarUrl || firebaseUser?.photoURL || '',
        coverUrl: obCoverUrl,
      });
      try {
        localStorage.removeItem(ACADEMIC_DRAFT_KEY);
      } catch {
        // ignore
      }
      pushToast('Your dcustranger profile is live!', 'success');
      onClose();
    } catch (err) {
      setErrorMsg((err as Error).message || 'Could not save profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcademicUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      if (!obCampusName.trim() || !obSubject.trim() || !obSession.trim()) {
        throw new Error('Please enter your Campus Name, Subject, and Session.');
      }
      await updateMyProfile({
        campusName: obCampusName.trim(),
        subject: obSubject.trim(),
        session: obSession.trim(),
      });
      pushToast('Campus, Subject & Session saved to your profile!', 'success');
      onClose();
    } catch (err) {
      setErrorMsg((err as Error).message || 'Could not save details.');
    } finally {
      setBusy(false);
    }
  };

  // Step A: Email verification gate
  if (needsVerification) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#081C16] p-7 text-[#F4FFF9] shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#20C997]/15 text-[#20C997]">
              <MailCheck className="h-5 w-5" />
            </div>
            <button
              type="button"
              onClick={() => logout()}
              className="text-xs font-medium text-[#91A89D] hover:text-[#F4FFF9]"
            >
              Sign out
            </button>
          </div>
          <h2 className="mt-4 font-display text-2xl font-semibold">Verify your email</h2>
          <p className="mt-2 text-sm text-[#91A89D] leading-relaxed">
            We sent a verification link to <strong className="text-[#F4FFF9]">{firebaseUser?.email}</strong>.
            Verifying your account keeps community rooms protected and unlocks profile creation.
          </p>
          {errorMsg && (
            <div className="mt-4 rounded-xl border border-[#FF607A]/30 bg-[#FF607A]/10 p-3 text-xs text-[#FF607A]">
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="mt-4 rounded-xl border border-[#20C997]/30 bg-[#20C997]/10 p-3 text-xs text-[#20C997]">
              {infoMsg}
            </div>
          )}
          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setErrorMsg('');
                try {
                  await refreshAuthUser();
                  if (!firebaseUser?.emailVerified) {
                    setInfoMsg('Checked status — if you clicked the link, wait a moment and tap again.');
                  }
                } catch (err) {
                  setErrorMsg((err as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full rounded-xl bg-[#20C997] py-2.5 text-sm font-semibold text-[#061510] hover:bg-[#1bb587] transition-colors"
            >
              {busy ? 'Checking...' : "I've Verified — Continue"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await resendVerificationEmail();
                  setInfoMsg('Verification email resent.');
                } catch (err) {
                  setErrorMsg((err as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full rounded-xl border border-white/10 py-2.5 text-sm font-medium text-[#F4FFF9] hover:bg-white/5 transition-colors"
            >
              Resend Verification Email
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step B: Mandatory Profile Setup Wizard
  if (needsOnboarding) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 overflow-y-auto">
        <div className="my-8 w-full max-w-2xl rounded-2xl border border-white/10 bg-[#081C16] p-6 sm:p-8 text-[#F4FFF9] shadow-2xl">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold">Set up your dcustranger profile</h2>
              <p className="mt-1 text-sm text-[#91A89D]">
                Claim your unique handle and personalize how the community meets you.
              </p>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              className="text-xs font-medium text-[#91A89D] hover:text-[#F4FFF9] whitespace-nowrap"
            >
              Sign out
            </button>
          </div>

          <form onSubmit={handleOnboardingSubmit} className="mt-6 space-y-5">
            {/* Cover & Avatar Upload */}
            <div className="relative rounded-2xl border border-white/10 bg-[#061510] overflow-hidden">
              <div className="h-28 w-full bg-gradient-to-r from-[#081C16] via-[#20C997]/20 to-[#FF607A]/20 relative">
                {obCoverUrl && (
                  <img
                    src={obCoverUrl}
                    alt="Cover preview"
                    className="h-full w-full object-cover"
                  />
                )}
                <label className="absolute right-3 top-3 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-black/60 px-3 py-1.5 text-xs font-medium text-[#F4FFF9] backdrop-blur-md hover:bg-black/80">
                  <Camera className="h-3.5 w-3.5 text-[#20C997]" />
                  {uploadingMedia === 'cover' ? 'Uploading...' : 'Cover Photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => handleUploadMedia(e, 'cover')}
                  />
                </label>
              </div>
              <div className="flex items-end gap-4 px-5 pb-4 -mt-8 relative">
                <div className="relative">
                  <Avatar
                    src={obAvatarUrl || firebaseUser?.photoURL || ''}
                    name={obDisplayName || 'Member'}
                    size="lg"
                    className="ring-4 ring-[#061510]"
                  />
                  <label
                    title="Upload profile picture"
                    className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#20C997] text-[#061510] shadow-md hover:bg-[#1bb587]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleUploadMedia(e, 'avatar')}
                    />
                  </label>
                </div>
                <div className="pt-8">
                  <div className="text-sm font-semibold">{obDisplayName || 'Your Name'}</div>
                  <div className="text-xs text-[#91A89D]">
                    dcustranger.bd/profile/{obUsername || 'username'}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={obDisplayName}
                  onChange={(e) => setObDisplayName(e.target.value)}
                  placeholder="e.g. Arian Rahman"
                  className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                  Unique Username
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    maxLength={24}
                    value={obUsername}
                    onChange={(e) =>
                      setObUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                    }
                    placeholder="arian_bd"
                    className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 pr-9 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                  />
                  <div className="absolute right-3 top-2.5">
                    {checkingUsername ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[#91A89D]" />
                    ) : usernameAvailable === true ? (
                      <CheckCircle2 className="h-4 w-4 text-[#20C997]" />
                    ) : usernameAvailable === false ? (
                      <AlertCircle className="h-4 w-4 text-[#FF607A]" />
                    ) : null}
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-[#91A89D]">
                  3–24 chars: lowercase letters, numbers, underscores.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                  Campus Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={obCampusName}
                  onChange={(e) => setObCampusName(e.target.value)}
                  placeholder="e.g. Dhaka College"
                  className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                  Subject / Department
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={obSubject}
                  onChange={(e) => setObSubject(e.target.value)}
                  placeholder="e.g. Economics"
                  className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                  Academic Session
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={obSession}
                  onChange={(e) => setObSession(e.target.value)}
                  placeholder="e.g. 2022-23"
                  className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                  Birth Year (Age Compliance)
                </label>
                <input
                  type="number"
                  required
                  min={1920}
                  max={new Date().getFullYear() - 13}
                  value={obBirthYear}
                  onChange={(e) => setObBirthYear(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                  Country
                </label>
                <select
                  value={obCountry}
                  onChange={(e) => setObCountry(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                  Preferred Language
                </label>
                <select
                  value={obLanguage}
                  onChange={(e) => setObLanguage(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                About Me / Bio
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={obBio}
                onChange={(e) => setObBio(e.target.value)}
                placeholder="Tell the community what topics excite you..."
                className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#91A89D] mb-2">
                Interests (select up to 10)
              </label>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_INTERESTS.map((tag) => {
                  const selected = obInterests.includes(tag);
                  return (
                    <button
                      type="button"
                      key={tag}
                      onClick={() => toggleInterest(tag)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-[#20C997] text-[#061510]'
                          : 'border border-white/10 bg-[#061510] text-[#91A89D] hover:text-[#F4FFF9]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#061510] p-3.5 cursor-pointer">
              <div>
                <div className="text-sm font-medium">Public Shareable Profile</div>
                <div className="text-xs text-[#91A89D]">
                  Allow people to preview your profile via dcustranger.bd/profile/{obUsername || 'username'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={obIsPublic}
                onChange={(e) => setObIsPublic(e.target.checked)}
                className="h-4 w-4 accent-[#20C997]"
              />
            </label>

            <div className="flex items-start gap-2.5 rounded-xl border border-[#20C997]/20 bg-[#20C997]/5 p-3 text-xs text-[#91A89D]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#20C997] mt-0.5" />
              <span>
                By continuing, you agree to dcustranger&apos;s age-appropriate community safety rules.
                Minors (13–17) only access youth-safe moderated community rooms.
              </span>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-[#FF607A]/30 bg-[#FF607A]/10 p-3 text-xs text-[#FF607A]">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={busy || usernameAvailable === false}
              className="w-full rounded-xl bg-[#20C997] py-3 text-sm font-semibold text-[#061510] hover:bg-[#1bb587] disabled:opacity-50 transition-colors"
            >
              {busy ? 'Creating Profile...' : 'Complete Setup & Enter Community'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Step B2: Existing signed-in user missing Campus / Subject / Session
  if (needsAcademicDetails) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#081C16] p-7 text-[#F4FFF9] shadow-2xl">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#20C997]/15 text-[#20C997]">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-semibold">Campus &amp; Session Details</h2>
                <p className="text-xs text-[#91A89D]">Required for your dcustranger profile</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              className="text-xs font-medium text-[#91A89D] hover:text-[#F4FFF9]"
            >
              Sign out
            </button>
          </div>

          <form onSubmit={handleAcademicUpdateSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap className="h-3.5 w-3.5 text-[#20C997]" />
                  Campus Name
                </span>
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={obCampusName}
                onChange={(e) => setObCampusName(e.target.value)}
                placeholder="e.g. Dhaka College / Dhaka University"
                className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5 text-[#20C997]" />
                  Subject / Department
                </span>
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={obSubject}
                onChange={(e) => setObSubject(e.target.value)}
                placeholder="e.g. Computer Science, English, BBA"
                className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarRange className="h-3.5 w-3.5 text-[#FF607A]" />
                  Session
                </span>
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={obSession}
                onChange={(e) => setObSession(e.target.value)}
                placeholder="e.g. 2021-22 or 2023-24"
                className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
              />
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-[#FF607A]/30 bg-[#FF607A]/10 p-3 text-xs text-[#FF607A]">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#20C997] py-2.5 text-sm font-semibold text-[#061510] hover:bg-[#1bb587] disabled:opacity-50 transition-colors"
            >
              {busy ? 'Saving...' : 'Save & Continue'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Step C: Standard Sign In / Register / Password Recovery Modal
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 overflow-y-auto">
      <div className="my-6 w-full max-w-md rounded-2xl border border-white/10 bg-[#081C16] p-7 text-[#F4FFF9] shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {siteSettings.logoUrl && (
              <img
                src={siteSettings.logoUrl}
                alt="dcustranger logo"
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-xl object-cover shrink-0 bg-[#061510]"
              />
            )}
            <div>
              <h2 className="font-display text-2xl font-semibold">
                {mode === 'login'
                  ? 'Welcome back'
                  : mode === 'register'
                  ? 'Join dcustranger'
                  : 'Reset password'}
              </h2>
              <p className="mt-0.5 text-xs text-[#91A89D]">Meet. Chat. Connect.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="rounded-lg p-2 text-[#91A89D] hover:bg-white/5 hover:text-[#F4FFF9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Google Sign-In */}
        <button
          type="button"
          disabled={busy}
          onClick={handleGoogle}
          className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-medium text-[#F4FFF9] hover:bg-white/10 transition-colors"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
            />
          </svg>
          Continue with Google
        </button>

        <div className="my-4 flex items-center gap-3 text-xs text-[#91A89D]">
          <div className="h-px flex-1 bg-white/10" />
          <span>or use email</span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-medium text-[#91A89D] mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#91A89D] mb-1">
                  Campus Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={signupCampus}
                  onChange={(e) => setSignupCampus(e.target.value)}
                  placeholder="e.g. Dhaka College / Dhaka University"
                  className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#91A89D] mb-1">
                    Subject / Dept
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={signupSubject}
                    onChange={(e) => setSignupSubject(e.target.value)}
                    placeholder="e.g. Physics"
                    className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#91A89D] mb-1">
                    Session
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={signupSession}
                    onChange={(e) => setSignupSession(e.target.value)}
                    placeholder="e.g. 2022-23"
                    className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-[#91A89D] mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <label className="block text-xs font-medium text-[#91A89D] mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 pr-10 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-2.5 text-[#91A89D] hover:text-[#F4FFF9]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-[#FF607A]/30 bg-[#FF607A]/10 p-3 text-xs text-[#FF607A] leading-relaxed">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-xl border border-[#20C997]/30 bg-[#20C997]/10 p-3 text-xs text-[#20C997]">
              {infoMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-[#20C997] py-2.5 text-sm font-semibold text-[#061510] hover:bg-[#1bb587] disabled:opacity-50 transition-colors"
          >
            {busy
              ? 'Please wait...'
              : mode === 'login'
              ? 'Sign In'
              : mode === 'register'
              ? 'Create Account'
              : 'Send Recovery Link'}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between text-xs text-[#91A89D]">
          {mode === 'login' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg('');
                }}
                className="hover:text-[#20C997] transition-colors"
              >
                Create an account
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setErrorMsg('');
                }}
                className="hover:text-[#FF607A] transition-colors"
              >
                Forgot password?
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className="hover:text-[#20C997] transition-colors"
            >
              Back to Sign In
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
