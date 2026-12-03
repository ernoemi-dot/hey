'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {envConfig,slotsForDate,dateValid,slotEventId}=require('../lib/booking');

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
