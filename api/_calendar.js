// Server-only Google Calendar integration. Never expose OAuth credentials in browser code.
import crypto from 'node:crypto';
const TZ='Europe/Berlin';
const DURATION=50;
export const enabled=()=>['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_REFRESH_TOKEN','GOOGLE_CALENDAR_ID','BOOKING_SCHEDULE'].every(k=>Boolean(process.env[k]))&&process.env.BOOKING_ENABLED==='true';
const schedule=()=>{try{const obj=JSON.parse(process.env.BOOKING_SCHEDULE||'{}');return obj&&typeof obj==='object'?obj:{}}catch{return {}}};
const berlinParts=date=>Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
export const berlinDay=date=>{const p=berlinParts(date);return p.year+'-'+p.month+'-'+p.day};
const localStart=(day,hhmm)=>{
  const [y,m,d]=day.split('-').map(Number),[h,mi]=hhmm.split(':').map(Number);
  const approx=Date.UTC(y,m-1,d,h,mi);
  const offsetFor=ms=>{const p=berlinParts(new Date(ms));return (Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute)-Math.floor(ms/60000)*60000)};
  const first=approx-offsetFor(approx);
  const resolved=approx-offsetFor(first);
  const actual=berlinParts(new Date(resolved));
  return actual.year+'-'+actual.month+'-'+actual.day===day&&+actual.hour===h&&+actual.minute===mi?new Date(resolved):null;
};
const exactDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T12:00:00Z'));
const isoPattern=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
export async function oauthToken(){
  const body=new URLSearchParams({client_id:process.env.GOOGLE_CLIENT_ID,client_secret:process.env.GOOGLE_CLIENT_SECRET,refresh_token:process.env.GOOGLE_REFRESH_TOKEN,grant_type:'refresh_token'});
  const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});
  if(!response.ok)throw Error('Google authorization failed');
  const data=await response.json();if(!data.access_token)throw Error('Missing access token');return data.access_token;
}
export async function calendar(path,token,{method='GET',body}={}){
  const response=await fetch('https://www.googleapis.com/calendar/v3'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){const error=new Error('Calendar API request failed');error.status=response.status;throw error}
  return data;
}
const encodeCalendar=()=>encodeURIComponent(process.env.GOOGLE_CALENDAR_ID);
export async function candidates(day){
  if(!exactDate(day))return [];
  const today=berlinDay(new Date());
  const until=berlinDay(new Date(Date.now()+30*86400000));
  if(day<today||day>until)return [];
  const weekday=new Date(day+'T12:00:00Z').getUTCDay();
  const daySlots=schedule()[String(weekday)];
  if(!Array.isArray(daySlots))return [];
  const minStart=Date.now()+24*60*60*1000; // 24 hours lead time
  return [...new Set(daySlots)].filter(s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s)).map(s=>localStart(day,s)).filter(s=>s&&s.getTime()>=minStart).map(s=>s.toISOString()).sort();
}
export async function freeSlots(day,token){
  const starts=await candidates(day);if(!starts.length)return [];
  const events=await calendar('/calendars/'+encodeCalendar()+'/events?'+new URLSearchParams({timeMin:new Date(new Date(starts[0]).getTime()-3600000).toISOString(),timeMax:new Date(new Date(starts[starts.length-1]).getTime()+(DURATION+60)*60000).toISOString(),singleEvents:'true',maxResults:'2500'}),token);
  const busy=(events.items||[]).filter(e=>e.status!=='cancelled'&&e.transparency!=='transparent').map(e=>[Date.parse(e.start?.dateTime||e.start?.date+'T00:00:00Z'),Date.parse(e.end?.dateTime||e.end?.date+'T00:00:00Z')]).filter(v=>v.every(Number.isFinite));
  return starts.filter(s=>{const start=Date.parse(s),end=start+DURATION*60000;return !busy.some(([a,b])=>start<b&&end>a)});
}
export const durationMinutes=DURATION;
export const eventId=start=>'booking'+crypto.createHash('sha256').update(start).digest('hex').slice(0,32); // legal Google Calendar event ID alphabet
export const isValidStart=start=>typeof start==='string'&&isoPattern.test(start)&&!Number.isNaN(Date.parse(start));
export const calendarId=encodeCalendar;
