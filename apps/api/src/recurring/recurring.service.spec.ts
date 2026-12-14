import { advance } from './recurring.service.js';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('advance', () => {
  it('adds days for daily rules', () => {
    expect(advance(d('2026-12-13'), 'daily', 1)).toEqual(d('2026-12-14'));
    expect(advance(d('2026-12-13'), 'daily', 3)).toEqual(d('2026-12-16'));
  });

  it('adds weeks for weekly rules', () => {
    expect(advance(d('2026-12-13'), 'weekly', 2)).toEqual(d('2026-12-27'));
  });

  it('adds months and keeps the same day', () => {
    expect(advance(d('2026-12-01'), 'monthly', 1)).toEqual(d('2027-01-01'));
  });

  it('rolls over the year for monthly rules in December', () => {
    expect(advance(d('2026-12-15'), 'monthly', 1)).toEqual(d('2027-01-15'));
  });

  it('adds years for yearly rules', () => {
    expect(advance(d('2026-12-13'), 'yearly', 1)).toEqual(d('2027-12-13'));
  });
});
