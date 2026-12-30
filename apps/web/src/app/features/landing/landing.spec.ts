import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Landing } from './landing';

function rp(minor: number): string {
  return 'Rp ' + new Intl.NumberFormat('id-ID').format(minor);
}

describe('Landing interactions', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<Landing>>;
  let component: Landing;
  let el: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Landing],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(Landing);
    component = fixture.componentInstance;
    fixture.detectChanges();
    el = fixture.nativeElement;
  });

  it('has one focusable main landmark and exactly one h1', () => {
    const mains = el.querySelectorAll('main');
    expect(mains.length).toBe(1);
    expect(mains[0].id).toBe('main');
    expect(mains[0].getAttribute('tabindex')).toBe('-1');
    expect(el.querySelectorAll('h1').length).toBe(1);
    // No second skip link inside the feature.
    expect(el.querySelectorAll('.skip')).toHaveLength(0);
  });

  it('links signup to /register and login to /login', () => {
    const hrefs = Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs.filter((href) => href === '/register')).toHaveLength(3);
    expect(hrefs.filter((href) => href === '/login')).toHaveLength(2);
    expect(hrefs.some((h) => (h ?? '').includes('vercel.app'))).toBe(false);
  });

  it('receipt toggle logs and undoes the sample lunch with derived amounts', () => {
    const btn = el.querySelector('#add') as HTMLButtonElement;
    expect(btn).toBeTruthy();
    expect((el.querySelector('#wallet') as HTMLElement).textContent?.trim()).toBe(rp(1_000_000));
    expect((el.querySelector('#food') as HTMLElement).textContent?.trim()).toBe(rp(1_250_000));
    const meter = el.querySelector<HTMLElement>('#progress')!;
    expect(meter.style.transform).toBe('scaleX(0.375)');
    btn.click();
    fixture.detectChanges();
    expect(meter.style.transform).toBe('scaleX(0.3925)');
    expect((el.querySelector('#wallet') as HTMLElement).textContent?.trim()).toBe(rp(965_000));
    expect((el.querySelector('#food') as HTMLElement).textContent?.trim()).toBe(rp(1_215_000));
    expect((el.querySelector('#status') as HTMLElement).textContent).toContain('Lunch logged');
    btn.click();
    fixture.detectChanges();
    expect((el.querySelector('#wallet') as HTMLElement).textContent?.trim()).toBe(rp(1_000_000));
    expect((el.querySelector('#food') as HTMLElement).textContent?.trim()).toBe(rp(1_250_000));
  });

  it('feature topics switch illustration and keep the last one when closed', () => {
    const topics = el.querySelectorAll('.topics details');
    expect(topics.length).toBe(3);
    const samples = el.querySelectorAll('.sample');
    expect((topics[0] as HTMLDetailsElement).open).toBe(true);
    fixture.detectChanges();
    expect((samples[0] as HTMLElement).hidden).toBe(false);
    expect((samples[1] as HTMLElement).hidden).toBe(true);

    const second = topics[1] as HTMLDetailsElement;
    second.open = true;
    second.dispatchEvent(new Event('toggle'));
    fixture.detectChanges();
    expect(component.activeFeature()).toBe(1);
    expect((samples[1] as HTMLElement).hidden).toBe(false);
    expect((topics[0] as HTMLDetailsElement).open).toBe(false);

    // Closing the last open topic keeps its illustration.
    second.open = false;
    second.dispatchEvent(new Event('toggle'));
    fixture.detectChanges();
    expect(component.activeFeature()).toBe(1);
    for (const idx of [2, 0]) {
      (topics[idx] as HTMLDetailsElement).open = true;
      topics[idx].dispatchEvent(new Event('toggle'));
      fixture.detectChanges();
      expect(el.querySelectorAll('.topics details[open]')).toHaveLength(1);
      expect(el.querySelector('.sample:not([hidden])')).toBe(samples[idx]);
    }
  });

  it('FAQ items toggle independently', () => {
    const faqs = el.querySelectorAll('#faq details');
    expect(faqs.length).toBe(4);
    (faqs[0] as HTMLDetailsElement).open = true;
    (faqs[1] as HTMLDetailsElement).open = true;
    faqs[1].dispatchEvent(new Event('toggle'));
    fixture.detectChanges();
    expect((faqs[0] as HTMLDetailsElement).open).toBe(true);
    expect((faqs[1] as HTMLDetailsElement).open).toBe(true);
    expect(component.activeFeature()).toBe(0);
  });

  it('mobile menu toggles and Esc closes it back to the button', () => {
    const btn = el.querySelector('.menu') as HTMLButtonElement;
    btn.click();
    fixture.detectChanges();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    btn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(document.activeElement).toBe(el.querySelector('#links a'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(component.menuOpen()).toBe(false);
  });
});
