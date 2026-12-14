import { csvField, parseCsv, toCsv } from './csv.js';

describe('parseCsv', () => {
  it('parses plain rows and skips empty lines', () => {
    expect(parseCsv('a,b\r\n1,2\r\n\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('handles quoted fields with commas and escaped quotes', () => {
    expect(parseCsv('note\n"Lunch, coffee"\n"He said ""hi"""\n')).toEqual([
      ['note'],
      ['Lunch, coffee'],
      ['He said "hi"'],
    ]);
  });

  it('strips a UTF-8 BOM', () => {
    expect(parseCsv('\uFEFFdate,type\n2026-12-01,expense')).toEqual([
      ['date', 'type'],
      ['2026-12-01', 'expense'],
    ]);
  });
});

describe('csvField', () => {
  it('quotes only when needed', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField(125000)).toBe('125000');
    expect(csvField(10n)).toBe('10');
    expect(csvField(null)).toBe('');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
  });
});

describe('toCsv', () => {
  it('round-trips through parseCsv', () => {
    const rows = [
      ['date', 'type', 'amount_minor', 'note'],
      ['2026-12-01', 'expense', 25000, 'Lunch, coffee'],
      ['2026-12-02', 'income', 12000000, 'Salary'],
    ];
    expect(parseCsv(toCsv(rows))).toEqual(rows.map((r) => r.map(String)));
  });
});
