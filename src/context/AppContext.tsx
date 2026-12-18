import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { ADMIN_BOOTSTRAP_HASHES, DEFAULT_SITE_SETTINGS } from '../lib/constants';
import type {
  Announcement,
  ChatRoom,
  PresenceSession,
  ReportReason,
  SiteSettings,
  UserAccount,
  UserBlock,
  UserNotification,
  UserPreferences,
  UserProfile,
} from '../types/app';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface ActiveParticipant {
  uid: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  campusName?: string;
  session?: string;
  isGuest: boolean;
  preferences: UserPreferences;
}

interface OnboardingPayload {
  displayName: string;
  username: string;
  birthYear: number;
  campusName: string;
  subject: string;
  session: string;
  country: string;
  preferredLanguage: string;
  bio: string;
  interests: string[];
  isPublic: boolean;
  avatarUrl?: string;
  coverUrl?: string;
}

interface GuestSession {
  uid: string;
  displayName: string;
  campusName?: string;
  session?: string;
  preferences: UserPreferences;
  blocked: Array<{ uid: string; username?: string; displayName?: string }>;
}

const GUEST_STORAGE_KEY = 'dcustranger_hidden_session_v1';

function loadOrCreateGuestSession(): GuestSession {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GuestSession;
      if (parsed && typeof parsed.uid === 'string' && parsed.uid.startsWith('guest_')) {
        return {
          uid: parsed.uid,
          displayName: parsed.displayName || 'Hidden Guest',
          campusName: parsed.campusName || '',
          session: parsed.session || '',
          preferences: parsed.preferences || {
            theme: 'dark',
            accent: 'emerald',
            soundEnabled: true,
            browserNotifications: false,
            messageNotifications: true,
            communityNotifications: true,
            language: 'Bengali & English',
            country: 'Bangladesh',
            messagePermission: 'community',
          },
          blocked: Array.isArray(parsed.blocked) ? parsed.blocked : [],
        };
      }
    }
  } catch {
    // ignore storage read error
  }
  const suffix = Math.random().toString(36).slice(2, 8);
  const created: GuestSession = {
    uid: `guest_${Date.now().toString(36)}_${suffix}`,
    displayName: `Hidden Guest ${suffix.slice(0, 3).toUpperCase()}`,
    preferences: {
      theme: 'dark',
      accent: 'emerald',
      soundEnabled: true,
      browserNotifications: false,
      messageNotifications: true,
      communityNotifications: true,
      language: 'Bengali & English',
      country: 'Bangladesh',
      messagePermission: 'community',
    },
    blocked: [],
  };
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(created));
  } catch {
    // ignore
  }
  return created;
}

