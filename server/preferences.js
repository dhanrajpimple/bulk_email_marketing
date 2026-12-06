import {z} from 'zod';
const key='email-preferences';
const schema=z.object({
 tracking:z.boolean(),
 sender:z.union([z.email(),z.literal('')]).default(''),
 replyTo:z.union([z.email(),z.literal('')]).default(''),
 postalAddress:z.string().trim().min(1,'Add your business address.').max(1000),
 unsubscribeText:z.string().trim().min(1,'Add the unsubscribe link text.').max(100)
});
export async function getPreferences(db,postalAddress=''){
 const row=await db.one('SELECT value FROM settings WHERE id=$1',[key]);
 return row?schema.parse(JSON.parse(row.value)):{tracking:false,sender:'',replyTo:'',postalAddress,unsubscribeText:'Unsubscribe'};
}
export async function savePreferences(db,input,{publicHTTPS=false,senders=[]}={}){
 const value=schema.parse(input);
 if(value.sender&&!senders.includes(value.sender))throw Error('Choose one of your approved sending email addresses.');
 if(value.tracking&&!publicHTTPS)throw Error('Tracking is not ready yet. Choose No for now. Your administrator must connect a public HTTPS website before you can turn it on.');
 await db.transaction(async tx=>{
  await tx.run('INSERT INTO settings(id,value) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET value=excluded.value',[key,JSON.stringify(value)]);
  await tx.run("UPDATE campaigns SET tracking=$1,sender=CASE WHEN $2='' THEN sender ELSE $2 END WHERE status IN ('draft','paused')",[value.tracking?1:0,value.sender]);
 });
 return value;
}
export function registerPreferences(app,db,{publicHTTPS,postalAddress,senders=[]}){
 app.get('/api/preferences',async(_,res)=>{const p=await getPreferences(db,postalAddress);res.json({...p,sender:senders.includes(p.sender)?p.sender:senders[0]||'',publicHTTPS});});
 app.put('/api/preferences',async(req,res)=>res.json({...await savePreferences(db,req.body,{publicHTTPS,senders}),publicHTTPS}));
}
