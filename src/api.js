export async function api(path,options={}){
 const multipart=options.body instanceof FormData;
 const response=await fetch('/api'+path,{...options,headers:multipart?{}:{'Content-Type':'application/json'},body:multipart?options.body:options.body?JSON.stringify(options.body):undefined});
 const raw=await response.text();let data;
 try{data=raw?JSON.parse(raw):null;}catch{throw Error(response.ok?'The server returned an unexpected response. Please reload and try again.':`Request failed (${response.status}). Please try again.`);}
 if(!response.ok)throw Error(data?.error||`Request failed (${response.status}). Please try again.`);return data;
}
export function downloadCSV(filename,rows){const csv=rows.map(row=>row.map(value=>'"'+String(value??'').replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));const anchor=document.createElement('a');anchor.href=url;anchor.download=filename;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
