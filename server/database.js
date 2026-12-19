import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync} from 'node:fs';
import path from 'node:path';
import pg from 'pg';
const tables=['campaigns','recipients','links','suppressions','templates','audiences','contacts','assets','events','settings','inbound_events'];
export const qualify=sql=>sql.replace(new RegExp('\\b('+tables.join('|')+')\\b','g'),name=>'dispatch.'+name);
export async function createDatabase({url=process.env.DATABASE_URL,dataDir=process.env.DATA_DIR||'data',memory=false,storageMode=process.env.STORAGE_MODE}={}) {
 // SQLite is available only to Node's automated test runner, never app storage.
 if(storageMode&&storageMode!=='supabase'&&!process.env.NODE_TEST_CONTEXT)throw new Error('Only STORAGE_MODE=supabase is supported.');
 if(!url&&(!process.env.NODE_TEST_CONTEXT||storageMode==='supabase'))throw new Error('Supabase requires DATABASE_URL. Copy the Session pooler PostgreSQL URI from your Supabase project Connect panel into .env.');
 let pool,sqlite,chain=Promise.resolve();
 if(url){let connection;try{connection=new URL(url);}catch{throw new Error('DATABASE_URL is not a valid PostgreSQL URI. Use the form postgresql://USER:URL_ENCODED_PASSWORD@HOST:5432/postgres (note the @ before the host). Copy the Session pooler URI from Supabase > Connect and replace [YOUR-PASSWORD] with your URL-encoded password.');}if(!['postgres:','postgresql:'].includes(connection.protocol))throw new Error('DATABASE_URL must be a PostgreSQL connection URI, not a Supabase HTTPS project URL.');for(const key of ['sslmode','sslcert','sslkey','sslrootcert'])connection.searchParams.delete(key);pool=new pg.Pool({connectionString:connection.toString(),max:3,connectionTimeoutMillis:10000,ssl:{rejectUnauthorized:true,...(process.env.DATABASE_CA_FILE?{ca:readFileSync(process.env.DATABASE_CA_FILE,'utf8')}:{})}});}
 else {if(!memory)mkdirSync(dataDir,{recursive:true});sqlite=new DatabaseSync(memory?':memory:':path.join(dataDir,'workspace-v2.sqlite'));sqlite.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');}
 const execute=async(sql,values=[],client)=>{if(pool){return (client||pool).query(qualify(sql),values);}const ordered=[];const converted=sql.replace(/\$(\d+)/g,(_,i)=>{ordered.push(values[Number(i)-1]);return '?';});const stmt=sqlite.prepare(converted);if(stmt.columns().length)return {rows:stmt.all(...ordered),rowCount:0};const r=stmt.run(...ordered);return {rows:[],rowCount:Number(r.changes)};};
 const methods=executeFn=>({all:async(sql,values=[])=>(await executeFn(sql,values)).rows,one:async(sql,values=[])=>(await executeFn(sql,values)).rows[0],run:executeFn});
 const serial=fn=>{const result=chain.then(fn);chain=result.catch(()=>{});return result;};
 const api={...methods((sql,values)=>pool?execute(sql,values):serial(()=>execute(sql,values))),mode:pool?'supabase':'local',async transaction(fn){if(pool){const client=await pool.connect();try{await client.query('BEGIN');const value=await fn(methods((s,v)=>execute(s,v,client)));await client.query('COMMIT');return value;}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}}return serial(async()=>{sqlite.exec('BEGIN IMMEDIATE');try{const value=await fn(methods(execute));sqlite.exec('COMMIT');return value;}catch(e){sqlite.exec('ROLLBACK');throw e;}});},async close(){if(pool)await pool.end();else sqlite.close();}};
 const schema=readFileSync(new URL('../supabase/schema.sql',import.meta.url),'utf8');
 if(pool){try{await pool.query(readFileSync(new URL('../supabase/setup.sql',import.meta.url),'utf8'));}catch(error){await pool.end();throw error;}}
 else sqlite.exec(schema);
 return api;
}
