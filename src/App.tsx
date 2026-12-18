import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Home,
  Megaphone,
  MessageSquare,
  Settings,
  Shield,
  User,
  X,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AmbientParticles } from './components/AmbientParticles';
import { AuthModal } from './components/AuthModal';
import { Avatar } from './components/Avatar';
import { ChatView } from './components/ChatView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstall';
import { ProfileView } from './components/ProfileView';
import { SettingsView } from './components/SettingsView';
import { AppProvider, useApp } from './context/AppContext';
import type { AppView, RoomCategory } from './types/app';

function parseLocationToView(): AppView {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/' || path === '/index.html') return { name: 'home' };
  if (path === '/explore' || path === '/chat') return { name: 'chat' };
  if (path.startsWith('/chat/')) {
    const roomId = decodeURIComponent(path.slice('/chat/'.length));
    return roomId ? { name: 'chat', roomId } : { name: 'chat' };
  }
  if (path === '/profile') return { name: 'profile' };
  if (path.startsWith('/profile/')) {
    const username = decodeURIComponent(path.slice('/profile/'.length));
    return username ? { name: 'profile', username } : { name: 'profile' };
  }
  if (path === '/settings') return { name: 'settings' };
  if (path === '/admin') return { name: 'admin' };
  return { name: 'notfound' };
}

