import type { RoomCategory, SiteSettings } from '../types/app';

export const ADMIN_BOOTSTRAP_HASHES = [
  'db88aedd275070ea25621e8b6f80c66ac4a1a1caf03dc8a89211f8b07f668a69',
  '24163d860521f2dc312790330149d0baef845e2c703cd2cdfc619f5d82f4ca9e',
];
export const ADMIN_BOOTSTRAP_HASH = ADMIN_BOOTSTRAP_HASHES[1];
export const SITE_LOGO_URL = 'https://imgur.com/zYcOAew.png';

export const GENERATED_ASSETS = {
  heroLounge: '/src/assets/images/campus_adda_banner_1797591632185.jpg',
  roomDhaka: '/src/assets/images/campus_adda_banner_1797591632185.jpg',
  roomWorldwide: '/src/assets/images/room_worldwide_connect_1797590414863.jpg',
  roomTech: '/src/assets/images/room_tech_creative_1797590415437.jpg',
  defaultCover: '/src/assets/images/default_cover_emerald_1797590415441.jpg',
};

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brandName: 'dcustranger',
  tagline: 'Meet. Chat. Connect.',
  heroHeadline: 'Meet New People. Start Conversations.',
  heroDescription:
    'A real-time moderated social space uniting Bangladesh and global communities through topic rooms, shared interests, and verified profiles.',
  logoUrl: SITE_LOGO_URL,
  maintenanceMode: false,
  maintenanceMessage:
    'dcustranger is undergoing scheduled maintenance to keep our community rooms fast and reliable. Please check back shortly.',
  guidelines: [
    'Treat every member with respect. Harassment, hate speech, doxxing, and targeted abuse result in immediate suspension.',
    'Age-appropriate safety: Members under 18 are restricted from adult-only spaces, and unrestricted anonymous one-to-one random matching is never enabled for minors.',
    'No spam, unsolicited promotions, phishing links, or automated message flooding.',
    'Respect profile privacy. Never share private screenshots or personal details outside the platform.',
    'Report suspicious accounts or harmful messages immediately so moderators can review them promptly.',
  ],
  faqs: [
    {
      question: 'How does dcustranger keep conversations safe?',
      answer:
        'Accounts are secured with Firebase authentication, rooms follow strict age-appropriate access rules, and our moderation team reviews user reports around the clock. You can also block any user or report messages in one click.',
    },
    {
      question: 'Can I share my profile with friends outside dcustranger?',
      answer:
        'Yes. Every registered member receives a unique shareable URL at dcustranger.bd/profile/username. You can keep your profile public or switch it to private at any time in Settings.',
    },
    {
      question: 'Do my profile, messages, and theme preferences sync across devices?',
      answer:
        'Everything is stored in Cloud Firestore and synchronized in real time. Updating your display picture, bio, or theme on Android updates your laptop session instantaneously.',
    },
    {
      question: 'Is dcustranger free to join?',
      answer:
        'Yes, joining community rooms, customizing your profile, and connecting with people across Bangladesh and worldwide is completely free.',
    },
  ],
  updatedBy: 'system',
};

export const STARTER_ROOMS: Array<{
  id: string;
  name: string;
  slug: string;
  description: string;
  category: RoomCategory;
  language: string;
  coverImage: string;
  isPublic: boolean;
  minAge: number;
  retentionHours: number;
}> = [
  {
    id: 'campus-adda',
    name: 'Campus Adda',
    slug: 'campus-adda',
    description:
      'Daily campus adda, student life, music, food spots, and warm conversations across universities and beyond.',
    category: 'bangladesh',
    language: 'Bengali / English',
    coverImage: GENERATED_ASSETS.roomDhaka,
    isPublic: true,
    minAge: 13,
    retentionHours: 168,
  },
  {
    id: 'worldwide-connect',
    name: 'Worldwide Cultural Exchange',
    slug: 'worldwide-cultural-exchange',
    description:
      'Connect across borders with curious minds sharing travel stories, daily life, and perspectives from every timezone.',
    category: 'worldwide',
    language: 'English',
    coverImage: GENERATED_ASSETS.roomWorldwide,
    isPublic: true,
    minAge: 13,
    retentionHours: 168,
  },
  {
    id: 'tech-builders',
    name: 'Builders, Code & Design',
    slug: 'builders-code-design',
    description:
      'Discuss web engineering, UI craft, indie launches, AI tools, and late-night side projects with fellow makers.',
    category: 'topic',
    language: 'English',
    coverImage: GENERATED_ASSETS.roomTech,
    isPublic: true,
    minAge: 13,
    retentionHours: 336,
  },
  {
    id: 'bengali-english-circle',
    name: 'Bangla & English Practice',
    slug: 'bangla-english-practice',
    description:
      'Friendly bilingual conversation practice—help each other sharpen fluency, vocabulary, and everyday expressions.',
    category: 'language',
    language: 'Bengali & English',
    coverImage: GENERATED_ASSETS.defaultCover,
    isPublic: true,
    minAge: 13,
    retentionHours: 168,
  },
  {
    id: 'late-night-thoughts',
    name: 'Late Night Lounge (18+)',
    slug: 'late-night-lounge-18',
    description:
      'Thoughtful late-evening conversations on careers, relationships, books, cinema, and life for verified adults 18+.',
    category: 'interest',
    language: 'English / Bengali',
    coverImage: GENERATED_ASSETS.heroLounge,
    isPublic: true,
    minAge: 18,
    retentionHours: 72,
  },
];

export const COUNTRIES = [
  'Bangladesh',
  'United States',
  'United Kingdom',
  'Canada',
  'Australia',
  'India',
  'Malaysia',
  'Singapore',
  'United Arab Emirates',
  'Saudi Arabia',
  'Germany',
  'Japan',
  'Other',
];

export const LANGUAGES = [
  'Bengali',
  'English',
  'Bengali & English',
  'Hindi',
  'Arabic',
  'Malay',
  'Spanish',
  'French',
  'German',
  'Japanese',
];

export const SUGGESTED_INTERESTS = [
  'Technology',
  'Music',
  'Photography',
  'Books',
  'Cricket',
  'Football',
  'Design',
  'Travel',
  'Coffee & Adda',
  'Cinema',
  'Gaming',
  'Startups',
];

export const QUICK_EMOJIS = [
  '👋', '😊', '😂', '❤️', '🔥', '✨', '🙌', '👏',
  '☕', '🇧🇩', '🌍', '🎵', '💻', '📚', '🎉', '🙏',
];

const BLOCKED_TERMS = ['http://bit.ly', 'free-nitro', 'crypto-airdrop-claim'];

export function checkMessageSafety(text: string): { ok: boolean; reason?: string } {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, reason: 'Message cannot be empty.' };
  if (trimmed.length > 1500) return { ok: false, reason: 'Message exceeds 1500 characters.' };
  const lower = trimmed.toLowerCase();
  if (BLOCKED_TERMS.some((term) => lower.includes(term))) {
    return { ok: false, reason: 'Message flagged by automated anti-spam protection.' };
  }
  if (/(.)\1{14,}/.test(trimmed)) {
    return { ok: false, reason: 'Please avoid excessive repeated characters.' };
  }
  return { ok: true };
}
