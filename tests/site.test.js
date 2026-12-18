'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {envConfig,slotsForDate,dateValid,slotEventId,bookableDates,berlinDate}=require('../lib/booking');

test('three translation dictionaries contain the same keys',()=>{
 const context={window:{}};
 vm.runInNewContext(fs.readFileSync('translations.js','utf8'),context);
 const all=context.window.PRACTICE_TRANSLATIONS;
 assert.deepEqual(Object.keys(all).sort(),['de','en','hu']);
 const source=Object.keys(all.de).sort();
 for(const lang of ['en','hu']){
  assert.deepEqual(Object.keys(all[lang]).sort(),source,lang+' has missing or extra keys');
  for(const key of source) assert.ok(all[lang][key].trim(),lang+' missing '+key);
 }
});

test('booking unavailable without explicit credentials and approval',()=>{
 const saved={...process.env};
 try{delete process.env.BOOKING_ENABLED;assert.equal(envConfig(),null)}
 finally{process.env=saved}
});
test('date validation rejects impossible dates',()=>{
 assert.equal(dateValid('2026-02-30'),false);
 assert.equal(dateValid('not-a-date'),false);
 assert.equal(dateValid('2027-02-25'),true);
});
test('same booking start maps to same Google event ID',()=>{
 const id=slotEventId('2027-06-08T10:00:00.000Z');
 assert.equal(id,slotEventId('2027-06-08T10:00:00.000Z'));
 assert.match(id,/^[a-v0-9]{5,1024}$/);
});
test('schedule respects Berlin wall-clock time and configured rules',()=>{
 const date='2027-06-08'; // Tuesday in Berlin
 const config={schedule:{'2':[{start:'10:00',end:'11:50'}]},duration:50,noticeHours:0,daysAhead:1000};
 // Date horizon is relative to execution time; test only when inside the horizon.
 config.daysAhead=365;
 const slots=slotsForDate(date,config);
 assert.ok(slots.length>=1);
 assert.equal(slots[0].label,'10:00');
 assert.equal(new Date(slots[0].start).toISOString(),'2027-06-08T08:00:00.000Z');
});

test('regular therapy duration is fixed at 50 minutes and both calendars are required',()=>{
 const original={...process.env};
 try {
  Object.assign(process.env,{
   BOOKING_ENABLED:'true',GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',
   GOOGLE_REFRESH_TOKEN:'test',GOOGLE_CALENDAR_ID:'practice@example.com',
   BOOKING_SCHEDULE_JSON:'{"2":[{"start":"10:00","end":"11:40"}]}',
   BOOKING_DURATION_MINUTES:'50',BOOKING_MIN_NOTICE_HOURS:'24',BOOKING_MAX_DAYS_AHEAD:'30'
  });
  delete process.env.GOOGLE_PERSONAL_CALENDAR_ID;
  assert.equal(envConfig(),null);
  process.env.GOOGLE_PERSONAL_CALENDAR_ID='personal@example.com';
  assert.equal(envConfig().duration,50);
  assert.equal(envConfig().personalCalendarId,'personal@example.com');
  process.env.BOOKING_DURATION_MINUTES='60';
  assert.equal(envConfig(),null);
 } finally {
  for(const key of Object.keys(process.env))if(!(key in original))delete process.env[key];
  Object.assign(process.env,original);
 }
});

test('booking call to action is in the site navigation and points to booking',()=>{
 const html=fs.readFileSync('index.html','utf8');
 assert.match(html,/<nav[^>]*id="navigation"[\s\S]*?<a class="nav-booking-button" href="#buchung" data-i18n="nav.booking">/);
 assert.match(html,/<section class="booking" id="buchung"/);
});

test('slots start on the hour by default and respect a custom interval',()=>{
 const date=berlinDate(new Date(Date.now()+7*86400000));
 const weekday=String(new Date(date+'T12:00:00Z').getUTCDay());
 const base={schedule:{[weekday]:[{start:'09:00',end:'13:00'}]},duration:50,noticeHours:0,daysAhead:30};
 assert.deepEqual(slotsForDate(date,base).map(s=>s.label),['09:00','10:00','11:00','12:00']);
 assert.deepEqual(slotsForDate(date,{...base,interval:90}).map(s=>s.label),['09:00','10:30','12:00']);
});
test('bookable dates only include scheduled weekdays inside the window',()=>{
 const config={schedule:{'1':[{start:'09:00',end:'12:00'}],'3':[{start:'09:00',end:'12:00'}]},duration:50,interval:60,noticeHours:0,daysAhead:28};
 const dates=bookableDates(config);
 assert.ok(dates.length>=7);
 for(const d of dates) assert.ok(['1','3'].includes(String(new Date(d+'T12:00:00Z').getUTCDay())),d);
 assert.deepEqual([...dates].sort(),dates);
});
test('booking form offers date choices instead of a free date picker',()=>{
 const html=fs.readFileSync('index.html','utf8');
 assert.match(html,/id="booking-dates"/);
 assert.doesNotMatch(html,/type="date"/);
});