interface AppContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  accountLoading: boolean;
  userAccount: UserAccount | null;
  userProfile: UserProfile | null;
  activeParticipant: ActiveParticipant;
  isAdmin: boolean;
  isModerator: boolean;
  needsVerification: boolean;
  needsOnboarding: boolean;
  needsAcademicDetails: boolean;
  isSuspended: boolean;
  onlineUsers: PresenceSession[];
  onlineCount: number;
  rooms: ChatRoom[];
  roomsLoading: boolean;
  siteSettings: SiteSettings;
  announcements: Announcement[];
  blocks: UserBlock[];
  blockedIds: Set<string>;
  notifications: UserNotification[];
  theme: 'dark' | 'light';
  accent: 'emerald' | 'coral';
  toasts: ToastItem[];
  pushToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  checkUsernameAvailable: (username: string) => Promise<boolean>;
  completeOnboarding: (payload: OnboardingPayload) => Promise<void>;
  updateMyProfile: (updates: Partial<OnboardingPayload>) => Promise<void>;
  updateGuestAlias: (alias: string) => void;
  updatePreferences: (prefs: Partial<UserPreferences>) => Promise<void>;
  blockUser: (targetUid: string, username?: string, displayName?: string) => Promise<void>;
  unblockUser: (targetUid: string) => Promise<void>;
  submitReport: (params: {
    targetType: 'profile' | 'message' | 'room';
    targetId: string;
    targetUserId?: string;
    roomId?: string;
    reason: ReportReason;
    details?: string;
    contentSnapshot?: string;
  }) => Promise<void>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  setPresenceRoom: (roomId: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [accountLoading, setAccountLoading] = useState(false);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isBootstrapAdmin, setIsBootstrapAdmin] = useState(false);
  const [hasAdminDoc, setHasAdminDoc] = useState(false);
  const [adminDocRole, setAdminDocRole] = useState<'admin' | 'moderator' | null>(null);

  const [guestSession, setGuestSession] = useState<GuestSession>(() => loadOrCreateGuestSession());
  const [rawPresenceDocs, setRawPresenceDocs] = useState<PresenceSession[]>([]);
  const [presenceNow, setPresenceNow] = useState(() => Date.now());
  const prevPresenceUidRef = useRef<string | null>(null);
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [blocks, setBlocks] = useState<UserBlock[]>([]);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [currentPresenceRoom, setCurrentPresenceRoom] = useState<string>('');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [localTheme, setLocalTheme] = useState<'dark' | 'light'>(
    () => guestSession.preferences.theme || 'dark'
  );
  const [localAccent, setLocalAccent] = useState<'emerald' | 'coral'>(
    () => guestSession.preferences.accent || 'emerald'
  );

  const persistGuestSession = useCallback((updater: (prev: GuestSession) => GuestSession) => {
    setGuestSession((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const pushToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // 1. Auth State Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setIsBootstrapAdmin(false);
      if (user) {
        setAccountLoading(true);
        if (user.email && user.emailVerified && typeof crypto !== 'undefined' && crypto.subtle) {
          const encoded = new TextEncoder().encode(user.email.trim().toLowerCase());
          crypto.subtle
            .digest('SHA-256', encoded)
            .then((buf) => {
              const hex = Array.from(new Uint8Array(buf))
                .map((b) => b.toString(16).padStart(2, '0'))
                .join('');
              if (ADMIN_BOOTSTRAP_HASHES.includes(hex)) {
                setIsBootstrapAdmin(true);
              }
            })
            .catch(() => {});
        }
      } else {
        setAccountLoading(false);
        setUserAccount(null);
        setUserProfile(null);
        setHasAdminDoc(false);
        setAdminDocRole(null);
        setBlocks([]);
        setNotifications([]);
      }
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const uid = firebaseUser?.uid || null;

  // 2. Public Site Settings listener
  useEffect(() => {
    const ref = doc(db, 'siteSettings', 'global');
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as SiteSettings;
          setSiteSettings({
            ...DEFAULT_SITE_SETTINGS,
            ...data,
            maintenanceMode: false,
            logoUrl: data.logoUrl || DEFAULT_SITE_SETTINGS.logoUrl,
            faqs: Array.isArray(data.faqs) ? data.faqs : DEFAULT_SITE_SETTINGS.faqs,
            guidelines: Array.isArray(data.guidelines)
              ? data.guidelines
              : DEFAULT_SITE_SETTINGS.guidelines,
          });
        } else {
          setSiteSettings({ ...DEFAULT_SITE_SETTINGS, maintenanceMode: false });
        }
      },
      (err) => {
        console.warn('Site settings listener error:', err);
      }
    );
    return unsub;
  }, []);

  // 3. Public Active Announcements listener
  useEffect(() => {
    const q = query(
      collection(db, 'announcements'),
      where('isActive', '==', true),
      limit(10)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setAnnouncements(list);
      },
      (err) => console.warn('Announcements listener error:', err)
    );
    return unsub;
  }, []);

  // 4. Live Presence listener + real-time 10s staleness pruning (60s heartbeat window)
  useEffect(() => {
    const q = query(collection(db, 'presence'), where('status', '==', 'online'), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setPresenceNow(Date.now());
        setRawPresenceDocs(snap.docs.map((d) => d.data() as PresenceSession));
      },
      (err) => console.warn('Presence listener error:', err)
    );
    const pruneTimer = window.setInterval(() => setPresenceNow(Date.now()), 10_000);
    return () => {
      unsub();
      window.clearInterval(pruneTimer);
    };
  }, []);

  const onlineUsers = useMemo(
    () =>
      rawPresenceDocs.filter((p) => {
        if (!p.lastSeen) return true;
        return presenceNow - p.lastSeen.toMillis() < 60_000;
      }),
    [rawPresenceDocs, presenceNow]
  );

  // 5. Public Community Rooms listener
  useEffect(() => {
    const q = query(collection(db, 'chatRooms'), where('isPublic', '==', true), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatRoom, 'id'>) }))
          .filter((r) => r.status === 'active')
          .sort((a, b) => (b.memberCount || 0) - (a.memberCount || 0));
        setRooms(list);
        setRoomsLoading(false);
      },
      (err) => {
        setRoomsLoading(false);
        console.warn('Rooms listener error:', err);
      }
    );
    return unsub;
  }, []);

  // 6. Authenticated User Account, Profile, Admin Role, Blocks & Notifications listeners
  useEffect(() => {
    if (!authReady || !uid) return;
    setAccountLoading(true);

    let gotUser = false;
    let gotProfile = false;
    const maybeDone = () => {
      if (gotUser && gotProfile) setAccountLoading(false);
    };

    const unsubUser = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        gotUser = true;
        if (snap.exists()) {
          const data = snap.data() as UserAccount;
          setUserAccount(data);
          if (data.preferences?.theme) setLocalTheme(data.preferences.theme);
          if (data.preferences?.accent) setLocalAccent(data.preferences.accent);
        } else {
          setUserAccount(null);
        }
        maybeDone();
      },
      (err) => {
        gotUser = true;
        maybeDone();
        console.warn('User account listener error:', err);
      }
    );

    const unsubProfile = onSnapshot(
      doc(db, 'profiles', uid),
      (snap) => {
        gotProfile = true;
        setUserProfile(snap.exists() ? (snap.data() as UserProfile) : null);
        maybeDone();
      },
      (err) => {
        gotProfile = true;
        maybeDone();
        console.warn('User profile listener error:', err);
      }
    );

    const unsubAdmin = onSnapshot(
      doc(db, 'admins', uid),
      (snap) => {
        if (snap.exists()) {
          setHasAdminDoc(true);
          setAdminDocRole((snap.data().role as 'admin' | 'moderator') || 'moderator');
        } else {
          setHasAdminDoc(false);
          setAdminDocRole(null);
        }
      },
      () => {
        setHasAdminDoc(false);
        setAdminDocRole(null);
      }
    );

    const unsubBlocks = onSnapshot(
      query(collection(db, 'blocks'), where('blockerId', '==', uid), limit(100)),
      (snap) => {
        setBlocks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserBlock, 'id'>) })));
      },
      (err) => console.warn('Blocks listener error:', err)
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('recipientId', '==', uid), limit(30)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<UserNotification, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setNotifications(list);
      },
      (err) => console.warn('Notifications listener error:', err)
    );

    return () => {
      unsubUser();
      unsubProfile();
      unsubAdmin();
      unsubBlocks();
      unsubNotifs();
    };
  }, [authReady, uid]);

  // Unified active participant (Signed-in Member OR Hidden Guest)
  const activeParticipant: ActiveParticipant = useMemo(() => {
    if (firebaseUser && userProfile && userAccount) {
      return {
        uid: firebaseUser.uid,
        displayName: userProfile.displayName,
        username: userProfile.username,
        avatarUrl: userProfile.avatarUrl || '',
        campusName: userProfile.campusName || '',
        session: userProfile.session || '',
        isGuest: false,
        preferences: userAccount.preferences || {},
      };
    }
    return {
      uid: guestSession.uid,
      displayName: guestSession.displayName,
      username: 'hidden_guest',
      avatarUrl: '',
      campusName: guestSession.campusName || '',
      session: guestSession.session || '',
      isGuest: true,
      preferences: guestSession.preferences,
    };
  }, [firebaseUser, userProfile, userAccount, guestSession]);

  // 7. Real-Time Presence Heartbeat for BOTH verified members and hidden guests
  useEffect(() => {
    if (!authReady) return;
    // Do not write transient guest presence while a signed-in account's profile is still loading
    if (firebaseUser && accountLoading) return;

    const pUid = activeParticipant.uid;
    const pName = activeParticipant.displayName;
    const pUser = activeParticipant.username;

    // Clean up previous identity's presence document when switching between Guest <-> Member
    if (prevPresenceUidRef.current && prevPresenceUidRef.current !== pUid) {
      deleteDoc(doc(db, 'presence', prevPresenceUidRef.current)).catch(() => {});
    }
    prevPresenceUidRef.current = pUid;

    const writePresence = (status: 'online' | 'away' | 'offline') => {
      if (status === 'offline' && pUid.startsWith('guest_')) {
        deleteDoc(doc(db, 'presence', pUid)).catch(() => {});
        return;
      }
      setDoc(doc(db, 'presence', pUid), {
        uid: pUid,
        displayName: pName.slice(0, 60),
        username: pUser.slice(0, 24),
        status,
        currentRoomId: currentPresenceRoom || '',
        lastSeen: serverTimestamp(),
      }).catch(() => {});
    };

    writePresence('online');
    const interval = window.setInterval(() => writePresence('online'), 20_000);

    const handleVisibility = () => {
      writePresence(document.visibilityState === 'hidden' ? 'away' : 'online');
    };
    const handleUnload = () => {
      writePresence('offline');
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [
    authReady,
    firebaseUser,
    accountLoading,
    activeParticipant.uid,
    activeParticipant.displayName,
    activeParticipant.username,
    currentPresenceRoom,
  ]);

  // 8. Sync Theme & Accent to <html> element
  useEffect(() => {
    const root = document.documentElement;
    if (localTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-accent', localAccent);
  }, [localTheme, localAccent]);

  const isAdmin = useMemo(() => {
    if (!firebaseUser) return false;
    if (isBootstrapAdmin && firebaseUser.emailVerified) return true;
    return hasAdminDoc && adminDocRole === 'admin';
  }, [firebaseUser, isBootstrapAdmin, hasAdminDoc, adminDocRole]);

  const isModerator = useMemo(() => {
    if (isAdmin) return true;
    return !!firebaseUser && hasAdminDoc && adminDocRole === 'moderator';
  }, [isAdmin, firebaseUser, hasAdminDoc, adminDocRole]);

  const needsVerification = false;
  const needsOnboarding = !!firebaseUser && !accountLoading && !userProfile;
  const needsAcademicDetails =
    !!firebaseUser &&
    !accountLoading &&
    !!userProfile &&
    (!userProfile.campusName?.trim() || !userProfile.subject?.trim() || !userProfile.session?.trim());
  const isSuspended = userAccount?.accountStatus === 'suspended';

  const effectiveBlocks: UserBlock[] = useMemo(() => {
    if (!activeParticipant.isGuest) return blocks;
    return guestSession.blocked.map((b) => ({
      id: `${guestSession.uid}_${b.uid}`,
      blockerId: guestSession.uid,
      blockedId: b.uid,
      blockedUsername: b.username,
      blockedDisplayName: b.displayName,
      createdAt: null,
    }));
  }, [activeParticipant.isGuest, blocks, guestSession]);

  const blockedIds = useMemo(
    () => new Set(effectiveBlocks.map((b) => b.blockedId)),
    [effectiveBlocks]
  );

  // Auth Methods
  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async (email: string, password: string, displayName: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 60) });
  };

  const sendPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const changePassword = async (newPassword: string) => {
    if (!auth.currentUser) throw new Error('Not signed in.');
    await updatePassword(auth.currentUser, newPassword);
  };

  const logout = async () => {
    if (uid) {
      await setDoc(
        doc(db, 'presence', uid),
        {
          uid,
          displayName: userProfile?.displayName || firebaseUser?.displayName || 'Member',
          username: userProfile?.username || '',
          status: 'offline',
          currentRoomId: '',
          lastSeen: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    }
    await signOut(auth);
  };

  const checkUsernameAvailable = async (username: string): Promise<boolean> => {
    const clean = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(clean)) return false;
    const snap = await getDoc(doc(db, 'usernames', clean));
    if (!snap.exists()) return true;
    return snap.data().uid === uid;
  };

  const completeOnboarding = async (payload: OnboardingPayload) => {
    if (!firebaseUser) throw new Error('Authentication required.');
    const cleanUsername = payload.username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
      throw new Error('Username must be 3–24 characters using letters, numbers, or underscores.');
    }
    const currentYear = new Date().getFullYear();
    const age = currentYear - payload.birthYear;
    if (age < 13) {
      throw new Error('You must be at least 13 years old to join dcustranger.');
    }

    const usernameRef = doc(db, 'usernames', cleanUsername);
    const userRef = doc(db, 'users', firebaseUser.uid);
    const profileRef = doc(db, 'profiles', firebaseUser.uid);

    const [uSnap, userSnap, profileSnap] = await Promise.all([
      getDoc(usernameRef),
      getDoc(userRef),
      getDoc(profileRef),
    ]);
    if (uSnap.exists() && uSnap.data().uid !== firebaseUser.uid) {
      throw new Error('This username is already claimed. Please pick another.');
    }

    const batch = writeBatch(db);
    if (!uSnap.exists()) {
      batch.set(usernameRef, {
        uid: firebaseUser.uid,
        username: cleanUsername,
        createdAt: serverTimestamp(),
      });
    }

    const cleanDisplayName = payload.displayName.trim().slice(0, 60);
    const cleanCampus = payload.campusName.trim().slice(0, 120);
    const cleanSubject = payload.subject.trim().slice(0, 100);
    const cleanSession = payload.session.trim().slice(0, 40);
    const cleanInterests = payload.interests
      .slice(0, 10)
      .map((s) => s.trim().slice(0, 40))
      .filter(Boolean);
    const prefs = {
      theme: localTheme,
      accent: localAccent,
      soundEnabled: true,
      browserNotifications: false,
      messageNotifications: true,
      communityNotifications: true,
      language: payload.preferredLanguage.slice(0, 50),
      country: payload.country.slice(0, 80),
      messagePermission: 'community',
    };

    if (!userSnap.exists()) {
      batch.set(userRef, {
        uid: firebaseUser.uid,
        email: (firebaseUser.email || 'member@dcustranger.bd').slice(0, 254),
        displayName: cleanDisplayName,
        username: cleanUsername,
        birthYear: payload.birthYear,
        campusName: cleanCampus,
        subject: cleanSubject,
        session: cleanSession,
        isAdultVerified: age >= 18,
        role: 'member',
        accountStatus: 'active',
        preferences: prefs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(userRef, {
        displayName: cleanDisplayName,
        username: cleanUsername,
        birthYear: payload.birthYear,
        campusName: cleanCampus,
        subject: cleanSubject,
        session: cleanSession,
        isAdultVerified: age >= 18,
        preferences: prefs,
        updatedAt: serverTimestamp(),
      });
    }

    if (!profileSnap.exists()) {
      batch.set(profileRef, {
        uid: firebaseUser.uid,
        username: cleanUsername,
        displayName: cleanDisplayName,
        bio: payload.bio.trim().slice(0, 500),
        campusName: cleanCampus,
        subject: cleanSubject,
        session: cleanSession,
        avatarUrl: (payload.avatarUrl || '').slice(0, 300000),
        coverUrl: (payload.coverUrl || '').slice(0, 300000),
        country: payload.country.trim().slice(0, 80),
        preferredLanguage: payload.preferredLanguage.trim().slice(0, 60),
        interests: cleanInterests,
        isPublic: payload.isPublic,
        accountStatus: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(profileRef, {
        username: cleanUsername,
        displayName: cleanDisplayName,
        bio: payload.bio.trim().slice(0, 500),
        campusName: cleanCampus,
        subject: cleanSubject,
        session: cleanSession,
        avatarUrl: (payload.avatarUrl || '').slice(0, 300000),
        coverUrl: (payload.coverUrl || '').slice(0, 300000),
        country: payload.country.trim().slice(0, 80),
        preferredLanguage: payload.preferredLanguage.trim().slice(0, 60),
        interests: cleanInterests,
        isPublic: payload.isPublic,
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `profiles/${firebaseUser.uid}`);
    }
  };

  const updateMyProfile = async (updates: Partial<OnboardingPayload>) => {
    if (!firebaseUser || !userAccount || !userProfile) throw new Error('Profile not ready.');
    const oldUsername = userProfile.username;
    const nextUsername = updates.username
      ? updates.username.trim().toLowerCase()
      : oldUsername;

    if (nextUsername !== oldUsername) {
      if (!/^[a-z0-9_]{3,24}$/.test(nextUsername)) {
        throw new Error('Username must be 3–24 characters (a-z, 0-9, _).');
      }
      const available = await checkUsernameAvailable(nextUsername);
      if (!available) throw new Error('Username is already taken.');
    }

    const batch = writeBatch(db);
    if (nextUsername !== oldUsername) {
      batch.set(doc(db, 'usernames', nextUsername), {
        uid: firebaseUser.uid,
        username: nextUsername,
        createdAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'usernames', oldUsername));
    }

    const nextDisplayName = (updates.displayName ?? userProfile.displayName).trim().slice(0, 60);
    if (!nextDisplayName) throw new Error('Display name cannot be empty.');
    const nextCountry = (updates.country ?? userProfile.country).trim().slice(0, 80);
    const nextLang = (updates.preferredLanguage ?? userProfile.preferredLanguage).trim().slice(0, 60);
    const nextCampus = (updates.campusName ?? userProfile.campusName ?? '').trim().slice(0, 120);
    const nextSubject = (updates.subject ?? userProfile.subject ?? '').trim().slice(0, 100);
    const nextSession = (updates.session ?? userProfile.session ?? '').trim().slice(0, 40);

    batch.update(doc(db, 'profiles', firebaseUser.uid), {
      username: nextUsername,
      displayName: nextDisplayName,
      bio: (updates.bio ?? userProfile.bio).trim().slice(0, 500),
      campusName: nextCampus,
      subject: nextSubject,
      session: nextSession,
      avatarUrl: (updates.avatarUrl ?? userProfile.avatarUrl ?? '').slice(0, 300000),
      coverUrl: (updates.coverUrl ?? userProfile.coverUrl ?? '').slice(0, 300000),
      country: nextCountry,
      preferredLanguage: nextLang,
      interests: (updates.interests ?? userProfile.interests)
        .slice(0, 10)
        .map((s) => s.trim().slice(0, 40)),
      isPublic: updates.isPublic ?? userProfile.isPublic,
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', firebaseUser.uid), {
      displayName: nextDisplayName,
      username: nextUsername,
      campusName: nextCampus,
      subject: nextSubject,
      session: nextSession,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `profiles/${firebaseUser.uid}`);
    }
  };

  const updateGuestAlias = useCallback(
    (alias: string) => {
      const clean = alias.trim().slice(0, 40) || 'Hidden Guest';
      persistGuestSession((prev) => ({ ...prev, displayName: clean }));
    },
    [persistGuestSession]
  );

  const updatePreferences = async (prefs: Partial<UserPreferences>) => {
    if (prefs.theme) setLocalTheme(prefs.theme);
    if (prefs.accent) setLocalAccent(prefs.accent);

    const sanitized: Partial<UserPreferences> = { ...prefs };
    if (typeof sanitized.language === 'string') sanitized.language = sanitized.language.slice(0, 50);
    if (typeof sanitized.country === 'string') sanitized.country = sanitized.country.slice(0, 80);

    if (!firebaseUser || !userAccount) {
      persistGuestSession((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, ...sanitized },
      }));
      return;
    }

    const merged: UserPreferences = {
      ...userAccount.preferences,
      ...sanitized,
    };

    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        preferences: merged,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
    }
  };

  const blockUser = async (targetUid: string, username?: string, displayName?: string) => {
    if (targetUid === activeParticipant.uid) throw new Error('You cannot block yourself.');
    if (activeParticipant.isGuest || !firebaseUser) {
      persistGuestSession((prev) => ({
        ...prev,
        blocked: prev.blocked.some((b) => b.uid === targetUid)
          ? prev.blocked
          : [...prev.blocked, { uid: targetUid, username, displayName }],
      }));
      return;
    }
    const blockId = `${firebaseUser.uid}_${targetUid}`;
    try {
      await setDoc(doc(db, 'blocks', blockId), {
        blockerId: firebaseUser.uid,
        blockedId: targetUid,
        blockedUsername: (username || '').slice(0, 24),
        blockedDisplayName: (displayName || 'Member').slice(0, 60),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `blocks/${blockId}`);
    }
  };

  const unblockUser = async (targetUid: string) => {
    if (activeParticipant.isGuest || !firebaseUser) {
      persistGuestSession((prev) => ({
        ...prev,
        blocked: prev.blocked.filter((b) => b.uid !== targetUid),
      }));
      return;
    }
    const blockId = `${firebaseUser.uid}_${targetUid}`;
    try {
      await deleteDoc(doc(db, 'blocks', blockId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `blocks/${blockId}`);
    }
  };

  const submitReport: AppContextValue['submitReport'] = async (params) => {
    const reportRef = doc(collection(db, 'reports'));
    try {
      await setDoc(reportRef, {
        reporterId: activeParticipant.uid,
        targetType: params.targetType,
        targetId: params.targetId,
        targetUserId: (params.targetUserId || '').slice(0, 128),
        roomId: (params.roomId || '').slice(0, 128),
        reason: params.reason,
        details: (params.details || '').trim().slice(0, 1000),
        contentSnapshot: (params.contentSnapshot || '').slice(0, 1500),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reports/${reportRef.id}`);
    }
  };

  const markNotificationRead = async (notificationId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
    }
  };

  return (
    <AppContext.Provider
      value={{
        firebaseUser,
        authReady,
        accountLoading,
        userAccount,
        userProfile,
        activeParticipant,
        isAdmin,
        isModerator,
        needsVerification,
        needsOnboarding,
        needsAcademicDetails,
        isSuspended,
        onlineUsers,
        onlineCount: onlineUsers.length,
        rooms,
        roomsLoading,
        siteSettings,
        announcements,
        blocks: effectiveBlocks,
        blockedIds,
        notifications,
        theme: localTheme,
        accent: localAccent,
        toasts,
        pushToast,
        dismissToast,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendPasswordReset,
        changePassword,
        logout,
        checkUsernameAvailable,
        completeOnboarding,
        updateMyProfile,
        updateGuestAlias,
        updatePreferences,
        blockUser,
        unblockUser,
        submitReport,
        markNotificationRead,
        setPresenceRoom: setCurrentPresenceRoom,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
