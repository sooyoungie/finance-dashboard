import { Pipe, PipeTransform } from '@angular/core';

/**
 * Formats an integer amount in the smallest currency unit as a currency string.
 * IDR renders with no decimals; other currencies use their default fraction.
 */
@Pipe({ name: 'currencyMinor' })
export class CurrencyMinorPipe implements PipeTransform {
  transform(
    valueMinor: number | string | bigint | null | undefined,
    currency = 'IDR',
    locale = 'id-ID',
  ): string {
    if (valueMinor === null || valueMinor === undefined) {
      return '';
    }
    const minor = Number(valueMinor);
    const fractionDigits = currency === 'IDR' ? 0 : 2;
    const divisor = currency === 'IDR' ? 1 : 100;
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(minor / divisor);
  }
}
