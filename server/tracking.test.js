import {test} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {createDatabase} from './database.js';
import {createCampaign} from './repository.js';
import {once} from 'node:events';
import {registerTracking} from './tracking.js';
import {token} from './core.js';
test('public tracking counts only active tracked sends and redirects only to registered targets',async()=>{
 const db=await createDatabase({url:'',memory:true});
 const campaign=await createCampaign(db,{title:'Tracked',subject:'Hello',html:'<p>Hello</p>',sender:'news@example.com',tracking:true},[{email:'one@example.com',name:'One'},{email:'two@example.com',name:'Two'}]);
 const records=await db.all('SELECT * FROM recipients WHERE campaign=$1 ORDER BY email',[campaign]);
 const sent=records[0],draft=records[1];
 await db.run("UPDATE recipients SET status='sent',tracking_id='sent-token' WHERE id=$1",[sent.id]);await db.run("UPDATE recipients SET tracking_id='draft-token' WHERE id=$1",[draft.id]);
 const off=await createCampaign(db,{title:'Off',subject:'Hello',html:'Hi',sender:'news@example.com',tracking:false},[{email:'three@example.com',name:'Three'}]);await db.run("UPDATE recipients SET status='sent',tracking_id='off-token' WHERE campaign=$1",[off]);
 await db.run('INSERT INTO links(id,recipient,url) VALUES($1,$2,$3)',['valid-link',sent.id,'https://shop.example/offer']);await db.run('INSERT INTO links(id,recipient,url) VALUES($1,$2,$3)',['draft-link',draft.id,'https://shop.example/offer']);
 const app=express();registerTracking(app,db,'test-secret');const server=app.listen(0,'127.0.0.1');await once(server,'listening');const url=`http://127.0.0.1:${server.address().port}`;
 try{
  await fetch(url+'/t/open/sent-token.gif',{method:'HEAD'});assert.equal((await db.one('SELECT opens FROM recipients WHERE id=$1',[sent.id])).opens,0);
  const pixel=await fetch(url+'/t/open/sent-token.gif');assert.equal(pixel.headers.get('content-type'),'image/gif');assert.match(pixel.headers.get('cache-control'),/no-store/);assert.equal((await db.one('SELECT opens FROM recipients WHERE id=$1',[sent.id])).opens,1);
  await fetch(url+'/t/open/draft-token.gif');await fetch(url+'/t/open/off-token.gif');assert.equal((await db.one('SELECT SUM(opens) n FROM recipients')).n,1);
  const click=await fetch(url+'/t/click/valid-link?url=https://attacker.example',{redirect:'manual'});assert.equal(click.status,302);assert.equal(click.headers.get('location'),'https://shop.example/offer');assert.equal((await db.one('SELECT clicks FROM recipients WHERE id=$1',[sent.id])).clicks,1);
  const encoded=Buffer.from('https://shop.example/old-offer').toString('base64url');const signature=token('click:old-id:'+encoded,'test-secret');
  const fallback=await fetch(url+'/t/click/old-id?u='+encoded+'&t='+signature,{redirect:'manual'});assert.equal(fallback.status,302);assert.equal(fallback.headers.get('location'),'https://shop.example/old-offer');
  assert.equal((await fetch(url+'/t/click/old-id?u='+encoded+'&t=forged',{redirect:'manual'})).status,410);
  assert.equal((await fetch(url+'/t/click/missing',{redirect:'manual'})).status,410);assert.equal((await fetch(url+'/t/click/draft-link',{redirect:'manual'})).status,410);
 }finally{await new Promise(r=>server.close(r));await db.close();}
});
