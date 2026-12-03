'use strict';
const {envConfig,dateValid,accessToken,availableSlots,privateResponse} = require('../lib/booking');
module.exports = async function handler(req,res) {
  if(req.method!=='GET') {res.setHeader('Allow','GET');return privateResponse(res,405,{error:'method_not_allowed'});}
  const config=envConfig();
  if(!config) return privateResponse(res,200,{enabled:false,slots:[]});
  const date=req.query && req.query.date;
  if(!date) return privateResponse(res,200,{enabled:true,slots:[]});
  if(!dateValid(date)) return privateResponse(res,400,{error:'invalid_date'});
  try {
    const token=await accessToken();
    const slots=await availableSlots(date,config,token);
    return privateResponse(res,200,{enabled:true,slots});
  } catch(error) {
    console.error('Calendar availability error:',error.message);
    return privateResponse(res,503,{enabled:false,slots:[],error:'calendar_unavailable'});
  }
};
