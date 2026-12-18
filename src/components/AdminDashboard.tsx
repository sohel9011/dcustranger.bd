import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Megaphone,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { GENERATED_ASSETS, STARTER_ROOMS } from '../lib/constants';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { processAndUploadImage } from '../lib/imageUpload';
import type {
  Announcement,
  ChatRoom,
  FAQItem,
  ModerationReport,
  ReportStatus,
  RoomCategory,
  UserAccount,
} from '../types/app';

interface AdminDashboardProps {
  onNavigateProfile: (username: string) => void;
}

type AdminSection = 'overview' | 'users' | 'rooms' | 'moderation' | 'website';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigateProfile }) => {
  const {
    firebaseUser,
    isAdmin,
    isModerator,
    onlineCount,
    siteSettings,
    pushToast,
  } = useApp();

  const [section, setSection] = useState<AdminSection>('overview');
  const [allUsers, setAllUsers] = useState<UserAccount[]>([]);
  const [allRooms, setAllRooms] = useState<ChatRoom[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [allAnnouncements, setAllAnnouncements] = useState<Announcement[]>([]);
  const [userSearch, setUserSearch] = useState('');

  // Room creation / edit state
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [roomName, setRoomName] = useState('');
  const [roomDesc, setRoomDesc] = useState('');
  const [roomCategory, setRoomCategory] = useState<RoomCategory>('topic');
  const [roomLanguage, setRoomLanguage] = useState('English');
  const [roomCampus, setRoomCampus] = useState('');
  const [roomSession, setRoomSession] = useState('');
  const [roomMinAge, setRoomMinAge] = useState<number>(13);
  const [roomIsPublic, setRoomIsPublic] = useState(true);
  const [roomRetention, setRoomRetention] = useState<number>(168);

  // Announcement creation
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annVariant, setAnnVariant] = useState<'info' | 'highlight' | 'maintenance'>('highlight');

  // Website management
  const [wsHeadline, setWsHeadline] = useState(siteSettings.heroHeadline);
  const [wsDesc, setWsDesc] = useState(siteSettings.heroDescription);
  const [wsTagline, setWsTagline] = useState(siteSettings.tagline);
  const [wsLogo, setWsLogo] = useState(siteSettings.logoUrl || '');
  const [wsMaint, setWsMaint] = useState(siteSettings.maintenanceMode);
  const [wsMaintMsg, setWsMaintMsg] = useState(siteSettings.maintenanceMessage || '');
  const [wsFaqs, setWsFaqs] = useState<FAQItem[]>(siteSettings.faqs);
  const [wsGuidelines, setWsGuidelines] = useState<string[]>(siteSettings.guidelines);
  const [savingSite, setSavingSite] = useState(false);

  useEffect(() => {
    setWsHeadline(siteSettings.heroHeadline);
    setWsDesc(siteSettings.heroDescription);
    setWsTagline(siteSettings.tagline);
    setWsLogo(siteSettings.logoUrl || '');
    setWsMaint(siteSettings.maintenanceMode);
    setWsMaintMsg(siteSettings.maintenanceMessage || '');
    setWsFaqs(siteSettings.faqs);
    setWsGuidelines(siteSettings.guidelines);
  }, [siteSettings]);

  // Admin Firestore listeners
  useEffect(() => {
    if (!firebaseUser || (!isAdmin && !isModerator)) return;

    const unsubUsers = isAdmin
      ? onSnapshot(
          query(collection(db, 'users'), limit(200)),
          (snap) => setAllUsers(snap.docs.map((d) => d.data() as UserAccount)),
          (err) => console.warn('Admin users error:', err)
        )
      : () => {};

    const unsubRooms = onSnapshot(
      query(collection(db, 'chatRooms'), limit(100)),
      (snap) =>
        setAllRooms(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatRoom, 'id'>) }))
        ),
      (err) => console.warn('Admin rooms error:', err)
    );

    const unsubReports = onSnapshot(
      query(collection(db, 'reports'), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ModerationReport, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setReports(list);
      },
      (err) => console.warn('Admin reports error:', err)
    );

    const unsubAnns = isAdmin
      ? onSnapshot(
          query(collection(db, 'announcements'), limit(50)),
          (snap) =>
            setAllAnnouncements(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) }))
            ),
          (err) => console.warn('Admin announcements error:', err)
        )
      : () => {};

    return () => {
      unsubUsers();
      unsubRooms();
      unsubReports();
      unsubAnns();
    };
  }, [firebaseUser, isAdmin, isModerator]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return allUsers;
    return allUsers.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [allUsers, userSearch]);

  const totalMessages = useMemo(
    () => allRooms.reduce((sum, r) => sum + (r.messageCount || 0), 0),
    [allRooms]
  );
  const pendingReports = useMemo(
    () => reports.filter((r) => r.status === 'pending').length,
    [reports]
  );
  const recentSignups = useMemo(() => {
    const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
    return allUsers.filter((u) => (u.createdAt?.toMillis?.() || 0) >= weekAgo).length;
  }, [allUsers]);

  if (!firebaseUser || (!isAdmin && !isModerator)) {
    return (
      <div className="relative z-10 mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl glass-panel p-10">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#FF607A]" />
          <h2 className="mt-4 font-display text-2xl font-semibold">Restricted Access</h2>
          <p className="mt-2 text-sm text-[#4A6659] dark:text-[#91A89D]">
            Administrative privileges are verified securely via Firebase claims and the trusted admin registry.
          </p>
        </div>
      </div>
    );
  }

  const handleToggleSuspend = async (u: UserAccount) => {
    const nextStatus = u.accountStatus === 'suspended' ? 'active' : 'suspended';
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', u.uid), {
        accountStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'profiles', u.uid), {
        accountStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      pushToast(`User @${u.username} is now ${nextStatus}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.uid}`);
    }
  };

  const handleToggleModerator = async (u: UserAccount) => {
    const nextRole = u.role === 'moderator' ? 'member' : 'moderator';
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', u.uid), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
      if (nextRole === 'moderator') {
        batch.set(doc(db, 'admins', u.uid), {
          uid: u.uid,
          role: 'moderator',
          grantedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      } else {
        batch.delete(doc(db, 'admins', u.uid));
      }
      await batch.commit();
      pushToast(`Updated @${u.username} role to ${nextRole}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `admins/${u.uid}`);
    }
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSlug = roomName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);
    if (!cleanSlug || roomName.trim().length < 2) {
      pushToast('Enter a valid room name.', 'error');
      return;
    }

    try {
      const cleanCampus = roomCampus.trim().slice(0, 120);
      const cleanSession = roomSession.trim().slice(0, 40);
      if (editingRoomId) {
        await updateDoc(doc(db, 'chatRooms', editingRoomId), {
          name: roomName.trim().slice(0, 80),
          description: roomDesc.trim().slice(0, 400),
          category: roomCategory,
          language: roomLanguage.trim().slice(0, 50),
          campusName: cleanCampus,
          session: cleanSession,
          minAge: roomMinAge,
          isPublic: roomIsPublic,
          retentionHours: roomRetention,
          updatedAt: serverTimestamp(),
        });
        pushToast('Room updated.', 'success');
      } else {
        const roomId = `${cleanSlug}-${Date.now().toString(36).slice(-4)}`;
        await setDoc(doc(db, 'chatRooms', roomId), {
          name: roomName.trim().slice(0, 80),
          slug: cleanSlug,
          description: roomDesc.trim().slice(0, 400),
          category: roomCategory,
          language: roomLanguage.trim().slice(0, 50),
          campusName: cleanCampus,
          session: cleanSession,
          coverImage:
            roomCategory === 'bangladesh'
              ? GENERATED_ASSETS.roomDhaka
              : roomCategory === 'worldwide'
              ? GENERATED_ASSETS.roomWorldwide
              : GENERATED_ASSETS.roomTech,
          isPublic: roomIsPublic,
          minAge: roomMinAge,
          createdBy: firebaseUser.uid,
          memberCount: 0,
          messageCount: 0,
          retentionHours: roomRetention,
          moderators: [firebaseUser.uid],
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('Community room created.', 'success');
      }
      setEditingRoomId(null);
      setRoomName('');
      setRoomDesc('');
      setRoomCampus('');
      setRoomSession('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'chatRooms');
    }
  };

  const handleSeedRooms = async () => {
    try {
      const batch = writeBatch(db);
      for (const r of STARTER_ROOMS) {
        batch.set(doc(db, 'chatRooms', r.id), {
          ...r,
          createdBy: firebaseUser.uid,
          memberCount: 0,
          messageCount: 0,
          moderators: [firebaseUser.uid],
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      pushToast('Starter rooms initialized.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'chatRooms');
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    try {
      await deleteDoc(doc(db, 'chatRooms', roomId));
      pushToast('Room deleted.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `chatRooms/${roomId}`);
    }
  };

  const handleUpdateReport = async (reportId: string, status: ReportStatus, note?: string) => {
    try {
      await updateDoc(doc(db, 'reports', reportId), {
        status,
        moderatorNote: (note || `Marked ${status}`).slice(0, 500),
        reviewedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
      pushToast(`Report marked ${status}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const ref = doc(collection(db, 'announcements'));
      await setDoc(ref, {
        title: annTitle.trim().slice(0, 120),
        body: annBody.trim().slice(0, 600),
        variant: annVariant,
        isActive: true,
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setAnnTitle('');
      setAnnBody('');
      pushToast('Live announcement published to all visitors.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'announcements');
    }
  };

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSite(true);
    try {
      await setDoc(doc(db, 'siteSettings', 'global'), {
        brandName: 'dcustranger',
        tagline: wsTagline.trim().slice(0, 80),
        heroHeadline: wsHeadline.trim().slice(0, 160),
        heroDescription: wsDesc.trim().slice(0, 500),
        logoUrl: wsLogo.slice(0, 300000),
        maintenanceMode: wsMaint,
        maintenanceMessage: wsMaintMsg.trim().slice(0, 300),
        faqs: wsFaqs.slice(0, 20),
        guidelines: wsGuidelines.slice(0, 15),
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
      pushToast('Website settings synchronized live across all devices.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteSettings/global');
    } finally {
      setSavingSite(false);
    }
  };

  const NAV: Array<{ id: AdminSection; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <RefreshCw className="h-4 w-4" /> },
    ...(isAdmin ? [{ id: 'users' as const, label: 'Users', icon: <Users className="h-4 w-4" /> }] : []),
    { id: 'rooms', label: 'Rooms', icon: <MessageSquare className="h-4 w-4" /> },
    { id: 'moderation', label: `Moderation (${pendingReports})`, icon: <ShieldAlert className="h-4 w-4" /> },
    ...(isAdmin ? [{ id: 'website' as const, label: 'Website & CMS', icon: <Settings2 className="h-4 w-4" /> }] : []),
  ];

  return (
    <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Admin &amp; Moderation Console
          </h1>
          <p className="mt-1 text-sm text-[#4A6659] dark:text-[#91A89D]">
            Signed in as {firebaseUser.email} ({isAdmin ? 'Administrator' : 'Moderator'})
          </p>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {NAV.map((n) => (
            <button
              type="button"
              key={n.id}
              onClick={() => setSection(n.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                section === n.id
                  ? 'bg-[#20C997] text-[#061510]'
                  : 'glass-panel text-[#4A6659] dark:text-[#91A89D] hover:text-[#20C997]'
              }`}
            >
              {n.icon}
              {n.label}
            </button>
          ))}
        </div>
      </div>

      {/* OVERVIEW */}
      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'Registered Users', val: allUsers.length },
              { label: 'Online Now', val: onlineCount },
              { label: 'Active Rooms', val: allRooms.filter((r) => r.status === 'active').length },
              { label: 'Total Messages', val: totalMessages },
              { label: 'New Signups (7d)', val: recentSignups },
              { label: 'Pending Reports', val: pendingReports },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-2xl glass-panel p-5">
                <div className="text-xs text-[#4A6659] dark:text-[#91A89D]">{kpi.label}</div>
                <div className="mt-2 font-mono-nums text-2xl font-bold">{kpi.val}</div>
              </div>
            ))}
          </div>

          {allRooms.length === 0 && isAdmin && (
            <div className="rounded-2xl glass-panel p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-semibold">Starter Community Lounges</h3>
                <p className="text-sm text-[#4A6659] dark:text-[#91A89D]">
                  Populate 5 curated Bangladesh and Worldwide lounges to kickstart live conversations.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSeedRooms}
                className="inline-flex items-center gap-2 rounded-xl bg-[#20C997] px-5 py-2.5 text-sm font-semibold text-[#061510]"
              >
                <Plus className="h-4 w-4" />
                Initialize Starter Rooms
              </button>
            </div>
          )}
        </div>
      )}

      {/* USER MANAGEMENT */}
      {section === 'users' && isAdmin && (
        <div className="rounded-2xl glass-panel p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="font-display text-xl font-semibold">Registered Members ({allUsers.length})</h2>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#91A89D]" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name, @username, email..."
                className="w-full rounded-xl border border-white/10 bg-[#061510]/80 pl-9 pr-3 py-2 text-sm text-[#F4FFF9]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-[#91A89D]">
                  <th className="py-3 pr-4">Member</th>
                  <th className="py-3 pr-4">Email</th>
                  <th className="py-3 pr-4">Role</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredUsers.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 pr-4">
                      <div className="font-semibold">{u.displayName}</div>
                      <div className="text-xs text-[#91A89D]">@{u.username}</div>
                      {(u.campusName || u.subject || u.session) && (
                        <div className="text-[11px] text-[#20C997] mt-0.5">
                          {[u.campusName, u.subject, u.session].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#91A89D]">{u.email}</td>
                    <td className="py-3 pr-4 capitalize text-xs">{u.role}</td>
                    <td className="py-3 pr-4 text-xs">
                      <span
                        className={
                          u.accountStatus === 'suspended' ? 'text-[#FF607A] font-semibold' : 'text-[#20C997]'
                        }
                      >
                        {u.accountStatus}
                      </span>
                    </td>
                    <td className="py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onNavigateProfile(u.username)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-xs hover:text-[#20C997]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Profile
                      </button>
                      {u.uid !== firebaseUser.uid && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleModerator(u)}
                            className="rounded-lg border border-white/10 px-2.5 py-1 text-xs hover:text-[#20C997]"
                          >
                            {u.role === 'moderator' ? 'Remove Mod' : 'Make Mod'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleSuspend(u)}
                            className="rounded-lg border border-[#FF607A]/30 px-2.5 py-1 text-xs text-[#FF607A] hover:bg-[#FF607A]/10"
                          >
                            {u.accountStatus === 'suspended' ? 'Restore' : 'Suspend'}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ROOM MANAGEMENT */}
      {section === 'rooms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {isAdmin && (
            <form onSubmit={handleSaveRoom} className="lg:col-span-5 rounded-2xl glass-panel p-6 space-y-4 self-start">
              <h2 className="font-display text-lg font-semibold">
                {editingRoomId ? 'Edit Room' : 'Create Community Room'}
              </h2>
              <input
                type="text"
                required
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="Room Name"
                className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9]"
              />
              <textarea
                rows={3}
                required
                value={roomDesc}
                onChange={(e) => setRoomDesc(e.target.value)}
                placeholder="Room description..."
                className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] resize-none"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={roomCategory}
                  onChange={(e) => setRoomCategory(e.target.value as RoomCategory)}
                  className="rounded-xl border border-white/10 bg-[#061510] px-3 py-2 text-sm text-[#F4FFF9]"
                >
                  <option value="bangladesh">Bangladesh</option>
                  <option value="worldwide">Worldwide</option>
                  <option value="topic">Topic</option>
                  <option value="language">Language</option>
                  <option value="interest">Interest</option>
                </select>
                <input
                  type="text"
                  value={roomLanguage}
                  onChange={(e) => setRoomLanguage(e.target.value)}
                  placeholder="Language"
                  className="rounded-xl border border-white/10 bg-[#061510] px-3 py-2 text-sm text-[#F4FFF9]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  maxLength={120}
                  value={roomCampus}
                  onChange={(e) => setRoomCampus(e.target.value)}
                  placeholder="Campus Name (optional)"
                  className="rounded-xl border border-white/10 bg-[#061510] px-3 py-2 text-sm text-[#F4FFF9]"
                />
                <input
                  type="text"
                  maxLength={40}
                  value={roomSession}
                  onChange={(e) => setRoomSession(e.target.value)}
                  placeholder="Session (optional)"
                  className="rounded-xl border border-white/10 bg-[#061510] px-3 py-2 text-sm text-[#F4FFF9]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={roomMinAge}
                  onChange={(e) => setRoomMinAge(Number(e.target.value))}
                  className="rounded-xl border border-white/10 bg-[#061510] px-3 py-2 text-sm text-[#F4FFF9]"
                >
                  <option value={13}>Youth Safe (13+)</option>
                  <option value={18}>Adults Only (18+)</option>
                </select>
                <input
                  type="number"
                  min={0}
                  max={8760}
                  value={roomRetention}
                  onChange={(e) => setRoomRetention(Number(e.target.value))}
                  placeholder="Retention hours"
                  className="rounded-xl border border-white/10 bg-[#061510] px-3 py-2 text-sm text-[#F4FFF9]"
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={roomIsPublic}
                  onChange={(e) => setRoomIsPublic(e.target.checked)}
                  className="accent-[#20C997]"
                />
                Visible in public directory
              </label>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-[#20C997] py-2.5 text-sm font-semibold text-[#061510]"
                >
                  {editingRoomId ? 'Update Room' : 'Create Room'}
                </button>
                {editingRoomId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRoomId(null);
                      setRoomName('');
                      setRoomDesc('');
                      setRoomCampus('');
                      setRoomSession('');
                    }}
                    className="rounded-xl border border-white/10 px-4 py-2.5 text-sm"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )}

          <div className={`${isAdmin ? 'lg:col-span-7' : 'lg:col-span-12'} rounded-2xl glass-panel p-6 space-y-3`}>
            <h2 className="font-display text-lg font-semibold">Existing Rooms ({allRooms.length})</h2>
            {allRooms.map((r) => (
              <div
                key={r.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-white/10 p-4"
              >
                <div>
                  <div className="font-display font-semibold">{r.name}</div>
                  <div className="text-xs text-[#91A89D]">
                    {r.category} · {r.language} · {r.minAge}+ ·{' '}
                    <span className="font-mono-nums">{r.memberCount} members</span>
                    {r.campusName ? ` · ${r.campusName}` : ''}
                    {r.session ? ` · ${r.session}` : ''}
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRoomId(r.id);
                        setRoomName(r.name);
                        setRoomDesc(r.description);
                        setRoomCategory(r.category);
                        setRoomLanguage(r.language);
                        setRoomCampus(r.campusName || '');
                        setRoomSession(r.session || '');
                        setRoomMinAge(r.minAge);
                        setRoomIsPublic(r.isPublic);
                        setRoomRetention(r.retentionHours);
                      }}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium hover:text-[#20C997]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteRoom(r.id)}
                      className="rounded-lg border border-[#FF607A]/30 px-3 py-1.5 text-xs text-[#FF607A]"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODERATION */}
      {section === 'moderation' && (
        <div className="rounded-2xl glass-panel p-6 space-y-4">
          <h2 className="font-display text-xl font-semibold">Moderation Queue ({reports.length})</h2>
          {reports.length === 0 ? (
            <p className="text-sm text-[#91A89D]">No reports filed.</p>
          ) : (
            <div className="space-y-3">
              {reports.map((rep) => (
                <div key={rep.id} className="rounded-xl border border-white/10 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-semibold">
                      {rep.targetType.toUpperCase()} Report · Reason: {rep.reason}
                    </div>
                    <span
                      className={`text-xs font-semibold uppercase ${
                        rep.status === 'pending'
                          ? 'text-[#FF607A]'
                          : rep.status === 'resolved'
                          ? 'text-[#20C997]'
                          : 'text-[#91A89D]'
                      }`}
                    >
                      {rep.status}
                    </span>
                  </div>
                  {rep.contentSnapshot && (
                    <div className="rounded-lg bg-[#061510] p-3 text-xs text-[#F4FFF9]/90 border border-white/5">
                      {rep.contentSnapshot}
                    </div>
                  )}
                  {rep.details && <p className="text-xs text-[#91A89D]">{rep.details}</p>}
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleUpdateReport(rep.id, 'reviewed')}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-xs hover:text-[#20C997]"
                    >
                      Mark Reviewed
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateReport(rep.id, 'resolved', 'Action taken by moderator')}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#20C997] px-3 py-1.5 text-xs font-semibold text-[#061510]"
                    >
                      <Check className="h-3 w-3" />
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateReport(rep.id, 'dismissed')}
                      className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-[#91A89D]"
                    >
                      Dismiss
                    </button>
                    {rep.targetType === 'message' && rep.roomId && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateDoc(
                            doc(db, 'chatRooms', rep.roomId!, 'messages', rep.targetId),
                            {
                              text: 'Message removed by moderator',
                              isDeleted: true,
                              updatedAt: serverTimestamp(),
                            }
                          );
                          await handleUpdateReport(rep.id, 'resolved', 'Message removed');
                        }}
                        className="rounded-lg border border-[#FF607A]/30 px-3 py-1.5 text-xs text-[#FF607A]"
                      >
                        Remove Message
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* WEBSITE MANAGEMENT */}
      {section === 'website' && isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Site Copy, Logo, Maintenance, FAQ */}
          <form onSubmit={handleSaveSiteSettings} className="lg:col-span-7 rounded-2xl glass-panel p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold">Live Website Content &amp; Settings</h2>

            <div>
              <label className="block text-xs font-medium text-[#91A89D] mb-1">Hero Headline</label>
              <input
                type="text"
                required
                value={wsHeadline}
                onChange={(e) => setWsHeadline(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#91A89D] mb-1">Hero Description</label>
              <textarea
                rows={3}
                required
                value={wsDesc}
                onChange={(e) => setWsDesc(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#91A89D] mb-1">Tagline</label>
                <input
                  type="text"
                  required
                  value={wsTagline}
                  onChange={(e) => setWsTagline(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#91A89D] mb-1">Upload Custom Logo</label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const url = await processAndUploadImage(f, firebaseUser.uid, 'logo');
                    setWsLogo(url);
                    pushToast('Logo ready. Click Save Website Settings to publish.', 'info');
                  }}
                  className="w-full text-xs text-[#91A89D] file:mr-3 file:rounded-lg file:border-0 file:bg-[#20C997] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#061510]"
                />
              </div>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-[#FF607A]/30 bg-[#FF607A]/5 p-4 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-[#FF607A]">Maintenance Mode</div>
                <div className="text-xs text-[#91A89D]">
                  Display a sitewide maintenance notice to non-admin visitors
                </div>
              </div>
              <input
                type="checkbox"
                checked={wsMaint}
                onChange={(e) => setWsMaint(e.target.checked)}
                className="h-4 w-4 accent-[#FF607A]"
              />
            </label>

            {wsMaint && (
              <input
                type="text"
                value={wsMaintMsg}
                onChange={(e) => setWsMaintMsg(e.target.value)}
                placeholder="Maintenance notice message..."
                className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9]"
              />
            )}

            <div className="pt-3 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold">FAQ Items ({wsFaqs.length})</h3>
                <button
                  type="button"
                  onClick={() =>
                    setWsFaqs((prev) => [...prev, { question: 'New Question', answer: 'Answer here.' }])
                  }
                  className="text-xs font-semibold text-[#20C997]"
                >
                  + Add FAQ
                </button>
              </div>
              {wsFaqs.map((item, idx) => (
                <div key={idx} className="rounded-xl border border-white/10 p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item.question}
                      onChange={(e) =>
                        setWsFaqs((prev) =>
                          prev.map((f, i) => (i === idx ? { ...f, question: e.target.value } : f))
                        )
                      }
                      className="flex-1 rounded-lg border border-white/10 bg-[#061510] px-3 py-1.5 text-xs text-[#F4FFF9]"
                    />
                    <button
                      type="button"
                      onClick={() => setWsFaqs((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[#FF607A] p-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={item.answer}
                    onChange={(e) =>
                      setWsFaqs((prev) =>
                        prev.map((f, i) => (i === idx ? { ...f, answer: e.target.value } : f))
                      )
                    }
                    className="w-full rounded-lg border border-white/10 bg-[#061510] px-3 py-1.5 text-xs text-[#91A89D] resize-none"
                  />
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={savingSite}
              className="w-full rounded-xl bg-[#20C997] py-3 text-sm font-semibold text-[#061510]"
            >
              {savingSite ? 'Publishing...' : 'Save & Sync Website Settings'}
            </button>
          </form>

          {/* Announcements Publisher */}
          <div className="lg:col-span-5 space-y-5">
            <form onSubmit={handlePublishAnnouncement} className="rounded-2xl glass-panel p-6 space-y-4">
              <div className="flex items-center gap-2 font-display text-lg font-semibold">
                <Megaphone className="h-5 w-5 text-[#20C997]" />
                <span>Publish Announcement</span>
              </div>
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Announcement headline"
                className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9]"
              />
              <textarea
                rows={3}
                required
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Write announcement message..."
                className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] resize-none"
              />
              <select
                value={annVariant}
                onChange={(e) => setAnnVariant(e.target.value as 'info' | 'highlight' | 'maintenance')}
                className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9]"
              >
                <option value="highlight">Highlight (Emerald)</option>
                <option value="info">General Info</option>
                <option value="maintenance">Maintenance Notice</option>
              </select>
              <button
                type="submit"
                className="w-full rounded-xl bg-[#20C997] py-2.5 text-sm font-semibold text-[#061510]"
              >
                Publish Live Announcement
              </button>
            </form>

            <div className="rounded-2xl glass-panel p-6 space-y-3">
              <h3 className="font-display text-base font-semibold">
                Announcements ({allAnnouncements.length})
              </h3>
              {allAnnouncements.map((a) => (
                <div key={a.id} className="rounded-xl border border-white/10 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm">{a.title}</span>
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'announcements', a.id))}
                      className="text-xs text-[#FF607A]"
                    >
                      Delete
                    </button>
                  </div>
                  <p className="text-xs text-[#91A89D]">{a.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