const AppShell: React.FC = () => {
  const {
    firebaseUser,
    userProfile,
    isAdmin,
    isModerator,
    siteSettings,
    announcements,
    theme,
    toasts,
    dismissToast,
  } = useApp();

  const [view, setView] = useState<AppView>(() => parseLocationToView());
  const [chatCategory, setChatCategory] = useState<RoomCategory | 'all'>('all');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'reset'>('login');
  const [dismissedAnnIds, setDismissedAnnIds] = useState<string[]>([]);
  const [dmsModalOpen, setDmsModalOpen] = useState(false);

  useEffect(() => {
    const onPopState = () => setView(parseLocationToView());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((next: AppView, urlPath: string) => {
    if (window.location.pathname !== urlPath) {
      window.history.pushState({}, '', urlPath);
    }
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openAuth = useCallback((mode: 'login' | 'register' = 'login') => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  }, []);

  const navigateChat = useCallback(
    (roomId?: string, category?: RoomCategory) => {
      setChatCategory(category || 'all');
      navigate(
        { name: 'chat', roomId },
        roomId ? `/chat/${encodeURIComponent(roomId)}` : '/chat'
      );
    },
    [navigate]
  );

  const navigateProfile = useCallback(
    (username?: string) => {
      const target = username || userProfile?.username;
      navigate(
        { name: 'profile', username: target },
        target ? `/profile/${encodeURIComponent(target)}` : '/profile'
      );
    },
    [navigate, userProfile?.username]
  );

  const activeAnnouncement = announcements.find((a) => !dismissedAnnIds.includes(a.id));

  // Maintenance gate for non-admin visitors
  const showMaintenanceGate =
    siteSettings.maintenanceMode && !isAdmin && view.name !== 'admin';

  return (
    <div className="min-h-screen flex flex-col bg-[#F5FAF7] text-[#061510] dark:bg-[#061510] dark:text-[#F4FFF9] relative overflow-x-hidden pb-16 md:pb-0">
      <AmbientParticles isDark={theme === 'dark'} />

      {/* Top Navigation Bar (Strict 3-zone Top Bar Contract) */}
      <header className="sticky top-0 z-40 border-b border-[#061510]/10 dark:border-white/10 bg-[#F5FAF7]/85 dark:bg-[#061510]/85 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate({ name: 'home' }, '/')}
            className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight whitespace-nowrap shrink-0 text-[#061510] dark:text-[#F4FFF9]"
          >
            {siteSettings.logoUrl ? (
              <img
                src={siteSettings.logoUrl}
                alt="dcustranger logo"
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-lg object-cover shrink-0 bg-[#081C16]"
              />
            ) : (
              <svg className="h-8 w-8 shrink-0" viewBox="0 0 512 512" fill="none" aria-hidden="true">
                <rect width="512" height="512" rx="128" fill="#081C16" />
                <rect x="20" y="20" width="472" height="472" rx="112" stroke="#20C997" strokeWidth="18" strokeOpacity="0.4" />
                <circle cx="192" cy="256" r="32" fill="#20C997" />
                <circle cx="256" cy="256" r="32" fill="#F4FFF9" />
                <circle cx="320" cy="256" r="32" fill="#FF607A" />
              </svg>
            )}
            <span>{siteSettings.brandName}</span>
          </button>

          {/* Zone 2: 4-5 Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A6659] dark:text-[#91A89D]">
            <button
              type="button"
              onClick={() => navigate({ name: 'home' }, '/')}
              className={`hover:text-[#061510] dark:hover:text-[#F4FFF9] transition-colors whitespace-nowrap shrink-0 ${
                view.name === 'home' ? 'text-[#129E75] dark:text-[#20C997] font-semibold' : ''
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => navigateChat()}
              className={`hover:text-[#061510] dark:hover:text-[#F4FFF9] transition-colors whitespace-nowrap shrink-0 ${
                view.name === 'chat' ? 'text-[#129E75] dark:text-[#20C997] font-semibold' : ''
              }`}
            >
              Community
            </button>
            <button
              type="button"
              onClick={() => navigateProfile()}
              className={`hover:text-[#061510] dark:hover:text-[#F4FFF9] transition-colors whitespace-nowrap shrink-0 ${
                view.name === 'profile' ? 'text-[#129E75] dark:text-[#20C997] font-semibold' : ''
              }`}
            >
              Profile
            </button>
            <button
              type="button"
              onClick={() => navigate({ name: 'settings' }, '/settings')}
              className={`hover:text-[#061510] dark:hover:text-[#F4FFF9] transition-colors whitespace-nowrap shrink-0 ${
                view.name === 'settings' ? 'text-[#129E75] dark:text-[#20C997] font-semibold' : ''
              }`}
            >
              Settings
            </button>
            {(isAdmin || isModerator) && (
              <button
                type="button"
                onClick={() => navigate({ name: 'admin' }, '/admin')}
                className={`hover:text-[#FF607A] transition-colors whitespace-nowrap shrink-0 ${
                  view.name === 'admin' ? 'text-[#FF607A] font-semibold' : ''
                }`}
              >
                Admin
              </button>
            )}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            {firebaseUser && userProfile ? (
              <button
                type="button"
                onClick={() => navigateProfile()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#061510]/10 dark:border-white/10 bg-white/60 dark:bg-[#081C16] px-3 py-1.5 text-xs font-semibold hover:border-[#20C997]/40 transition-colors whitespace-nowrap shrink-0"
              >
                <Avatar src={userProfile.avatarUrl} name={userProfile.displayName} size="xs" online />
                <span className="max-w-[110px] truncate">{userProfile.displayName}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="rounded-xl bg-[#20C997] px-4 py-2 text-xs font-semibold text-[#061510] hover:bg-[#1bb587] transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Live Announcement Banner */}
      {activeAnnouncement && (
        <div
          className={`relative z-30 border-b px-4 py-2.5 text-xs sm:text-sm ${
            activeAnnouncement.variant === 'maintenance'
              ? 'border-[#FF607A]/30 bg-[#FF607A]/15 text-[#F4FFF9]'
              : 'border-[#20C997]/30 bg-[#20C997]/12 text-[#061510] dark:text-[#F4FFF9]'
          }`}
        >
          <div className="mx-auto max-w-7xl flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <Megaphone className="h-4 w-4 shrink-0 text-[#20C997]" />
              <span className="font-semibold shrink-0">{activeAnnouncement.title}:</span>
              <span className="truncate opacity-90">{activeAnnouncement.body}</span>
            </div>
            <button
              type="button"
              onClick={() => setDismissedAnnIds((prev) => [...prev, activeAnnouncement.id])}
              aria-label="Dismiss announcement"
              className="p-1 opacity-70 hover:opacity-100 shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1">
        {showMaintenanceGate ? (
          <div className="relative z-10 mx-auto max-w-lg px-4 py-20 text-center">
            <div className="rounded-3xl glass-panel p-10">
              <AlertTriangle className="mx-auto h-10 w-10 text-[#FF607A]" />
              <h1 className="mt-4 font-display text-2xl font-bold">Scheduled Maintenance</h1>
              <p className="mt-2 text-sm text-[#4A6659] dark:text-[#91A89D]">
                {siteSettings.maintenanceMessage}
              </p>
            </div>
          </div>
        ) : view.name === 'home' ? (
          <HomeView onNavigateChat={navigateChat} onOpenAuth={openAuth} />
        ) : view.name === 'chat' ? (
          <ChatView
            initialRoomId={view.roomId}
            initialCategory={chatCategory}
            onOpenAuth={openAuth}
            onNavigateProfile={(u) => navigateProfile(u)}
            onNavigateSettings={() => navigate({ name: 'settings' }, '/settings')}
          />
        ) : view.name === 'profile' ? (
          <ProfileView username={view.username} onOpenAuth={openAuth} />
        ) : view.name === 'settings' ? (
          <SettingsView
            onNavigateProfile={() => navigateProfile()}
            onOpenAuth={openAuth}
          />
        ) : view.name === 'admin' ? (
          <AdminDashboard onNavigateProfile={(u) => navigateProfile(u)} />
        ) : (
          /* Custom 404 Page */
          <div className="relative z-10 mx-auto max-w-xl px-4 py-20 text-center">
            <div className="rounded-3xl glass-panel p-10">
              <div className="font-mono-nums text-5xl font-bold text-[#20C997]">404</div>
              <h1 className="mt-3 font-display text-2xl font-bold">Page Not Found</h1>
              <p className="mt-2 text-sm text-[#4A6659] dark:text-[#91A89D]">
                The lounge or profile URL you visited does not exist or has moved.
              </p>
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate({ name: 'home' }, '/')}
                  className="rounded-xl bg-[#20C997] px-5 py-2.5 text-sm font-semibold text-[#061510]"
                >
                  Go Home
                </button>
                <button
                  type="button"
                  onClick={() => navigateChat()}
                  className="rounded-xl border border-white/15 px-5 py-2.5 text-sm font-semibold"
                >
                  Explore Rooms
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer with Required DMS Solution Attribution */}
      <footer className="relative z-10 border-t border-[#061510]/10 dark:border-white/10 bg-white/40 dark:bg-[#061510]/80 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <div className="font-display text-lg font-bold">{siteSettings.brandName}</div>
              <div className="mt-1 text-xs text-[#4A6659] dark:text-[#91A89D]">
                {siteSettings.tagline} · dcustranger.bd
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[#4A6659] dark:text-[#91A89D]">
              <button type="button" onClick={() => navigate({ name: 'home' }, '/')} className="hover:text-[#20C997]">
                Home
              </button>
              <button type="button" onClick={() => navigateChat()} className="hover:text-[#20C997]">
                Community Rooms
              </button>
              <button type="button" onClick={() => navigateProfile()} className="hover:text-[#20C997]">
                Profiles
              </button>
              <button type="button" onClick={() => navigate({ name: 'settings' }, '/settings')} className="hover:text-[#20C997]">
                Settings
              </button>
              <PWAInstallButton />
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-[#061510]/10 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#4A6659] dark:text-[#91A89D]">
            <span>© {new Date().getFullYear()} dcustranger. All rights reserved.</span>
            <p className="text-center sm:text-right tracking-wide">
              Designed &amp; Developed by{' '}
              <button
                type="button"
                onClick={() => setDmsModalOpen(true)}
                className="font-semibold text-[#129E75] dark:text-[#20C997] hover:underline focus:outline-none"
              >
                DMS Solution
              </button>
            </p>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar (Thumb-Zone Friendly, 44px+ touch hitboxes) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-[#061510]/10 dark:border-white/10 bg-[#F5FAF7]/95 dark:bg-[#061510]/95 backdrop-blur-lg grid grid-cols-4 items-center px-2"
      >
        <button
          type="button"
          onClick={() => navigate({ name: 'home' }, '/')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium ${
            view.name === 'home' ? 'text-[#20C997]' : 'text-[#4A6659] dark:text-[#91A89D]'
          }`}
        >
          <Home className="h-5 w-5" />
          <span className="mt-0.5">Home</span>
        </button>
        <button
          type="button"
          onClick={() => navigateChat()}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium ${
            view.name === 'chat' ? 'text-[#20C997]' : 'text-[#4A6659] dark:text-[#91A89D]'
          }`}
        >
          <MessageSquare className="h-5 w-5" />
          <span className="mt-0.5">Chat</span>
        </button>
        <button
          type="button"
          onClick={() => navigateProfile()}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium ${
            view.name === 'profile' ? 'text-[#20C997]' : 'text-[#4A6659] dark:text-[#91A89D]'
          }`}
        >
          <User className="h-5 w-5" />
          <span className="mt-0.5">Profile</span>
        </button>
        <button
          type="button"
          onClick={() =>
            isAdmin || isModerator
              ? navigate({ name: 'admin' }, '/admin')
              : navigate({ name: 'settings' }, '/settings')
          }
          className={`flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium ${
            view.name === 'settings' || view.name === 'admin'
              ? 'text-[#20C997]'
              : 'text-[#4A6659] dark:text-[#91A89D]'
          }`}
        >
          {isAdmin || isModerator ? <Shield className="h-5 w-5" /> : <Settings className="h-5 w-5" />}
          <span className="mt-0.5">{isAdmin || isModerator ? 'Admin' : 'Settings'}</span>
        </button>
      </nav>

      {/* Toast Notifications */}
      <div className="fixed top-20 right-4 z-50 space-y-2 max-w-sm w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium shadow-xl backdrop-blur-md ${
              t.type === 'error'
                ? 'border-[#FF607A]/40 bg-[#081C16]/95 text-[#FF607A]'
                : t.type === 'success'
                ? 'border-[#20C997]/40 bg-[#081C16]/95 text-[#20C997]'
                : 'border-white/15 bg-[#081C16]/95 text-[#F4FFF9]'
            }`}
          >
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* DMS Solution Attribution Modal */}
      {dmsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#081C16] p-6 text-[#F4FFF9] shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Compass className="h-5 w-5 text-[#20C997]" />
                <h3 className="font-display text-lg font-semibold">DMS Solution</h3>
              </div>
              <button
                type="button"
                onClick={() => setDmsModalOpen(false)}
                className="rounded-lg p-1.5 text-[#91A89D] hover:text-[#F4FFF9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-[#91A89D] leading-relaxed">
              <strong className="text-[#F4FFF9]">dcustranger</strong> (dcustranger.bd) is designed &amp; developed by{' '}
              <strong className="text-[#20C997]">DMS Solution</strong> — crafting fast, secure, real-time web and cloud platforms.
            </p>
            <button
              type="button"
              onClick={() => setDmsModalOpen(false)}
              className="mt-5 w-full rounded-xl bg-[#20C997] py-2.5 text-sm font-semibold text-[#061510]"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <AuthModal
        open={authModalOpen}
        initialMode={authMode}
        onClose={() => setAuthModalOpen(false)}
      />

      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
