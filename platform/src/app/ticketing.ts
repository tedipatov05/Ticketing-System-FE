import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { FanCard, TicketHolder, isFanCard, normalizeFanId, validateTicketHolders } from './fan-cards';

export interface StadiumSeat {
  id: string; modelSeatId: number | null; sector: string; gate: string; block: string; row: number; seat: number;
  priceMinor: number; currency: 'BGN'; vip: { box: number; chair: number; number: number } | null;
}
export interface SeatPricing { sectorMinor: Record<'А' | 'Б' | 'В' | 'Г', number>; vipMinor: number; }
export interface ClubEvent {
  id: string; title: string; opponent: string; dateLabel: string; venue: string; demo: boolean;
  kind?: 'match' | 'season'; season?: string; pricing?: SeatPricing;
}
export interface Quote { id: string; eventId: string; product?: ClubEvent; items: StadiumSeat[]; totalMinor: number; currency: 'BGN'; expiresAt: number; }
// null is accepted only when reading older demo orders, before fan cards existed.
export interface OrderTicket extends StadiumSeat { fanCard: FanCard | null; }
export interface DemoOrder extends Quote { items: OrderTicket[]; reference: string; createdAt: string; demo: true; }
export interface Buyer { name: string; email: string; }
export interface TicketingGateway {
  events(): Promise<ClubEvent[]>;
  quote(eventId: string, seats: StadiumSeat[]): Promise<Quote>;
  confirm(quoteId: string, buyer: Buyer, ticketHolders: TicketHolder[], idempotencyKey: string): Promise<DemoOrder>;
}
export const TICKETING = new InjectionToken<TicketingGateway>('TicketingGateway');
export const API_BASE = new InjectionToken<string>('Ticketing API base', { factory: () => '/api' });
export const DEMO_EVENT: ClubEvent = { id: 'army-demo', title: 'ЦСКА', opponent: 'Гостуващ отбор',
  dateLabel: 'Демонстрационен мач · без насрочена дата', venue: 'Стадион „Българска армия“', demo: true, kind: 'match', season: '2026/27' };
// Explicit demonstration tariffs. Official season pricing is behind club login.
export const DEMO_SEASON: ClubEvent = { id: 'season-2026-27', kind: 'season', season: '2026/27',
  title: 'Абонаментна карта', opponent: '', dateLabel: 'Сезон 2026/27', venue: DEMO_EVENT.venue, demo: true,
  pricing: { sectorMinor: { 'А': 60000, 'Б': 30000, 'В': 35000, 'Г': 25000 }, vipMinor: 250000 } };
const PRODUCTS = [DEMO_EVENT, DEMO_SEASON];
export const productTitle = (product: ClubEvent) => product.kind === 'season'
  ? `${product.title} · ${product.dateLabel}` : `${product.title} – ${product.opponent}`;
export const orderProduct = (order: DemoOrder): ClubEvent => order.product || PRODUCTS.find(p => p.id === order.eventId) ||
  { id: order.eventId, title: 'Демо събитие', opponent: '', dateLabel: '', venue: DEMO_EVENT.venue, demo: true };
