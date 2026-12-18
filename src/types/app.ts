import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'member' | 'moderator' | 'admin';
export type AccountStatus = 'active' | 'suspended';
export type ThemeMode = 'dark' | 'light';
export type AccentChoice = 'emerald' | 'coral';
export type MessagePermission = 'everyone' | 'community' | 'none';

export interface UserPreferences {
  theme?: ThemeMode;
  accent?: AccentChoice;
  soundEnabled?: boolean;
  browserNotifications?: boolean;
  messageNotifications?: boolean;
  communityNotifications?: boolean;
  language?: string;
  country?: string;
  messagePermission?: MessagePermission;
}

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  username: string;
  birthYear?: number;
  campusName?: string;
  subject?: string;
  session?: string;
  isAdultVerified: boolean;
  role: UserRole;
  accountStatus: AccountStatus;
  preferences: UserPreferences;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  campusName?: string;
  subject?: string;
  session?: string;
  avatarUrl?: string;
  coverUrl?: string;
  country: string;
  preferredLanguage: string;
  interests: string[];
  isPublic: boolean;
  accountStatus: AccountStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type RoomCategory = 'bangladesh' | 'worldwide' | 'topic' | 'language' | 'interest';

export interface ChatRoom {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: RoomCategory;
  language: string;
  campusName?: string;
  session?: string;
  coverImage?: string;
  isPublic: boolean;
  minAge: number;
  createdBy: string;
  memberCount: number;
  messageCount: number;
  retentionHours: number;
  moderators?: string[];
  status: 'active' | 'archived';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderUsername: string;
  senderAvatar?: string;
  senderCampus?: string;
  senderSession?: string;
  text: string;
  type: 'text' | 'system';
  isEdited: boolean;
  isDeleted: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface RoomMember {
  uid: string;
  roomId: string;
  displayName: string;
  username: string;
  avatarUrl?: string;
  campusName?: string;
  session?: string;
  lastReadAt: Timestamp | null;
  joinedAt: Timestamp | null;
}

export interface TypingStatus {
  uid: string;
  displayName: string;
  isTyping: boolean;
  updatedAt: Timestamp | null;
}

export interface PresenceSession {
  uid: string;
  displayName: string;
  username?: string;
  status: 'online' | 'away' | 'offline';
  currentRoomId?: string;
  lastSeen: Timestamp | null;
}

export interface UserBlock {
  id: string;
  blockerId: string;
  blockedId: string;
  blockedUsername?: string;
  blockedDisplayName?: string;
  createdAt: Timestamp | null;
}

export type ReportReason = 'spam' | 'harassment' | 'inappropriate' | 'underage' | 'impersonation' | 'other';
export type ReportStatus = 'pending' | 'reviewed' | 'resolved' | 'dismissed';

export interface ModerationReport {
  id: string;
  reporterId: string;
  targetType: 'profile' | 'message' | 'room';
  targetId: string;
  targetUserId?: string;
  roomId?: string;
  reason: ReportReason;
  details?: string;
  contentSnapshot?: string;
  status: ReportStatus;
  moderatorNote?: string;
  reviewedBy?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  variant: 'info' | 'highlight' | 'maintenance';
  isActive: boolean;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FAQItem {
  question: string;
  answer: string;
}

export interface SiteSettings {
  brandName: string;
  tagline: string;
  heroHeadline: string;
  heroDescription: string;
  logoUrl?: string;
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  faqs: FAQItem[];
  guidelines: string[];
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export interface UserNotification {
  id: string;
  recipientId: string;
  title: string;
  body: string;
  type: 'announcement' | 'mention' | 'moderation' | 'system';
  roomId?: string;
  isRead: boolean;
  createdAt: Timestamp | null;
}

export type AppView =
  | { name: 'home' }
  | { name: 'chat'; roomId?: string }
  | { name: 'profile'; username?: string }
  | { name: 'settings' }
  | { name: 'admin' }
  | { name: 'notfound' };
