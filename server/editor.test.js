import {test} from 'node:test';
import assert from 'node:assert/strict';
import {insertImage} from '../shared/email-editor.js';
import {api} from '../src/api.js';

test('image insertion preserves complete HTML, escapes attributes and keeps tags intact',()=>{
 const html='<html><body><p class="intro">Hello</p></body></html>';
 const appended=insertImage(html,'https://images.example/offer.png?a=1&b=2','Offer "today"');
 assert.match(appended,/<\/p><img[^>]+><\/body><\/html>$/);
 assert.match(appended,/src="https:\/\/images.example\/offer.png\?a=1&amp;b=2"/);
 assert.match(appended,/alt="Offer &quot;today&quot;"/);
 const atCursor=insertImage(html,'https://images.example/image.png','Image',html.indexOf('intro')+2);
 assert.match(atCursor,/<p class="intro"><img[^>]+>Hello<\/p>/);
 assert.throws(()=>insertImage(html,'javascript:alert(1)'),/HTTPS/);
 assert.throws(()=>insertImage(html,'http://images.example/image.png'),/HTTPS/);
});

test('API client reports server errors even when a proxy returns HTML or an empty body',async t=>{
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
 globalThis.fetch=async()=>new Response('<h1>Bad gateway</h1>',{status:502});
 await assert.rejects(()=>api('/campaigns'),/Request failed \(502\)/);
 globalThis.fetch=async()=>new Response(JSON.stringify({error:'Email not found.'}),{status:404});
 await assert.rejects(()=>api('/campaigns/missing'),/Email not found/);
 globalThis.fetch=async()=>new Response(null,{status:204});assert.equal(await api('/logout',{method:'POST'}),null);
 globalThis.fetch=async()=>new Response(JSON.stringify({ok:true}),{status:200});assert.deepEqual(await api('/health'),{ok:true});
});
