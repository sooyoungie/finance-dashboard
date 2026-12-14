import { convertMinor, currencyExponent, idrPerUnit } from './currencies.service.js';

describe('idrPerUnit', () => {
  it('derives IDR per euro from the USD legs', () => {
    // 1 USD = 18,382 IDR and 1 USD = 0.92487 EUR, so 1 EUR ≈ 19,875 IDR.
    expect(idrPerUnit(18_382, 0.92487)).toBeCloseTo(19_875.23, 2);
  });

  it('returns the USD rate when the quote is USD', () => {
    expect(idrPerUnit(18_382, 1)).toBe(18_382);
  });
});


describe('currencyExponent', () => {
  it('knows zero-decimal currencies', () => {
    expect(currencyExponent('IDR')).toBe(0);
    expect(currencyExponent('JPY')).toBe(0);
  });

  it('defaults to two decimals', () => {
    expect(currencyExponent('USD')).toBe(2);
    expect(currencyExponent('EUR')).toBe(2);
  });
});

describe('convertMinor', () => {
  it('converts USD cents to IDR rupiah', () => {
    // 100000 cents = $1000, at 16250.5 IDR per USD.
    expect(convertMinor(100000, 'USD', 'IDR', 16250.5, 1)).toBe(16_250_500);
  });

  it('converts IDR rupiah to USD cents', () => {
    expect(convertMinor(16_250_500, 'IDR', 'USD', 1, 16250.5)).toBe(100000);
  });

  it('is identity when rates and exponents match', () => {
    expect(convertMinor(12345, 'IDR', 'IDR', 1, 1)).toBe(12345);
  });

  it('rounds to the nearest minor unit', () => {
    // 1 cent at 16000 IDR/USD = 160 IDR exactly.
    expect(convertMinor(1, 'USD', 'IDR', 16000, 1)).toBe(160);
    // 1 JPY at 100 IDR/JPY = 100 IDR.
    expect(convertMinor(1, 'JPY', 'IDR', 100, 1)).toBe(100);
  });

  it('handles a three-decimal currency', () => {
    // 1000 fils (BHD, 3 decimals) = 1 BHD at 40000 IDR = 40000 IDR.
    expect(convertMinor(1000, 'BHD', 'IDR', 40000, 1)).toBe(40000);
  });
});
