import {test} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import multer from 'multer';
import {once} from 'node:events';
import {createDatabase} from './database.js';
import {registerMedia,imageType} from './media.js';
test('image upload validates formats, returns a public URL and enforces the cumulative budget',async()=>{
 const db=await createDatabase({url:'',memory:true});const calls=[];let failDelete=false;const app=express();const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg==','base64');
 registerMedia(app,db,multer({storage:multer.memoryStorage(),limits:{fileSize:50000}}),{client:{send:async command=>{if(command.constructor.name==='DeleteObjectCommand'&&failDelete)throw Error('S3 deletion failed');calls.push(command.input);}},config:{S3_BUCKET:'public-images',S3_PUBLIC_BASE_URL:'https://images.example',MAX_MEDIA_BYTES:String(png.length),MAX_IMAGE_BYTES:'10000'}});
 app.use((err,req,res,next)=>res.status(400).json({error:err.message}));const server=app.listen(0,'127.0.0.1');await once(server,'listening');const url=`http://127.0.0.1:${server.address().port}`;
 const upload=async(buffer,name)=>{const form=new FormData();form.append('file',new Blob([buffer]),name);return fetch(url+'/api/assets',{method:'POST',body:form});};
 try{
  assert.equal(imageType(Buffer.from('<svg onload="alert(1)"></svg>')),null);assert.equal((await upload(Buffer.from('<html>wrong</html>'),'offer.png')).status,400);assert.equal(calls.length,0);
  const response=await upload(png,'offer.png');assert.equal(response.status,200);const asset=await response.json();assert.match(asset.url,/^https:\/\/images\.example\/campaign-images\/[a-f0-9-]+\.png$/);assert.equal(calls[0].ContentType,'image/png');assert.equal(calls[0].ACL,undefined);assert.equal(calls[0].Bucket,'public-images');
  assert.equal((await upload(png,'another.png')).status,400);assert.equal(calls.length,1);assert.equal((await db.all('SELECT * FROM assets')).length,1);
  failDelete=true;
  assert.equal((await fetch(url+'/api/assets/'+asset.id,{method:'DELETE'})).status,400);
  assert.equal((await db.all('SELECT * FROM assets')).length,1,'Failed S3 deletion keeps the record');
  failDelete=false;
  const deletion=await fetch(url+'/api/assets/'+asset.id,{method:'DELETE'});
  assert.equal(deletion.status,200);assert.equal((await deletion.json()).deleted,true);
  assert.deepEqual(calls[1],{Bucket:'public-images',Key:asset.object_key});
  assert.equal((await db.all('SELECT * FROM assets')).length,0);
  assert.equal((await fetch(url+'/api/assets/'+asset.id,{method:'DELETE'})).status,404);
  assert.equal(calls.length,2,'Missing assets never issue S3 deletes');
  assert.equal((await upload(png,'replacement.png')).status,200,'Deletion frees the recorded media budget');

 }finally{await new Promise(r=>server.close(r));await db.close();}
});
