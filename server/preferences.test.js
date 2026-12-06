import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {createDatabase,qualify} from './database.js';
import {getPreferences,savePreferences} from './preferences.js';
import {createCampaign} from './repository.js';
const settings={tracking:true,replyTo:'info@example.com',postalAddress:'Example Company, 1 Main Road, City, India',unsubscribeText:'Stop these emails'};
for(const engine of ['sqlite','postgres'])test(`${engine}: email settings persist, protect active emails, and update drafts`,async()=>{
 let db,pg;
 if(engine==='postgres'){
  pg=new PGlite();await pg.exec(readFileSync(new URL('../supabase/setup.sql',import.meta.url),'utf8'));
  const adapt=client=>({one:async(s,v=[])=>(await client.query(qualify(s),v)).rows[0],run:async(s,v=[])=>client.query(qualify(s),v),transaction:fn=>client.transaction(tx=>fn(adapt(tx)))});db=adapt(pg);
 }else db=await createDatabase({url:'',memory:true});
 try{
  const initial=await getPreferences(db,'Default address');assert.equal(initial.tracking,false);assert.equal(initial.postalAddress,'Default address');assert.equal(initial.unsubscribeText,'Unsubscribe');
  await assert.rejects(()=>savePreferences(db,settings,{publicHTTPS:false}),/Tracking is not ready/);
  assert.equal((await getPreferences(db)).tracking,false,'Invalid settings are not written');
  const ids={};
  for(const status of ['draft','paused','running','scheduled','completed']){const id=await createCampaign(db,{title:status,subject:'Hello',html:'<p>Hi</p>',sender:'news@example.com',tracking:false},[{email:'person@example.com',name:''}]);await db.run('UPDATE campaigns SET status=$1 WHERE id=$2',[status,id]);ids[status]=id;}
  await savePreferences(db,settings,{publicHTTPS:true});assert.deepEqual(await getPreferences(db),{...settings,sender:''});
  for(const status of ['draft','paused'])assert.equal(Number((await db.one('SELECT tracking FROM campaigns WHERE id=$1',[ids[status]])).tracking),1);
  for(const status of ['running','scheduled','completed'])assert.equal(Number((await db.one('SELECT tracking FROM campaigns WHERE id=$1',[ids[status]])).tracking),0);
  await savePreferences(db,{...settings,tracking:false},{publicHTTPS:false});assert.equal(Number((await db.one('SELECT tracking FROM campaigns WHERE id=$1',[ids.draft])).tracking),0);
  await assert.rejects(()=>savePreferences(db,{...settings,postalAddress:''},{publicHTTPS:true}));
  await assert.rejects(()=>savePreferences(db,{...settings,unsubscribeText:''},{publicHTTPS:true}));
  await assert.rejects(()=>savePreferences(db,{...settings,replyTo:'invalid'},{publicHTTPS:true}));
  await assert.rejects(()=>savePreferences(db,{...settings,sender:'outsider@example.com'},{publicHTTPS:true,senders:['news@example.com','info@example.com']}),/approved sending/);
  await savePreferences(db,{...settings,sender:'info@example.com'},{publicHTTPS:true,senders:['news@example.com','info@example.com']});
  assert.equal((await getPreferences(db)).sender,'info@example.com','The chosen sender persists');
  for(const status of ['draft','paused'])assert.equal((await db.one('SELECT sender FROM campaigns WHERE id=$1',[ids[status]])).sender,'info@example.com');
  for(const status of ['running','scheduled','completed'])assert.equal((await db.one('SELECT sender FROM campaigns WHERE id=$1',[ids[status]])).sender,'news@example.com');

 }finally{if(pg)await pg.close();else await db.close();}
});