function overlaps(a: ClubEvent, b: ClubEvent): boolean {
  return a.id === b.id || !!a.season && a.season === b.season && (a.kind === 'season' || b.kind === 'season');
}
export function priceForProduct(product: ClubEvent, seat: StadiumSeat): StadiumSeat {
  const price = product.pricing;
  return { ...seat, priceMinor: price ? (seat.vip ? price.vipMinor : price.sectorMinor[seat.sector as keyof SeatPricing['sectorMinor']]) : seat.priceMinor };
}
export const money = (minor: number) => (minor / 100).toLocaleString('bg-BG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' лв.';
export function isSeat(s: unknown): s is StadiumSeat {
  if (!s || typeof s !== 'object') return false;
  const v = s as StadiumSeat;
  return typeof v.id === 'string' && /^(seat|vip):\d+$/.test(v.id) &&
    (v.modelSeatId === null || Number.isInteger(v.modelSeatId) && v.modelSeatId >= 0) &&
    ['А', 'Б', 'В', 'Г'].includes(v.sector) && typeof v.block === 'string' && v.block.length < 40 &&
    typeof v.gate === 'string' && v.gate.length < 20 && Number.isInteger(v.row) && v.row > 0 &&
    Number.isInteger(v.seat) && v.seat > 0 && Number.isInteger(v.priceMinor) && v.priceMinor > 0 &&
    v.priceMinor <= 1000000 && v.currency === 'BGN' &&
    (v.vip === null || !!v.vip && Number.isInteger(v.vip.box) && Number.isInteger(v.vip.chair) && Number.isInteger(v.vip.number));
}

@Injectable({ providedIn: 'root' })
export class OrderHistory {
  private readonly key = 'cska-demo-orders-v1';
  readonly orders = signal<DemoOrder[]>(this.read());
  readonly storageNotice = signal('');
  private read(): DemoOrder[] {
    try {
      const data: unknown = JSON.parse(sessionStorage.getItem(this.key) || '[]');
      if (!Array.isArray(data)) return [];
      return data.filter((o): o is DemoOrder => o && o.demo === true && typeof o.reference === 'string' &&
        typeof o.eventId === 'string' && typeof o.createdAt === 'string' && Array.isArray(o.items) &&
        o.items.length > 0 && o.items.length <= 6 && o.items.every(isSeat) &&
        o.items.every((s: OrderTicket) => s.fanCard == null || isFanCard(s.fanCard)) &&
        o.totalMinor === o.items.reduce((n: number, s: StadiumSeat) => n + s.priceMinor, 0))
        .map(o => ({ ...o, items: o.items.map(s => ({ ...s, fanCard: s.fanCard ? {
          cardId: normalizeFanId(s.fanCard.cardId), fanId: normalizeFanId(s.fanCard.fanId),
        } : null })) }));
    } catch { return []; }
  }
  add(order: DemoOrder) {
    if (this.orders().some(o => o.reference === order.reference)) return;
    // Retain all issued identities: pruning the display history would otherwise
    // allow the oldest fan to buy a second ticket after 50 orders.
    this.orders.update(list => [order, ...list]);
    try { sessionStorage.setItem(this.key, JSON.stringify(this.orders())); }
    catch { this.storageNotice.set('Историята е достъпна само докато тази страница е отворена.'); }
  }
  unavailable(eventId: string) {
    return [...new Set(this.relatedOrders(eventId).flatMap(o => o.items.flatMap(s =>
      s.modelSeatId === null ? [s.id] : [s.id, `seat:${s.modelSeatId}`])))];
  }
  fanCards(eventId: string): FanCard[] {
    return this.relatedOrders(eventId).flatMap(o =>
      o.items.flatMap(s => s.fanCard ? [{ ...s.fanCard }] : []));
  }
  private relatedOrders(eventId: string) {
    const product = PRODUCTS.find(p => p.id === eventId);
    return this.orders().filter(o => product ? overlaps(product, orderProduct(o)) : o.eventId === eventId);
  }
}

@Injectable({ providedIn: 'root' })
export class DemoTicketingGateway implements TicketingGateway {
  private history = inject(OrderHistory);
  private quotes = new Map<string, Quote>();
  private confirmations = new Map<string, DemoOrder>();
  async events() { return structuredClone(PRODUCTS); }
  async quote(eventId: string, seats: StadiumSeat[]): Promise<Quote> {
    const product = PRODUCTS.find(p => p.id === eventId);
    if (!product || !seats.length || seats.length > 6 || !seats.every(isSeat) ||
      new Set(seats.map(s => s.id)).size !== seats.length) throw Error('Изберете от 1 до 6 валидни места.');
    const taken = this.history.unavailable(eventId);
    if (seats.some(s => taken.includes(s.id) || s.modelSeatId !== null && taken.includes(`seat:${s.modelSeatId}`)))
      throw Error('Някое от местата вече е заето с демо билет или абонамент за този период. Изберете друго място.');
    const items = seats.map(s => priceForProduct(product, structuredClone(s)));
    const quote: Quote = { id: crypto.randomUUID(), eventId, product: structuredClone(product), items,
      totalMinor: items.reduce((n, s) => n + s.priceMinor, 0), currency: 'BGN', expiresAt: Date.now() + 10 * 60 * 1000 };
    // Bound transient state; offers are not real seat reservations.
    for (const [id, q] of this.quotes) if (q.expiresAt < Date.now()) this.quotes.delete(id);
    this.quotes.set(quote.id, quote); return structuredClone(quote);
  }
  async confirm(quoteId: string, buyer: Buyer, ticketHolders: TicketHolder[], key: string): Promise<DemoOrder> {
    const previous = this.confirmations.get(key); if (previous) return previous;
    const q = this.quotes.get(quoteId);
    if (!q || q.expiresAt <= Date.now()) throw Error('Прегледът е изтекъл. Върнете се към местата и продължете отново.');
    if (!buyer.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email)) throw Error('Въведете име и валиден имейл.');
    const holders = validateTicketHolders(q.items.map(s => s.id), ticketHolders, this.history.fanCards(q.eventId), q.product?.kind === 'season' ? 'season' : 'match');
    // Validate and commit in one synchronous turn so duplicate submissions cannot
    // pass availability checks before the first order is recorded.
    const taken = this.history.unavailable(q.eventId);
    if (q.items.some(s => taken.includes(s.id) || s.modelSeatId !== null && taken.includes(`seat:${s.modelSeatId}`)))
      throw Error('Някое от местата вече е заето с демо билет или абонамент за този период. Изберете друго място.');
    // Contact details never leave the page and are deliberately not stored.
    const order: DemoOrder = { ...structuredClone(q), reference: 'DEMO-' + crypto.randomUUID().slice(0, 8).toUpperCase(),
      items: q.items.map((seat, i) => ({ ...structuredClone(seat), fanCard: { cardId: holders[i].cardId, fanId: holders[i].fanId } })),
      createdAt: new Date().toISOString(), demo: true };
    this.history.add(order); this.confirmations.set(key, order); this.quotes.delete(quoteId); return order;
  }
}

// Optional adapter, deliberately NOT provided by the demo bootstrap.
// The server must validate inventory, own prices and issue the quote. Never trust viewer totals.
@Injectable()
export class HttpTicketingGateway implements TicketingGateway {
  private http = inject(HttpClient);
  private base = inject(API_BASE);
  events() { return firstValueFrom(this.http.get<ClubEvent[]>(`${this.base}/events`)); }
  quote(eventId: string, seats: StadiumSeat[]) {
    return firstValueFrom(this.http.post<Quote>(`${this.base}/quotes`, { eventId, seatIds: seats.map(s => s.id) }));
  }
  confirm(quoteId: string, buyer: Buyer, ticketHolders: TicketHolder[], key: string) {
    return firstValueFrom(this.http.post<DemoOrder>(`${this.base}/demo-orders`, { quoteId, buyer, ticketHolders }, { headers: { 'Idempotency-Key': key } }));
  }
}
