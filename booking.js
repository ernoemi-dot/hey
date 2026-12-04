(function(){
'use strict';
const form=document.querySelector('#booking-form'),status=document.querySelector('#booking-status');
if(!form||!status)return;
const date=document.querySelector('#booking-date'),times=document.querySelector('#booking-times'),feedback=document.querySelector('#booking-feedback'),submit=form.querySelector('button[type="submit"]');
const t=k=>window.practiceI18n?.t(k)||k;
let enabled=false, slots=[], requestId=0;
function msg(key){feedback.dataset.key=key;feedback.textContent=t(key);}
function today(){const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const v=k=>p.find(x=>x.type===k).value;return v('year')+'-'+v('month')+'-'+v('day');}
function displaySlots(){
 times.replaceChildren();
 if(!slots.length){times.textContent=t('booking.empty');return;}
 slots.forEach(slot=>{const label=document.createElement('label'),input=document.createElement('input');input.type='radio';input.name='start';input.value=slot.start;input.required=true;label.append(input,document.createTextNode(' '+slot.label));times.appendChild(label);});
}
async function load(){
 const id=++requestId;
 slots=[];times.textContent=t('booking.loading');
 try{const response=await fetch('/api/availability?date='+encodeURIComponent(date.value),{cache:'no-store'});const data=await response.json();if(id!==requestId)return;if(!response.ok||!data.enabled){enabled=false;form.hidden=true;status.hidden=false;status.textContent=t('booking.unavailable');return;}slots=data.slots||[];displaySlots();}
 catch(e){if(id===requestId)msg('booking.errorNetwork');}
}
async function start(){
 date.min=today();
 status.textContent=t('booking.preview');form.hidden=true;
 try{const response=await fetch('/api/availability',{cache:'no-store'});const data=await response.json();enabled=response.ok&&data.enabled===true;if(!enabled)return;form.hidden=false;status.hidden=true;date.value=today();await load();}
 catch(e){status.textContent=t('booking.unavailable');}
}
date.addEventListener('change',()=>{feedback.textContent='';feedback.dataset.key='';load();});
form.addEventListener('submit',async e=>{
 e.preventDefault();if(!enabled)return msg('booking.unavailable');
 const selected=form.querySelector('input[name="start"]:checked');if(!selected)return msg('booking.errorSlot');
 const name=document.querySelector('#booking-name').value.trim(),email=document.querySelector('#booking-email').value.trim(),phone=document.querySelector('#booking-phone').value.trim();
 if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return msg('booking.errorRequired');
 if(!document.querySelector('#booking-consent').checked)return msg('booking.errorConsent');
 submit.disabled=true;
 try{const response=await fetch('/api/book',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,email,phone,start:selected.value,consent:true})});const result=await response.json();if(response.status===409){msg('booking.errorTaken');await load();return;}if(!response.ok||!result.confirmed){msg('booking.errorNetwork');return;}msg(result.meetingLinkPending?'booking.successPending':'booking.success');form.reset();date.value=today();await load();}
 catch(e){msg('booking.errorNetwork');}finally{submit.disabled=false;}
});
document.addEventListener('practice:language',()=>{if(!enabled)status.textContent=t('booking.preview');if(enabled){const selected=form.querySelector('input[name="start"]:checked')?.value;displaySlots();const prev=Array.from(form.querySelectorAll('input[name="start"]')).find(el=>el.value===selected);if(prev)prev.checked=true;}if(feedback.dataset.key)feedback.textContent=t(feedback.dataset.key);});
start();
})();