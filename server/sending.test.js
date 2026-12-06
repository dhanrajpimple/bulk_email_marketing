import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {once} from 'node:events';

test('test emails and campaign worker use saved settings, images, suppression and safe failure states',{timeout:35000},async()=>{
 const data=mkdtempSync(path.join(tmpdir(),'dispatch-sending-')),log=path.join(data,'ses.jsonl'),port=36000+Math.floor(Math.random()*1000),url=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['--import','./server/test-support/mock-ses.js','server/index.js'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:data,DATABASE_URL:'',STORAGE_MODE:'local',SESSION_SECRET:'test-only-secret-01234567890123456789',SENDER_DOMAIN:'example.com',ALLOWED_SENDERS:'news@example.com,info@example.com',PUBLIC_URL:url,POSTAL_ADDRESS:'Test address',COOKIE_SECURE:'false',SEND_PER_SECOND:'50',DAILY_SEND_LIMIT:'100',SES_SNS_TOPIC_ARN:'',SES_CONFIGURATION_SET:'',DISPATCH_TEST_SES_LOG:log},stdio:'pipe'});
 let logs='';child.stderr.on('data',b=>logs+=b);child.stdout.resume();
 try{
  let online=false;for(let i=0;i<100;i++){if(child.exitCode!==null)throw Error(logs);try{if((await fetch(url+'/api/health')).ok){online=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert(online,logs);
  const login=await fetch(url+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:'12345678'})});assert.equal(login.status,200);
  const headers={'Content-Type':'application/json',Cookie:login.headers.get('set-cookie').split(';')[0],Origin:url};
  const request=async(route,body,method='POST')=>{const response=await fetch(url+'/api'+route,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});const result=await response.json();assert(response.ok,JSON.stringify(result));return result;};
  await request('/preferences',{sender:'info@example.com',tracking:false,replyTo:'replies@example.com',postalAddress:'Saved company address',unsubscribeText:'Stop emails'},'PUT');
  const body={title:'Send flow',subject:'Hello {{name}}',html:'<html><body><p>Hello {{name}}</p><img src="https://images.example/offer.png" alt="Offer"></body></html>',sender:'news@example.com',rows:[{email:'ok@example.com',name:'<Reader>'},{email:'failed@example.com'},{email:'unknown@example.com'},{email:'throttle@example.com'},{email:'blocked@example.com'}],emailColumn:'email',nameColumn:'name',consent:true};
  await request('/suppressions',{email:'blocked@example.com'});
  const blockedTest=await fetch(url+'/api/test',{method:'POST',headers,body:JSON.stringify({...body,email:'blocked@example.com'})});assert.equal(blockedTest.status,400);
  await request('/test',{...body,email:'my-test@example.com'});
  const testSend=JSON.parse(readFileSync(log,'utf8').trim().split('\n')[0]);assert.equal(testSend.FromEmailAddress,'info@example.com');assert.deepEqual(testSend.ReplyToAddresses,['replies@example.com']);assert.match(testSend.Content.Simple.Body.Html.Data,/Saved company address/);assert.match(testSend.Content.Simple.Body.Html.Data,/https:\/\/images.example\/offer.png/);assert.match(testSend.Content.Simple.Body.Html.Data,/Stop emails/);assert(testSend.Content.Simple.Headers.some(h=>h.Name==='List-Unsubscribe'));
  const campaign=await request('/campaigns',body);
  assert.equal((await request('/campaigns/'+campaign.id,undefined,'GET')).campaign.status,'draft');
  await request('/campaigns/'+campaign.id+'/schedule',{scheduledAt:new Date(Date.now()+120000).toISOString()});
  assert.equal((await request('/campaigns/'+campaign.id,undefined,'GET')).campaign.status,'scheduled');
  await request('/campaigns/'+campaign.id+'/pause');
  assert.equal((await request('/campaigns/'+campaign.id,undefined,'GET')).campaign.status,'paused');
  await request('/campaigns/'+campaign.id+'/start');
  let detail;
  for(let i=0;i<160;i++){detail=await request('/campaigns/'+campaign.id,undefined,'GET');if(detail.campaign.status==='completed')break;await new Promise(r=>setTimeout(r,100));}
  assert.equal(detail.campaign.status,'completed');
  const recipients=Object.fromEntries(detail.recipients.map(r=>[r.email,r]));
  assert.equal(recipients['ok@example.com'].status,'sent');assert.equal(recipients['failed@example.com'].status,'failed');assert.equal(recipients['unknown@example.com'].status,'unknown');assert.equal(recipients['blocked@example.com'].status,'skipped');assert.equal(recipients['throttle@example.com'].status,'sent');assert.equal(recipients['throttle@example.com'].attempts,2);
  const sends=readFileSync(log,'utf8').trim().split('\n').map(line=>JSON.parse(line));
  assert(!sends.some(s=>s.Destination.ToAddresses.includes('blocked@example.com')));
  assert(sends.every(s=>s.FromEmailAddress==='info@example.com'));
  const personalized=sends.find(s=>s.Destination.ToAddresses[0]==='ok@example.com');assert.match(personalized.Content.Simple.Body.Html.Data,/Hello &lt;Reader&gt;/);
  const unknownAttempts=sends.filter(s=>s.Destination.ToAddresses[0]==='unknown@example.com');assert.equal(unknownAttempts.length,1,'Uncertain sends must not be retried automatically');
 }finally{if(child.exitCode===null){const exited=once(child,'exit');child.kill('SIGTERM');await exited;}rmSync(data,{recursive:true,force:true});}
});
