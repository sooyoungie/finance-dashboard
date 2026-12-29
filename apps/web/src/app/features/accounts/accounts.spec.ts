import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Accounts } from './accounts';
import { Onboarding } from '../../core/onboarding';
import { Feedback } from '../../shared/feedback.service';
import { PageActions } from '../../core/page-actions';

function account(over: Record<string, unknown> = {}) {
  return {
    id: 'a1',
    name: 'BCA',
    type: 'bank',
    logoKey: 'bca',
    currency: 'IDR',
    openingBalanceMinor: 10_000_000,
    isArchived: false,
    balanceMinor: 12_450_000,
    ...over,
  };
}

describe('Accounts', () => {
  let http: HttpTestingController;
  const apiUrl = 'http://localhost:3000/api/v1/accounts';
  let dismissSnack: ((byAction?: boolean) => void) | null = null;

  beforeEach(async () => {
    localStorage.removeItem('fd.onboarding');
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [Accounts],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: MatSnackBar,
          useValue: {
            open: () => {
              const actions = new Subject<void>();
              const dismissed = new Subject<{ dismissedByAction: boolean }>();
              dismissSnack = (byAction = false) => dismissed.next({ dismissedByAction: byAction });
              return {
                onAction: () => actions.asObservable(),
                afterDismissed: () => dismissed.asObservable(),
              };
            },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Onboarding).state.set({
      welcomeSeen: true,
      goal: null,
      hintsSeen: [],
      dismissed: false,
    });
  });

  function make() {
    const fixture = TestBed.createComponent(Accounts);
    fixture.detectChanges();
    const list = http.expectOne(apiUrl);
    list.flush([
      account(),
      account({
        id: 'a2',
        name: 'OVO',
        type: 'ewallet',
        logoKey: 'ovo',
        balanceMinor: 860_000,
        openingBalanceMinor: 500_000,
      }),
      account({
        id: 'a3',
        name: 'Visa',
        type: 'credit_card',
        logoKey: 'visa',
        balanceMinor: -3_200_000,
      }),
    ]);
    fixture.detectChanges();
    http.expectOne(r=>r.url.endsWith('/transactions')).flush({items:[]});
    return { fixture, component: fixture.componentInstance };
  }

  afterEach(() => http.verify());

  it('opens activity scoped to the chosen account', () => {
    const {fixture,component} = make();
    component.selectedAccount.set('a2');
    fixture.detectChanges();
    http.expectOne(r => r.url.endsWith('/transactions') && r.params.get('accountId') === 'a2').flush({items:[]});
    expect(fixture.nativeElement.querySelector('.activity a').getAttribute('href')).toContain('accountId=a2');
  });

  it('shows a total band and ledger rows with type pills', () => {
    const { fixture } = make();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.total-band')?.textContent).toContain('3 accounts');
    expect(el.querySelectorAll('.acc').length).toBe(4); // 3 rows + add row
    expect(el.querySelector('.acc .pill')?.textContent).toContain('bank');
    expect(el.querySelector('.bal.neg')?.textContent).toContain('-');
  });

  it('opens the form from the dashed row and prefills from a logo pick', () => {
    const { fixture, component } = make();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('.add-dashed') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.formOpen()).toBeTruthy();

    const brandButton = Array.from(el.querySelectorAll<HTMLButtonElement>('.brand')).find(
      (button) => button.textContent?.includes('GoPay'),
    );
    expect(brandButton).toBeTruthy();
    brandButton!.click();
    fixture.detectChanges();
    expect(component.form.name).toBe('GoPay');
    expect(component.form.type).toBe('ewallet');
    expect(component.form.logoKey).toBe('gopay');
    expect(el.querySelector('.recog')?.textContent).toContain('GoPay recognised');
    expect(component.pickedBrand()?.name).toBe('GoPay');
  });

  it('locks name and type on a preset brand and frees them via Other', () => {
    const { fixture, component } = make();
    const el = fixture.nativeElement as HTMLElement;
    component.openForm();
    fixture.detectChanges();

    const gopay = Array.from(el.querySelectorAll<HTMLButtonElement>('.brand')).find(
      (button) => button.textContent?.includes('GoPay'),
    );
    gopay!.click();
    fixture.detectChanges();
    expect(component.isPreset()).toBe(true);
    const nameInput = el.querySelector<HTMLInputElement>('#acc-name');
    expect(nameInput?.readOnly).toBe(true);
    const segButtons = Array.from(el.querySelectorAll<HTMLButtonElement>('.seg button'));
    expect(segButtons.every((button) => button.disabled)).toBe(true);
    // No tick anywhere: selection is the ring alone.
    expect(el.querySelector('.tick')).toBeNull();

    const other = el.querySelector<HTMLButtonElement>('.brand.other');
    other!.click();
    fixture.detectChanges();
    expect(component.isPreset()).toBe(false);
    expect(component.form.logoKey).toBe('');
    expect(el.querySelector<HTMLInputElement>('#acc-name')?.readOnly).toBe(false);
    expect(Array.from(el.querySelectorAll<HTMLButtonElement>('.seg button')).every((b) => !b.disabled)).toBe(true);
    // Typing the name back into a catalogue brand re-locks it.
    component.form.name = 'BCA';
    component.onNameChange('BCA');
    expect(component.form.logoKey).toBe('bca');
    expect(component.isPreset()).toBe(true);
  });

  it('filters the brand grid as the search field is typed', () => {
    const { fixture, component } = make();
    component.searchBrands('ovo');
    fixture.detectChanges();
    const banks = component
      .brandGroups()
      .find((g) => g.type === 'bank')!.brands;
    expect(banks).toEqual([]);
    const wallets = component
      .brandGroups()
      .find((g) => g.type === 'ewallet')!.brands;
    expect(wallets.map((b) => b.key)).toEqual(['ovo']);
  });

  it('creates an account with the logo key and resets the form', () => {
    const { fixture, component } = make();
    component.openForm();
    fixture.detectChanges();
    component.pick({
      key: 'bca',
      name: 'BCA',
      short: 'BCA',
      color: '#0b5aa5',
      logo: '/logos/bca.svg',
      aliases: ['bca'],
      type: 'bank',
    });
    component.create();
    const post = http.expectOne(apiUrl);
    expect(post.request.body).toEqual({
      name: 'BCA',
      type: 'bank',
      logoKey: 'bca',
      openingBalanceMinor: 0,
    });
    post.flush(account({ id: 'a4' }));
    http.expectOne(apiUrl).flush([account({ id: 'a4' })]);
    expect(component.formOpen()).toBeFalsy();
    expect(component.form.name).toBe('');
  });

  it('deletes after the undo window and restores on undo', () => {
    const { component } = make();
    const feedback = TestBed.inject(Feedback);
    const offerSpy = vi.spyOn(feedback, 'offer');
    const rows = component.accounts();
    component.remove(rows[0]);
    expect(component.accounts().length).toBe(2);
    expect(offerSpy).toHaveBeenCalledTimes(1);
    const [message] = offerSpy.mock.calls[0] as unknown as [string];
    expect(message).toContain('BCA');
    // The undo window closes: the row stays hidden and the DELETE goes out.
    dismissSnack!();
    http.expectOne(`${apiUrl}/a1`).flush({});
    http.expectOne(apiUrl).flush(rows);
  });

  it('restores the row immediately when undo is pressed', () => {
    const { component } = make();
    const feedback = TestBed.inject(Feedback);
    const offerSpy = vi.spyOn(feedback, 'offer');
    const rows = component.accounts();
    component.remove(rows[0]);
    expect(component.accounts().length).toBe(2);
    const [, , undo] = offerSpy.mock.calls[0] as unknown as [string, () => void, () => void];
    undo?.();
    expect(component.accounts().length).toBe(3);
    expect(component.accounts()[0].id).toBe('a1');
    // The row came back: closing the snack must not send the DELETE.
    dismissSnack!(true);
  });
});
