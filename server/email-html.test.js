import {test} from 'node:test';
import assert from 'node:assert/strict';
import {instrumentHTML} from './email-html.js';
import {offerHTML} from '../shared/offer.js';
test('tracking wraps HTTP anchor targets, preserves images and skips non-web links',()=>{
 const targets=[];const out=instrumentHTML('<html><body><A HREF="https://shop.example/offers?a=1&amp;b=2"><img src="https://cdn.example/offer.jpg"></A><a href="mailto:hello@example.com">Email us</a></body></html>','https://app.example/t/open/opaque.gif',u=>{targets.push(u);return 'https://app.example/t/click/opaque';});
 assert.deepEqual(targets,['https://shop.example/offers?a=1&b=2']);assert.match(out,/href="https:\/\/app.example\/t\/click\/opaque"/);assert.match(out,/src="https:\/\/cdn.example\/offer.jpg"/);assert.match(out,/mailto:hello@example.com/);assert.match(out,/width="1" height="1"/);
});
test('offer builder requires HTTPS and escapes image description and URL attributes',()=>{
 assert.throws(()=>offerHTML('javascript:alert(1)','https://shop.example'));
 assert.throws(()=>offerHTML('https://cdn.example/offer.jpg','https://user:pass@shop.example'));
 const out=offerHTML('https://cdn.example/offer.jpg?a=1&b=2','https://shop.example','Offer "special" <today>');assert.match(out,/&amp;b=2/);assert.match(out,/&quot;special&quot; &lt;today&gt;/);assert.match(out,/max-width:600px/);
});
