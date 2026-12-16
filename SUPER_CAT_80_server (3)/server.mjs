import http from 'node:http';
import {readFileSync} from 'node:fs';
import {handle,MemoryStore} from './engine.mjs';
const HTML=readFileSync(new URL('./game.html',import.meta.url));
const store=new MemoryStore();
const port=Number(process.env.PORT||3000);
http.createServer(async(req,res)=>{const path=new URL(req.url,'http://localhost').pathname;const json=(body,status=200)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(body))};
if(path==='/health')return json({ok:true,game:'SUPER CAT 80',online:true});
if(path==='/'||path==='/index.html'){res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-cache'});return res.end(HTML)}
if(path!=='/api'||req.method!=='POST')return json({error:'Not found'},404);
try{let body='';for await(const chunk of req){body+=chunk;if(body.length>4096){json({error:'요청이 너무 큽니다.'},413);return}}const result=await handle(JSON.parse(body),store);return json(result.body,result.status)}catch{return json({error:'잘못된 요청입니다.'},400)}
}).listen(port,'0.0.0.0',()=>console.log('SUPER CAT server: http://localhost:'+port));
