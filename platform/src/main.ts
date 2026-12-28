import { Component } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, RouterLink, RouterLinkActive, RouterOutlet, withHashLocation, withInMemoryScrolling } from '@angular/router';
import { TICKETING, DemoTicketingGateway } from './app/ticketing';

@Component({
  selector: 'app-root', imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <a class="skip-link" href="#main-content" (click)="focusMain($event)">Към съдържанието</a>
    <div class="demo-strip"><span>КОНЦЕПЦИЯ ЗА ЦСКА</span> Демонстрационна платформа · няма реални продажби</div>
    <header class="site-header">
      <a class="brand" routerLink="/" aria-label="ЦСКА · начало"><img src="media/cska-crest.webp" alt="Емблема на ЦСКА" width="54" height="68"><span><b>ЦСКА</b><small>ДОМЪТ НА АРМЕЙЦИТЕ</small></span></a>
      <nav aria-label="Основна навигация">
        <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{exact:true}">Билети</a>
        <a routerLink="/season-cards" routerLinkActive="active">Абонаментни карти</a>
        <a routerLink="/information" routerLinkActive="active">Как работи</a>
        <a href="https://cska.bg" target="_blank" rel="noopener noreferrer" class="club-link">Клубът ↗</a>
      </nav>
      <a class="orders-link" routerLink="/orders" routerLinkActive="active"><span aria-hidden="true">▤</span> Моите поръчки</a>
    </header>
    <main id="main-content" tabindex="-1"><router-outlet /></main>
    <footer class="site-footer"><div><b>ЦСКА СОФИЯ</b><span>Един клуб. Един дом. Твоето място.</span></div><p>Независима демонстрация за представяне пред клуба.<br>За реални билети: <a href="https://tickets.cska.bg/bg/" target="_blank" rel="noopener noreferrer">tickets.cska.bg ↗</a></p></footer>
  `
})
class App {
  focusMain(event: Event) { event.preventDefault(); document.getElementById('main-content')?.focus(); }
}
bootstrapApplication(App, { providers: [
  provideHttpClient(), { provide: TICKETING, useExisting: DemoTicketingGateway },
  provideRouter([
    { path: '', loadComponent: () => import('./app/home').then(m => m.HomePage), title: 'ЦСКА · Билети и 3D стадион' },
    { path: 'season-cards', loadComponent: () => import('./app/season-cards').then(m => m.SeasonCardsPage), title: 'ЦСКА · Абонаментни карти 2026/27' },
    { path: 'tickets/:eventId', loadComponent: () => import('./app/booking').then(m => m.BookingPage), title: 'ЦСКА · Избери своето място' },
    { path: 'orders', loadComponent: () => import('./app/pages').then(m => m.OrdersPage), title: 'ЦСКА · Демо поръчки' },
    { path: 'information', loadComponent: () => import('./app/pages').then(m => m.InformationPage), title: 'ЦСКА · Как работи' },
    { path: '**', redirectTo: '' }
  ], withHashLocation(), withInMemoryScrolling({ scrollPositionRestoration: 'top' }))
] }).catch(error => { console.error(error); document.body.textContent = 'Неуспешно зареждане. Моля, презаредете страницата.'; });
