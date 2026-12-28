import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ClubEvent, TICKETING } from './ticketing';

@Component({ standalone: true, imports: [RouterLink], template: `
  <section class="hero">
    <img class="hero-image" src="media/17-night-pitch.jpg" alt="3D визуализация на Българска армия под прожекторите" fetchpriority="high">
    <div class="hero-content"><span class="eyebrow light">СТАДИОН „БЪЛГАРСКА АРМИЯ“</span>
      <h1>Твоят отбор.<br>Твоят дом.<br><em>Твоето място.</em></h1>
      <p>Преди да бъдеш на трибуната, виж терена от своето място. Избери билет с интерактивния 3D стадион.</p>
      <a class="button light-button" routerLink="/tickets/army-demo">Избери място в 3D <span>↗</span></a>
    </div>
    <div class="hero-caption"><i></i> ИНТЕРАКТИВЕН 3D МОДЕЛ <span>Визуализация от проекта</span></div>
  </section>
  <div class="benefits"><div><b>01</b><span>Избери сектор<small>А, Б, В или Г</small></span></div><div><b>02</b><span>Виж гледката<small>От конкретното място</small></span></div><div><b>03</b><span>Бъдете заедно<small>До 6 места в една поръчка</small></span></div></div>
  <section class="section wrap"><div class="section-heading"><div><span class="eyebrow">БИЛЕТИ ЗА МАЧОВЕ</span><h2>Следващата среща започва тук.</h2></div><span class="pill">Демо програма</span></div>
    @if (error()) { <div class="error" role="alert">{{error()}} <button (click)="load()">Опитай отново</button></div> }
    @else if (!events()) { <p role="status">Зареждане на събитията…</p> }
    @else {
      @for (event of events(); track event.id) {
        <article class="event-card"><div class="match-art"><img src="media/cska-crest.webp" alt="ЦСКА"><span>СРЕЩУ</span><div class="opponent-mark" aria-hidden="true">ГОСТ</div></div>
          <div class="event-copy"><span class="eyebrow">ДЕМОНСТРАЦИОННО СЪБИТИЕ</span><h3>{{event.title}} <span>–</span> {{event.opponent}}</h3><p>{{event.dateLabel}}</p><p class="venue">{{event.venue}}</p></div>
          <div class="event-action"><span>Места от интерактивния модел</span><a class="button" [routerLink]="['/tickets',event.id]">Избери билети <span>→</span></a><small>Примерни цени · без плащане</small></div>
        </article>
      } @empty { <p class="empty">В момента няма публикувани събития.</p> }
    }
  </section>
  <section class="experience wrap"><div class="experience-image"><img src="media/16-daylight-pitch.jpg" alt="Гледката към терена от сектор Г в 3D модела" loading="lazy"><span>ПОГЛЕД ОТ ТРИБУНАТА</span></div>
    <div class="experience-copy"><span class="eyebrow">ПОВЕЧЕ ОТ СХЕМА НА СТАДИОНА</span><h2>Не просто място.<br>Твоята гледка към мача.</h2><p>Разгледай секторите, приближи избраната седалка и погледни към терена. Изпробвай дневно и вечерно осветление или разгледай VIP ложите.</p><a class="text-link" routerLink="/tickets/army-demo">Влез в стадиона <span>↗</span></a></div>
  </section>
  <section class="official-banner wrap"><div><span class="eyebrow">ЗА ИСТИНСКИЯ МАЧ</span><h3>Официални билети и абонаментни карти</h3><p>Тук разглеждаш концепция. Актуалните предложения са в платформата на клуба.</p></div><a class="button outline" href="https://tickets.cska.bg/bg/" target="_blank" rel="noopener noreferrer">Към официалния сайт ↗</a></section>
` })
export class HomePage {
  private gateway = inject(TICKETING);
  events = signal<ClubEvent[] | null>(null); error = signal('');
  constructor() { void this.load(); }
  async load() { this.error.set(''); try { this.events.set(await this.gateway.events()); } catch { this.error.set('Не успяхме да заредим събитията.'); } }
}
