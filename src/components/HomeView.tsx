import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Globe2,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  Shield,
  Users,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { GENERATED_ASSETS, STARTER_ROOMS } from '../lib/constants';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { RoomCategory } from '../types/app';

interface HomeViewProps {
  onNavigateChat: (roomId?: string, categoryFilter?: RoomCategory) => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

const TOPICS: Array<{ title: string; subtitle: string; category: RoomCategory }> = [
  { title: 'Campus Adda', subtitle: 'Campus life, music, street food & adda', category: 'bangladesh' },
  { title: 'Worldwide Exchange', subtitle: 'Cross-border stories & perspectives', category: 'worldwide' },
  { title: 'Code & Design', subtitle: 'Builders, makers & indie launches', category: 'topic' },
  { title: 'Language Practice', subtitle: 'Bengali & English bilingual circles', category: 'language' },
  { title: 'Night Owls & Books', subtitle: 'Late-night essays, cinema & life', category: 'interest' },
];

export const HomeView: React.FC<HomeViewProps> = ({ onNavigateChat, onOpenAuth }) => {
  const {
    firebaseUser,
    isAdmin,
    onlineUsers,
    onlineCount,
    rooms,
    roomsLoading,
    siteSettings,
    pushToast,
  } = useApp();

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [seeding, setSeeding] = useState(false);
  const [showOnlineList, setShowOnlineList] = useState(false);

  const handleSeedStarterRooms = async () => {
    if (!firebaseUser || !isAdmin) return;
    setSeeding(true);
    try {
      const batch = writeBatch(db);
      for (const room of STARTER_ROOMS) {
        batch.set(doc(db, 'chatRooms', room.id), {
          name: room.name,
          slug: room.slug,
          description: room.description,
          category: room.category,
          language: room.language,
          coverImage: room.coverImage,
          isPublic: room.isPublic,
          minAge: room.minAge,
          createdBy: firebaseUser.uid,
          memberCount: 0,
          messageCount: 0,
          retentionHours: room.retentionHours,
          moderators: [firebaseUser.uid],
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      pushToast('Starter community rooms published to Firestore.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'chatRooms');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="relative z-10">
      {/* 1. Hero Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            {/* Live Firebase Online Counter */}
            <div className="relative self-start">
              <button
                type="button"
                onClick={() => setShowOnlineList((v) => !v)}
                className="inline-flex items-center gap-2.5 text-sm font-medium text-[#4A6659] dark:text-[#91A89D] hover:text-[#061510] dark:hover:text-[#F4FFF9] transition-colors"
                title="View currently online members"
              >
                <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#20C997] opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#20C997]" />
                </span>
                <span className="font-mono-nums font-semibold text-[#061510] dark:text-[#F4FFF9]">
                  {onlineCount}
                </span>
                <span>
                  {onlineCount === 1 ? 'member online right now' : 'members online right now'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-[#FF607A] font-medium">dcustranger.bd</span>
              </button>

              {showOnlineList && (
                <div className="mt-2 w-72 rounded-2xl border border-[#061510]/15 dark:border-white/15 bg-white/95 dark:bg-[#081C16]/95 p-3.5 shadow-2xl backdrop-blur-xl z-20">
                  <div className="flex items-center justify-between text-xs font-semibold mb-2">
                    <span>Live Online ({onlineCount})</span>
                    <button
                      type="button"
                      onClick={() => setShowOnlineList(false)}
                      className="text-[#91A89D] hover:text-[#20C997]"
                    >
                      Close
                    </button>
                  </div>
                  {onlineUsers.length === 0 ? (
                    <p className="text-xs text-[#91A89D]">Connecting live presence...</p>
                  ) : (
                    <ul className="max-h-48 overflow-y-auto space-y-1.5 text-xs">
                      {onlineUsers.map((u) => (
                        <li
                          key={u.uid}
                          className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 bg-black/[0.03] dark:bg-white/[0.04]"
                        >
                          <span className="font-medium truncate">{u.displayName}</span>
                          <span className="text-[11px] text-[#20C997] shrink-0">
                            {u.uid.startsWith('guest_') ? 'Hidden' : `@${u.username || 'member'}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <h1 className="mt-5 font-display text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight leading-[1.08] text-balance text-[#061510] dark:text-[#F4FFF9]">
              {siteSettings.heroHeadline}
            </h1>

            <p className="mt-5 max-w-2xl text-base sm:text-lg leading-relaxed text-[#4A6659] dark:text-[#91A89D]">
              {siteSettings.heroDescription}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigateChat()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#20C997] px-6 py-3.5 text-sm font-semibold text-[#061510] shadow-lg shadow-[#20C997]/20 hover:bg-[#1bb587] transition-all whitespace-nowrap shrink-0"
              >
                Explore Community
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateChat(rooms[0]?.id)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#061510]/15 dark:border-white/15 bg-white/70 dark:bg-white/5 px-6 py-3.5 text-sm font-semibold text-[#061510] dark:text-[#F4FFF9] hover:bg-white dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                Join Community Hiddenly
              </button>

              {!firebaseUser && (
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="text-xs font-medium text-[#4A6659] dark:text-[#91A89D] hover:text-[#20C997] underline underline-offset-4 px-2 py-2 whitespace-nowrap shrink-0"
                >
                  Personal Sign In (Optional)
                </button>
              )}
            </div>

            <div className="mt-10 pt-7 border-t border-[#061510]/10 dark:border-white/10 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm text-[#4A6659] dark:text-[#91A89D]">
              <div>
                <span className="font-mono-nums font-semibold text-[#061510] dark:text-[#F4FFF9]">
                  {rooms.length}
                </span>{' '}
                active rooms
              </div>
              <span aria-hidden="true">·</span>
              <div>Bangladesh &amp; Global communities</div>
              <span aria-hidden="true">·</span>
              <div>Real-time sync across devices</div>
            </div>
          </div>

          {/* Visual Hero Showcase */}
          <div className="lg:col-span-5">
            <div className="group relative h-full min-h-[340px] lg:min-h-[440px] rounded-3xl overflow-hidden border border-[#20C997]/25 shadow-2xl shadow-[#061510]/60 bg-[#081C16]">
              <img
                src={GENERATED_ASSETS.heroLounge}
                alt="University students having a lively open-field campus adda on the green lawn"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-[#061510] via-[#061510]/70 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-[#F4FFF9]">
                <div className="text-xs font-semibold tracking-wide text-[#20C997]">
                  Campus Adda · {siteSettings.tagline}
                </div>
                <p className="mt-1 font-display text-lg sm:text-xl font-semibold leading-snug">
                  Open-field campus conversations &amp; live lounges, anytime.
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2.5 text-xs text-[#91A89D]">
                  <span>Join hiddenly in one click</span>
                  <span aria-hidden="true">·</span>
                  <span>Campus &amp; Global rooms</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Featured Community Rooms (Live Firestore) */}
      <section id="explore" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 border-t border-[#061510]/10 dark:border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#061510] dark:text-[#F4FFF9]">
              Featured Community Rooms
            </h2>
            <p className="mt-2 text-sm sm:text-base text-[#4A6659] dark:text-[#91A89D]">
              Step directly into live moderated lounges across Bangladesh and worldwide.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateChat()}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#129E75] dark:text-[#20C997] hover:underline whitespace-nowrap shrink-0"
          >
            View all rooms
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {roomsLoading ? (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-64 rounded-2xl border border-[#061510]/10 dark:border-white/10 bg-white/50 dark:bg-[#081C16]/60 animate-pulse"
              />
            ))}
          </div>
        ) : rooms.length === 0 ? (
          <div className="mt-8 rounded-2xl glass-panel p-8 text-center">
            <MessageSquare className="mx-auto h-9 w-9 text-[#20C997]" />
            <h3 className="mt-3 font-display text-lg font-semibold">No community rooms created yet</h3>
            <p className="mt-1.5 text-sm text-[#4A6659] dark:text-[#91A89D] max-w-md mx-auto">
              Community rooms are managed live from Firestore. Once an administrator creates or initializes rooms, they appear here in real time.
            </p>
            {isAdmin && (
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedStarterRooms}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#20C997] px-5 py-2.5 text-sm font-semibold text-[#061510] hover:bg-[#1bb587]"
              >
                {seeding ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Initialize Starter Community Rooms
              </button>
            )}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {rooms.slice(0, 6).map((room) => (
              <button
                type="button"
                key={room.id}
                onClick={() => onNavigateChat(room.id)}
                className="group text-left rounded-2xl glass-panel overflow-hidden shadow-sm dark:shadow-[0_8px_24px_rgba(0,0,0,0.24)] transition-all duration-300 ease-out hover:-translate-y-1 hover:scale-[1.015] hover:border-[#20C997]/45 hover:shadow-[0_18px_36px_-10px_rgba(6,21,16,0.16),0_0_0_1px_rgba(32,201,151,0.18)] dark:hover:shadow-[0_20px_42px_-12px_rgba(0,0,0,0.58),0_0_24px_-6px_rgba(32,201,151,0.2)] active:scale-[0.995] flex flex-col"
              >
                <div className="relative h-40 w-full overflow-hidden bg-[#081C16]">
                  <img
                    src={room.coverImage || GENERATED_ASSETS.defaultCover}
                    alt={room.name}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-400 ease-out group-hover:scale-[1.06]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#061510]/90 via-[#061510]/30 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-[#F4FFF9]/90">
                    <span className="capitalize">{room.category}</span>
                    <span className="font-mono-nums">
                      {room.memberCount} joined · {room.minAge}+
                    </span>
                  </div>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#061510] dark:text-[#F4FFF9] group-hover:text-[#129E75] dark:group-hover:text-[#20C997] transition-colors">
                      {room.name}
                    </h3>
                    <p className="mt-1.5 text-sm text-[#4A6659] dark:text-[#91A89D] line-clamp-2">
                      {room.description}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-[#061510]/8 dark:border-white/8 flex items-center justify-between text-xs text-[#4A6659] dark:text-[#91A89D]">
                    <span>{room.language}</span>
                    <span className="font-semibold text-[#129E75] dark:text-[#20C997] inline-flex items-center gap-1 transition-transform duration-200 group-hover:translate-x-0.5">
                      Open room <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 3. Popular Discussion Topics */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 border-t border-[#061510]/10 dark:border-white/10">
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
          Popular Discussion Topics
        </h2>
        <p className="mt-2 text-sm sm:text-base text-[#4A6659] dark:text-[#91A89D]">
          Jump straight into rooms organized by region, language, and shared interests.
        </p>

        <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {TOPICS.map((topic) => (
            <button
              type="button"
              key={topic.category}
              onClick={() => onNavigateChat(undefined, topic.category)}
              className="text-left rounded-2xl glass-panel p-5 hover:border-[#20C997]/40 transition-colors"
            >
              <div className="font-display text-base font-semibold text-[#061510] dark:text-[#F4FFF9]">
                {topic.title}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4A6659] dark:text-[#91A89D]">
                {topic.subtitle}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* 4. Platform Features */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 border-t border-[#061510]/10 dark:border-white/10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-4">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              Built for real-time connection across every screen
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#4A6659] dark:text-[#91A89D] leading-relaxed">
              Every profile change, room count, message, and theme preference synchronizes live through Cloud Firestore.
            </p>
          </div>
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="rounded-2xl glass-panel p-6">
              <Globe2 className="h-5 w-5 text-[#20C997]" />
              <h3 className="mt-3 font-display text-lg font-semibold">01. Live Cloud Synchronization</h3>
              <p className="mt-2 text-sm text-[#4A6659] dark:text-[#91A89D] leading-relaxed">
                Update your profile photo on Android and watch it refresh on your laptop immediately with zero page reloads.
              </p>
            </div>
            <div className="rounded-2xl glass-panel p-6">
              <Users className="h-5 w-5 text-[#FF607A]" />
              <h3 className="mt-3 font-display text-lg font-semibold">02. Shareable Identity Links</h3>
              <p className="mt-2 text-sm text-[#4A6659] dark:text-[#91A89D] leading-relaxed">
                Claim your unique handle at dcustranger.bd/profile/username and control public or private visibility anytime.
              </p>
            </div>
            <div className="rounded-2xl glass-panel p-6">
              <Shield className="h-5 w-5 text-[#20C997]" />
              <h3 className="mt-3 font-display text-lg font-semibold">03. Age-Safe Moderation</h3>
              <p className="mt-2 text-sm text-[#4A6659] dark:text-[#91A89D] leading-relaxed">
                Verified accounts, automated spam filtering, confidential reporting, and instant user blocking protect every lounge.
              </p>
            </div>
            <div className="rounded-2xl glass-panel p-6">
              <Lock className="h-5 w-5 text-[#FF607A]" />
              <h3 className="mt-3 font-display text-lg font-semibold">04. Strict Privacy Boundaries</h3>
              <p className="mt-2 text-sm text-[#4A6659] dark:text-[#91A89D] leading-relaxed">
                Private account credentials and blocklists remain isolated in secured user records—never exposed via public links.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Community Guidelines & FAQ */}
      <section id="guidelines" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 border-t border-[#061510]/10 dark:border-white/10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Community Guidelines
            </h2>
            <p className="mt-2 text-sm text-[#4A6659] dark:text-[#91A89D]">
              Clear standards keep dcustranger welcoming for members in Bangladesh and worldwide.
            </p>
            <ol className="mt-6 space-y-4">
              {siteSettings.guidelines.map((rule, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3.5 text-sm text-[#4A6659] dark:text-[#91A89D] leading-relaxed"
                >
                  <span className="font-mono-nums font-semibold text-[#129E75] dark:text-[#20C997] mt-0.5">
                    0{idx + 1}.
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ol>
          </div>

          <div id="faq" className="lg:col-span-7">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Frequently Asked Questions
            </h2>
            <div className="mt-6 divide-y divide-[#061510]/10 dark:divide-white/10 rounded-2xl glass-panel">
              {siteSettings.faqs.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={idx} className="p-5">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 text-left"
                    >
                      <span className="font-display text-base font-semibold text-[#061510] dark:text-[#F4FFF9]">
                        {faq.question}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#91A89D] transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#20C997]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-3 text-sm leading-relaxed text-[#4A6659] dark:text-[#91A89D]">
                        {faq.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
