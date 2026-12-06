const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function httpURL(value,{httpsOnly=false}={}) {
 try {const u=new URL(value);return (httpsOnly?u.protocol==='https:':['http:','https:'].includes(u.protocol))&&!u.username&&!u.password?u.href:null;}catch{return null;}
}
export function offerHTML(imageURL,linkURL,alt='View our latest offer') {
 const image=httpURL(imageURL,{httpsOnly:true}),link=httpURL(linkURL,{httpsOnly:true});
 if(!image||!link)throw Error('Offer image and destination must be full HTTPS URLs without credentials.');
 return `<div style="max-width:600px;margin:24px auto;text-align:center"><a href="${escapeHtml(link)}"><img src="${escapeHtml(image)}" alt="${escapeHtml(alt)}" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0"></a><p><a href="${escapeHtml(link)}">${escapeHtml(alt)}</a></p></div>`;
}
