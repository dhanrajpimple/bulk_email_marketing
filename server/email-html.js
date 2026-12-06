import {parse,serialize} from 'parse5';
import {escapeHtml} from './core.js';
import {httpURL} from '../shared/offer.js';
export function instrumentHTML(html,openURL,makeLink) {
 const document=parse(html);let body;
 function walk(node){if(node.tagName==='body')body=node;if(node.tagName==='a'){const href=node.attrs?.find(a=>a.name==='href');const target=href&&httpURL(href.value);if(target)href.value=makeLink(target);}for(const child of node.childNodes||[])walk(child);}
 walk(document);
 if(!openURL)return serialize(document);
 const pixel=parse(`<img src="${escapeHtml(openURL)}" width="1" height="1" alt="" style="border:0;width:1px;height:1px">`);
 const pixelBody=pixel.childNodes.find(n=>n.tagName==='html').childNodes.find(n=>n.tagName==='body');
 for(const node of pixelBody.childNodes){node.parentNode=body;body.childNodes.push(node);}
 return serialize(document);
}
