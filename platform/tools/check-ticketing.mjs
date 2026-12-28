// Exercise the actual injectable gateway, including calls that bypass the form.
import '@angular/compiler';
import { Injector } from '@angular/core';
import ts from 'typescript';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { validateTicketHolders } from '../src/app/fan-cards.ts';

const output = new URL('../.angular/fan-card-check/', import.meta.url);
await mkdir(output, { recursive: true });
const source = await readFile(new URL('../src/app/ticketing.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, experimentalDecorators: true,
} }).outputText.replace("'./fan-cards'", JSON.stringify(new URL('../src/app/fan-cards.ts', import.meta.url).href));
await writeFile(new URL('ticketing.mjs', output), compiled);
const { OrderHistory, DemoTicketingGateway, DEMO_EVENT, DEMO_SEASON } = await import(new URL('ticketing.mjs', output));
const buyer = { name: 'Demo Fan', email: 'fan@example.com' };
const seat = n => ({ id:'seat:'+n, modelSeatId:n, sector:'Г', gate:'Г1', block:'Г3', row:14, seat:n+1, priceMinor:2500, currency:'BGN', vip:null });
const holder = (s, cardId='CARD-0001', fanId='FAN-0001') => ({seatId:s.id, cardId, fanId});
const makeInjector = () => Injector.create({ providers:[OrderHistory, DemoTicketingGateway] });
function setup(raw = '[]') {
  const store = new Map([['cska-demo-orders-v1',raw]]);
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}});
  const injector=makeInjector();
  return {gateway:injector.get(DemoTicketingGateway),history:injector.get(OrderHistory),store};
}

test('requires one valid fan card per exact seat and associates reordered input by seat ID',async()=>{
  const {gateway,history}=setup(), seats=[seat(1),seat(2)];
  const q=await gateway.quote(DEMO_EVENT.id,seats);
  const invalid=[undefined,[],[holder(seats[0])],[holder(seats[0]),holder(seats[0])],
    [holder(seats[0]),holder(seat(3))], [holder(seats[0]),holder(seats[1],'   ','FAN-2')],
    [holder(seats[0]),holder(seats[1],'X'.repeat(65),'FAN-2')]];
  for(const input of invalid) await assert.rejects(gateway.confirm(q.id,buyer,input,'invalid'));
  assert.equal(history.orders().length,0);
  const order=await gateway.confirm(q.id,buyer,[holder(seats[1],'002','002'),holder(seats[0],' 001 ',' 001 ')],'valid');
  assert.deepEqual(order.items.map(s=>[s.id,s.fanCard]),[
    [seats[0].id,{cardId:'001',fanId:'001'}],[seats[1].id,{cardId:'002',fanId:'002'}],
  ]);
});

test('rejects repeated fans with different cards and repeated cards with different fans',async()=>{
  const {gateway}=setup(), seats=[seat(1),seat(2)], q=await gateway.quote(DEMO_EVENT.id,seats);
  await assert.rejects(gateway.confirm(q.id,buyer,[holder(seats[0]),holder(seats[1],'OTHER-CARD',' fan- 0001 ')],'dup-fan'),/фен вече е добавен/);
  await assert.rejects(gateway.confirm(q.id,buyer,[holder(seats[0]),holder(seats[1],' card-0001 ','OTHER-FAN')],'dup-card'),/карта вече е използвана/);
  assert.throws(()=>validateTicketHolders(seats.map(s=>s.id),[holder(seats[0]),holder(seats[1],'C-2','ＦＡＮ-０００１')]),/фен вече е добавен/);
  assert.throws(()=>validateTicketHolders([seats[0].id],[holder(seats[0],'CARD-0001','FAN-\u200b0001')]),/въведи/);
});

test('same-match fan/card duplicates are rejected across orders, including direct VIP',async()=>{
  const {gateway,history}=setup(), first=seat(1);
  const q=await gateway.quote(DEMO_EVENT.id,[first]);
  await gateway.confirm(q.id,buyer,[holder(first)],'first');
  const vip={...seat(2),id:'vip:2',modelSeatId:null,sector:'А',block:'Skybox 1',vip:{box:1,chair:2,number:3},priceMinor:25000};
  const vq=await gateway.quote(DEMO_EVENT.id,[vip]);
  await assert.rejects(gateway.confirm(vq.id,buyer,[holder(vip,'CARD-OTHER','fan-0001')],'second'),/фен вече има билет/);
  await assert.rejects(gateway.confirm(vq.id,buyer,[holder(vip,'card-0001','FAN-OTHER')],'second'),/карта вече е използвана/);
  const result=await gateway.confirm(vq.id,buyer,[holder(vip,'CARD-2','FAN-2')],'second');
  assert.equal(result.items[0].fanCard.fanId,'FAN-2');
  assert.equal(history.orders().length,2);
});

test('fan IDs remain protected after refresh and more than 50 completed orders',async()=>{
  const {gateway,history}=setup(), first=seat(1);
  const q=await gateway.quote(DEMO_EVENT.id,[first]);
  const original=await gateway.confirm(q.id,buyer,[holder(first)],'first');
  for(let i=0;i<51;i++) history.add({...original,reference:'DEMO-EXTRA-'+i,items:[{...seat(100+i),fanCard:{cardId:'EXTRA-C-'+i,fanId:'EXTRA-F-'+i}}]});
  const reloaded=makeInjector(), next=reloaded.get(DemoTicketingGateway), stored=reloaded.get(OrderHistory);
  assert.equal(stored.orders().length,52);
  assert(stored.unavailable(DEMO_EVENT.id).includes(first.id));
  const nextSeat=seat(200), nextQuote=await next.quote(DEMO_EVENT.id,[nextSeat]);
  await assert.rejects(next.confirm(nextQuote.id,buyer,[holder(nextSeat,'NEW-CARD','FAN-0001')],'next'),/фен вече има билет/);
});

