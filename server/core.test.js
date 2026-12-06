import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mapRows,personalize,token,validToken} from './core.js';
test('mapping normalizes, deduplicates and reports invalid sheet rows',()=>{const r=mapRows([{Email:' A@example.com ',Name:'A'},{Email:'a@example.com'},{Email:'bad'}],'Email','Name');assert.deepEqual(r.contacts,[{email:'a@example.com',name:'A'}]);assert.equal(r.rejected.length,2);assert.equal(r.rejected[0].row,3);});
test('personalization cannot inject HTML through recipient names',()=>{assert.equal(personalize('Hi {{name}}',{name:'<img src=x>',email:'a@example.com'},true),'Hi &lt;img src=x&gt;');});
test('unsubscribe signatures cannot be used for another recipient',()=>{const t=token('a@example.com','secret');assert(validToken('a@example.com',t,'secret'));assert(!validToken('b@example.com',t,'secret'));assert(!validToken('a@example.com','x','secret'));});

test("malformed Unicode signatures are rejected without throwing",()=>{assert.equal(validToken("a@example.com","é".repeat(64),"secret"),false);});

test('email-only mapping normalizes and deduplicates without names',()=>{const r=mapRows([{email:' A@example.com '},{email:'a@example.com'},{email:'bad'}]);assert.deepEqual(r.contacts,[{email:'a@example.com',name:''}]);assert.equal(r.rejected.length,2);});
test('legacy name placeholders have a safe fallback for email-only recipients',()=>{for(const html of [false,true])assert.equal(personalize('Hello {{name}}, {{email}}',{email:'a@example.com'},html),'Hello there, a@example.com');});
