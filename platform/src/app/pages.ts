import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { OrderHistory, money, orderProduct, productTitle } from './ticketing';

@Component({ imports: [RouterLink, DatePipe], template: `
  <section class="wrap section orders-page"><span class="eyebrow">ТВОЯТ ИЗБОР</span><h1>Моите демо поръчки</h1><p>История за този раздел на браузъра. Няма издадени реални билети.</p>
    @if (history.storageNotice()) { <p role="status">{{history.storageNotice()}}</p> }
    @for (order of history.orders(); track order.reference) {
      @let product = orderProduct(order);
      <article class="history-card"><header><div><span class="eyebrow">{{product.kind === 'season' ? 'АБОНАМЕНТНА КАРТА' : 'ДЕМО ПОРЪЧКА'}}</span><h2>{{order.reference}}</h2><small>{{order.createdAt | date:'dd.MM.yyyy · HH:mm'}}</small></div><span class="pill">Завършена демонстрация</span></header>
        <h3>{{product.kind === 'season' ? product.title : productTitle(product)}}</h3><p>{{product.venue}} · {{product.dateLabel}}</p>
        <ul>@for (seat of order.items; track seat.id) { <li><div>{{seat.vip ? 'VIP ложа ' + seat.vip.box + ' · Кресло ' + seat.vip.number : 'Сектор ' + seat.sector + ' · Блок ' + seat.block + ' · Ред ' + seat.row + ' · Място ' + seat.seat}}@if (seat.fanCard; as card) { <small class="ticket-holder">ID на карта: {{card.cardId}} · ID на фен: {{card.fanId}}</small> } @else { <small>Фен карта не е въведена (стара демо поръчка).</small> }</div><b>{{money(seat.priceMinor)}}</b></li> }</ul>
        <footer><strong>Общо {{money(order.totalMinor)}}</strong><span>Не е валидно за вход</span></footer>
      </article>
    } @empty { <div class="empty empty-orders"><span aria-hidden="true">▤</span><h2>Още няма поръчки.</h2><p>Разгледай стадиона и избери своето място.</p><a class="button" routerLink="/tickets/army-demo">Към 3D стадиона →</a></div> }
  </section>
` })
export class OrdersPage { history = inject(OrderHistory); money = money; orderProduct = orderProduct; productTitle = productTitle; }

@Component({ imports: [RouterLink], template: `
  <section class="wrap section info-page"><span class="eyebrow">ОТ ТРИБУНАТА ДО ТЕРЕНА</span><h1>Избери с поглед към мача.</h1><p class="lead">Три стъпки, за да откриеш своето място на „Българска армия“.</p>
    <div class="info-steps"><article><b>01</b><h2>Разгледай стадиона</h2><p>Отвори демо събитието. След началния полет избери сектор и блок. Щракване или клавиш ускорява интрото.</p></article><article><b>02</b><h2>Виж от мястото</h2><p>Избери свободна седалка и натисни „Виж гледката“. В картата избери „Sit here“, за да погледнеш към терена от нея. „Back“ те връща към избора.</p></article><article><b>03</b><h2>Прегледай избора</h2><p>Добави до шест места в една трибуна, въведи фен карта за всеки билет и завърши демо поръчката. Не се изисква банкова карта.</p></article></div>
    <h2>Полезно преди да започнеш</h2>
    <details open><summary>Това официалната платформа ли е?</summary><p>Не. Това е независима работеща концепция за представяне пред ЦСКА. Реални билети се предлагат на <a href="https://tickets.cska.bg/bg/" target="_blank" rel="noopener noreferrer">tickets.cska.bg</a>.</p></details>
    <details><summary>Цените и свободните места реални ли са?</summary><p>Не. Наличностите са генерирани за демонстрацията, а цените са примерни стойности в лева от текущия 3D модел. Няма резервация на реални места. Номерацията трябва да се съгласува с официалния регистър на клуба.</p></details>
    <details><summary>Може ли да изберем места едно до друго?</summary><p>Да. Избери блок и използвай „2 места заедно“ или „3 заедно“. Можеш и да добавяш отделни места или да използваш Shift при избиране на поредица на компютър.</p></details>
    <details><summary>Нужна ли е фен карта за всеки билет?</summary><p>Да. За всеки билет, включително VIP, въведи ID на карта и ID на фен. Един фен може да има само един билет за същия мач. Повторенията се проверяват в текущата поръчка и в завършените демо поръчки в този раздел на браузъра. Използвай примерни ID — няма връзка с регистъра на клуба.</p></details>
    <details><summary>Има ли VIP изглед и нощен режим?</summary><p>Да. От картата на избрано място можеш да разгледаш VIP надграждане. Бутонът за VIP в 3D изгледа отваря директно ложите. Превключвателят горе вдясно в стадиона сменя дневното и вечерното осветление.</p></details>
    <details><summary>Какво се запазва?</summary><p>Демо поръчките, включително ID на карта и ID на фен за всеки билет, се пазят за текущия раздел на браузъра. Името и имейлът от формуляра не се изпращат и не се запазват с поръчката. Затварянето на раздела премахва историята.</p></details>
    <details><summary>Какво е нужно за 3D стадиона?</summary><p>Актуален браузър с WebGL и включено хардуерно ускорение. На по-слаби устройства началният полет може да е видео, а детайлните текстури се зареждат постепенно. При проблем използвай бутона за презареждане в 3D изгледа.</p></details>
    <a class="button" routerLink="/tickets/army-demo">Изпробвай 3D избора ↗</a>
  </section>
` })
export class InformationPage {}
