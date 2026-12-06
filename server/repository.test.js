import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {createDatabase,qualify} from './database.js';
import {createCampaign,detail,recordEvent,reserveSend,suppress,now} from './repository.js';
import {applyFeedback,reconcileFeedback} from './feedback.js';
const campaign={title:'Summer offers',subject:'Hello {{name}}',html:'<h1>Our offers</h1>',sender:'news@example.com',tracking:true};
function adapt(pg){return {all:async(s,v=[])=>(await pg.query(qualify(s),v)).rows,one:async(s,v=[])=>(await pg.query(qualify(s),v)).rows[0],run:async(s,v=[])=>{const r=await pg.query(qualify(s),v);return {rows:r.rows,rowCount:r.affectedRows};},transaction:fn=>pg.transaction(tx=>fn(adapt(tx)))};}
for(const engine of ['sqlite','postgres'])test(`${engine}: durable schema, batch imports, suppression, feedback idempotency and daily limit`,async()=>{
 let db,pg;
 if(engine==='postgres'){pg=new PGlite();await pg.exec(readFileSync(new URL('../supabase/setup.sql',import.meta.url),'utf8'));db=adapt(pg);}
 else db=await createDatabase({url:'',memory:true});
 try{
  const id=await createCampaign(db,campaign,Array.from({length:205},(_,i)=>({email:`person${i}@example.com`,name:`Person ${i}`})));
  const d=await detail(db,id);assert.equal(d.recipients.length,205);const r=d.recipients[0];
  await recordEvent(db,r.id,'open');await recordEvent(db,r.id,'click','https://shop.example/offer');let updated=await db.one('SELECT * FROM recipients WHERE id=$1',[r.id]);assert.equal(updated.opens,1);assert.equal(updated.clicks,1);
  const notification={eventType:'Bounce',mail:{messageId:'ses-test-id'},bounce:{bounceType:'Permanent',bouncedRecipients:[{emailAddress:r.email}]}};
  await db.run('INSERT INTO inbound_events(id,payload,created) VALUES($1,$2,$3)',['sns-1',JSON.stringify(notification),now()]);await reconcileFeedback(db);assert.equal((await db.one('SELECT status FROM inbound_events WHERE id=$1',['sns-1'])).status,'pending');
  await db.run("UPDATE recipients SET message_id=$2,status='sent' WHERE id=$1",[r.id,'ses-test-id']);await reconcileFeedback(db);await applyFeedback(db,notification,'sns-1');
  assert.equal(Number((await db.one("SELECT COUNT(*) n FROM events WHERE type='bounce'")).n),1);assert.equal((await db.one('SELECT reason FROM suppressions WHERE email=$1',[r.email])).reason,'bounce');
  assert((await db.one('SELECT bounced_at FROM recipients WHERE id=$1',[r.id])).bounced_at);
  const another=d.recipients[1];await suppress(db,another.email);await suppress(db,another.email);assert.equal((await db.one('SELECT status FROM recipients WHERE id=$1',[another.id])).status,'skipped');assert.equal(Number((await db.one("SELECT COUNT(*) n FROM events WHERE type='unsubscribe'")).n),1);
  assert(await reserveSend(db,2,'test-day'));assert(await reserveSend(db,2,'test-day'));assert.equal(await reserveSend(db,2,'test-day'),false);assert(await reserveSend(db,2,'next-day'));
  if(pg){await pg.exec('CREATE ROLE anonymous_visitor; SET ROLE anonymous_visitor;');await assert.rejects(()=>pg.query('SELECT * FROM dispatch.campaigns'),/permission denied/);await pg.exec('RESET ROLE');const rls=await pg.query("SELECT relrowsecurity FROM pg_class JOIN pg_namespace n ON n.oid=relnamespace WHERE n.nspname='dispatch' AND relname='campaigns'");assert.equal(rls.rows[0].relrowsecurity,true);}
 }finally{if(pg)await pg.close();else await db.close();}
});
test('local workspace keeps suppression and drafts after reopening',async()=>{const directory=mkdtempSync(path.join(tmpdir(),'dispatch-persist-'));let db;try{db=await createDatabase({url:'',dataDir:directory});const id=await createCampaign(db,campaign,[{email:'person@example.com',name:'Person'}]);await suppress(db,'person@example.com');await db.close();db=await createDatabase({url:'',dataDir:directory});assert.equal((await detail(db,id)).campaign.title,campaign.title);assert.equal((await db.one('SELECT reason FROM suppressions WHERE email=$1',['person@example.com'])).reason,'unsubscribe');}finally{if(db)await db.close();rmSync(directory,{recursive:true,force:true});}});

test('Supabase mode requires a database URI instead of falling back to SQLite',async()=>{
 await assert.rejects(()=>createDatabase({url:'',storageMode:'supabase',memory:true}),/Supabase requires DATABASE_URL/);
 await assert.rejects(()=>createDatabase({url:'https://example.supabase.co',storageMode:'supabase'}),/PostgreSQL connection URI/);
});

test('Supabase setup can be rerun and protects all application tables',async()=>{
 const pg=new PGlite();
 try{
  const sql=readFileSync(new URL('../supabase/setup.sql',import.meta.url),'utf8');
  await pg.exec(sql);
  await pg.query("INSERT INTO dispatch.settings(id,value) VALUES('preserved','yes')");
  await pg.exec(sql);
  assert.equal((await pg.query("SELECT value FROM dispatch.settings WHERE id='preserved'")).rows[0].value,'yes');
  const result=await pg.query("SELECT relrowsecurity FROM pg_class JOIN pg_namespace n ON n.oid=relnamespace WHERE n.nspname='dispatch' AND relkind='r'");
  assert.equal(result.rows.length,11);
  assert(result.rows.every(row=>row.relrowsecurity));
 }finally{await pg.close();}
});
