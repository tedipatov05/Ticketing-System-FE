// Fan-card formats are not yet supplied by the club. Treat IDs as strings, keep
// leading zeroes, and normalize case/whitespace without inventing a numeric format.
export interface FanCard { cardId: string; fanId: string; }
export interface TicketHolder extends FanCard { seatId: string; }
export const FAN_ID_MAX_LENGTH = 64;
export function normalizeFanId(value: string): string {
  return value.normalize('NFKC').replace(/\s/g, '').toUpperCase();
}
function validId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= FAN_ID_MAX_LENGTH &&
    normalizeFanId(value).length > 0 && normalizeFanId(value).length <= FAN_ID_MAX_LENGTH &&
    !/[\p{Cc}\p{Cf}]/u.test(value);
}
export function isFanCard(value: unknown): value is FanCard {
  if (!value || typeof value !== 'object') return false;
  const card = value as FanCard;
  return validId(card.cardId) && validId(card.fanId);
}

// Used both by the form and by confirmation: bypassing form validation must not
// bypass the rule. `issued` includes this event and any overlapping subscriptions.
export function validateTicketHolders(
  seatIds: readonly string[], input: unknown, issued: readonly FanCard[] = [], scope: 'match' | 'season' = 'match',
): TicketHolder[] {
  const unit = scope === 'season' ? 'Карта' : 'Билет';
  const period = scope === 'season' ? 'сезон' : 'мач';
  if (!seatIds.length || !Array.isArray(input) || input.length !== seatIds.length ||
    new Set(seatIds).size !== seatIds.length)
    throw Error('Всеки билет трябва да има точно една фен карта с ID на карта и ID на фен.');
  const bySeat = new Map<string, TicketHolder>();
  for (const holder of input) {
    if (!holder || typeof holder !== 'object' || typeof holder.seatId !== 'string' ||
      !seatIds.includes(holder.seatId) || bySeat.has(holder.seatId))
      throw Error('Фен картите трябва да съответстват точно на избраните билети.');
    bySeat.set(holder.seatId, holder);
  }
  const usedFans = new Set<string>(), usedCards = new Set<string>();
  const issuedFans = new Set(issued.map(c => normalizeFanId(c.fanId)));
  const issuedCards = new Set(issued.map(c => normalizeFanId(c.cardId)));
  return seatIds.map((seatId, i) => {
    const holder = bySeat.get(seatId);
    if (!isFanCard(holder))
      throw Error(`${unit} ${i + 1}: въведи ID на карта и ID на фен (до ${FAN_ID_MAX_LENGTH} символа).`);
    const cardId = normalizeFanId(holder.cardId), fanId = normalizeFanId(holder.fanId);
    if (usedFans.has(fanId))
      throw Error(`${unit} ${i + 1}: този фен вече е добавен. Един фен може да има само ${scope === 'season' ? 'един абонамент' : 'един билет'} за този ${period}.`);
    if (usedCards.has(cardId))
      throw Error(`${unit} ${i + 1}: тази фен карта вече е използвана в поръчката. Въведи карта на друг фен.`);
    if (issuedFans.has(fanId))
      throw Error(`${unit} ${i + 1}: този фен вече има билет или абонамент за този ${period} в завършена демо поръчка.`);
    if (issuedCards.has(cardId))
      throw Error(`${unit} ${i + 1}: тази фен карта вече е използвана за този ${period} в завършена демо поръчка.`);
    usedFans.add(fanId); usedCards.add(cardId);
    return { seatId, cardId, fanId };
  });
}
