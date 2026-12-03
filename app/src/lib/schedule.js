/*
 * Расписание стримов: когда следующий и идёт ли сейчас.
 * schedule = { startHour, startMinute, endHour, endMinute, weekdays: [0..6], timezone }
 * Часовой пояс считаем через Intl — без библиотек.
 */

// Сколько миллисекунд пояс tz опережает UTC в момент date
function zoneOffset(date, timeZone) {
   const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
   }).formatToParts(date);
   const get = (type) => Number(parts.find((p) => p.type === type).value);
   const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
   return asUtc - date.getTime();
}

// Дата и время «по часам пояса tz» → настоящий момент времени
function zonedTime(year, month, day, hour, minute, timeZone) {
   const guess = Date.UTC(year, month, day, hour, minute);
   let result = guess - zoneOffset(new Date(guess), timeZone);
   result = guess - zoneOffset(new Date(result), timeZone); // поправка на переход времени
   return new Date(result);
}

// Какой сейчас день в поясе tz: { year, month, day, weekday }
function zonedDay(date, timeZone) {
   const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      weekday: "short",
   }).formatToParts(date);
   const get = (type) => parts.find((p) => p.type === type).value;
   const weekdays = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
   return { year: Number(get("year")), month: Number(get("month")) - 1, day: Number(get("day")), weekday: weekdays[get("weekday")] };
}

/*
 * Ближайшие стримы начиная с now: [{ start, end, live }]
 * days — на сколько дней вперёд смотреть.
 */
export function upcomingStreams(schedule, now = new Date(), days = 8) {
   if (!schedule) return [];
   const tz = schedule.timezone || "Europe/Moscow";
   const weekdays = schedule.weekdays || [0, 1, 2, 3, 4, 5, 6];
   const today = zonedDay(now, tz);
   const result = [];
   for (let offset = -1; offset < days; offset++) {
      // Полдень этого дня в поясе tz — от него безопасно брать «какой это день»
      const noon = zonedTime(today.year, today.month, today.day + offset, 12, 0, tz);
      const day = zonedDay(noon, tz);
      if (!weekdays.includes(day.weekday)) continue;
      const start = zonedTime(day.year, day.month, day.day, schedule.startHour || 0, schedule.startMinute || 0, tz);
      let end = zonedTime(day.year, day.month, day.day, schedule.endHour ?? 23, schedule.endMinute || 0, tz);
      if (end <= start) end = new Date(end.getTime() + 24 * 3600 * 1000); // стрим через полночь
      if (end <= now) continue;
      result.push({ start, end, live: start <= now && now < end });
   }
   return result;
}

// 9_000_000 мс → { days: 0, hours: 2, minutes: 30, seconds: 0 }
export function splitDuration(ms) {
   const total = Math.max(0, Math.floor(ms / 1000));
   return {
      days: Math.floor(total / 86400),
      hours: Math.floor((total % 86400) / 3600),
      minutes: Math.floor((total % 3600) / 60),
      seconds: total % 60,
   };
}

export function formatIn(ms) {
   const { days, hours, minutes } = splitDuration(ms);
   if (days) return `${days} д ${hours} ч`;
   if (hours) return `${hours} ч ${minutes} мин`;
   return `${Math.max(1, minutes)} мин`;
}

export function formatClock(date, timeZone) {
   return date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", ...(timeZone && { timeZone }) });
}

export function formatDay(date, timeZone) {
   return date.toLocaleDateString("ru-RU", { weekday: "short", day: "numeric", month: "short", ...(timeZone && { timeZone }) });
}
