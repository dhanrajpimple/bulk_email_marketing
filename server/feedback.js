import MessageValidator from 'sns-validator';
import {recordEvent,suppress,now} from './repository.js';
export async function applyFeedback(db,message,externalId){
 const type=String(message.eventType||message.notificationType||'').toLowerCase();const messageId=message.mail?.messageId;if(!messageId||!['delivery','bounce','complaint','reject','deliverydelay'].includes(type))return true;
 const records=await db.all('SELECT * FROM recipients WHERE message_id=$1',[messageId]);
 for(const r of records){
  const affected=type==='bounce'?message.bounce?.bouncedRecipients:type==='complaint'?message.complaint?.complainedRecipients:null;
  if(affected?.length&&!affected.some(a=>a.emailAddress?.toLowerCase()===r.email))continue;
  await recordEvent(db,r.id,type,'',`${externalId}:${r.id}`);
  if(type==='complaint'||(type==='bounce'&&message.bounce?.bounceType==='Permanent'))await suppress(db,r.email,type);
 }
 return records.length>0;
}
export async function reconcileFeedback(db){for(const row of await db.all("SELECT * FROM inbound_events WHERE status='pending' ORDER BY attempts,created LIMIT 20")){if(await applyFeedback(db,JSON.parse(row.payload),row.id))await db.run("UPDATE inbound_events SET status='processed' WHERE id=$1",[row.id]);else await db.run('UPDATE inbound_events SET attempts=attempts+1 WHERE id=$1',[row.id]);}}
export function registerFeedback(app,db){
 const validator=new MessageValidator();
 app.post('/webhooks/ses',async(req,res)=>{
  const topic=process.env.SES_SNS_TOPIC_ARN;if(!topic)return res.status(503).json({error:'SES event topic is not configured'});
  const message=typeof req.body==='string'?JSON.parse(req.body):req.body;
  if(message.TopicArn!==topic)return res.status(403).json({error:'Unexpected topic'});
  await new Promise((resolve,reject)=>validator.validate(message,(err)=>err?reject(Error('Invalid SNS signature')):resolve()));
  if(message.Type==='SubscriptionConfirmation'){
   // Only follow an AWS SNS confirmation URL after signature and exact topic checks.
   const u=new URL(message.SubscribeURL);const region=topic.split(':')[3];if(u.protocol!=='https:'||u.hostname!==`sns.${region}.amazonaws.com`||u.port||u.username||u.password)throw Error('Unexpected SNS confirmation URL');
   const result=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(10000)});if(!result.ok)throw Error('SNS subscription confirmation failed');return res.json({ok:true});
  }
  if(message.Type==='Notification'){JSON.parse(message.Message);await db.run('INSERT INTO inbound_events(id,payload,created) VALUES($1,$2,$3) ON CONFLICT(id) DO NOTHING',[message.MessageId,message.Message,now()]);await reconcileFeedback(db);}
  res.json({ok:true});
 });
}
