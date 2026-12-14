export type ServiceKind =
  | 'Streaming'
  | 'Music'
  | 'Software'
  | 'Cloud'
  | 'Gaming'
  | 'Learning'
  | 'Reading'
  | 'Fitness'
  | 'Security';

export interface ServiceBrand {
  key: string;
  name: string;
  short: string;
  color: string;
  logo: string;
  aliases: string[];
  kind: ServiceKind;
}

/**
 * A small, curated catalog of services people actually subscribe to. Logos are
 * bundled in `public/logos` so the cards never depend on a third-party CDN.
 */
export const SERVICE_BRANDS: ServiceBrand[] = [
  {
    key: 'netflix',
    name: 'Netflix',
    short: 'Netflix',
    color: '#e50914',
    logo: '/logos/netflix.svg',
    aliases: ['netflix'],
    kind: 'Streaming',
  },
  {
    key: 'spotify',
    name: 'Spotify',
    short: 'Spotify',
    color: '#1db954',
    logo: '/logos/spotify.svg',
    aliases: ['spotify'],
    kind: 'Music',
  },
  {
    key: 'youtube',
    name: 'YouTube Premium',
    short: 'YouTube',
    color: '#ff0000',
    logo: '/logos/youtube.svg',
    aliases: ['youtube premium', 'youtube music', 'youtube'],
    kind: 'Streaming',
  },
  {
    key: 'disneyplus',
    name: 'Disney+',
    short: 'Disney+',
    color: '#113ccf',
    logo: '/logos/disneyplus.svg',
    aliases: ['disney plus', 'disney+', 'disney'],
    kind: 'Streaming',
  },
  {
    key: 'appletv',
    name: 'Apple TV+',
    short: 'Apple TV+',
    color: '#111111',
    logo: '/logos/appletv.svg',
    aliases: ['apple tv plus', 'apple tv+', 'apple tv'],
    kind: 'Streaming',
  },
  {
    key: 'applemusic',
    name: 'Apple Music',
    short: 'Apple Music',
    color: '#fa243c',
    logo: '/logos/applemusic.svg',
    aliases: ['apple music'],
    kind: 'Music',
  },
  {
    key: 'primevideo',
    name: 'Prime Video',
    short: 'Prime',
    color: '#00a8e1',
    logo: '/logos/primevideo.svg',
    aliases: ['prime video', 'amazon prime video', 'amazon prime'],
    kind: 'Streaming',
  },
  {
    key: 'hulu',
    name: 'Hulu',
    short: 'Hulu',
    color: '#1ce783',
    logo: '/logos/hulu.svg',
    aliases: ['hulu'],
    kind: 'Streaming',
  },
  {
    key: 'crunchyroll',
    name: 'Crunchyroll',
    short: 'Crunchyroll',
    color: '#ff7a00',
    logo: '/logos/crunchyroll.svg',
    aliases: ['crunchyroll'],
    kind: 'Streaming',
  },
  {
    key: 'chatgpt',
    name: 'ChatGPT Plus',
    short: 'ChatGPT',
    color: '#10a37f',
    logo: '/logos/chatgpt.svg',
    aliases: ['chatgpt', 'chat gpt', 'openai', 'gpt plus'],
    kind: 'Software',
  },
  {
    key: 'notion',
    name: 'Notion',
    short: 'Notion',
    color: '#111111',
    logo: '/logos/notion.svg',
    aliases: ['notion'],
    kind: 'Software',
  },
  {
    key: 'figma',
    name: 'Figma',
    short: 'Figma',
    color: '#f24e1e',
    logo: '/logos/figma.svg',
    aliases: ['figma'],
    kind: 'Software',
  },
  {
    key: 'canva',
    name: 'Canva Pro',
    short: 'Canva',
    color: '#00c4cc',
    logo: '/logos/canva.svg',
    aliases: ['canva pro', 'canva'],
    kind: 'Software',
  },
  {
    key: 'adobe',
    name: 'Adobe Creative Cloud',
    short: 'Adobe',
    color: '#fa0f00',
    logo: '/logos/adobe.svg',
    aliases: [
      'adobe creative cloud',
      'creative cloud',
      'adobe cc',
      'photoshop',
      'lightroom',
      'illustrator',
      'acrobat',
    ],
    kind: 'Software',
  },
  {
    key: 'microsoft365',
    name: 'Microsoft 365',
    short: 'Microsoft',
    color: '#d83b01',
    logo: '/logos/microsoft365.svg',
    aliases: ['microsoft 365', 'office 365', 'microsoft office', 'ms 365', 'onedrive'],
    kind: 'Software',
  },
  {
    key: 'googleone',
    name: 'Google One',
    short: 'Google One',
    color: '#1a73e8',
    logo: '/logos/googleone.svg',
    aliases: ['google one', 'google storage'],
    kind: 'Cloud',
  },
  {
    key: 'icloud',
    name: 'iCloud+',
    short: 'iCloud+',
    color: '#3693f3',
    logo: '/logos/icloud.svg',
    aliases: ['icloud+', 'icloud plus', 'icloud', 'apple storage'],
    kind: 'Cloud',
  },
  {
    key: 'dropbox',
    name: 'Dropbox',
    short: 'Dropbox',
    color: '#0061ff',
    logo: '/logos/dropbox.svg',
    aliases: ['dropbox'],
    kind: 'Cloud',
  },
  {
    key: 'googledrive',
    name: 'Google Drive',
    short: 'Drive',
    color: '#0f9d58',
    logo: '/logos/googledrive.svg',
    aliases: ['google drive', 'google workspace', 'g suite'],
    kind: 'Cloud',
  },
  {
    key: 'github',
    name: 'GitHub',
    short: 'GitHub',
    color: '#181717',
    logo: '/logos/github.svg',
    aliases: ['github copilot', 'github'],
    kind: 'Software',
  },
  {
    key: 'slack',
    name: 'Slack',
    short: 'Slack',
    color: '#4a154b',
    logo: '/logos/slack.svg',
    aliases: ['slack'],
    kind: 'Software',
  },
  {
    key: 'zoom',
    name: 'Zoom',
    short: 'Zoom',
    color: '#0b5cff',
    logo: '/logos/zoom.svg',
    aliases: ['zoom'],
    kind: 'Software',
  },
  {
    key: 'discord',
    name: 'Discord Nitro',
    short: 'Discord',
    color: '#5865f2',
    logo: '/logos/discord.svg',
    aliases: ['discord nitro', 'discord'],
    kind: 'Gaming',
  },
  {
    key: 'xbox',
    name: 'Xbox Game Pass',
    short: 'Xbox',
    color: '#107c10',
    logo: '/logos/xbox.svg',
    aliases: ['xbox game pass', 'game pass', 'xbox live', 'xbox'],
    kind: 'Gaming',
  },
  {
    key: 'playstation',
    name: 'PlayStation Plus',
    short: 'PlayStation',
    color: '#0070d1',
    logo: '/logos/playstation.svg',
    aliases: ['playstation plus', 'playstation', 'ps plus', 'psn'],
    kind: 'Gaming',
  },
  {
    key: 'nintendo',
    name: 'Nintendo Switch Online',
    short: 'Nintendo',
    color: '#e60012',
    logo: '/logos/nintendo.svg',
    aliases: ['nintendo switch online', 'nintendo online', 'nintendo', 'switch online'],
    kind: 'Gaming',
  },
  {
    key: 'duolingo',
    name: 'Duolingo',
    short: 'Duolingo',
    color: '#58cc02',
    logo: '/logos/duolingo.svg',
    aliases: ['duolingo super', 'duolingo'],
    kind: 'Learning',
  },
  {
    key: 'audible',
    name: 'Audible',
    short: 'Audible',
    color: '#f8991c',
    logo: '/logos/audible.svg',
    aliases: ['audible'],
    kind: 'Reading',
  },
  {
    key: 'medium',
    name: 'Medium',
    short: 'Medium',
    color: '#111111',
    logo: '/logos/medium.svg',
    aliases: ['medium'],
    kind: 'Reading',
  },
  {
    key: 'substack',
    name: 'Substack',
    short: 'Substack',
    color: '#ff6719',
    logo: '/logos/substack.svg',
    aliases: ['substack'],
    kind: 'Reading',
  },
  {
    key: 'linkedin',
    name: 'LinkedIn Premium',
    short: 'LinkedIn',
    color: '#0a66c2',
    logo: '/logos/linkedin.svg',
    aliases: ['linkedin premium', 'linkedin learning', 'linkedin'],
    kind: 'Learning',
  },
  {
    key: 'strava',
    name: 'Strava',
    short: 'Strava',
    color: '#fc4c02',
    logo: '/logos/strava.svg',
    aliases: ['strava'],
    kind: 'Fitness',
  },
  {
    key: '1password',
    name: '1Password',
    short: '1Password',
    color: '#0572ec',
    logo: '/logos/1password.svg',
    aliases: ['1password', '1 password'],
    kind: 'Security',
  },
  {
    key: 'nordvpn',
    name: 'NordVPN',
    short: 'NordVPN',
    color: '#4687ff',
    logo: '/logos/nordvpn.svg',
    aliases: ['nordvpn', 'nord vpn'],
    kind: 'Security',
  },
  {
    key: 'todoist',
    name: 'Todoist',
    short: 'Todoist',
    color: '#e44332',
    logo: '/logos/todoist.svg',
    aliases: ['todoist'],
    kind: 'Software',
  },
  {
    key: 'evernote',
    name: 'Evernote',
    short: 'Evernote',
    color: '#00a82d',
    logo: '/logos/evernote.svg',
    aliases: ['evernote'],
    kind: 'Software',
  },
  {
    key: 'tidal',
    name: 'Tidal',
    short: 'Tidal',
    color: '#111111',
    logo: '/logos/tidal.svg',
    aliases: ['tidal'],
    kind: 'Music',
  },
  {
    key: 'deezer',
    name: 'Deezer',
    short: 'Deezer',
    color: '#a238ff',
    logo: '/logos/deezer.svg',
    aliases: ['deezer'],
    kind: 'Music',
  },
];

/** The picker is intentionally short; the rest of the catalog still matches. */
const FEATURED_KEYS = [
  'netflix',
  'spotify',
  'youtube',
  'disneyplus',
  'primevideo',
  'chatgpt',
  'icloud',
  'microsoft365',
  'googleone',
  'notion',
  'dropbox',
];

export const FEATURED_BRANDS: ServiceBrand[] = FEATURED_KEYS.map(
  (key) => SERVICE_BRANDS.find((brand) => brand.key === key)!,
);

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/\+/g, ' plus ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Finds the best brand for a stored subscription name. */
export function serviceBrand(name: string): ServiceBrand | null {
  const haystack = normalize(name);
  if (!haystack) {
    return null;
  }
  return (
    SERVICE_BRANDS.find((brand) =>
      brand.aliases.some((alias) => {
        const needle = normalize(alias);
        return haystack === needle || haystack.includes(needle);
      }),
    ) ?? null
  );
}

/** Two-letter mark for services the catalog does not know. */
export function brandInitials(name: string): string {
  const words = name
    .trim()
    .split(/[\s\-_/]+/)
    .filter(Boolean);
  if (words.length === 0) {
    return '··';
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}
