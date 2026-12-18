import React, { useEffect, useState } from 'react';
import {
  Ban,
  BookOpen,
  Calendar,
  CalendarRange,
  Camera,
  Check,
  Copy,
  Edit3,
  Eye,
  Flag,
  Globe,
  GraduationCap,
  Languages,
  Lock,
  Share2,
  ShieldAlert,
} from 'lucide-react';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { COUNTRIES, GENERATED_ASSETS, LANGUAGES, SUGGESTED_INTERESTS } from '../lib/constants';
import { db } from '../lib/firebase';
import { processAndUploadImage } from '../lib/imageUpload';
import type { UserProfile } from '../types/app';
import { Avatar } from './Avatar';
import { ReportModal } from './ReportModal';

interface ProfileViewProps {
  username?: string;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ username, onOpenAuth }) => {
  const {
    firebaseUser,
    userProfile,
    onlineUsers,
    blockedIds,
    blockUser,
    unblockUser,
    updateMyProfile,
    checkUsernameAvailable,
    pushToast,
  } = useApp();

  const [viewedProfile, setViewedProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPrivateLocked, setIsPrivateLocked] = useState(false);
  const [notFound, setNotFound] = useState(false);

  const [editing, setEditing] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<'avatar' | 'cover' | null>(null);
  const [copied, setCopied] = useState(false);
  const [showReport, setShowReport] = useState(false);

  // Edit form state
  const [formName, setFormName] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formCampus, setFormCampus] = useState('');
  const [formSubject, setFormSubject] = useState('');
  const [formSession, setFormSession] = useState('');
  const [formBio, setFormBio] = useState('');
  const [formCountry, setFormCountry] = useState('Bangladesh');
  const [formLanguage, setFormLanguage] = useState('Bengali & English');
  const [formInterests, setFormInterests] = useState<string[]>([]);
  const [formIsPublic, setFormIsPublic] = useState(true);
  const [formAvatar, setFormAvatar] = useState('');
  const [formCover, setFormCover] = useState('');

  const targetUsername = username?.trim().toLowerCase();
  const isOwnProfile =
    !targetUsername ||
    (userProfile && targetUsername === userProfile.username.toLowerCase());

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    setIsPrivateLocked(false);

    async function loadProfile() {
      if (isOwnProfile) {
        if (userProfile) {
          if (!active) return;
          setViewedProfile(userProfile);
          setLoading(false);
        } else if (!firebaseUser) {
          if (!active) return;
          setViewedProfile(null);
          setLoading(false);
        }
        return;
      }

      if (!targetUsername) {
        setLoading(false);
        return;
      }

      try {
        const q = query(
          collection(db, 'profiles'),
          where('username', '==', targetUsername),
          where('isPublic', '==', true),
          limit(1)
        );
        const snap = await getDocs(q);
        if (!active) return;

        if (!snap.empty) {
          setViewedProfile(snap.docs[0].data() as UserProfile);
        } else {
          // Check if username exists in /usernames registry (meaning profile is private)
          const claimSnap = await getDoc(doc(db, 'usernames', targetUsername));
          if (!active) return;
          if (claimSnap.exists()) {
            setIsPrivateLocked(true);
            setViewedProfile(null);
          } else {
            setNotFound(true);
            setViewedProfile(null);
          }
        }
      } catch (err) {
        console.warn('Error loading shared profile:', err);
        if (active) setIsPrivateLocked(true);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadProfile();
    return () => {
      active = false;
    };
  }, [isOwnProfile, targetUsername, userProfile, firebaseUser]);

  // Sync edit form with profile
  useEffect(() => {
    if (isOwnProfile && userProfile) {
      setFormName(userProfile.displayName);
      setFormUsername(userProfile.username);
      setFormCampus(userProfile.campusName || '');
      setFormSubject(userProfile.subject || '');
      setFormSession(userProfile.session || '');
      setFormBio(userProfile.bio || '');
      setFormCountry(userProfile.country || 'Bangladesh');
      setFormLanguage(userProfile.preferredLanguage || 'Bengali & English');
      setFormInterests(userProfile.interests || []);
      setFormIsPublic(userProfile.isPublic);
      setFormAvatar(userProfile.avatarUrl || '');
      setFormCover(userProfile.coverUrl || '');
    }
  }, [isOwnProfile, userProfile, editing]);

  // Update SEO & Open Graph tags dynamically when viewing a profile
  useEffect(() => {
    if (!viewedProfile) return;
    const prevTitle = document.title;
    document.title = `${viewedProfile.displayName} (@${viewedProfile.username}) — dcustranger`;
    const ogTitle = document.querySelector('meta[property="og:title"]');
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogTitle) {
      ogTitle.setAttribute(
        'content',
        `${viewedProfile.displayName} (@${viewedProfile.username}) on dcustranger`
      );
    }
    if (ogDesc) {
      ogDesc.setAttribute(
        'content',
        viewedProfile.bio || `Connect with ${viewedProfile.displayName} on dcustranger.bd.`
      );
    }
    return () => {
      document.title = prevTitle;
    };
  }, [viewedProfile]);

  const activeData =
    isOwnProfile && editing
      ? {
          ...(viewedProfile || ({} as UserProfile)),
          displayName: formName,
          username: formUsername,
          campusName: formCampus,
          subject: formSubject,
          session: formSession,
          bio: formBio,
          country: formCountry,
          preferredLanguage: formLanguage,
          interests: formInterests,
          isPublic: formIsPublic,
          avatarUrl: formAvatar,
          coverUrl: formCover,
        }
      : viewedProfile;

  const isOnline = activeData
    ? onlineUsers.some((u) => u.uid === activeData.uid)
    : false;
  const isBlocked = activeData ? blockedIds.has(activeData.uid) : false;

  const shareUrl = activeData
    ? `${window.location.origin}/profile/${activeData.username}`
    : window.location.href;
  const canonicalDisplayUrl = activeData
    ? `dcustranger.bd/profile/${activeData.username}`
    : 'dcustranger.bd';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      pushToast(`Copied ${canonicalDisplayUrl}`, 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      pushToast('Could not copy link to clipboard.', 'error');
    }
  };

  const handleNativeShare = async () => {
    if (!activeData) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${activeData.displayName} on dcustranger`,
          text: `Connect with @${activeData.username} on dcustranger — Meet. Chat. Connect.`,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled or unavailable
      }
    }
    handleCopyLink();
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    if (!file || !firebaseUser) return;
    setUploadingKind(kind);
    try {
      const url = await processAndUploadImage(file, firebaseUser.uid, kind);
      if (kind === 'avatar') setFormAvatar(url);
      else setFormCover(url);

      // Immediately persist if not currently inside full edit form
      if (!editing) {
        await updateMyProfile(kind === 'avatar' ? { avatarUrl: url } : { coverUrl: url });
        pushToast(
          `${kind === 'avatar' ? 'Profile picture' : 'Cover photo'} updated everywhere.`,
          'success'
        );
      } else {
        pushToast('Image uploaded. Click Save Changes to apply.', 'info');
      }
    } catch (err) {
      pushToast((err as Error).message || 'Upload failed.', 'error');
    } finally {
      setUploadingKind(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    setSaving(true);
    try {
      const cleanU = formUsername.trim().toLowerCase();
      if (cleanU !== userProfile.username) {
        const ok = await checkUsernameAvailable(cleanU);
        if (!ok) throw new Error('That username is already taken.');
      }
      await updateMyProfile({
        displayName: formName,
        username: cleanU,
        campusName: formCampus,
        subject: formSubject,
        session: formSession,
        bio: formBio,
        country: formCountry,
        preferredLanguage: formLanguage,
        interests: formInterests,
        isPublic: formIsPublic,
        avatarUrl: formAvatar,
        coverUrl: formCover,
      });
      setEditing(false);
      setPreviewMode(false);
      pushToast('Profile synchronized across all devices.', 'success');
    } catch (err) {
      pushToast((err as Error).message || 'Could not update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="relative z-10 mx-auto max-w-4xl px-4 py-12">
        <div className="h-80 rounded-3xl glass-panel animate-pulse" />
      </div>
    );
  }

  if (isOwnProfile && !firebaseUser) {
    return (
      <div className="relative z-10 mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl glass-panel p-10">
          <h2 className="font-display text-2xl font-semibold">Personal Profile (Optional)</h2>
          <p className="mt-2 text-sm text-[#4A6659] dark:text-[#91A89D] leading-relaxed">
            You are currently in Hidden Mode and can already join Campus Adda, chat, and adjust settings without an account. Sign in only if you want your own personal profile and shareable dcustranger.bd/profile/username link.
          </p>
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="mt-6 rounded-xl bg-[#20C997] px-6 py-3 text-sm font-semibold text-[#061510]"
          >
            Sign In / Create Personal Profile
          </button>
        </div>
      </div>
    );
  }

  if (isPrivateLocked) {
    return (
      <div className="relative z-10 mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl glass-panel p-10">
          <Lock className="mx-auto h-10 w-10 text-[#FF607A]" />
          <h2 className="mt-4 font-display text-2xl font-semibold">Private Profile</h2>
          <p className="mt-2 text-sm text-[#4A6659] dark:text-[#91A89D]">
            @{targetUsername} has set their dcustranger profile to private.
          </p>
        </div>
      </div>
    );
  }

  if (notFound || !activeData) {
    return (
      <div className="relative z-10 mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl glass-panel p-10">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#91A89D]" />
          <h2 className="mt-4 font-display text-2xl font-semibold">Profile not found</h2>
          <p className="mt-2 text-sm text-[#4A6659] dark:text-[#91A89D]">
            No active member matches @{targetUsername || 'unknown'}.
          </p>
        </div>
      </div>
    );
  }

  const createdDate = activeData.createdAt
    ? activeData.createdAt.toDate().toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : 'Recently joined';

  return (
    <div className="relative z-10 mx-auto max-w-4xl px-4 sm:px-6 py-8">
      <div className="rounded-3xl glass-panel overflow-hidden">
        {/* Cover Photo */}
        <div className="relative h-48 sm:h-60 w-full bg-[#081C16]">
          <img
            src={activeData.coverUrl || GENERATED_ASSETS.defaultCover}
            alt={`${activeData.displayName} cover`}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#061510]/85 via-transparent to-black/20" />

          {isOwnProfile && (!editing || !previewMode) && (
            <label className="absolute right-4 top-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-black/60 px-3.5 py-2 text-xs font-medium text-[#F4FFF9] backdrop-blur-md hover:bg-black/80">
              <Camera className="h-3.5 w-3.5 text-[#20C997]" />
              {uploadingKind === 'cover' ? 'Uploading...' : 'Change Cover'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleImageUpload(e, 'cover')}
              />
            </label>
          )}
        </div>

        {/* Profile Header */}
        <div className="px-6 sm:px-8 pb-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 relative">
            <div className="flex items-end gap-4">
              <div className="relative">
                <Avatar
                  src={activeData.avatarUrl}
                  name={activeData.displayName}
                  size="xl"
                  online={isOnline}
                  className="ring-4 ring-[#061510]"
                />
                {isOwnProfile && (!editing || !previewMode) && (
                  <label
                    title="Change profile picture"
                    className="absolute bottom-0 right-0 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#20C997] text-[#061510] shadow-lg hover:bg-[#1bb587]"
                  >
                    <Camera className="h-4 w-4" />
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleImageUpload(e, 'avatar')}
                    />
                  </label>
                )}
              </div>

              <div className="pt-12 sm:pt-0">
                <h1 className="font-display text-2xl sm:text-3xl font-bold">
                  {activeData.displayName}
                </h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#4A6659] dark:text-[#91A89D]">
                  <span className="font-mono-nums">@{activeData.username}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeData.isPublic ? 'Public Profile' : 'Private Profile'}</span>
                  {isOnline && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#20C997] font-medium">Online now</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleNativeShare}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#061510]/15 dark:border-white/15 px-3.5 py-2 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Share2 className="h-3.5 w-3.5 text-[#20C997]" />
                Share Profile
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#061510]/15 dark:border-white/15 px-3.5 py-2 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#20C997]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy Link'}
              </button>

              {isOwnProfile ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditing((e) => !e);
                    setPreviewMode(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#20C997] px-4 py-2 text-xs font-semibold text-[#061510] hover:bg-[#1bb587]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  {editing ? 'Cancel Edit' : 'Edit Profile'}
                </button>
              ) : (
                firebaseUser && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowReport(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF607A]/30 px-3 py-2 text-xs font-semibold text-[#FF607A] hover:bg-[#FF607A]/10"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      Report
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (isBlocked) {
                          await unblockUser(activeData.uid);
                          pushToast(`Unblocked ${activeData.displayName}.`, 'info');
                        } else {
                          await blockUser(activeData.uid, activeData.username, activeData.displayName);
                          pushToast(`Blocked ${activeData.displayName}.`, 'info');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-[#91A89D] hover:text-[#FF607A]"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      {isBlocked ? 'Unblock' : 'Block'}
                    </button>
                  </>
                )
              )}
            </div>
          </div>

          {/* Shareable Link Strip */}
          <div className="mt-5 rounded-xl border border-[#061510]/10 dark:border-white/10 bg-black/[0.02] dark:bg-[#061510]/70 px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-[#4A6659] dark:text-[#91A89D] truncate">
              Shareable profile URL:{' '}
              <strong className="text-[#129E75] dark:text-[#20C997] font-mono-nums">
                {canonicalDisplayUrl}
              </strong>
            </span>
          </div>

          {/* Edit Mode vs Display Mode */}
          {editing && isOwnProfile ? (
            <div className="mt-6 pt-6 border-t border-white/10">
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-display text-lg font-semibold">Edit Profile Details</h2>
                <button
                  type="button"
                  onClick={() => setPreviewMode((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-[#20C997]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {previewMode ? 'Back to Editor' : 'Preview Live Header'}
                </button>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                      Display Name
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                      Unique Username
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={24}
                      value={formUsername}
                      onChange={(e) =>
                        setFormUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                      Campus Name
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={formCampus}
                      onChange={(e) => setFormCampus(e.target.value)}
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
                      maxLength={100}
                      value={formSubject}
                      onChange={(e) => setFormSubject(e.target.value)}
                      placeholder="e.g. Computer Science"
                      className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                      Session
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={formSession}
                      onChange={(e) => setFormSession(e.target.value)}
                      placeholder="e.g. 2022-23"
                      className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
                      Country
                    </label>
                    <select
                      value={formCountry}
                      onChange={(e) => setFormCountry(e.target.value)}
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
                      value={formLanguage}
                      onChange={(e) => setFormLanguage(e.target.value)}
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
                    About Me / Personal Bio
                  </label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={formBio}
                    onChange={(e) => setFormBio(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#20C997] focus:outline-none resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#91A89D] mb-2">
                    Interests (up to 10)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTED_INTERESTS.map((tag) => {
                      const active = formInterests.includes(tag);
                      return (
                        <button
                          type="button"
                          key={tag}
                          onClick={() =>
                            setFormInterests((prev) =>
                              prev.includes(tag)
                                ? prev.filter((x) => x !== tag)
                                : prev.length < 10
                                ? [...prev, tag]
                                : prev
                            )
                          }
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                            active
                              ? 'bg-[#20C997] text-[#061510]'
                              : 'border border-white/10 bg-[#061510] text-[#91A89D]'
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
                    <div className="text-sm font-medium text-[#F4FFF9]">Public Profile Link</div>
                    <div className="text-xs text-[#91A89D]">
                      Allow anyone with your link to view your public bio and interests
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={formIsPublic}
                    onChange={(e) => setFormIsPublic(e.target.checked)}
                    className="h-4 w-4 accent-[#20C997]"
                  />
                </label>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="rounded-xl border border-white/10 px-5 py-2.5 text-sm font-medium text-[#91A89D]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-[#20C997] px-6 py-2.5 text-sm font-semibold text-[#061510] hover:bg-[#1bb587]"
                  >
                    {saving ? 'Saving...' : 'Save Profile Changes'}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-8 pt-6 border-t border-[#061510]/10 dark:border-white/10">
              <div className="md:col-span-8 space-y-6">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#4A6659] dark:text-[#91A89D]">
                    About Me
                  </h2>
                  <p className="mt-2 text-sm sm:text-base leading-relaxed">
                    {activeData.bio || 'No bio shared yet.'}
                  </p>
                </div>

                <div>
                  <h2 className="font-display text-sm font-semibold text-[#4A6659] dark:text-[#91A89D]">
                    Interests
                  </h2>
                  <p className="mt-2 text-sm text-[#061510] dark:text-[#F4FFF9]">
                    {activeData.interests && activeData.interests.length > 0
                      ? activeData.interests.join(' · ')
                      : 'No interests listed yet.'}
                  </p>
                </div>
              </div>

              <div className="md:col-span-4 space-y-3.5 text-sm">
                <div className="flex items-center gap-2.5 text-[#4A6659] dark:text-[#91A89D]">
                  <GraduationCap className="h-4 w-4 shrink-0 text-[#20C997]" />
                  <span>{activeData.campusName || 'Campus not added yet'}</span>
                </div>
                <div className="flex items-center gap-2.5 text-[#4A6659] dark:text-[#91A89D]">
                  <BookOpen className="h-4 w-4 shrink-0 text-[#20C997]" />
                  <span>{activeData.subject || 'Subject not added yet'}</span>
                </div>
                <div className="flex items-center gap-2.5 text-[#4A6659] dark:text-[#91A89D]">
                  <CalendarRange className="h-4 w-4 shrink-0 text-[#FF607A]" />
                  <span>{activeData.session ? `Session ${activeData.session}` : 'Session not added yet'}</span>
                </div>
                <div className="flex items-center gap-2.5 text-[#4A6659] dark:text-[#91A89D]">
                  <Globe className="h-4 w-4 shrink-0 text-[#20C997]" />
                  <span>{activeData.country}</span>
                </div>
                <div className="flex items-center gap-2.5 text-[#4A6659] dark:text-[#91A89D]">
                  <Languages className="h-4 w-4 shrink-0 text-[#FF607A]" />
                  <span>{activeData.preferredLanguage}</span>
                </div>
                <div className="flex items-center gap-2.5 text-[#4A6659] dark:text-[#91A89D]">
                  <Calendar className="h-4 w-4 shrink-0 text-[#20C997]" />
                  <span>Joined {createdDate}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {showReport && (
        <ReportModal
          open={true}
          targetType="profile"
          targetId={activeData.uid}
          targetUserId={activeData.uid}
          targetLabel={`@${activeData.username} (${activeData.displayName})`}
          onClose={() => setShowReport(false)}
        />
      )}
    </div>
  );
};