test('a fan can attend a different match; legacy orders keep their seats without invented card IDs',async()=>{
  const {history,gateway}=setup(), oldSeat=seat(1);
  history.add({id:'q-old',eventId:'other-match',items:[{...oldSeat,fanCard:{cardId:'CARD-0001',fanId:'FAN-0001'}}],totalMinor:2500,currency:'BGN',expiresAt:0,reference:'DEMO-OLD',createdAt:new Date().toISOString(),demo:true});
  const q=await gateway.quote(DEMO_EVENT.id,[oldSeat]);
  await gateway.confirm(q.id,buyer,[holder(oldSeat)],'new-match');
  const legacy={...history.orders()[0],items:[seat(5)]};
  const loaded=setup(JSON.stringify([legacy])).history;
  assert.equal(loaded.orders()[0].items[0].fanCard,null);
  assert(loaded.unavailable(DEMO_EVENT.id).includes('seat:5'));
  assert.deepEqual(loaded.fanCards(DEMO_EVENT.id),[]);
});

test('confirmation is atomic for the same fan, and retries do not create extra tickets',async()=>{
  const {gateway,history}=setup(), seats=[seat(1),seat(2)];
  const quotes=await Promise.all(seats.map(s=>gateway.quote(DEMO_EVENT.id,[s])));
  const results=await Promise.allSettled(quotes.map((q,i)=>gateway.confirm(q.id,buyer,[holder(seats[i])],'key-'+i)));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(history.orders().length,1);
  const retry=await gateway.confirm(quotes[0].id,buyer,[holder(seats[0])],'key-0');
  assert.equal(retry.reference,history.orders()[0].reference);
  assert.equal(history.orders().length,1);
});

test('season quotes use their own regular/VIP tariffs and preserve the season snapshot',async()=>{
  const {gateway}=setup();
  const products=await gateway.events();
  assert.equal(products.filter(p=>p.kind==='season').length,1);
  const q=await gateway.quote(DEMO_SEASON.id,[{...seat(1),priceMinor:1},seat(2)]);
  assert.equal(q.totalMinor,50000); assert.equal(q.product.season,'2026/27');
  const vip={...seat(3),id:'vip:3',modelSeatId:null,vip:{box:1,chair:3,number:4}};
  const vq=await gateway.quote(DEMO_SEASON.id,[vip]); assert.equal(vq.totalMinor,250000);
  const order=await gateway.confirm(q.id,buyer,[holder(seat(1)),holder(seat(2),'CARD-2','FAN-2')],'season');
  assert.equal(order.product.kind,'season'); assert.equal(order.eventId,DEMO_SEASON.id);
});

test('season ownership blocks duplicate seats and fans in covered matches and further season orders',async()=>{
  const {gateway,history}=setup(), first=seat(1);
  const q=await gateway.quote(DEMO_SEASON.id,[first]);
  await gateway.confirm(q.id,buyer,[holder(first)],'season');
  await assert.rejects(gateway.quote(DEMO_EVENT.id,[first]),/вече е заето/);
  const mq=await gateway.quote(DEMO_EVENT.id,[seat(2)]);
  await assert.rejects(gateway.confirm(mq.id,buyer,[holder(seat(2))],'match'),/фен вече има билет/);
  const sq=await gateway.quote(DEMO_SEASON.id,[seat(3)]);
  await assert.rejects(gateway.confirm(sq.id,buyer,[holder(seat(3))],'season-again'),/за този сезон/);
  assert(history.unavailable(DEMO_EVENT.id).includes(first.id));
});

test('existing match seats/fans block a conflicting season card, but distinct matches stay independent',async()=>{
  const {gateway,history}=setup(), first=seat(1);
  const q=await gateway.quote(DEMO_EVENT.id,[first]);
  const order=await gateway.confirm(q.id,buyer,[holder(first)],'match');
  await assert.rejects(gateway.quote(DEMO_SEASON.id,[first]),/вече е заето/);
  const sq=await gateway.quote(DEMO_SEASON.id,[seat(2)]);
  await assert.rejects(gateway.confirm(sq.id,buyer,[holder(seat(2))],'season'),/за този сезон/);
  history.add({...order,reference:'DEMO-OTHER-MATCH',eventId:'other-match',product:{...DEMO_EVENT,id:'other-match'},items:[{...seat(3),fanCard:{cardId:'CARD-3',fanId:'FAN-3'}}]});
  const mq=await gateway.quote(DEMO_EVENT.id,[seat(3)]);
  await gateway.confirm(mq.id,buyer,[holder(seat(3),'CARD-3','FAN-3')],'independent-match');
  assert.equal(history.orders().length,3);
});

test('a concurrent season and covered-match confirmation cannot both issue to one fan',async()=>{
  const {gateway,history}=setup();
  const season=await gateway.quote(DEMO_SEASON.id,[seat(1)]), match=await gateway.quote(DEMO_EVENT.id,[seat(2)]);
  const results=await Promise.allSettled([
    gateway.confirm(season.id,buyer,[holder(seat(1))],'season'),
    gateway.confirm(match.id,buyer,[holder(seat(2))],'match'),
  ]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(history.orders().length,1);
});
