const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** Keep today's events through the end of the church's local calendar day. */
export function upcomingEvents<T extends { month: string; dayNum: string; time: string }>(
  events: T[],
  now = new Date(),
  year = 2026,
): T[] {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  const dateKey = (event: T) => {
    const month = MONTHS.indexOf(event.month);
    if (month < 0) throw new Error(`Unknown event month: ${event.month}`);
    return `${year}-${String(month + 1).padStart(2, '0')}-${event.dayNum.padStart(2, '0')}`;
  };
  const minutes = (event: T) => {
    if (/after worship/i.test(event.time)) return 12 * 60 + 30;
    const match = event.time.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    return match ? (Number(match[1]) % 12 + (/pm/i.test(match[3]) ? 12 : 0)) * 60 + Number(match[2]) : 0;
  };
  return events.filter(event => dateKey(event) >= today)
    .sort((a, b) => dateKey(a).localeCompare(dateKey(b)) || minutes(a) - minutes(b));
}
