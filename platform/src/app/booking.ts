import { Component, ViewChild, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { StadiumViewer, SelectionState } from './stadium-viewer';
import { ClubEvent, DemoOrder, OrderHistory, Quote, TICKETING, money } from './ticketing';

@Component({ standalone: true, imports: [RouterLink, FormsModule, StadiumViewer], template: `
  <div class="booking-wrap"><a routerLink="/" class="back-link">← Всички събития</a>
  @if (event(); as match) {
    <div class="booking-heading"><div><span class="eyebrow">{{match.venue}}</span><h1>{{match.title}} <span>–</span> {{match.opponent}}</h1><p>{{match.dateLabel}}</p></div><span class="pill">Демо · без плащане</span></div>
    <ol class="steps" aria-label="Стъпки на поръчката"><li [class.current]="stage() === 'seats'" [attr.aria-current]="stage() === 'seats' ? 'step' : null"><b>1</b> Избор на места</li><li [class.current]="stage() === 'review'" [attr.aria-current]="stage() === 'review' ? 'step' : null"><b>2</b> Преглед на поръчката</li><li [class.current]="stage() === 'done'" [attr.aria-current]="stage() === 'done' ? 'step' : null"><b>3</b> Потвърждение</li></ol>
    @if (error()) { <div role="alert" class="error">{{error()}}</div> }
    @if (stage() !== 'done') {
      <div class="booking-grid">
        <section class="viewer-panel" [hidden]="stage() !== 'seats'" aria-label="Избор на места"><stadium-viewer [unavailable]="unavailable" (selectionChange)="selection.set($event)" (checkout)="review()" /></section>
        @if (stage() === 'review') {
          <section class="review-panel"><span class="eyebrow">ПРЕДИ ПОТВЪРЖДЕНИЕТО</span><h2 tabindex="-1" id="review-heading">Твоите места те очакват.</h2><p>Провери избора си и завърши примерната поръчка.</p>
            <div class="review-note"><b>Това е демонстрация.</b> Не се извършва плащане или реална резервация. Няма да получиш имейл или валиден билет. Използвай примерни данни.</div>
            <form #form="ngForm" (ngSubmit)="form.valid && confirm()">
              <h3>Данни за поръчката</h3><label for="buyer-name">Име и фамилия</label><input id="buyer-name" name="name" [(ngModel)]="buyer.name" required maxlength="100" autocomplete="name" placeholder="Иван Иванов">
              <label for="buyer-email">Имейл адрес</label><input id="buyer-email" name="email" type="email" [(ngModel)]="buyer.email" required email maxlength="254" autocomplete="email" placeholder="fan@example.com">
              <small>Контактните данни остават само в тази страница и не се съхраняват с поръчката.</small>
              <label class="checkbox"><input type="checkbox" name="accepted" [(ngModel)]="accepted" required><span>Разбирам, че това е демо поръчка и не предоставя достъп до стадиона.</span></label>
              <button type="submit" class="button wide" [disabled]="!form.valid || pending()">{{pending() ? 'Обработване…' : 'Потвърди демо поръчката'}} <span>→</span></button>
            </form><button class="text-link" (click)="backToSeats()" [disabled]="pending()">← Обратно към местата</button>
          </section>
        }
        <aside class="order-summary" aria-label="Твоята поръчка"><div class="summary-title"><h2>Твоите места</h2><span>{{displayedSeats().length}} / 6</span></div>
          @if (!selection().items.length) { <div class="empty-selection"><span aria-hidden="true">⌖</span><h3>Открий своето място</h3><p>Избери сектор, блок и свободна седалка в 3D стадиона.</p></div> }
          <ul class="selected-seats">@for (seat of displayedSeats(); track seat.id) { <li>
            <div><b>{{seat.vip ? 'VIP ложа ' + seat.vip.box : 'Сектор ' + seat.sector}}</b><strong>{{money(seat.priceMinor)}}</strong></div>
            <p>{{seat.vip ? 'Кресло ' + seat.vip.number : 'Блок ' + seat.block + ' · Ред ' + seat.row + ' · Място ' + seat.seat}}</p><small>Вход {{seat.gate}}</small>
            @if (stage() === 'seats') { <div class="seat-actions">@if (seat.modelSeatId !== null) { <button [disabled]="selection().busy" (click)="viewer?.send('inspect',seat.modelSeatId)" [attr.aria-label]="'Виж място ' + seat.seat">Виж гледката ↗</button> }<button [disabled]="selection().busy" (click)="viewer?.send('remove',seat.id)" [attr.aria-label]="'Премахни място ' + seat.seat">Премахни</button></div> }
          </li> }</ul>
          <div class="summary-total"><span>Общо</span><b>{{money(total())}}</b></div><p class="price-note">Примерни цени в лева. Не са официални тарифи.</p>
          @if (stage() === 'seats') { <button class="button wide" [disabled]="!selection().items.length || selection().busy || pending()" (click)="review()">{{pending() ? 'Подготвяне…' : 'Продължи'}} <span>→</span></button> }
          <div class="summary-foot"><b>Мачът е по-хубав заедно.</b><p>До 6 места в една трибуна. Използвай „2 места заедно“ след избора на блок.</p></div>
        </aside>
      </div>
    } @else {
      @if (order(); as result) { <section class="confirmation"><div class="success-icon">✓</div><span class="eyebrow">ДЕМО ПОРЪЧКАТА Е ЗАВЪРШЕНА</span><h2 tabindex="-1" id="confirmation-heading">Твоето място в преживяването.</h2><p>Успешно премина през избора на места в 3D.</p><div class="receipt"><span>Номер на демо поръчка</span><b>{{result.reference}}</b><hr>@for (seat of result.items; track seat.id) { <p>{{seat.vip ? 'VIP ложа ' + seat.vip.box + ' · Кресло ' + seat.vip.number : 'Сектор ' + seat.sector + ' · Блок ' + seat.block + ' · Ред ' + seat.row + ' · Място ' + seat.seat}} <strong>{{money(seat.priceMinor)}}</strong></p> }<hr><p>Общо <strong>{{money(result.totalMinor)}}</strong></p></div><p class="demo-receipt-note">Това не е билет. Няма плащане, изпратен имейл или право на вход.</p><div class="confirmation-actions"><a routerLink="/orders" class="button">Моите демо поръчки →</a><a routerLink="/" class="button outline">Към началото</a></div></section> }
    }
  } @else if (loading()) { <p class="empty" role="status">Зареждане на събитието…</p> }
  @else { <section class="empty"><h1>Събитието не е достъпно.</h1><p>{{error()}}</p><a routerLink="/" class="button">Към събитията</a></section> }
  </div>
` })
export class BookingPage {
  private gateway = inject(TICKETING); private history = inject(OrderHistory); private route = inject(ActivatedRoute);
  @ViewChild(StadiumViewer) viewer?: StadiumViewer;
  event = signal<ClubEvent | null>(null); loading = signal(true); error = signal(''); pending = signal(false);
  selection = signal<SelectionState>({ items: [], busy: true, level: 'fly', block: -1 });
  stage = signal<'seats' | 'review' | 'done'>('seats'); quote = signal<Quote | null>(null); order = signal<DemoOrder | null>(null);
  displayedSeats = computed(() => this.stage() === 'review' ? this.quote()?.items || [] : this.selection().items);
  total = computed(() => this.stage() === 'review' ? this.quote()?.totalMinor || 0 : this.selection().items.reduce((n, s) => n + s.priceMinor, 0));
  unavailable: string[] = []; money = money; buyer = { name: '', email: '' }; accepted = false; private key = '';
  private loadVersion = 0;
  constructor() { this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(params => void this.load(params.get('eventId'))); }
  private async load(eventId: string | null) {
    const version = ++this.loadVersion;
    this.event.set(null); this.loading.set(true); this.error.set(''); this.pending.set(false);
    this.stage.set('seats'); this.quote.set(null); this.order.set(null); this.accepted = false;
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
    this.pending.set(true); this.error.set('');
    try { const order = await this.gateway.confirm(quote.id, this.buyer, this.key); this.history.add(order); this.order.set(order); this.stage.set('done'); this.buyer = { name: '', email: '' }; this.focus('confirmation-heading'); }
    catch (e) { this.error.set(e instanceof Error ? e.message : 'Поръчката не беше завършена. Опитай отново.'); } finally { this.pending.set(false); }
  }
  private focus(id: string) { setTimeout(() => document.getElementById(id)?.focus(), 0); }
}
