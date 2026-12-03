(function(){
  'use strict';
  const form=document.querySelector('#booking-form');
  if(!form) return;
  const date=document.querySelector('#booking-date');
  const slots=document.querySelector('#booking-slots');
  const status=document.querySelector('#booking-status');
  const submit=form.querySelector('button[type="submit"]');
  let chosen=null;
  let active=false;
  const t=key=>window.practiceI18n?.t(key)||key;
  const announce=(key,error=false)=>{status.textContent=t(key);status.classList.toggle('is-error',error)};
  function toggle(enabled){
    active=enabled;
    form.querySelectorAll('input,button').forEach(el=>{el.disabled=!enabled});
  }
  function slotLabel(iso){
    return new Intl.DateTimeFormat(window.practiceI18n?.language||'de',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit'}).format(new Date(iso));
  }
  async function load(dateValue){
    chosen=null; slots.replaceChildren();
    if(!dateValue||!active) return;
    const p=document.createElement('p');p.textContent=t('booking.loading');slots.appendChild(p);
    try {
      const response=await fetch('/api/availability?date='+encodeURIComponent(dateValue),{headers:{'Accept':'application/json'},cache:'no-store'});
      const data=await response.json();
      if(!response.ok) throw Error('availability');
      slots.replaceChildren();
      if(!Array.isArray(data.slots)||!data.slots.length){const empty=document.createElement('p');empty.textContent=t('booking.empty');slots.appendChild(empty);return}
      for(const iso of data.slots){
        const btn=document.createElement('button');btn.type='button';btn.className='slot-button';btn.textContent=slotLabel(iso);
        btn.setAttribute('aria-pressed','false');
        btn.addEventListener('click',()=>{
          slots.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed','false'));
          btn.setAttribute('aria-pressed','true');chosen=iso;
        });
        slots.appendChild(btn);
      }
    }catch(error){slots.replaceChildren();announce('booking.errorNetwork',true)}
  }
  function initDate(){
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const limit=new Date(Date.now()+30*86400000);
    date.min=today;
    date.max=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(limit);
  }
  date.addEventListener('change',()=>load(date.value));
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(!active)return announce('booking.unavailable',true);
    if(!chosen)return announce('booking.errorSlot',true);
    const data=new FormData(form);
    const name=String(data.get('name')||'').trim();
    const email=String(data.get('email')||'').trim();
    if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return announce('booking.errorRequired',true);
    if(!data.get('consent'))return announce('booking.errorConsent',true);
    submit.disabled=true;
    try{
      const response=await fetch('/api/book',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({start:chosen,name,email,phone:String(data.get('phone')||'').trim(),locale:window.practiceI18n?.language||'de'})});
      const result=await response.json();
      if(!response.ok){announce(response.status===409?'booking.errorTaken':response.status===503?'booking.unavailable':'booking.errorNetwork',true);await load(date.value);return}
      if(result.status!=='confirmed')throw Error('unexpected');
      announce('booking.success');form.reset();chosen=null;await load(date.value);
    }catch(err){announce('booking.errorNetwork',true)}
    finally{submit.disabled=false}
  });
  document.addEventListener('practice:language',()=>{if(!active)announce('booking.preview');if(date.value&&active)load(date.value)});
  async function start(){
    initDate();toggle(false);announce('booking.preview');
    try{
      const response=await fetch('/api/availability',{headers:{Accept:'application/json'},cache:'no-store'});
      if(!response.ok)return;
      const data=await response.json();
      if(data.enabled===true){toggle(true);announce('booking.timezone')}
    }catch(error){/* no credentials: booking stays disabled */}
  }
  start();
})();