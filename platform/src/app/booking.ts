import { Component, DestroyRef, Input, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { StadiumViewer, SelectionState } from './stadium-viewer';
import { ClubEvent, DemoOrder, OrderHistory, Quote, TICKETING, money, priceForProduct, productTitle } from './ticketing';
import { FAN_ID_MAX_LENGTH, FanCard, TicketHolder, validateTicketHolders } from './fan-cards';

@Component({ selector: 'ticket-booking', standalone: true, imports: [RouterLink, FormsModule, StadiumViewer], templateUrl: './booking.html' })
export class BookingPage implements OnInit {
  @Input() productId?: string;
  @Input() embedded = false;
  private destroyRef = inject(DestroyRef);
  isSeason = computed(() => this.event()?.kind === 'season');
  productTitle = productTitle;
  private gateway = inject(TICKETING); private history = inject(OrderHistory); private route = inject(ActivatedRoute);
  @ViewChild(StadiumViewer) viewer?: StadiumViewer;
  event = signal<ClubEvent | null>(null); loading = signal(true); error = signal(''); pending = signal(false);
  selection = signal<SelectionState>({ items: [], busy: true, level: 'fly', block: -1 });
  stage = signal<'seats' | 'review' | 'done'>('seats'); quote = signal<Quote | null>(null); order = signal<DemoOrder | null>(null);
  displayedSeats = computed(() => this.stage() === 'review' ? this.quote()?.items || [] : this.selection().items);
  fanDrafts = signal<Partial<Record<string, FanCard>>>({}); fanEdited = signal(false); fanIdMaxLength = FAN_ID_MAX_LENGTH;
  ticketHolders = computed<TicketHolder[]>(() => this.displayedSeats().map(s => ({
    seatId: s.id, cardId: this.fanDrafts()[s.id]?.cardId || '', fanId: this.fanDrafts()[s.id]?.fanId || '',
  })));
  fanError = computed(() => {
    if (this.stage() !== 'review' || !this.quote()) return '';
    try { validateTicketHolders(this.quote()!.items.map(s => s.id), this.ticketHolders(), this.history.fanCards(this.quote()!.eventId), this.isSeason() ? 'season' : 'match'); return ''; }
    catch (e) { return e instanceof Error ? e.message : 'Провери фен картите за билетите.'; }
  });
  total = computed(() => this.stage() === 'review' ? this.quote()?.totalMinor || 0 : this.selection().items.reduce((n, s) => n + s.priceMinor, 0));
  unavailable: string[] = []; money = money; buyer = { name: '', email: '' }; accepted = false; private key = '';
  private loadVersion = 0;
  updateFan(seatId: string, field: keyof FanCard, value: string) {
    this.fanEdited.set(true); this.error.set('');
    this.fanDrafts.update(drafts => ({ ...drafts, [seatId]: { ...(drafts[seatId] || { cardId: '', fanId: '' }), [field]: value } }));
  }
  updateSelection(state: SelectionState) {
    this.selection.set({ ...state, items: this.event() ? state.items.map(s => priceForProduct(this.event()!, s)) : state.items });
    // Assignments follow seat IDs, never array positions; removing or replacing a
    // seat must not silently transfer its fan to a different ticket.
    this.fanDrafts.update(drafts => Object.fromEntries(Object.entries(drafts).filter(([id]) => state.items.some(s => s.id === id))));
  }
  ngOnInit() { this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => void this.load(this.productId || params.get('eventId'))); }
  private async load(eventId: string | null) {
    const version = ++this.loadVersion;
    this.event.set(null); this.loading.set(true); this.error.set(''); this.pending.set(false);
    this.stage.set('seats'); this.quote.set(null); this.order.set(null); this.accepted = false;
    this.fanDrafts.set({}); this.fanEdited.set(false);
    this.buyer = { name: '', email: '' }; this.selection.set({ items: [], busy: true, level: 'fly', block: -1 });
    try { const event = (await this.gateway.events()).find(e => e.id === eventId);
      if (version !== this.loadVersion) return;
      if (event) { this.unavailable = this.history.unavailable(event.id); this.event.set(event); }
      else this.error.set('Избери събитие от началната страница.');
    } catch { if (version === this.loadVersion) this.error.set('Не успяхме да заредим събитието. Опитай отново от началната страница.'); }
    finally { if (version === this.loadVersion) this.loading.set(false); }
  }
  async review() {
    if (!this.event() || this.pending() || this.selection().busy || !this.selection().items.length || this.stage() !== 'seats') return;
    this.error.set(''); this.pending.set(true);
    try { this.quote.set(await this.gateway.quote(this.event()!.id, this.selection().items)); this.key = crypto.randomUUID(); this.stage.set('review'); this.focus('review-heading'); }
    catch (e) { this.error.set(e instanceof Error ? e.message : 'Неуспешна проверка на местата.'); } finally { this.pending.set(false); }
  }
  backToSeats() { this.stage.set('seats'); this.error.set(''); this.quote.set(null); this.accepted = false; }
  async confirm() {
    const quote = this.quote(); if (!quote || !this.accepted || this.pending()) return;
    this.fanEdited.set(true); if (this.fanError()) return;
    this.pending.set(true); this.error.set('');
    try { const order = await this.gateway.confirm(quote.id, this.buyer, this.ticketHolders(), this.key); this.history.add(order); this.order.set(order); this.stage.set('done'); this.buyer = { name: '', email: '' }; this.fanDrafts.set({}); this.focus('confirmation-heading'); }
    catch (e) { this.error.set(e instanceof Error ? e.message : 'Поръчката не беше завършена. Опитай отново.'); } finally { this.pending.set(false); }
  }
  private focus(id: string) { setTimeout(() => document.getElementById(id)?.focus(), 0); }
}
