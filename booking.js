(function(){
'use strict';
const form=document.querySelector('#booking-form'),status=document.querySelector('#booking-status');
if(!form||!status)return;
const datesBox=document.querySelector('#booking-dates'),times=document.querySelector('#booking-times'),feedback=document.querySelector('#booking-feedback'),submit=form.querySelector('button[type="submit"]');
const t=k=>window.practiceI18n?.t(k)||k;
const locales={de:'de-DE',en:'en-GB',hu:'hu-HU'};
let enabled=false, slots=[], dates=[], selectedDate='', timesKey='', requestId=0;
function msg(key){feedback.dataset.key=key;feedback.textContent=t(key);}
function timesMsg(key){timesKey=key;times.textContent=t(key);}
function dateLabel(value){
  const lang=document.documentElement.lang||'de';
  // Noon UTC keeps the calendar day stable in every time zone.
  return new Intl.DateTimeFormat(locales[lang]||'de-DE',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
}
function displayDates(){
  datesBox.replaceChildren();
  if(!dates.length){datesBox.textContent=t('booking.noDates');return;}
  dates.forEach(value=>{
    const label=document.createElement('label'),input=document.createElement('input');
    input.type='radio';input.name='date';input.value=value;input.checked=value===selectedDate;
    input.addEventListener('change',()=>{selectedDate=value;feedback.textContent='';feedback.dataset.key='';load();});
    label.append(input,document.createTextNode(' '+dateLabel(value)));
    datesBox.appendChild(label);
  });
}
function displaySlots(){
  timesKey='';times.replaceChildren();
  if(!slots.length){timesMsg('booking.empty');return;}
  slots.forEach(slot=>{const label=document.createElement('label'),input=document.createElement('input');input.type='radio';input.name='start';input.value=slot.start;input.required=true;label.append(input,document.createTextNode(' '+slot.label));times.appendChild(label);});
}
async function load(){
  const id=++requestId;
  slots=[];
  if(!selectedDate){times.replaceChildren();timesKey='';return;}
  timesMsg('booking.loading');
  try{
    const response=await fetch('/api/availability?date='+encodeURIComponent(selectedDate),{cache:'no-store'});
    const data=await response.json();
    if(id!==requestId)return;
    if(data.enabled===false){enabled=false;form.hidden=true;status.hidden=false;status.textContent=t('booking.unavailable');return;}
    if(!response.ok){timesMsg('booking.errorCalendar');return;}
    slots=data.slots||[];displaySlots();
  }catch(e){if(id===requestId)timesMsg('booking.errorCalendar');}
}
async function refreshDates(){
  const response=await fetch('/api/availability',{cache:'no-store'});
  const data=await response.json();
  enabled=response.ok&&data.enabled===true;
  dates=Array.isArray(data.dates)?data.dates:[];
  if(!dates.includes(selectedDate))selectedDate=dates[0]||'';
  return enabled;
}
async function start(){
  status.textContent=t('booking.preview');form.hidden=true;
  try{
    if(!await refreshDates())return;
    form.hidden=false;status.hidden=true;
    displayDates();await load();
  }catch(e){status.textContent=t('booking.unavailable');}
}
form.addEventListener('submit',async e=>{
  e.preventDefault();if(!enabled)return msg('booking.unavailable');
  const selected=form.querySelector('input[name="start"]:checked');if(!selected)return msg('booking.errorSlot');
  const name=document.querySelector('#booking-name').value.trim(),email=document.querySelector('#booking-email').value.trim(),phone=document.querySelector('#booking-phone').value.trim();
  if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return msg('booking.errorRequired');
  if(!document.querySelector('#booking-consent').checked)return msg('booking.errorConsent');
  submit.disabled=true;
  try{
    const response=await fetch('/api/book',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,email,phone,start:selected.value,consent:true})});
    const result=await response.json();
    if(response.status===409){msg('booking.errorTaken');await load();return;}
    if(!response.ok||!result.confirmed){msg('booking.errorNetwork');return;}
    msg(result.meetingLinkPending?'booking.successPending':'booking.success');
    form.reset();
    await refreshDates();displayDates();await load();
  }catch(e){msg('booking.errorNetwork');}finally{submit.disabled=false;}
});
document.addEventListener('practice:language',()=>{
  if(!enabled){status.textContent=t('booking.preview');}
  else{
    displayDates();
    if(timesKey){times.textContent=t(timesKey);}
    else{const selected=form.querySelector('input[name="start"]:checked')?.value;displaySlots();const prev=Array.from(form.querySelectorAll('input[name="start"]')).find(el=>el.value===selected);if(prev)prev.checked=true;}
  }
  if(feedback.dataset.key)feedback.textContent=t(feedback.dataset.key);
});
start();
})();
