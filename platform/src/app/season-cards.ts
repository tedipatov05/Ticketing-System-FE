import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BookingPage } from './booking';
import { ClubEvent, TICKETING, money } from './ticketing';

@Component({ imports: [RouterLink, BookingPage], templateUrl: './season-cards.html' })
export class SeasonCardsPage {
  private gateway = inject(TICKETING);
  campaign = signal<ClubEvent | null>(null); loading = signal(true); error = signal(''); started = signal(false);
  money = money; sectors = ['Г', 'Б', 'В', 'А'] as const;
  constructor() { void this.load(); }
  async load() {
    this.error.set(''); this.loading.set(true);
    try { this.campaign.set((await this.gateway.events()).find(e => e.kind === 'season') || null); }
    catch { this.error.set('Не успяхме да заредим абонаментните карти. Опитай отново.'); }
    finally { this.loading.set(false); }
  }
  start() {
    this.started.set(true);
    setTimeout(() => { const section = document.getElementById('season-seat-picker'); section?.scrollIntoView({ block: 'start' }); section?.focus({ preventScroll: true }); }, 0);
  }
}
