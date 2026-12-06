import {S3Client,PutObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3';
import {randomUUID} from 'node:crypto';
import {now} from './repository.js';
export function imageType(buffer){
 if(buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return {ext:'png',mime:'image/png'};
 if(buffer[0]===255&&buffer[1]===216&&buffer[2]===255)return {ext:'jpg',mime:'image/jpeg'};
 if(['GIF87a','GIF89a'].includes(buffer.subarray(0,6).toString()))return {ext:'gif',mime:'image/gif'};
 if(buffer.subarray(0,4).toString()==='RIFF'&&buffer.subarray(8,12).toString()==='WEBP')return {ext:'webp',mime:'image/webp'};
 return null;
}
export function registerMedia(app,db,upload,{client,config=process.env}={}){
 const s3=client||new S3Client({region:config.S3_REGION||config.AWS_REGION||'ap-south-1',maxAttempts:2});
 let uploadChain=Promise.resolve();
 const serialUpload=fn=>{const result=uploadChain.then(fn);uploadChain=result.catch(()=>{});return result;};
 app.get('/api/assets',async(_,res)=>res.json(await db.all('SELECT * FROM assets ORDER BY created DESC LIMIT 200')));
 app.delete('/api/assets/:id',(req,res)=>serialUpload(async()=>{
  if(!config.S3_BUCKET)throw Error('Configure S3_BUCKET first.');
  const asset=await db.one('SELECT * FROM assets WHERE id=$1',[req.params.id]);
  if(!asset)return res.status(404).json({error:'Image not found.'});
  if(!/^campaign-images\/[a-f0-9-]+\.(png|jpg|gif|webp)$/.test(asset.object_key))throw Error('Image object key is outside the supported campaign image path.');
  await s3.send(new DeleteObjectCommand({Bucket:config.S3_BUCKET,Key:asset.object_key}));
  await db.run('DELETE FROM assets WHERE id=$1',[asset.id]);
  res.json({deleted:true,id:asset.id});
 }));
 app.post('/api/assets',upload.single('file'),(req,res)=>serialUpload(async()=>{
  const bucket=config.S3_BUCKET,base=config.S3_PUBLIC_BASE_URL;if(!bucket||!base)throw Error('Configure S3_BUCKET and S3_PUBLIC_BASE_URL first.');
  const publicBase=new URL(base);if(publicBase.protocol!=='https:')throw Error('S3_PUBLIC_BASE_URL must use HTTPS');
  if(!req.file)throw Error('Choose an image');const type=imageType(req.file.buffer);if(!type)throw Error('Only PNG, JPEG, GIF and WebP images are accepted; SVG and HTML are not allowed.');
  const maxImage=Math.min(5*1024*1024,Math.max(1024,Number(config.MAX_IMAGE_BYTES)||2*1024*1024));if(req.file.size>maxImage)throw Error(`Image exceeds the ${Math.round(maxImage/1024)} KB upload limit.`);
  const usage=await db.one('SELECT COALESCE(SUM(size),0) bytes FROM assets');const budget=Number(config.MAX_MEDIA_BYTES)||100*1024*1024;if(Number(usage.bytes)+req.file.size>budget)throw Error('Media budget reached. Raise MAX_MEDIA_BYTES only after reviewing your AWS usage.');
  const id=randomUUID(),key=`campaign-images/${id}.${type.ext}`,url=base.replace(/\/$/,'')+'/'+key;
  await s3.send(new PutObjectCommand({Bucket:bucket,Key:key,Body:req.file.buffer,ContentType:type.mime,CacheControl:'public, max-age=31536000, immutable'}));
  const asset={id,name:req.file.originalname.slice(0,200),url,object_key:key,size:req.file.size,created:now()};await db.run('INSERT INTO assets(id,name,url,object_key,size,created) VALUES($1,$2,$3,$4,$5,$6)',Object.values(asset));res.json(asset);
 }));
}
