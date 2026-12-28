import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild, inject, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { SeatPricing, StadiumSeat, isSeat, money } from './ticketing';

interface Block { index: number; label: string; sector: string; available: number; away: boolean; priceMinor: number; }
export interface SelectionState { items: StadiumSeat[]; busy: boolean; level: string; block: number; }
@Component({ selector: 'stadium-viewer', template: `
  <div class="viewer-toolbar"><div><span class="live-dot"></span><b>Интерактивен 3D стадион</b></div><span>Избери сектор и блок от модела или от списъка</span></div>
  <div class="block-tools"><label for="block-select">Бърз избор на блок</label><select id="block-select" [disabled]="!ready() || state().busy" [value]="state().block" (change)="chooseBlock($event)"><option value="-1" disabled>Избери блок</option>
    @for (block of blocks(); track block.index) { <option [value]="block.index" [disabled]="!block.available">{{block.label}}{{block.away ? ' · гости' : ''}} · {{money(block.priceMinor)}}{{!block.available ? ' · няма места' : ''}}</option> }
  </select><button class="small-button" [disabled]="state().busy || state().level !== 'block'" (click)="send('together', 2)">2 места заедно</button><button class="small-button" [disabled]="state().busy || state().level !== 'block'" (click)="send('together', 3)">3 заедно</button></div>
  <div class="stadium-frame">
    <iframe #frame [src]="url" [attr.inert]="!ready() ? '' : null" title="Интерактивен 3D избор на места на стадион Българска армия" (load)="handshake()" allow="fullscreen"></iframe>
    @if (!ready()) { <div class="viewer-loading" role="status"><span class="spinner"></span>Подготвяме стадиона…</div> }
  </div>
  @if (slow()) { <div class="error" role="status">Зареждането отнема повече време. Проверете съобщението в 3D изгледа. <button (click)="reload()">Презареди 3D</button></div> }
  <div class="viewer-help"><span>Щракни върху сектор → блок → свободно място. За гледката избери „Виж“ в поръчката, после „Sit here“.</span><span>Завъртане: плъзни · Приближаване: скрол</span></div>
` })
export class StadiumViewer implements AfterViewInit, OnDestroy {
  @Input() unavailable: string[] = [];
  @Input() pricing?: SeatPricing;
  @Output() selectionChange = new EventEmitter<SelectionState>();
  @Output() checkout = new EventEmitter<void>();
  @ViewChild('frame') frame?: ElementRef<HTMLIFrameElement>;
  private sanitizer = inject(DomSanitizer);
  private channel = crypto.randomUUID();
  private address() { const u = new URL('stadium/index.html', document.baseURI); u.searchParams.set('embed', 'platform'); u.searchParams.set('channel', this.channel); return u.href; }
  url = this.sanitizer.bypassSecurityTrustResourceUrl(this.address());
  ready = signal(false); slow = signal(false); blocks = signal<Block[]>([]); money = money;
  state = signal<SelectionState>({ items: [], busy: true, level: 'fly', block: -1 });
  private timeout?: ReturnType<typeof setTimeout>;
  private pricingSent = false;
  private receive = (e: MessageEvent) => {
    const m = e.data;
    if (e.origin !== location.origin || e.source !== this.frame?.nativeElement.contentWindow || !m || m.source !== 'cska-stadium' || m.version !== 1 || m.channel !== this.channel) return;
    if (m.type === 'ready' && Array.isArray(m.payload?.blocks)) {
      const blocks = m.payload.blocks as Block[];
      if (blocks.length > 100 || !blocks.every(b => Number.isInteger(b.index) && typeof b.label === 'string' && Number.isInteger(b.available) && Number.isInteger(b.priceMinor))) return;
      if (this.pricing && !m.payload.pricingConfigured) {
        if (!this.pricingSent) { this.pricingSent = true; this.send('pricing', this.pricing); }
        return;
      }
      const first = !this.ready(); this.ready.set(true); this.slow.set(false); clearTimeout(this.timeout); this.blocks.set(blocks);
      if (first && this.unavailable.length) this.send('unavailable', this.unavailable);
    }
    if (m.type === 'selection') {
      const p = m.payload;
      if (!p || !Array.isArray(p.items) || p.items.length > 6 || !p.items.every(isSeat) || typeof p.busy !== 'boolean' || typeof p.level !== 'string' || !Number.isInteger(p.block)) return;
      this.state.set(p); this.selectionChange.emit(p);
    }
    if (m.type === 'checkout' && this.state().items.length) this.checkout.emit();
  };
  ngAfterViewInit() { window.addEventListener('message', this.receive); this.watchLoad(); }
  private watchLoad() { clearTimeout(this.timeout); this.timeout = setTimeout(() => { if (!this.ready()) this.slow.set(true); }, 45000); }
  handshake() { this.send('hello'); }
  send(type: string, payload: unknown = null) {
    this.frame?.nativeElement.contentWindow?.postMessage({ source: 'cska-platform', version: 1, channel: this.channel, type, payload }, location.origin);
  }
  chooseBlock(event: Event) { const n = Number((event.target as HTMLSelectElement).value); this.send('block', n); }
  reload() {
    this.send('dispose'); this.ready.set(false); this.slow.set(false); this.pricingSent = false;
    this.state.set({ items: [], busy: true, level: 'fly', block: -1 }); this.selectionChange.emit(this.state());
    this.channel = crypto.randomUUID(); this.url = this.sanitizer.bypassSecurityTrustResourceUrl(this.address()); this.watchLoad();
  }
  ngOnDestroy() { this.send('dispose'); clearTimeout(this.timeout); window.removeEventListener('message', this.receive); }
}
