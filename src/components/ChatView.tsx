import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Edit3,
  EyeOff,
  Flag,
  Info,
  LogOut,
  MessageSquare,
  Search,
  Send,
  Settings,
  Smile,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { checkMessageSafety, GENERATED_ASSETS, QUICK_EMOJIS } from '../lib/constants';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { playMessageChime } from '../lib/sound';
import type { ChatMessage, RoomCategory, RoomMember, TypingStatus } from '../types/app';
import { Avatar } from './Avatar';
import { ReportModal } from './ReportModal';

interface ChatViewProps {
  initialRoomId?: string;
  initialCategory?: RoomCategory | 'all';
  onOpenAuth: (mode: 'login' | 'register') => void;
  onNavigateProfile: (username: string) => void;
  onNavigateSettings: () => void;
}

const CATEGORIES: Array<{ id: RoomCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All Rooms' },
  { id: 'bangladesh', label: 'Campus Adda' },
  { id: 'worldwide', label: 'Worldwide' },
  { id: 'topic', label: 'Topics' },
  { id: 'language', label: 'Languages' },
  { id: 'interest', label: 'Interests' },
];

export const ChatView: React.FC<ChatViewProps> = ({
  initialRoomId,
  initialCategory = 'all',
  onOpenAuth,
  onNavigateProfile,
  onNavigateSettings,
}) => {
  const {
    firebaseUser,
    authReady,
    userAccount,
    activeParticipant,
    isSuspended,
    rooms,
    roomsLoading,
    onlineUsers,
    blockedIds,
    blockUser,
    updateGuestAlias,
    setPresenceRoom,
    pushToast,
  } = useApp();

  const [selectedRoomId, setSelectedRoomId] = useState<string>(initialRoomId || '');
  const [categoryFilter, setCategoryFilter] = useState<RoomCategory | 'all'>(initialCategory);
  const [searchQuery, setSearchQuery] = useState('');
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [mobileShowRoomList, setMobileShowRoomList] = useState(!initialRoomId);

  const [isMember, setIsMember] = useState(false);
  const [checkingMembership, setCheckingMembership] = useState(false);
  const [joiningOrLeaving, setJoiningOrLeaving] = useState(false);
  const [guestAliasInput, setGuestAliasInput] = useState(activeParticipant.displayName);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [typingUsers, setTypingUsers] = useState<TypingStatus[]>([]);
  const [joinedRoomReads, setJoinedRoomReads] = useState<Record<string, number>>({});

  const [draft, setDraft] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [sending, setSending] = useState(false);
  const [lastSentAt, setLastSentAt] = useState(0);

  const [reportTarget, setReportTarget] = useState<{
    messageId: string;
    senderId: string;
    senderName: string;
    text: string;
  } | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const prevMessageCountRef = useRef<number>(0);

  useEffect(() => {
    setGuestAliasInput(activeParticipant.displayName);
  }, [activeParticipant.displayName]);

  useEffect(() => {
    if (initialRoomId) {
      setSelectedRoomId(initialRoomId);
      setMobileShowRoomList(false);
    }
  }, [initialRoomId]);

  useEffect(() => {
    if (initialCategory) setCategoryFilter(initialCategory);
  }, [initialCategory]);

  // Select Campus Adda or first active room on desktop if none chosen
  useEffect(() => {
    if (!selectedRoomId && rooms.length > 0) {
      setSelectedRoomId(rooms[0].id);
    }
  }, [selectedRoomId, rooms]);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) || null,
    [rooms, selectedRoomId]
  );

  // Sync presence currentRoomId
  useEffect(() => {
    setPresenceRoom(isMember && selectedRoomId ? selectedRoomId : '');
    return () => setPresenceRoom('');
  }, [isMember, selectedRoomId, setPresenceRoom]);

  // Track which rooms the current participant has joined for unread indicators
  useEffect(() => {
    if (!authReady || rooms.length === 0) return;
    let active = true;
    Promise.all(
      rooms.slice(0, 20).map(async (r) => {
        try {
          const snap = await getDoc(doc(db, 'chatRooms', r.id, 'members', activeParticipant.uid));
          if (snap.exists()) {
            const data = snap.data() as RoomMember;
            return [r.id, data.lastReadAt?.toMillis?.() || 0] as const;
          }
        } catch {
          // ignore
        }
        return null;
      })
    ).then((entries) => {
      if (!active) return;
      const map: Record<string, number> = {};
      for (const item of entries) {
        if (item) map[item[0]] = item[1];
      }
      setJoinedRoomReads(map);
    });
    return () => {
      active = false;
    };
  }, [authReady, activeParticipant.uid, rooms]);

  // Check & listen to membership in selectedRoomId
  useEffect(() => {
    if (!authReady || !selectedRoomId) {
      setIsMember(false);
      return;
    }
    setCheckingMembership(true);
    const memberRef = doc(db, 'chatRooms', selectedRoomId, 'members', activeParticipant.uid);
    const unsub = onSnapshot(
      memberRef,
      (snap) => {
        setIsMember(snap.exists());
        setCheckingMembership(false);
        if (snap.exists()) {
          const d = snap.data() as RoomMember;
          setJoinedRoomReads((prev) => ({
            ...prev,
            [selectedRoomId]: d.lastReadAt?.toMillis?.() || Date.now(),
          }));
        }
      },
      () => {
        setIsMember(false);
        setCheckingMembership(false);
      }
    );
    return unsub;
  }, [authReady, activeParticipant.uid, selectedRoomId]);

  // Listen to Messages, Members, and Typing when joined (or public youth room)
  useEffect(() => {
    if (!authReady || !selectedRoomId || !isMember) {
      setMessages([]);
      setMembers([]);
      setTypingUsers([]);
      return;
    }

    const msgQuery = query(
      collection(db, 'chatRooms', selectedRoomId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    prevMessageCountRef.current = 0;

    const unsubMsgs = onSnapshot(
      msgQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
          .reverse();

        const retentionMs =
          activeRoom && activeRoom.retentionHours > 0
            ? activeRoom.retentionHours * 3600 * 1000
            : 0;
        const now = Date.now();
        const filtered = retentionMs
          ? list.filter((m) => !m.createdAt || now - m.createdAt.toMillis() <= retentionMs)
          : list;

        if (
          prevMessageCountRef.current > 0 &&
          filtered.length > prevMessageCountRef.current
        ) {
          const latest = filtered[filtered.length - 1];
          if (
            latest &&
            latest.senderId !== activeParticipant.uid &&
            !blockedIds.has(latest.senderId)
          ) {
            if (activeParticipant.preferences?.soundEnabled !== false) {
              playMessageChime();
            }
            if (
              activeParticipant.preferences?.browserNotifications &&
              document.visibilityState === 'hidden' &&
              'Notification' in window &&
              Notification.permission === 'granted'
            ) {
              new Notification(`${latest.senderName} in ${activeRoom?.name || 'dcustranger'}`, {
                body: latest.text.slice(0, 120),
                icon: '/pwa-192x192.png',
              });
            }
          }
        }
        prevMessageCountRef.current = filtered.length;
        setMessages(filtered);

        updateDoc(doc(db, 'chatRooms', selectedRoomId, 'members', activeParticipant.uid), {
          lastReadAt: serverTimestamp(),
        }).catch(() => {});
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `chatRooms/${selectedRoomId}/messages`)
    );

    const unsubMembers = onSnapshot(
      query(collection(db, 'chatRooms', selectedRoomId, 'members'), limit(100)),
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as RoomMember));
      },
      (err) => console.warn('Room members listener error:', err)
    );

    const unsubTyping = onSnapshot(
      query(collection(db, 'chatRooms', selectedRoomId, 'typing'), limit(25)),
      (snap) => {
        const now = Date.now();
        const activeTypers = snap.docs
          .map((d) => d.data() as TypingStatus)
          .filter(
            (t) =>
              t.uid !== activeParticipant.uid &&
              t.isTyping &&
              (!t.updatedAt || now - t.updatedAt.toMillis() < 7000)
          );
        setTypingUsers(activeTypers);
      },
      (err) => console.warn('Typing listener error:', err)
    );

    return () => {
      unsubMsgs();
      unsubMembers();
      unsubTyping();
    };
  }, [
    authReady,
    activeParticipant.uid,
    activeParticipant.preferences?.soundEnabled,
    activeParticipant.preferences?.browserNotifications,
    selectedRoomId,
    isMember,
    activeRoom,
    blockedIds,
  ]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedRoomId]);

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rooms.filter((r) => {
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.language.toLowerCase().includes(q)
      );
    });
  }, [rooms, categoryFilter, searchQuery]);

  const visibleMessages = useMemo(
    () => messages.filter((m) => !blockedIds.has(m.senderId)),
    [messages, blockedIds]
  );

  const onlineUidSet = useMemo(() => new Set(onlineUsers.map((u) => u.uid)), [onlineUsers]);

  const handleJoinRoom = async () => {
    if (!activeRoom) return;
    if (isSuspended) {
      pushToast('Your account is currently suspended from joining rooms.', 'error');
      return;
    }

    if (activeRoom.minAge >= 18) {
      if (!firebaseUser) {
        onOpenAuth('login');
        pushToast('Sign in with an adult-verified account (18+) to enter this lounge.', 'info');
        return;
      }
      if (!userAccount?.isAdultVerified) {
        pushToast('This lounge is restricted to verified members aged 18 and above.', 'error');
        return;
      }
    }

    let finalName = activeParticipant.displayName;
    if (activeParticipant.isGuest && guestAliasInput.trim()) {
      finalName = guestAliasInput.trim().slice(0, 40);
      updateGuestAlias(finalName);
    }

    setJoiningOrLeaving(true);
    try {
      await runTransaction(db, async (tx) => {
        const roomRef = doc(db, 'chatRooms', activeRoom.id);
        const memberRef = doc(db, 'chatRooms', activeRoom.id, 'members', activeParticipant.uid);
        const roomSnap = await tx.get(roomRef);
        const memberSnap = await tx.get(memberRef);
        if (!roomSnap.exists()) throw new Error('Room no longer exists.');
        if (!memberSnap.exists()) {
          tx.set(memberRef, {
            uid: activeParticipant.uid,
            roomId: activeRoom.id,
            displayName: finalName,
            username: activeParticipant.username,
            avatarUrl: (activeParticipant.avatarUrl || '').slice(0, 300000),
            joinedAt: serverTimestamp(),
            lastReadAt: serverTimestamp(),
          });
          tx.update(roomRef, {
            memberCount: (roomSnap.data().memberCount || 0) + 1,
            updatedAt: serverTimestamp(),
          });
        }
      });
      pushToast(
        activeParticipant.isGuest
          ? `Joined ${activeRoom.name} hiddenly as ${finalName}.`
          : `Joined ${activeRoom.name}.`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `chatRooms/${activeRoom.id}/members`);
    } finally {
      setJoiningOrLeaving(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (!activeRoom) return;
    setJoiningOrLeaving(true);
    try {
      await runTransaction(db, async (tx) => {
        const roomRef = doc(db, 'chatRooms', activeRoom.id);
        const memberRef = doc(db, 'chatRooms', activeRoom.id, 'members', activeParticipant.uid);
        const typingRef = doc(db, 'chatRooms', activeRoom.id, 'typing', activeParticipant.uid);
        const roomSnap = await tx.get(roomRef);
        const memberSnap = await tx.get(memberRef);
        if (memberSnap.exists()) {
          tx.delete(memberRef);
          tx.delete(typingRef);
          if (roomSnap.exists()) {
            const nextCount = Math.max(0, (roomSnap.data().memberCount || 1) - 1);
            tx.update(roomRef, {
              memberCount: nextCount,
              updatedAt: serverTimestamp(),
            });
          }
        }
      });
      pushToast(`Left ${activeRoom.name}.`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `chatRooms/${activeRoom.id}/members`);
    } finally {
      setJoiningOrLeaving(false);
    }
  };

  const setTypingState = (isTyping: boolean) => {
    if (!selectedRoomId || !isMember) return;
    setDoc(doc(db, 'chatRooms', selectedRoomId, 'typing', activeParticipant.uid), {
      uid: activeParticipant.uid,
      displayName: activeParticipant.displayName,
      isTyping,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    if (val.trim().length > 0) {
      setTypingState(true);
      typingTimerRef.current = window.setTimeout(() => setTypingState(false), 3200);
    } else {
      setTypingState(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !isMember) return;
    if (isSuspended) {
      pushToast('Your account is suspended.', 'error');
      return;
    }

    const now = Date.now();
    if (now - lastSentAt < 1200) {
      pushToast('You are sending messages too quickly. Please wait a moment.', 'info');
      return;
    }

    const check = checkMessageSafety(draft);
    if (!check.ok) {
      pushToast(check.reason || 'Invalid message.', 'error');
      return;
    }

    const textToSend = draft.trim();
    setSending(true);
    setDraft('');
    setShowEmojiPicker(false);
    setTypingState(false);

    try {
      const msgRef = doc(collection(db, 'chatRooms', activeRoom.id, 'messages'));
      await setDoc(msgRef, {
        roomId: activeRoom.id,
        senderId: activeParticipant.uid,
        senderName: activeParticipant.displayName,
        senderUsername: activeParticipant.username,
        senderAvatar: (activeParticipant.avatarUrl || '').slice(0, 300000),
        text: textToSend,
        type: 'text',
        isEdited: false,
        isDeleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'chatRooms', activeRoom.id), {
        messageCount: (activeRoom.messageCount || 0) + 1,
        updatedAt: serverTimestamp(),
      });
      setLastSentAt(Date.now());
    } catch (err) {
      setDraft(textToSend);
      handleFirestoreError(err, OperationType.CREATE, `chatRooms/${activeRoom.id}/messages`);
    } finally {
      setSending(false);
    }
  };

  const handleSaveEdit = async (messageId: string) => {
    if (!activeRoom || activeParticipant.isGuest) return;
    const check = checkMessageSafety(editingText);
    if (!check.ok) {
      pushToast(check.reason || 'Invalid message.', 'error');
      return;
    }
    try {
      await updateDoc(doc(db, 'chatRooms', activeRoom.id, 'messages', messageId), {
        text: editingText.trim(),
        isEdited: true,
        updatedAt: serverTimestamp(),
      });
      setEditingMessageId(null);
      setEditingText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chatRooms/${activeRoom.id}/messages/${messageId}`);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!activeRoom || activeParticipant.isGuest) return;
    try {
      await updateDoc(doc(db, 'chatRooms', activeRoom.id, 'messages', messageId), {
        text: 'Message removed by author',
        isDeleted: true,
        updatedAt: serverTimestamp(),
      });
      pushToast('Message removed.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chatRooms/${activeRoom.id}/messages/${messageId}`);
    }
  };

  const formatTime = (ts: ChatMessage['createdAt']) => {
    if (!ts) return 'Just now';
    return ts.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="relative z-10 mx-auto max-w-7xl px-2 sm:px-6 lg:px-8 py-4 sm:py-6">
      <div className="flex h-[calc(100vh-148px)] md:h-[calc(100vh-120px)] min-h-[540px] rounded-2xl glass-panel overflow-hidden">
        {/* Left Sidebar: Rooms Directory */}
        <aside
          className={`${
            mobileShowRoomList ? 'flex' : 'hidden'
          } md:flex w-full md:w-80 lg:w-88 shrink-0 flex-col border-r border-[#061510]/10 dark:border-white/10`}
        >
          <div className="p-4 border-b border-[#061510]/10 dark:border-white/10">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">Community Rooms</h2>
              <span className="font-mono-nums text-xs text-[#4A6659] dark:text-[#91A89D]">
                {rooms.length} live
              </span>
            </div>

            <div className="relative mt-3">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#91A89D]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search rooms or languages..."
                className="w-full rounded-xl border border-[#061510]/10 dark:border-white/10 bg-white/60 dark:bg-[#061510]/80 pl-9 pr-3 py-2 text-sm focus:border-[#20C997] focus:outline-none"
              />
            </div>

            <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1">
              {CATEGORIES.map((cat) => (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    categoryFilter === cat.id
                      ? 'bg-[#20C997] text-[#061510]'
                      : 'text-[#4A6659] dark:text-[#91A89D] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#061510]/8 dark:divide-white/8">
            {roomsLoading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 rounded-xl bg-black/5 dark:bg-white/5 animate-pulse" />
                ))}
              </div>
            ) : filteredRooms.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#4A6659] dark:text-[#91A89D]">
                No matching rooms found.
              </div>
            ) : (
              filteredRooms.map((room) => {
                const isSelected = room.id === selectedRoomId;
                const lastRead = joinedRoomReads[room.id];
                const roomUpdated = room.updatedAt?.toMillis?.() || 0;
                const hasUnread =
                  typeof lastRead === 'number' &&
                  roomUpdated > lastRead + 1000 &&
                  !isSelected;

                return (
                  <button
                    type="button"
                    key={room.id}
                    onClick={() => {
                      setSelectedRoomId(room.id);
                      setMobileShowRoomList(false);
                    }}
                    className={`w-full text-left p-4 transition-colors flex items-start gap-3 ${
                      isSelected
                        ? 'bg-[#20C997]/10'
                        : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <img
                      src={room.coverImage || GENERATED_ASSETS.defaultCover}
                      alt={room.name}
                      referrerPolicy="no-referrer"
                      className="h-11 w-11 rounded-xl object-cover shrink-0 border border-white/10"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold truncate">
                          {room.name}
                        </span>
                        {hasUnread && (
                          <span className="h-2 w-2 rounded-full bg-[#FF607A] shrink-0" title="New messages" />
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-[#4A6659] dark:text-[#91A89D] truncate">
                        <span className="capitalize">
                          {room.category === 'bangladesh' ? 'Campus Adda' : room.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-nums">{room.memberCount} members</span>
                        {room.minAge >= 18 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#FF607A] font-medium">18+</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Main Chat Area */}
        <section
          className={`${
            mobileShowRoomList ? 'hidden' : 'flex'
          } md:flex flex-1 flex-col min-w-0`}
        >
          {!activeRoom ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <MessageSquare className="h-10 w-10 text-[#20C997]" />
              <h3 className="mt-4 font-display text-xl font-semibold">Select a community room</h3>
              <p className="mt-2 max-w-sm text-sm text-[#4A6659] dark:text-[#91A89D]">
                Choose Campus Adda or any topic lounge from the sidebar to join hiddenly and start chatting.
              </p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <header className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-[#061510]/10 dark:border-white/10">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowRoomList(true)}
                    aria-label="Back to room list"
                    className="md:hidden rounded-lg p-2 text-[#91A89D] hover:bg-white/5"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="min-w-0">
                    <h2 className="font-display text-base sm:text-lg font-semibold truncate">
                      {activeRoom.name}
                    </h2>
                    <div className="flex items-center gap-2 text-xs text-[#4A6659] dark:text-[#91A89D]">
                      <span className="font-mono-nums">
                        {isMember
                          ? `${members.filter((m) => onlineUidSet.has(m.uid)).length || 1} active`
                          : `${activeRoom.memberCount} members`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeRoom.language}</span>
                      {activeParticipant.isGuest && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#20C997] font-medium">Hidden Mode</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isMember && (
                    <button
                      type="button"
                      onClick={() => setShowInfoDrawer((v) => !v)}
                      title="Room info & members"
                      className="rounded-xl border border-[#061510]/10 dark:border-white/10 p-2 text-[#4A6659] dark:text-[#91A89D] hover:text-[#20C997]"
                    >
                      <Info className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onNavigateSettings}
                    title="Chat & appearance settings"
                    className="rounded-xl border border-[#061510]/10 dark:border-white/10 p-2 text-[#4A6659] dark:text-[#91A89D] hover:text-[#20C997]"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                  {isMember && (
                    <button
                      type="button"
                      disabled={joiningOrLeaving}
                      onClick={handleLeaveRoom}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF607A]/30 bg-[#FF607A]/10 px-3 py-2 text-xs font-semibold text-[#FF607A] hover:bg-[#FF607A]/20 whitespace-nowrap"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Leave Room</span>
                    </button>
                  )}
                </div>
              </header>

              {/* Direct Hidden Join Gate (No Forced Sign-In for Youth-Safe Public Rooms!) */}
              {checkingMembership ? (
                <div className="flex-1 flex items-center justify-center text-sm text-[#91A89D]">
                  Connecting to room...
                </div>
              ) : !isMember ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center">
                  <img
                    src={activeRoom.coverImage || GENERATED_ASSETS.defaultCover}
                    alt={activeRoom.name}
                    referrerPolicy="no-referrer"
                    className="h-36 w-full max-w-md rounded-2xl object-cover border border-white/10"
                  />
                  <h3 className="mt-5 font-display text-2xl font-semibold">{activeRoom.name}</h3>
                  <p className="mt-2 max-w-md text-sm text-[#4A6659] dark:text-[#91A89D]">
                    {activeRoom.description}
                  </p>
                  <div className="mt-3 text-xs text-[#91A89D]">
                    Language: {activeRoom.language} · Minimum Age: {activeRoom.minAge}+ ·{' '}
                    {activeRoom.retentionHours > 0
                      ? `${Math.round(activeRoom.retentionHours / 24)}-day retention`
                      : 'Persistent history'}
                  </div>

                  {activeRoom.minAge >= 18 && !userAccount?.isAdultVerified ? (
                    <div className="mt-5 space-y-3 max-w-md">
                      <div className="rounded-xl border border-[#FF607A]/30 bg-[#FF607A]/10 px-4 py-3 text-xs text-[#FF607A]">
                        This 18+ lounge requires a signed-in adult-verified account. All other rooms like Campus Adda can be joined hiddenly without signing in.
                      </div>
                      {!firebaseUser && (
                        <button
                          type="button"
                          onClick={() => onOpenAuth('login')}
                          className="rounded-xl border border-white/15 px-5 py-2.5 text-sm font-semibold hover:text-[#20C997]"
                        >
                          Sign In (Optional 18+ Verification)
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="mt-6 w-full max-w-sm space-y-3">
                      {activeParticipant.isGuest && (
                        <div className="text-left">
                          <label className="block text-xs font-medium text-[#4A6659] dark:text-[#91A89D] mb-1.5">
                            Hidden Display Nickname (no account needed)
                          </label>
                          <input
                            type="text"
                            maxLength={40}
                            value={guestAliasInput}
                            onChange={(e) => setGuestAliasInput(e.target.value)}
                            placeholder="Hidden Guest"
                            className="w-full rounded-xl border border-[#061510]/15 dark:border-white/15 bg-white/70 dark:bg-[#061510] px-3.5 py-2.5 text-sm focus:border-[#20C997] focus:outline-none"
                          />
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={joiningOrLeaving}
                        onClick={handleJoinRoom}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#20C997] px-6 py-3 text-sm font-semibold text-[#061510] hover:bg-[#1bb587] disabled:opacity-50"
                      >
                        {activeParticipant.isGuest ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Users className="h-4 w-4" />
                        )}
                        {joiningOrLeaving
                          ? 'Joining...'
                          : activeParticipant.isGuest
                          ? 'Join & Chat Hiddenly'
                          : 'Join Community Room'}
                      </button>

                      {activeParticipant.isGuest && (
                        <button
                          type="button"
                          onClick={() => onOpenAuth('login')}
                          className="w-full text-xs text-[#4A6659] dark:text-[#91A89D] hover:text-[#20C997] py-1"
                        >
                          Or sign in with a personal profile (optional)
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex-1 flex min-h-0">
                  {/* Messages Stream + Composer */}
                  <div className="flex-1 flex flex-col min-w-0">
                    <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                      {visibleMessages.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center py-12">
                          <MessageSquare className="h-8 w-8 text-[#20C997]/70" />
                          <p className="mt-3 text-sm font-medium">No messages yet</p>
                          <p className="mt-1 text-xs text-[#4A6659] dark:text-[#91A89D]">
                            Start the conversation with a warm hello!
                          </p>
                        </div>
                      ) : (
                        visibleMessages.map((msg) => {
                          const isMine = msg.senderId === activeParticipant.uid;
                          const isEditing = editingMessageId === msg.id;
                          const isGuestSender =
                            msg.senderId.startsWith('guest_') ||
                            msg.senderUsername === 'hidden_guest';

                          return (
                            <div
                              key={msg.id}
                              className={`group flex items-start gap-3 ${
                                isMine ? 'flex-row-reverse text-right' : ''
                              }`}
                            >
                              {isGuestSender ? (
                                <div className="shrink-0 mt-0.5" title="Hidden participant">
                                  <Avatar
                                    src={msg.senderAvatar}
                                    name={msg.senderName}
                                    size="sm"
                                    online={onlineUidSet.has(msg.senderId)}
                                  />
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onNavigateProfile(msg.senderUsername)}
                                  title={`View @${msg.senderUsername}`}
                                  className="shrink-0 mt-0.5"
                                >
                                  <Avatar
                                    src={msg.senderAvatar}
                                    name={msg.senderName}
                                    size="sm"
                                    online={onlineUidSet.has(msg.senderId)}
                                  />
                                </button>
                              )}

                              <div
                                className={`max-w-[78%] sm:max-w-[68%] flex flex-col ${
                                  isMine ? 'items-end' : 'items-start'
                                }`}
                              >
                                <div
                                  className={`flex items-center gap-2 text-xs text-[#4A6659] dark:text-[#91A89D] mb-1 ${
                                    isMine ? 'flex-row-reverse' : ''
                                  }`}
                                >
                                  {isGuestSender ? (
                                    <span className="font-semibold text-[#061510] dark:text-[#F4FFF9]">
                                      {msg.senderName}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => onNavigateProfile(msg.senderUsername)}
                                      className="font-semibold text-[#061510] dark:text-[#F4FFF9] hover:text-[#20C997]"
                                    >
                                      {msg.senderName}
                                    </button>
                                  )}
                                  <span className="font-mono-nums text-[11px]">
                                    {formatTime(msg.createdAt)}
                                  </span>
                                  {msg.isEdited && !msg.isDeleted && (
                                    <span className="text-[10px] opacity-75">edited</span>
                                  )}
                                </div>

                                {isEditing ? (
                                  <div className="flex items-center gap-2 w-full">
                                    <input
                                      type="text"
                                      value={editingText}
                                      onChange={(e) => setEditingText(e.target.value)}
                                      maxLength={1500}
                                      className="rounded-xl border border-[#20C997] bg-[#061510] px-3 py-2 text-sm text-[#F4FFF9] focus:outline-none min-w-[200px]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleSaveEdit(msg.id)}
                                      className="rounded-lg bg-[#20C997] px-3 py-1.5 text-xs font-semibold text-[#061510]"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingMessageId(null)}
                                      className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <div
                                    className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words text-left ${
                                      msg.isDeleted
                                        ? 'border border-white/10 bg-transparent italic text-[#91A89D]'
                                        : isMine
                                        ? 'bg-[#20C997] text-[#061510] font-medium'
                                        : 'border border-[#061510]/10 dark:border-white/10 bg-white/80 dark:bg-[#061510]/90 text-[#061510] dark:text-[#F4FFF9]'
                                    }`}
                                  >
                                    {msg.text}
                                  </div>
                                )}

                                {!msg.isDeleted && !isEditing && (
                                  <div
                                    className={`mt-1 flex items-center gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity ${
                                      isMine ? 'flex-row-reverse' : ''
                                    }`}
                                  >
                                    {isMine && !activeParticipant.isGuest ? (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingMessageId(msg.id);
                                            setEditingText(msg.text);
                                          }}
                                          title="Edit message"
                                          className="text-[#91A89D] hover:text-[#20C997] p-1"
                                        >
                                          <Edit3 className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteMessage(msg.id)}
                                          title="Delete message"
                                          className="text-[#91A89D] hover:text-[#FF607A] p-1"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </>
                                    ) : !isMine ? (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setReportTarget({
                                              messageId: msg.id,
                                              senderId: msg.senderId,
                                              senderName: msg.senderName,
                                              text: msg.text,
                                            })
                                          }
                                          title="Report message"
                                          className="text-[#91A89D] hover:text-[#FF607A] p-1"
                                        >
                                          <Flag className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            await blockUser(
                                              msg.senderId,
                                              msg.senderUsername,
                                              msg.senderName
                                            );
                                            pushToast(`Blocked ${msg.senderName}.`, 'info');
                                          }}
                                          title="Block user"
                                          className="text-[#91A89D] hover:text-[#FF607A] p-1"
                                        >
                                          <Ban className="h-3.5 w-3.5" />
                                        </button>
                                      </>
                                    ) : null}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                      <div ref={bottomRef} />
                    </div>

                    {/* Typing indicator */}
                    <div className="px-5 h-5 flex items-center text-xs text-[#20C997]">
                      {typingUsers.length > 0 && (
                        <span>
                          {typingUsers.map((t) => t.displayName).slice(0, 2).join(', ')}{' '}
                          {typingUsers.length === 1 ? 'is typing...' : 'are typing...'}
                        </span>
                      )}
                    </div>

                    {/* Composer */}
                    <form
                      onSubmit={handleSendMessage}
                      className="relative p-3 sm:p-4 border-t border-[#061510]/10 dark:border-white/10 flex items-center gap-2"
                    >
                      {showEmojiPicker && (
                        <div className="absolute bottom-16 left-4 z-20 rounded-2xl border border-white/10 bg-[#081C16] p-3 shadow-2xl grid grid-cols-8 gap-1.5">
                          {QUICK_EMOJIS.map((emoji) => (
                            <button
                              type="button"
                              key={emoji}
                              onClick={() => handleDraftChange(draft + emoji)}
                              className="h-8 w-8 rounded-lg hover:bg-white/10 text-lg flex items-center justify-center"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setShowEmojiPicker((v) => !v)}
                        aria-label="Toggle emoji picker"
                        className="rounded-xl p-2.5 text-[#4A6659] dark:text-[#91A89D] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#20C997]"
                      >
                        <Smile className="h-5 w-5" />
                      </button>

                      <input
                        type="text"
                        value={draft}
                        onChange={(e) => handleDraftChange(e.target.value)}
                        onBlur={() => setTypingState(false)}
                        maxLength={1500}
                        disabled={isSuspended}
                        placeholder={
                          isSuspended
                            ? 'Account suspended from sending messages'
                            : `Message #${activeRoom.slug} as ${activeParticipant.displayName}...`
                        }
                        className="flex-1 rounded-xl border border-[#061510]/10 dark:border-white/10 bg-white/70 dark:bg-[#061510] px-4 py-2.5 text-sm focus:border-[#20C997] focus:outline-none"
                      />

                      <button
                        type="submit"
                        disabled={sending || !draft.trim() || isSuspended}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#20C997] px-4 py-2.5 text-sm font-semibold text-[#061510] hover:bg-[#1bb587] disabled:opacity-45 transition-colors whitespace-nowrap"
                      >
                        <Send className="h-4 w-4" />
                        <span className="hidden sm:inline">Send</span>
                      </button>
                    </form>
                  </div>

                  {/* Right Drawer: Room Info & Members */}
                  {showInfoDrawer && (
                    <aside className="w-72 shrink-0 border-l border-[#061510]/10 dark:border-white/10 p-4 overflow-y-auto hidden lg:block">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-sm font-semibold">Room Information</h3>
                        <button
                          type="button"
                          onClick={() => setShowInfoDrawer(false)}
                          className="p-1 text-[#91A89D] hover:text-[#F4FFF9]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[#4A6659] dark:text-[#91A89D]">
                        {activeRoom.description}
                      </p>
                      <div className="mt-3 text-xs text-[#91A89D] space-y-1">
                        <div>Category: {activeRoom.category === 'bangladesh' ? 'Campus Adda' : activeRoom.category}</div>
                        <div>Language: {activeRoom.language}</div>
                        <div>Age policy: {activeRoom.minAge}+</div>
                      </div>

                      {activeParticipant.isGuest && (
                        <div className="mt-4 rounded-xl border border-[#20C997]/25 bg-[#20C997]/5 p-3 text-xs text-[#91A89D]">
                          Chatting in <strong className="text-[#20C997]">Hidden Mode</strong>.{' '}
                          <button
                            type="button"
                            onClick={() => onOpenAuth('login')}
                            className="underline text-[#F4FFF9] hover:text-[#20C997]"
                          >
                            Sign in
                          </button>{' '}
                          anytime if you want a personal profile.
                        </div>
                      )}

                      <div className="mt-6 pt-4 border-t border-white/10">
                        <h4 className="font-display text-xs font-semibold text-[#91A89D] mb-3">
                          Participants ({members.length})
                        </h4>
                        <div className="space-y-2.5">
                          {members.map((m) => {
                            const guest = m.uid.startsWith('guest_') || m.username === 'hidden_guest';
                            return guest ? (
                              <div
                                key={m.uid}
                                className="w-full flex items-center gap-2.5 text-left rounded-xl p-1.5"
                              >
                                <Avatar
                                  src={m.avatarUrl}
                                  name={m.displayName}
                                  size="xs"
                                  online={onlineUidSet.has(m.uid)}
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold truncate">{m.displayName}</div>
                                  <div className="text-[11px] text-[#91A89D] truncate">
                                    Hidden guest
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                key={m.uid}
                                onClick={() => onNavigateProfile(m.username)}
                                className="w-full flex items-center gap-2.5 text-left rounded-xl p-1.5 hover:bg-white/5"
                              >
                                <Avatar
                                  src={m.avatarUrl}
                                  name={m.displayName}
                                  size="xs"
                                  online={onlineUidSet.has(m.uid)}
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold truncate">{m.displayName}</div>
                                  <div className="text-[11px] text-[#91A89D] truncate">
                                    @{m.username}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </aside>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {reportTarget && activeRoom && (
        <ReportModal
          open={true}
          targetType="message"
          targetId={reportTarget.messageId}
          targetUserId={reportTarget.senderId}
          roomId={activeRoom.id}
          contentSnapshot={reportTarget.text}
          targetLabel={`Message by ${reportTarget.senderName}`}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
};
