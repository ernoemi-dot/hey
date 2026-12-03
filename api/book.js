'use strict';
const {envConfig,accessToken,availableSlots,calendarFetch,slotEventId,privateResponse} = require('../lib/booking');
module.exports = async function handler(req,res) {
  if(req.method!=='POST') {res.setHeader('Allow','POST');return privateResponse(res,405,{error:'method_not_allowed'});}
  const config=envConfig();
  if(!config) return privateResponse(res,503,{error:'booking_disabled'});
  if(!String(req.headers['content-type']||'').startsWith('application/json')) return privateResponse(res,415,{error:'invalid_content_type'});
  // Browser requests must originate from the same host. Non-browser callers still require abuse protection at the edge.
  const origin=req.headers.origin;
  const host=req.headers.host;
  if(origin) {
    try {if(new URL(origin).host!==host) return privateResponse(res,403,{error:'origin_mismatch'});}
    catch {return privateResponse(res,403,{error:'origin_mismatch'});}
  }
  const input=req.body || {};
  if(input.website) return privateResponse(res,400,{error:'invalid_request'}); // honeypot
  const name=typeof input.name==='string'?input.name.trim():'';
  const email=typeof input.email==='string'?input.email.trim():'';
  const phone=typeof input.phone==='string'?input.phone.trim():'';
  const start=typeof input.start==='string'?input.start:'';
  if(!name || name.length>120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 || phone.length>40 ||
     !input.consent || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(start))
    return privateResponse(res,400,{error:'invalid_details'});
  // Restrict to published slots and recheck availability immediately before insertion.
  const {berlinDate}=require('../lib/booking');
  const date=berlinDate(new Date(start));
  try {
    const token=await accessToken();
    const slots=await availableSlots(date,config,token);
    const slot=slots.find(item=>item.start===start);
    if(!slot) return privateResponse(res,409,{error:'slot_unavailable'});
    const eventId=slotEventId(start);
    const event={
      id:eventId,
      summary:'Private psychotherapy consultation',
      description:'Appointment arranged via the practice website. No medical information is stored in this event.',
      start:{dateTime:slot.start,timeZone:'Europe/Berlin'},
      end:{dateTime:slot.end,timeZone:'Europe/Berlin'},
      attendees:[{email,displayName:name}],
      visibility:'private',
      guestsCanInviteOthers:false,
      guestsCanModify:false,
      conferenceData:{createRequest:{requestId:eventId,conferenceSolutionKey:{type:'hangoutsMeet'}}}
    };
    const created=await calendarFetch('/calendars/'+encodeURIComponent(config.calendarId)+'/events',{
      method:'POST',token,query:{conferenceDataVersion:'1',sendUpdates:'all'},body:event
    });
    if(created.status===409) return privateResponse(res,409,{error:'slot_unavailable'});
    if(!created.ok) throw new Error('Google event creation failed: '+created.status);
    let meetingLink=created.data.hangoutLink || created.data.conferenceData?.entryPoints?.find(x=>x.entryPointType==='video')?.uri;
    // Google Meet creation can initially be pending.
    for(let i=0;i<3 && !meetingLink;i++) {
      const current=await calendarFetch('/calendars/'+encodeURIComponent(config.calendarId)+'/events/'+eventId,{
        token,query:{conferenceDataVersion:'1'}
      });
      if(!current.ok) break;
      meetingLink=current.data.hangoutLink || current.data.conferenceData?.entryPoints?.find(x=>x.entryPointType==='video')?.uri;
      if(current.data.conferenceData?.createRequest?.status?.statusCode==='failure') break;
    }
    return privateResponse(res,201,{confirmed:true,meetingLink:meetingLink||null,meetingLinkPending:!meetingLink});
  } catch(error) {
    console.error('Booking error:',error.message);
    return privateResponse(res,503,{error:'booking_unavailable'});
  }
};
