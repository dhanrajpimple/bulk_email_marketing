import crypto from 'node:crypto';
export const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
export function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
export function personalize(s, person, html=false) { return s.replace(/{{\s*(name|email)\s*}}/g,(_,k)=>html?escapeHtml(person[k]||(k==='name'?'there':'')):String(person[k]||(k==='name'?'there':''))); }
export function mapRows(rows,emailColumn='email',nameColumn='') {
 const seen=new Set(), contacts=[], rejected=[];
 rows.forEach((r,i)=>{const email=String(r[emailColumn]??'').trim().toLowerCase(); const name=String(r[nameColumn]??'').trim().slice(0,200); if(!emailPattern.test(email)||email.length>254) rejected.push({row:i+2,reason:'Invalid email',email}); else if(seen.has(email)) rejected.push({row:i+2,reason:'Duplicate',email}); else {seen.add(email);contacts.push({email,name});}});
 return {contacts,rejected};
}
export function token(email,secret) {return crypto.createHmac('sha256',secret).update(email).digest('hex');}
export function validToken(email,value,secret) {const expected=token(email,secret);return typeof value==='string' && /^[a-f0-9]{64}$/.test(value) && crypto.timingSafeEqual(Buffer.from(value),Buffer.from(expected));}
