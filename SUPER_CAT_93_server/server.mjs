import http from 'node:http';
import {readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {handle,MemoryStore} from './engine.mjs';
const HTML=readFileSync(new URL('./game.html',import.meta.url));
const profileFile=resolve(process.env.PROFILE_FILE || './data/profiles.json');
let profiles={};try{profiles=JSON.parse(readFileSync(profileFile,'utf8'))}catch(e){if(e.code!=='ENOENT')console.warn('Profile file unavailable:',e.message)}
const store=new MemoryStore({profiles});
function persist(){try{mkdirSync(dirname(profileFile),{recursive:true});writeFileSync(profileFile+'.tmp',JSON.stringify(Object.fromEntries(store.profiles)),{mode:0o600});renameSync(profileFile+'.tmp',profileFile)}catch(e){console.error('Profile save failed:',e.message)}}
const timer=setInterval(persist,10000);timer.unref();
const port=Number(process.env.PORT||3000);
const server=http.createServer(async(req,res)=>{const path=new URL(req.url,'http://localhost').pathname;const json=(body,status=200)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(body))};
if(path==='/health')return json({ok:true,game:'SUPER CAT 93',online:true});
if(path==='/'||path==='/index.html'){res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-cache','x-content-type-options':'nosniff'});return res.end(HTML)}
if(path!=='/api'||req.method!=='POST')return json({error:'Not found'},404);
try{let body='';for await(const chunk of req){body+=chunk;if(body.length>8192){json({error:'요청이 너무 큽니다.'},413);return}}const data=JSON.parse(body);const result=await handle(data,store);if(result.status===200&&['globalGift','globalAck','dailyClaim','globalCreator'].includes(data.action))persist();return json(result.body,result.status)}catch{return json({error:'잘못된 요청입니다.'},400)}
});server.listen(port,'0.0.0.0',()=>console.log('SUPER CAT 93 server: http://localhost:'+port));
function stop(){persist();server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),2000).unref()}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
