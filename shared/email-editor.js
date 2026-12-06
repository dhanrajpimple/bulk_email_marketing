const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function insertImage(html,url,alt='Image',position){
 const parsed=new URL(url);
 if(parsed.protocol!=='https:')throw Error('Use an HTTPS image link.');
 const image=`<img src="${escape(parsed.href)}" alt="${escape(alt)}" style="display:block;max-width:100%;height:auto;margin:16px auto">`;
 const bodyEnd=html.search(/<\/body\s*>/i),end=bodyEnd>=0?bodyEnd:html.length;
 let at=Number.isInteger(position)?Math.max(0,Math.min(position,end)):end;
 // Do not break an HTML tag when the cursor is inside its attributes.
 if(html.lastIndexOf('<',at-1)>html.lastIndexOf('>',at-1)){
  const tagEnd=html.indexOf('>',at);at=tagEnd>=0?Math.min(tagEnd+1,end):end;
 }
 return html.slice(0,at)+image+html.slice(at);
}
