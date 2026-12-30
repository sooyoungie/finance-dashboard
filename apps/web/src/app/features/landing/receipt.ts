import { Component, computed, input } from '@angular/core';

const rupiah = new Intl.NumberFormat('id-ID');
const budget = 2_000_000;

@Component({
  selector: 'app-receipt',
  templateUrl: './receipt.html',
  styleUrl: './receipt.scss',
})
export class Receipt {
  readonly lunchLogged = input.required<boolean>({ alias: 'logged' });
  private readonly cost = computed(() => (this.lunchLogged() ? 35_000 : 0));
  private readonly remaining = computed(() => 1_250_000 - this.cost());

  readonly walletText = computed(() => 'Rp ' + rupiah.format(1_000_000 - this.cost()));
  readonly foodText = computed(() => 'Rp ' + rupiah.format(this.remaining()));
  readonly progress = computed(() => (budget - this.remaining()) / budget);
}
