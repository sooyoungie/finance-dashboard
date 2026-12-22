import type { AccountType } from '../core/api/api.models';

export interface AccountBrand {
  key: string;
  name: string;
  short: string;
  color: string;
  logo: string;
  aliases: string[];
  type: AccountType;
}

/**
 * Indonesian banks and digital wallets people actually keep money in, plus
 * the card networks and cash. Logos are bundled in `public/logos`, same
 * approach as the subscription brands.
 */
export const ACCOUNT_BRANDS: AccountBrand[] = [
  {
    key: 'bca',
    name: 'BCA',
    short: 'BCA',
    color: '#0b5aa5',
    logo: '/logos/bca.svg',
    aliases: ['bca', 'bank central asia'],
    type: 'bank',
  },
  {
    key: 'mandiri',
    name: 'Bank Mandiri',
    short: 'Mandiri',
    color: '#003b71',
    logo: '/logos/mandiri.svg',
    aliases: ['mandiri', 'bank mandiri'],
    type: 'bank',
  },
  {
    key: 'bni',
    name: 'BNI',
    short: 'BNI',
    color: '#f26a21',
    logo: '/logos/bni.svg',
    aliases: ['bni', 'bank negara indonesia'],
    type: 'bank',
  },
  {
    key: 'bri',
    name: 'BRI',
    short: 'BRI',
    color: '#00529c',
    logo: '/logos/bri.svg',
    aliases: ['bri', 'bank rakyat indonesia'],
    type: 'bank',
  },
  {
    key: 'permata',
    name: 'PermataBank',
    short: 'Permata',
    color: '#00703c',
    logo: '/logos/permata.svg',
    aliases: ['permata', 'permatabank'],
    type: 'bank',
  },
  {
    key: 'cimb',
    name: 'CIMB Niaga',
    short: 'CIMB',
    color: '#ed1c24',
    logo: '/logos/cimb.svg',
    aliases: ['cimb', 'cimb niaga'],
    type: 'bank',
  },
  {
    key: 'jenius',
    name: 'Jenius',
    short: 'Jenius',
    color: '#22b3c5',
    logo: '/logos/jenius.svg',
    aliases: ['jenius', 'btpn'],
    type: 'bank',
  },
  {
    key: 'blu',
    name: 'blu by BCA',
    short: 'blu',
    color: '#00a6a6',
    logo: '/logos/blu.svg',
    aliases: ['blu', 'blu by bca', 'blu bca'],
    type: 'bank',
  },
  {
    key: 'seabank',
    name: 'SeaBank',
    short: 'SeaBank',
    color: '#1f5eff',
    logo: '/logos/seabank.svg',
    aliases: ['seabank', 'sea bank'],
    type: 'bank',
  },
  {
    key: 'jago',
    name: 'Bank Jago',
    short: 'Jago',
    color: '#e64c3c',
    logo: '/logos/jago.svg',
    aliases: ['jago', 'bank jago'],
    type: 'bank',
  },
  {
    key: 'gopay',
    name: 'GoPay',
    short: 'GoPay',
    color: '#00aed6',
    logo: '/logos/gopay.svg',
    aliases: ['gopay', 'go pay', 'gojek'],
    type: 'ewallet',
  },
  {
    key: 'ovo',
    name: 'OVO',
    short: 'OVO',
    color: '#4c2a86',
    logo: '/logos/ovo.svg',
    aliases: ['ovo'],
    type: 'ewallet',
  },
  {
    key: 'dana',
    name: 'DANA',
    short: 'DANA',
    color: '#118eea',
    logo: '/logos/dana.svg',
    aliases: ['dana'],
    type: 'ewallet',
  },
  {
    key: 'shopeepay',
    name: 'ShopeePay',
    short: 'ShopeePay',
    color: '#ee4d2d',
    logo: '/logos/shopeepay.svg',
    aliases: ['shopeepay', 'shopee pay', 'shopee'],
    type: 'ewallet',
  },
  {
    key: 'linkaja',
    name: 'LinkAja',
    short: 'LinkAja',
    color: '#e62129',
    logo: '/logos/linkaja.svg',
    aliases: ['linkaja', 'link aja'],
    type: 'ewallet',
  },
  {
    key: 'visa',
    name: 'Visa',
    short: 'Visa',
    color: '#1a1f71',
    logo: '/logos/visa.svg',
    aliases: ['visa'],
    type: 'credit_card',
  },
  {
    key: 'mastercard',
    name: 'Mastercard',
    short: 'Mastercard',
    color: '#eb001b',
    logo: '/logos/mastercard.svg',
    aliases: ['mastercard', 'master card'],
    type: 'credit_card',
  },
  {
    key: 'jcb',
    name: 'JCB',
    short: 'JCB',
    color: '#0b4ea2',
    logo: '/logos/jcb.svg',
    aliases: ['jcb'],
    type: 'credit_card',
  },
  {
    key: 'americanexpress',
    name: 'American Express',
    short: 'Amex',
    color: '#2e77bc',
    logo: '/logos/americanexpress.svg',
    aliases: ['american express', 'amex', 'americanexpress'],
    type: 'credit_card',
  },
  {
    key: 'cash',
    name: 'Cash',
    short: 'Cash',
    color: '#2e7d32',
    logo: '/logos/cash.svg',
    aliases: ['cash', 'tunai', 'uang'],
    type: 'cash',
  },
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Finds the best-known provider for an account name. */
export function accountBrand(name: string): AccountBrand | null {
  const haystack = normalize(name);
  if (!haystack) {
    return null;
  }
  return (
    ACCOUNT_BRANDS.find((brand) =>
      brand.aliases.some((alias) => {
        const needle = normalize(alias);
        return haystack === needle || haystack.includes(needle);
      }),
    ) ?? null
  );
}

/** Two-letter mark for providers the catalog does not know. */
export function accountInitials(name: string): string {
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
