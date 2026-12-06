import React,{useEffect,useRef,useState} from 'react';
import {Upload,Send} from 'lucide-react';
import {api} from './api.js';
import {insertImage} from '../shared/email-editor.js';
import {EmailPreview} from './Workspace.jsx';

export default function QuickCampaign({me,run,busy,onStarted,seed,active=true,onNew}){
 const [subject,setSubject]=useState(seed?.subject||''),[html,setHtml]=useState(seed?.html||''),[sheet,setSheet]=useState(seed?.rows?{headers:['email'],rows:seed.rows}:null),[filename,setFilename]=useState(''),[emailColumn,setEmailColumn]=useState(seed?.rows?'email':''),[consent,setConsent]=useState(false),[testEmail,setTestEmail]=useState(''),[message,setMessage]=useState(''),[draft,setDraft]=useState(null),[editing,setEditing]=useState(seed?.id?seed:null);
 const [groups,setGroups]=useState([]),[templates,setTemplates]=useState([]),[images,setImages]=useState([]),[groupId,setGroupId]=useState(seed?.audienceId||''),[source,setSource]=useState(seed?.audienceId?'group':'sheet'),[sender,setSender]=useState(''),[templateId,setTemplateId]=useState(seed?.templateId||'');
 const editor=useRef(null),imagePosition=useRef(undefined),appliedSeed=useRef(null);
 const addImage=(url,alt='Image',position)=>setHtml(current=>insertImage(current,url,alt,position));
 useEffect(()=>{if(!active)return;let cancelled=false;run(async()=>{const [p,g,t,i]=await Promise.all([api('/preferences'),api('/audiences'),api('/templates'),api('/assets')]);if(cancelled)return;setSender(p.sender);setGroups(g);setTemplates(t);setImages(i);});return()=>{cancelled=true;};},[active]);
 useEffect(()=>{
  if(!seed||appliedSeed.current===seed)return;
  appliedSeed.current=seed;imagePosition.current=undefined;
  if(draft&&!seed.id){setMessage('Open your saved draft to edit it, or choose New email.');return;}
  if(seed.id){setEditing(seed);setSubject(seed.subject||'');setHtml(seed.html||'');setSheet({headers:['email'],rows:seed.rows||[]});setEmailColumn('email');setSource('sheet');setConsent(false);setDraft(null);setTemplateId('');setMessage('');}
  else if(seed.templateId){setTemplateId(seed.templateId);setSubject(seed.subject||'');setHtml(seed.html||'');}
  else if(seed.audienceId){if(editing){setMessage('This draft keeps its existing people. Choose New email to send to a different group.');return;}setGroupId(seed.audienceId);setSource('group');}
  else if(seed.imageURL)addImage(seed.imageURL);
 },[seed]);
 const ready=subject.trim()&&html.trim()&&sender;
 const payload={subject:subject.trim(),html,sender,preheader:editing?.id?editing.preheader||'':'',replyTo:editing?.id?editing.reply_to||'':'',utmSource:editing?.id?editing.utm_source||'':'',utmMedium:editing?.id?editing.utm_medium||'email':'email',utmCampaign:editing?.id?editing.utm_campaign||'':''};
 const start=()=>run(async()=>{
  let saved=draft;
  if(!saved){saved=await api(editing?.id?'/campaigns/'+editing.id:'/campaigns',{method:editing?.id?'PATCH':'POST',body:{...payload,title:subject.trim().slice(0,160),rows:source==='sheet'?sheet.rows:[],emailColumn,audienceId:source==='group'?groupId:undefined,consent}});if(editing?.id)saved={...saved,id:editing.id,accepted:sheet?.rows.length||0,rejected:[]};setDraft(saved);}
  setMessage('');
  try{await api(`/campaigns/${saved.id}/start`,{method:'POST'});}
  catch(error){setMessage('Your campaign is saved as a draft. Fix the issue above, then retry Start campaign or open the draft.');throw error;}
  onStarted(saved);
 });
 return <><div className="heading-row"><div className="page-heading"><h2>{editing?.id?'Edit your draft':'Send an email'}</h2><p>Choose your people, add your message, then test and send.</p></div>{(subject||html||sheet||groupId)&&<button className="secondary" disabled={busy} onClick={()=>{if(window.confirm('Start a new email? Changes not saved as a draft will be cleared.'))onNew();}}>New email</button>}</div>
 {message&&<div className="alert" role="status">{message}</div>}
 <div className="composer quick-campaign"><div><fieldset disabled={busy||!!draft} className="quick-fields"><section className="panel form-panel">
 <label>Use an email template (optional)<select value={templateId} onChange={e=>{setTemplateId(e.target.value);imagePosition.current=undefined;const t=templates.find(item=>item.id===e.target.value);if(t){setSubject(t.subject);setHtml(t.html);}}}><option value="">Paste your own HTML below</option>{templates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
 <label>Subject<input value={subject} onChange={e=>setSubject(e.target.value)} maxLength={250} placeholder="Your email subject"/></label>
 <label>Your email HTML<textarea ref={editor} value={html} onChange={e=>setHtml(e.target.value)} rows={14} maxLength={500000} spellCheck="false" onSelect={e=>{imagePosition.current=e.currentTarget.selectionStart;}} placeholder="Paste your email HTML here"/></label>
 <label className="upload"><Upload size={22}/><strong>Add image to template</strong><small>Inserted at your cursor, or at the end of the email.</small><input type="file" accept="image/png,image/jpeg,image/gif,image/webp" disabled={busy||!!draft||!me.s3}  onChange={e=>{const file=e.target.files[0];e.target.value='';if(file)run(async()=>{const form=new FormData();form.append('file',file);const asset=await api('/assets',{method:'POST',body:form});setImages(current=>[asset,...current]);addImage(asset.url,file.name.replace(/\.[^.]+$/,''),imagePosition.current);setMessage('Image added to your template. Check the preview.');});}}/></label>
 {images.length>0&&<label>Or add a saved image<select defaultValue="" onChange={e=>{const image=images.find(i=>i.id===e.target.value);if(image)addImage(image.url,image.name,imagePosition.current);e.target.value='';}}><option value="">Choose an image to add</option>{images.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></label>}
 {!me.s3&&<p className="muted">Image uploads need setup in Settings. You can paste HTTPS image URLs in your HTML.</p>}
 {editing?.id?<p className="muted spaced">This draft has {sheet?.rows.length||0} people. Start a new email to use a different group.</p>:<><h3 className="spaced">Who should receive it?</h3><div className="choice-row"><button className={source==='group'?'choice active':'choice'} aria-pressed={source==='group'} onClick={()=>setSource('group')}>Use an email group</button><button className={source==='sheet'?'choice active':'choice'} aria-pressed={source==='sheet'} onClick={()=>setSource('sheet')}>Upload a sheet</button></div>
 {source==='group'?<><label>Email group<select value={groupId} onChange={e=>setGroupId(e.target.value)}><option value="">Choose a group</option>{groups.map(g=><option key={g.id} value={g.id}>{g.name} ({g.total} people)</option>)}</select></label>{!groups.length&&<p className="muted">Create a group under Email groups, or upload a sheet here.</p>}</>:<><label className="upload"><Upload size={22}/><strong>{filename||'Upload email sheet'}</strong><small>CSV or Excel (.xlsx), with a heading for the email column.</small><input type="file" accept=".csv,.xlsx" onChange={e=>{const file=e.target.files[0];e.target.value='';if(file){setSheet(null);setFilename('');setEmailColumn('');run(async()=>{const form=new FormData();form.append('file',file);const data=await api('/import',{method:'POST',body:form});setSheet(data);setFilename(file.name);setEmailColumn(data.headers.find(h=>/email/i.test(h))||data.headers[0]);setMessage('');});}}}/></label>
 {sheet&&<><label>Email column<select value={emailColumn} onChange={e=>setEmailColumn(e.target.value)}>{sheet.headers.map(h=><option key={h} value={h}>{h}</option>)}</select></label><p className="muted">{sheet.rows.length} rows loaded. Invalid and duplicate addresses are excluded.</p></>}
 </>}</>}
 <label className="checkbox"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>These people agreed to receive my emails.</label>
 </section></fieldset>
 <section className="panel form-panel"><p className="muted">From {sender||'your saved sending address'} · Business address and unsubscribe link included.</p><button className="primary" disabled={busy||!ready||!(source==='group'?groupId:sheet&&emailColumn)||!consent} onClick={start}><Send size={18}/>{busy?'Working…':draft?'Retry Start campaign':'Start campaign'}</button>{editing?.id&&!draft&&<button className="secondary spaced" disabled={busy||!ready} onClick={()=>run(async()=>{await api('/campaigns/'+editing.id,{method:'PATCH',body:{...payload,title:subject.trim().slice(0,160)}});onStarted({id:editing.id,draftOnly:true});})}>Save draft changes</button>}{draft&&<button className="text-button" disabled={busy} onClick={()=>onStarted({...draft,draftOnly:true})}>Open saved draft</button>}</section>
 </div><div className="preview-column"><section className="panel"><div className="section-head"><h2>Preview</h2></div><div className="email-meta"><strong>Subject:</strong> {subject||'Your subject'}</div><EmailPreview html={html}/></section><section className="panel form-panel"><h2>Send a test</h2><label>Your email address<input type="email" value={testEmail} onChange={e=>setTestEmail(e.target.value)} placeholder="you@example.com"/></label><button className="secondary spaced" disabled={busy||!ready||!testEmail.trim()} onClick={()=>run(async()=>{await api('/test',{method:'POST',body:{...payload,email:testEmail.trim()}});setMessage('Test email accepted for sending. Check your inbox.');})}>Send test email</button></section></div></div></>;
}
