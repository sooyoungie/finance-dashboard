import {
  afterRenderEffect,
  DestroyRef,
  Component,
  ElementRef,
  HostListener,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PhonePreview } from './phone-preview';
import { Receipt } from './receipt';

@Component({
  selector: 'app-landing',
  imports: [RouterLink, PhonePreview, Receipt],
  templateUrl: './landing.html',
  styleUrls: ['./landing.scss'],
})
export class Landing {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly menuOpen = signal(false);
  readonly lunchLogged = signal(false);
  /** Index of the feature illustration currently shown. */
  readonly activeFeature = signal(0);

  private readonly menuBtn = viewChild<ElementRef<HTMLButtonElement>>('menuBtn');
  private readonly topic0 = viewChild<ElementRef<HTMLDetailsElement>>('topic0');
  private readonly topic1 = viewChild<ElementRef<HTMLDetailsElement>>('topic1');
  private readonly topic2 = viewChild<ElementRef<HTMLDetailsElement>>('topic2');

  private readonly fragment = toSignal(inject(ActivatedRoute).fragment);

  constructor() {
    const breakpoint = window.matchMedia?.('(max-width: 760px)');
    const close = () => this.menuOpen.set(false);
    breakpoint?.addEventListener('change', close);
    inject(DestroyRef).onDestroy(() => breakpoint?.removeEventListener('change', close));
    afterRenderEffect(() => {
      const section = this.fragment();
      if (section) this.focusSection(section);
    });
  }

  selectSection(id: string): void {
    this.menuOpen.set(false);
    // The router does not emit when the same fragment is selected twice.
    if (this.fragment() === id) this.focusSection(id);
  }

  private focusSection(id: string): void {
    if (!['top', 'example', 'features', 'faq'].includes(id)) return;
    const section = this.host.nativeElement.querySelector<HTMLElement>('#' + id);
    section?.focus({ preventScroll: true });
    const smooth = window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches;
    section?.scrollIntoView?.({ behavior: smooth ? 'smooth' : 'instant' });
  }

  enterMenu(event: Event): void {
    if (!this.menuOpen() || (event as KeyboardEvent).shiftKey) return;
    event.preventDefault();
    this.host.nativeElement.querySelector<HTMLAnchorElement>('#links a')?.focus();
  }

  toggleMenu(event: Event): void {
    event.stopPropagation();
    this.menuOpen.set(!this.menuOpen());
  }

  toggleLunch(): void {
    this.lunchLogged.update((v) => !v);
  }

  onTopicToggle(event: Event, index: number): void {
    const el = event.target as HTMLDetailsElement | null;
    if (!el || !el.open) {
      return;
    }
    this.activeFeature.set(index);
    [this.topic0(), this.topic1(), this.topic2()].forEach((ref, i) => {
      const node = ref?.nativeElement;
      if (node && i !== index) {
        node.open = false;
      }
    });
  }

  onLinksKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab' || !this.menuOpen()) {
      return;
    }
    const current = event.target as HTMLElement;
    const links = event.currentTarget as HTMLElement;
    const first = links.querySelector('a');
    const last = links.lastElementChild as HTMLElement | null;
    if (!event.shiftKey && current === last) {
      event.preventDefault();
      this.menuOpen.set(false);
      this.host.nativeElement.querySelector<HTMLAnchorElement>('.hero .cta')?.focus();
    } else if (event.shiftKey && current === first) {
      event.preventDefault();
      this.menuOpen.set(false);
      this.menuBtn()?.nativeElement.focus();
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    const target = event.target as HTMLElement;
    if (this.menuOpen() && !target.closest('nav')) {
      this.menuOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.menuOpen()) {
      this.menuOpen.set(false);
      this.menuBtn()?.nativeElement.focus();
    }
  }

  @HostListener('document:focusin', ['$event'])
  onFocusIn(event: Event): void {
    const target = event.target as HTMLElement;
    if (this.menuOpen() && !target.closest('nav')) {
      this.menuOpen.set(false);
    }
  }
}
