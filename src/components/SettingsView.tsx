import React, { useState } from 'react';
import {
  Bell,
  EyeOff,
  FileText,
  Globe,
  HelpCircle,
  KeyRound,
  LogOut,
  Palette,
  Shield,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { COUNTRIES, LANGUAGES } from '../lib/constants';
import type { MessagePermission } from '../types/app';

interface SettingsViewProps {
  onNavigateProfile: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

type SettingsTab = 'account' | 'privacy' | 'appearance' | 'notifications' | 'general';

export const SettingsView: React.FC<SettingsViewProps> = ({
  onNavigateProfile,
  onOpenAuth,
}) => {
  const {
    firebaseUser,
    userAccount,
    userProfile,
    activeParticipant,
    blocks,
    notifications,
    theme,
    accent,
    updateMyProfile,
    updateGuestAlias,
    updatePreferences,
    unblockUser,
    changePassword,
    sendPasswordReset,
    markNotificationRead,
    logout,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<SettingsTab>(
    activeParticipant.isGuest ? 'appearance' : 'account'
  );
  const [aliasInput, setAliasInput] = useState(activeParticipant.displayName);
  const [newPassword, setNewPassword] = useState('');
  const [changingPw, setChangingPw] = useState(false);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | 'help' | null>(null);

  const isSignedInAccount = !!firebaseUser && !!userAccount && !!userProfile;
  const prefs = activeParticipant.preferences || {};

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userAccount) return;
    if (newPassword.length < 6) {
      pushToast('Password must be at least 6 characters.', 'error');
      return;
    }
    setChangingPw(true);
    try {
      await changePassword(newPassword);
      setNewPassword('');
      pushToast('Password updated successfully.', 'success');
    } catch (err) {
      const msg = (err as Error).message || '';
      if (msg.includes('recent-login')) {
        await sendPasswordReset(userAccount.email);
        pushToast('For security, we sent a password reset link to your email.', 'info');
      } else {
        pushToast(msg || 'Could not update password.', 'error');
      }
    } finally {
      setChangingPw(false);
    }
  };

  const handleToggleBrowserNotifications = async (enable: boolean) => {
    if (enable && 'Notification' in window) {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        pushToast('Browser notification permission was denied.', 'error');
        return;
      }
    }
    await updatePreferences({ browserNotifications: enable });
    pushToast(`Browser notifications ${enable ? 'enabled' : 'disabled'}.`, 'success');
  };

  const TABS: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'appearance', label: 'Appearance', icon: <Palette className="h-4 w-4" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
    { id: 'privacy', label: 'Privacy', icon: <Shield className="h-4 w-4" /> },
    { id: 'general', label: 'General', icon: <Globe className="h-4 w-4" /> },
    { id: 'account', label: isSignedInAccount ? 'Account' : 'Hidden / Account', icon: <User className="h-4 w-4" /> },
  ];

  return (
    <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-[#4A6659] dark:text-[#91A89D]">
          {isSignedInAccount
            ? 'Changes save directly to Cloud Firestore and sync across all your connected devices.'
            : 'Customize your hidden chat alias, theme, sounds, and language immediately—no account required.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6">
        {/* Sidebar Tabs */}
        <aside className="lg:col-span-3 min-w-0">
          <div className="rounded-2xl glass-panel p-2 flex lg:flex-col gap-1 overflow-x-auto max-w-full">
            {TABS.map((t) => (
              <button
                type="button"
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  tab === t.id
                    ? 'bg-[#20C997] text-[#061510]'
                    : 'text-[#4A6659] dark:text-[#91A89D] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </aside>

        {/* Main Content */}
        <section className="lg:col-span-9 min-w-0 rounded-2xl glass-panel p-5 sm:p-8 space-y-6">
          {tab === 'account' && (
            isSignedInAccount ? (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#061510]/10 dark:border-white/10">
                  <div>
                    <h2 className="font-display text-xl font-semibold">Account Information</h2>
                    <p className="mt-1 text-sm text-[#4A6659] dark:text-[#91A89D]">
                      {userAccount.email} · @{userAccount.username}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onNavigateProfile}
                    className="rounded-xl bg-[#20C997] px-4 py-2 text-xs font-semibold text-[#061510] hover:bg-[#1bb587] self-start sm:self-auto"
                  >
                    Edit Profile
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                  <div className="rounded-xl border border-[#061510]/10 dark:border-white/10 p-4">
                    <div className="text-xs text-[#4A6659] dark:text-[#91A89D]">Account Role</div>
                    <div className="mt-1 font-semibold capitalize">{userAccount.role}</div>
                  </div>
                  <div className="rounded-xl border border-[#061510]/10 dark:border-white/10 p-4">
                    <div className="text-xs text-[#4A6659] dark:text-[#91A89D]">Account Status</div>
                    <div className="mt-1 font-semibold capitalize text-[#20C997]">
                      {userAccount.accountStatus}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#061510]/10 dark:border-white/10 p-4">
                    <div className="text-xs text-[#4A6659] dark:text-[#91A89D]">Age Tier</div>
                    <div className="mt-1 font-semibold">
                      {userAccount.isAdultVerified ? 'Adult Verified (18+)' : 'Youth Safe (13–17)'}
                    </div>
                  </div>
                </div>

                <form onSubmit={handlePasswordSubmit} className="pt-4 border-t border-[#061510]/10 dark:border-white/10 space-y-3">
                  <div className="flex items-center gap-2 font-display text-base font-semibold">
                    <KeyRound className="h-4 w-4 text-[#20C997]" />
                    <span>Change Password</span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="password"
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter new password (min 6 chars)"
                      className="flex-1 rounded-xl border border-[#061510]/15 dark:border-white/10 bg-white/70 dark:bg-[#061510] px-3.5 py-2.5 text-sm focus:border-[#20C997] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={changingPw || !newPassword}
                      className="rounded-xl border border-[#20C997]/40 bg-[#20C997]/15 px-5 py-2.5 text-sm font-semibold text-[#129E75] dark:text-[#20C997] hover:bg-[#20C997]/25 disabled:opacity-50"
                    >
                      {changingPw ? 'Updating...' : 'Update Password'}
                    </button>
                  </div>
                </form>

                <div className="pt-4 border-t border-[#061510]/10 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => logout()}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#FF607A]/35 bg-[#FF607A]/10 px-5 py-2.5 text-sm font-semibold text-[#FF607A] hover:bg-[#FF607A]/20"
                  >
                    <LogOut className="h-4 w-4" />
                    Log Out
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#20C997]/15 text-[#20C997] shrink-0">
                    <EyeOff className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-semibold">Hidden Guest Identity</h2>
                    <p className="mt-1 text-sm text-[#4A6659] dark:text-[#91A89D]">
                      You are chatting hiddenly without signing in. Set the nickname shown in community rooms below.
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    updateGuestAlias(aliasInput);
                    pushToast('Hidden chat nickname updated.', 'success');
                  }}
                  className="flex flex-col sm:flex-row gap-3"
                >
                  <input
                    type="text"
                    maxLength={40}
                    value={aliasInput}
                    onChange={(e) => setAliasInput(e.target.value)}
                    placeholder="Hidden Guest"
                    className="flex-1 rounded-xl border border-[#061510]/15 dark:border-white/10 bg-white/70 dark:bg-[#061510] px-3.5 py-2.5 text-sm focus:border-[#20C997] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#20C997] px-5 py-2.5 text-sm font-semibold text-[#061510] hover:bg-[#1bb587]"
                  >
                    Save Nickname
                  </button>
                </form>

                <div className="pt-5 border-t border-[#061510]/10 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="font-display text-base font-semibold">Personal Profile (Optional)</div>
                    <p className="text-xs text-[#4A6659] dark:text-[#91A89D] mt-0.5">
                      Sign in only if you want a personal shareable profile or cross-device sync.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="rounded-xl border border-[#20C997]/40 px-4 py-2 text-xs font-semibold text-[#129E75] dark:text-[#20C997] hover:bg-[#20C997]/10 whitespace-nowrap self-start sm:self-auto"
                  >
                    Sign In / Register
                  </button>
                </div>
              </div>
            )
          )}

          {tab === 'privacy' && (
            <div className="space-y-6">
              <h2 className="font-display text-xl font-semibold">Privacy &amp; Safety</h2>

              {isSignedInAccount && (
                <label className="flex items-center justify-between rounded-xl border border-[#061510]/10 dark:border-white/10 p-4 cursor-pointer">
                  <div>
                    <div className="text-sm font-semibold">Public Profile Visibility</div>
                    <div className="text-xs text-[#4A6659] dark:text-[#91A89D]">
                      When disabled, your dcustranger.bd/profile/{userProfile.username} link stays private.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={userProfile.isPublic}
                    onChange={async (e) => {
                      await updateMyProfile({ isPublic: e.target.checked });
                      pushToast(
                        `Profile is now ${e.target.checked ? 'public' : 'private'}.`,
                        'success'
                      );
                    }}
                    className="h-4 w-4 accent-[#20C997]"
                  />
                </label>
              )}

              <div>
                <label className="block text-sm font-semibold mb-2">Message Permissions</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { id: 'everyone', label: 'All Verified Members' },
                      { id: 'community', label: 'Community Rooms Only' },
                      { id: 'none', label: 'Strict Minimal' },
                    ] as Array<{ id: MessagePermission; label: string }>
                  ).map((opt) => (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => updatePreferences({ messagePermission: opt.id })}
                      className={`rounded-xl border p-3 text-left text-xs font-medium transition-colors ${
                        (prefs.messagePermission || 'community') === opt.id
                          ? 'border-[#20C997] bg-[#20C997]/15 text-[#129E75] dark:text-[#20C997]'
                          : 'border-[#061510]/10 dark:border-white/10 text-[#4A6659] dark:text-[#91A89D]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[#061510]/10 dark:border-white/10">
                <h3 className="font-display text-base font-semibold mb-3">
                  Blocked Users ({blocks.length})
                </h3>
                {blocks.length === 0 ? (
                  <p className="text-sm text-[#4A6659] dark:text-[#91A89D]">
                    You haven&apos;t blocked anyone.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {blocks.map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between rounded-xl border border-[#061510]/10 dark:border-white/10 px-4 py-3"
                      >
                        <div>
                          <div className="text-sm font-semibold">
                            {b.blockedDisplayName || 'Member'}
                          </div>
                          {b.blockedUsername && (
                            <div className="text-xs text-[#91A89D]">@{b.blockedUsername}</div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await unblockUser(b.blockedId);
                            pushToast('User unblocked.', 'info');
                          }}
                          className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold hover:text-[#20C997]"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'appearance' && (
            <div className="space-y-6">
              <h2 className="font-display text-xl font-semibold">Appearance &amp; Theme</h2>

              <div>
                <div className="text-sm font-semibold mb-3">Color Mode</div>
                <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => updatePreferences({ theme: 'dark' })}
                    className={`rounded-2xl border p-4 text-left transition-colors ${
                      theme === 'dark'
                        ? 'border-[#20C997] bg-[#061510] text-[#F4FFF9]'
                        : 'border-[#061510]/15 dark:border-white/10'
                    }`}
                  >
                    <div className="font-display font-semibold">Deep Forest Dark</div>
                    <div className="mt-1 text-xs text-[#91A89D]">
                      Signature #061510 night canvas
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePreferences({ theme: 'light' })}
                    className={`rounded-2xl border p-4 text-left transition-colors ${
                      theme === 'light'
                        ? 'border-[#20C997] bg-[#F5FAF7] text-[#061510]'
                        : 'border-[#061510]/15 dark:border-white/10'
                    }`}
                  >
                    <div className="font-display font-semibold">Crisp Mint Light</div>
                    <div className="mt-1 text-xs text-[#4A6659]">
                      High-contrast daylight surface
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <div className="text-sm font-semibold mb-3">Accent Highlight</div>
                <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => updatePreferences({ accent: 'emerald' })}
                    className={`rounded-xl border p-3.5 text-left text-sm font-medium ${
                      accent === 'emerald'
                        ? 'border-[#20C997] bg-[#20C997]/15'
                        : 'border-[#061510]/15 dark:border-white/10'
                    }`}
                  >
                    <span className="inline-block h-3 w-3 rounded-full bg-[#20C997] mr-2" />
                    Emerald Green
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePreferences({ accent: 'coral' })}
                    className={`rounded-xl border p-3.5 text-left text-sm font-medium ${
                      accent === 'coral'
                        ? 'border-[#FF607A] bg-[#FF607A]/15'
                        : 'border-[#061510]/15 dark:border-white/10'
                    }`}
                  >
                    <span className="inline-block h-3 w-3 rounded-full bg-[#FF607A] mr-2" />
                    Soft Coral Pink
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'notifications' && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-semibold">Notifications &amp; Sound</h2>

              <label className="flex items-center justify-between rounded-xl border border-[#061510]/10 dark:border-white/10 p-4 cursor-pointer">
                <div>
                  <div className="text-sm font-semibold">Message Sound Effects</div>
                  <div className="text-xs text-[#4A6659] dark:text-[#91A89D]">
                    Play a soft chime when new messages arrive in active rooms
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.soundEnabled !== false}
                  onChange={(e) => updatePreferences({ soundEnabled: e.target.checked })}
                  className="h-4 w-4 accent-[#20C997]"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-[#061510]/10 dark:border-white/10 p-4 cursor-pointer">
                <div>
                  <div className="text-sm font-semibold">Browser Push Alerts</div>
                  <div className="text-xs text-[#4A6659] dark:text-[#91A89D]">
                    Receive desktop or mobile browser alerts when tabbed away
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={!!prefs.browserNotifications}
                  onChange={(e) => handleToggleBrowserNotifications(e.target.checked)}
                  className="h-4 w-4 accent-[#20C997]"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-[#061510]/10 dark:border-white/10 p-4 cursor-pointer">
                <div>
                  <div className="text-sm font-semibold">New Message Notifications</div>
                  <div className="text-xs text-[#4A6659] dark:text-[#91A89D]">
                    Highlight unread activity inside joined lounges
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.messageNotifications !== false}
                  onChange={(e) => updatePreferences({ messageNotifications: e.target.checked })}
                  className="h-4 w-4 accent-[#20C997]"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-[#061510]/10 dark:border-white/10 p-4 cursor-pointer">
                <div>
                  <div className="text-sm font-semibold">Community Announcements</div>
                  <div className="text-xs text-[#4A6659] dark:text-[#91A89D]">
                    Receive updates on new lounges and platform notices
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.communityNotifications !== false}
                  onChange={(e) => updatePreferences({ communityNotifications: e.target.checked })}
                  className="h-4 w-4 accent-[#20C997]"
                />
              </label>

              {notifications.length > 0 && (
                <div className="pt-4 border-t border-[#061510]/10 dark:border-white/10 space-y-2">
                  <h3 className="font-display text-base font-semibold">Recent Alerts</h3>
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
                        n.isRead
                          ? 'border-white/10 opacity-70'
                          : 'border-[#20C997]/40 bg-[#20C997]/5'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-semibold">{n.title}</div>
                        <div className="text-xs text-[#91A89D] mt-0.5">{n.body}</div>
                      </div>
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => markNotificationRead(n.id)}
                          className="text-xs font-semibold text-[#20C997] whitespace-nowrap"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'general' && (
            <div className="space-y-6">
              <h2 className="font-display text-xl font-semibold">General &amp; Legal</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#4A6659] dark:text-[#91A89D] mb-1.5">
                    Preferred Language
                  </label>
                  <select
                    value={prefs.language || 'Bengali & English'}
                    onChange={async (e) => {
                      await updatePreferences({ language: e.target.value });
                      if (isSignedInAccount) {
                        await updateMyProfile({ preferredLanguage: e.target.value });
                      }
                      pushToast('Language preference saved.', 'success');
                    }}
                    className="w-full rounded-xl border border-[#061510]/15 dark:border-white/10 bg-white/70 dark:bg-[#061510] px-3.5 py-2.5 text-sm"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A6659] dark:text-[#91A89D] mb-1.5">
                    Country / Region
                  </label>
                  <select
                    value={prefs.country || 'Bangladesh'}
                    onChange={async (e) => {
                      await updatePreferences({ country: e.target.value });
                      if (isSignedInAccount) {
                        await updateMyProfile({ country: e.target.value });
                      }
                      pushToast('Country preference saved.', 'success');
                    }}
                    className="w-full rounded-xl border border-[#061510]/15 dark:border-white/10 bg-white/70 dark:bg-[#061510] px-3.5 py-2.5 text-sm"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-[#061510]/10 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setLegalModal('help')}
                  className="flex items-center gap-2.5 rounded-xl border border-[#061510]/10 dark:border-white/10 p-4 text-sm font-medium hover:border-[#20C997]/40"
                >
                  <HelpCircle className="h-4 w-4 text-[#20C997]" />
                  Help &amp; Support
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModal('privacy')}
                  className="flex items-center gap-2.5 rounded-xl border border-[#061510]/10 dark:border-white/10 p-4 text-sm font-medium hover:border-[#20C997]/40"
                >
                  <Shield className="h-4 w-4 text-[#20C997]" />
                  Privacy Policy
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModal('terms')}
                  className="flex items-center gap-2.5 rounded-xl border border-[#061510]/10 dark:border-white/10 p-4 text-sm font-medium hover:border-[#FF607A]/40"
                >
                  <FileText className="h-4 w-4 text-[#FF607A]" />
                  Terms &amp; Conditions
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {legalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#081C16] p-6 text-[#F4FFF9] shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">
                {legalModal === 'privacy'
                  ? 'dcustranger Privacy Policy'
                  : legalModal === 'terms'
                  ? 'dcustranger Terms & Conditions'
                  : 'Help & Community Support'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="rounded-lg p-1.5 text-[#91A89D] hover:text-[#F4FFF9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-[#91A89D] leading-relaxed">
              {legalModal === 'privacy' ? (
                <>
                  <p>
                    You can participate hiddenly in public rooms without sharing personal details. When you optionally create a personal account, your email address and private settings remain strictly protected.
                  </p>
                  <p>
                    Public profile links (dcustranger.bd/profile/username) display only your chosen bio, interests, country, language, and avatar/cover when Public Visibility is enabled.
                  </p>
                </>
              ) : legalModal === 'terms' ? (
                <>
                  <p>
                    Members must be at least 13 years old to participate. Rooms designated 18+ are restricted to verified adult members. Unrestricted anonymous 1-on-1 matching for minors is strictly prohibited.
                  </p>
                  <p>
                    Harassment, impersonation, spam, or circumvention of moderation rules may lead to suspension.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Need assistance with your account, a room, or a moderation appeal? Use the Report button on any profile or message, or contact our community team at support@dcustranger.bd.
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setLegalModal(null)}
              className="mt-6 w-full rounded-xl bg-[#20C997] py-2.5 text-sm font-semibold text-[#061510]"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
