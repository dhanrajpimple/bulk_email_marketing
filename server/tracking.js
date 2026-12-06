import {validToken} from './core.js';
import {httpURL} from '../shared/offer.js';
import {recordEvent} from './repository.js';
export function registerTracking(app,db,secret){
 app.get('/t/open/:id.gif',async(req,res)=>{
  const r=await db.one("SELECT r.id FROM recipients r JOIN campaigns c ON c.id=r.campaign WHERE r.tracking_id=$1 AND c.tracking=1 AND r.status IN ('sending','sent','unknown')",[req.params.id]);
  if(r&&req.method==='GET')await recordEvent(db,r.id,'open');
  res.set({'Cache-Control':'no-store, no-cache, max-age=0','Content-Type':'image/gif','Cross-Origin-Resource-Policy':'cross-origin'}).send(Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64'));
 });
 app.get('/t/click/:id',async(req,res)=>{
  const link=await db.one("SELECT l.url,r.id FROM links l JOIN recipients r ON r.id=l.recipient JOIN campaigns c ON c.id=r.campaign WHERE l.id=$1 AND c.tracking=1 AND r.status IN ('sending','sent','unknown')",[req.params.id]);res.set('Cache-Control','no-store');
  if(link){if(req.method==='GET')await recordEvent(db,link.id,'click',link.url);return res.redirect(302,link.url);}
  const {u,t}=req.query;if(typeof u==='string'&&u.length<=16000&&validToken('click:'+req.params.id+':'+u,t,secret)){const target=httpURL(Buffer.from(u,'base64url').toString('utf8'));if(target)return res.redirect(302,target);}
  res.status(410).send('This offer link is unavailable. Please visit the sender’s website directly.');
 });
}
