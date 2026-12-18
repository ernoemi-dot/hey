'use strict';
// Common server-only booking functions. Never ship Google credentials to the browser.
const crypto = require('node:crypto');
const ZONE = 'Europe/Berlin';
const googleBase = 'https://www.googleapis.com/calendar/v3';
const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONE, year:'numeric', month:'2-digit', day:'2-digit',
  hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'
});

function envConfig() {
  // Logs only the NAME of the failing check, never a value.
  const fail = reason => { console.warn('Booking disabled:', reason); return null; };
  const required = ['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_REFRESH_TOKEN','GOOGLE_CALENDAR_ID','GOOGLE_PERSONAL_CALENDAR_ID','BOOKING_SCHEDULE_JSON','BOOKING_ENABLED'];
  const missing = required.filter(key => !process.env[key]);
  if (missing.length) return fail('missing ' + missing.join(','));
  if (process.env.BOOKING_ENABLED !== 'true') return fail('BOOKING_ENABLED is not exactly "true" (length ' + process.env.BOOKING_ENABLED.length + ')');
  let schedule;
  try { schedule = JSON.parse(process.env.BOOKING_SCHEDULE_JSON); } catch { return fail('BOOKING_SCHEDULE_JSON is not valid JSON'); }
  if (!schedule || typeof schedule !== 'object' || Array.isArray(schedule)) return fail('BOOKING_SCHEDULE_JSON must be an object');
  const duration = Number(process.env.BOOKING_DURATION_MINUTES);
  const noticeHours = Number(process.env.BOOKING_MIN_NOTICE_HOURS);
  const daysAhead = Number(process.env.BOOKING_MAX_DAYS_AHEAD);
  if (!Number.isInteger(duration) || duration !== 50) return fail('BOOKING_DURATION_MINUTES must be 50');
  if (!Number.isInteger(noticeHours) || noticeHours < 0) return fail('BOOKING_MIN_NOTICE_HOURS must be a whole number >= 0');
  if (!Number.isInteger(daysAhead) || daysAhead < 1 || daysAhead > 365) return fail('BOOKING_MAX_DAYS_AHEAD must be 1-365');
  // Optional: minutes between slot starts (session + break). Default 60 so sessions start on the hour.
  const interval = process.env.BOOKING_SLOT_INTERVAL_MINUTES ? Number(process.env.BOOKING_SLOT_INTERVAL_MINUTES) : 60;
  if (!Number.isInteger(interval) || interval < duration || interval > 240) return fail('BOOKING_SLOT_INTERVAL_MINUTES must be a whole number from 50 to 240');
  for (const [weekday, periods] of Object.entries(schedule)) {
    if (!/^[0-6]$/.test(weekday)) return fail('BOOKING_SCHEDULE_JSON key "' + weekday + '" must be 0-6');
    if (!Array.isArray(periods)) return fail('BOOKING_SCHEDULE_JSON day ' + weekday + ' must be an array');
    for (const period of periods) {
      if (!period || !/^([01]\d|2[0-3]):[0-5]\d$/.test(period.start || '') ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(period.end || '') || period.start >= period.end) return fail('BOOKING_SCHEDULE_JSON day ' + weekday + ' has a bad period (use "HH:MM", start < end)');
    }
  }
  return {schedule, duration, interval, noticeHours, daysAhead, calendarId:process.env.GOOGLE_CALENDAR_ID,personalCalendarId:process.env.GOOGLE_PERSONAL_CALENDAR_ID};
}
function parts(date) {
  const values = {};
  for (const part of formatter.formatToParts(date)) if (part.type !== 'literal') values[part.type] = Number(part.value);
  return values;
}
function berlinDate(date) {
  const p = parts(date);
  return [p.year, String(p.month).padStart(2,'0'), String(p.day).padStart(2,'0')].join('-');
}
function dateValid(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value+'T12:00:00Z')) && new Date(value + 'T12:00:00Z').toISOString().slice(0,10) === value;
}
function localToUtc(date, time) {
  const [year,month,day] = date.split('-').map(Number);
  const [hour,minute] = time.split(':').map(Number);
  const expected = Date.UTC(year,month-1,day,hour,minute,0);
  let millis = expected;
  for (let i=0;i<4;i++) {
    const actual = parts(new Date(millis));
    const localAsUtc = Date.UTC(actual.year,actual.month-1,actual.day,actual.hour,actual.minute,actual.second);
    millis += expected-localAsUtc;
  }
  const p = parts(new Date(millis));
  if (p.year!==year || p.month!==month || p.day!==day || p.hour!==hour || p.minute!==minute) return null;
  return new Date(millis);
}
function slotsForDate(date,config) {
  if (!dateValid(date)) return [];
  const noon = new Date(date+'T12:00:00Z');
  const weekday = noon.getUTCDay();
  const dayPeriods = config.schedule[String(weekday)] || [];
  const now = Date.now();
  const today = berlinDate(new Date(now));
  if (date < today) return [];
  const furthest = new Date(now + config.daysAhead*86400000);
  if (date > berlinDate(furthest)) return [];
  const slots = [];
  const step = config.interval || 60;
  for (const period of dayPeriods) {
    const [sh, sm] = period.start.split(':').map(Number);
    const [eh, em] = period.end.split(':').map(Number);
    for(let minute=sh*60+sm; minute+config.duration<=eh*60+em; minute+=step) {
      const hourText = String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
      const start = localToUtc(date,hourText);
      if (!start || start.getTime() < now + config.noticeHours*3600000 || start.getTime() > furthest.getTime()) continue;
      const end = new Date(start.getTime()+config.duration*60000);
      slots.push({start:start.toISOString(),end:end.toISOString(),label:hourText});
    }
  }
  return slots;
}
function bookableDates(config) {
  // Dates in the booking window that have at least one scheduled slot (schedule only, no calendar lookup).
  const dates = [];
  const start = Date.now();
  for (let i = 0; i <= config.daysAhead; i++) {
    const date = berlinDate(new Date(start + i*86400000));
    if (!dates.includes(date) && slotsForDate(date,config).length) dates.push(date);
  }
  return dates;
}
async function accessToken() {
  const params = new URLSearchParams({
    client_id:process.env.GOOGLE_CLIENT_ID,
    client_secret:process.env.GOOGLE_CLIENT_SECRET,
    refresh_token:process.env.GOOGLE_REFRESH_TOKEN,
    grant_type:'refresh_token'
  });
  const result = await fetch('https://oauth2.googleapis.com/token',{method:'POST',
    headers:{'content-type':'application/x-www-form-urlencoded'},body:params});
  const body = await result.json();
  if (!result.ok || !body.access_token) throw new Error('Google authorization failed');
  return body.access_token;
}
async function calendarFetch(path,{method='GET',body,token,query}={}) {
  const suffix = query ? '?'+new URLSearchParams(query) : '';
  const response = await fetch(googleBase+path+suffix,{
    method,headers:{Authorization:'Bearer '+token,'content-type':'application/json'},
    body:body ? JSON.stringify(body):undefined
  });
  const data = await response.json().catch(()=>({}));
  return {ok:response.ok,status:response.status,data};
}
async function availableSlots(date,config,token) {
  const slots = slotsForDate(date,config);
  if (!slots.length) return [];
  const freeBusy = await calendarFetch('/freeBusy',{
    method:'POST',token,
    body:{timeMin:slots[0].start,timeMax:slots[slots.length-1].end,items:[{id:config.calendarId},{id:config.personalCalendarId}]}
  });
  const calendars=freeBusy.data.calendars;
  if (!freeBusy.ok || !calendars) { console.error('freeBusy failed', freeBusy.status, freeBusy.data?.error?.message); throw new Error('Calendar availability unavailable'); }
  const ids=[config.calendarId,config.personalCalendarId];
  const bad=ids.filter(id=>!calendars[id] || calendars[id].errors);
  if(bad.length){ console.error('freeBusy calendar errors', bad.map(id=>(id===config.calendarId?'GOOGLE_CALENDAR_ID':'GOOGLE_PERSONAL_CALENDAR_ID')+': '+JSON.stringify(calendars[id]?.errors||'missing'))); throw new Error('Calendar availability unavailable'); }
  const busy=ids.flatMap(id=>calendars[id].busy||[]);
  return slots.filter(slot=>!busy.some(item=>Date.parse(slot.start)<Date.parse(item.end) && Date.parse(slot.end)>Date.parse(item.start)));
}
function slotEventId(start) {
  // Google Calendar event IDs must be base32hex (digits 0-9 and letters a-v).
  // All concurrent requests for the same start produce the same ID; a second insert conflicts.
  return 'b'+crypto.createHash('sha256').update('practice-session:'+start).digest('hex').slice(0,40);
}
function privateResponse(res,status,data) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  return res.status(status).json(data);
}
module.exports={envConfig,berlinDate,dateValid,slotsForDate,bookableDates,accessToken,calendarFetch,availableSlots,slotEventId,privateResponse,ZONE};
