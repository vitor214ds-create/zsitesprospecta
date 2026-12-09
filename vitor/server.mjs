import {spawnSync} from 'node:child_process';
import {classify} from './intent.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,createHmac,timingSafeEqual} from 'node:crypto';
import {e,seed,lead,clock} from './base.mjs';
const dir=path.dirname(fileURLToPath(import.meta.url)), folder=process.env.VITOR_DATA||path.join(dir,'data');
fs.mkdirSync(folder,{recursive:true,mode:0o700});
const live=process.env.VITOR_MODE==='real';
const file=path.join(folder,live?'real.json':'painel.json'), start=Date.now(),port=Number(process.env.PORT||8787);
const now=()=>live?Date.now():clock+Date.now()-start;
let s=fs.existsSync(file)?e.recover(fs.readFileSync(file,'utf8')):live?e.createState():seed();
s.settings.mode=live?'real':'simulação';
if(live&&!fs.existsSync(file)){
 Object.assign(s.services[0],{deadline:'',recurring:'',conditions:[],deliverables:''});
 s.settings.globalPause=true;
}
let sharedLimit=0,verifiedAt=0;
function dispatch(m,line){
 if(!live)return e.simTransport()(m,line);
 const lead=s.leads.find(x=>x.id===m.leadId);
 const template=s.templates.find(t=>t.name===m.template);
 if(Date.now()-verifiedAt>15*60000||!sharedLimit||!line.connected)return {result:'falha',error:'Atualize os números, modelos e limites oficiais antes do envio.'};
 if(s.outbox.filter(x=>x.template&&x.sentAt>Date.now()-86400000&&x.id!==m.id&&x.status!=='falha').length>=sharedLimit)return {result:'falha',error:'Limite compartilhado. Aguarde a janela móvel.'};
 if(m.template&&!template?.approved)return {result:'falha',error:'Modelo pendente de conferência.'};
 const params=m.kind==='abordagem'?[lead.name.split(' ')[0],lead.company]:[lead.name.split(' ')[0],lead.service];
 const body={messaging_product:'whatsapp',to:lead.phone,...(m.template?{type:'template',template:{name:m.template,language:{code:'pt_BR'},components:[{type:'body',parameters:params.map(text=>({type:'text',text}))}]}}:{type:'text',text:{body:m.text}})};
 save();
 const sub=spawnSync(process.execPath,[path.join(dir,'meta-send.mjs')],{input:JSON.stringify({line:line.phoneNumberId,body}),encoding:'utf8',timeout:12000});
 try{return JSON.parse(sub.stdout);}catch{return {result:'incerta'};}
}
function save(){fs.writeFileSync(file+'.tmp',JSON.stringify(s),{mode:0o600});fs.renameSync(file+'.tmp',file);}
const keys={};for(const [i,name] of ['admin','atendente1','atendente2'].entries()){
 const key=process.env['VITOR_'+name.toUpperCase()]||randomBytes(12).toString('hex');keys[name]=key;console.log(name+' • '+key);
}
function tick(){if(live&&Date.now()-verifiedAt>15*60000)s.lines.forEach(l=>l.connected=false);e.tick(s,now(),dispatch);for(const m of s.outbox)if(m.status==='aceita pela API'&&m.wamid?.includes('.SIM.'))e.statusUpdate(s,'sim:'+m.id,m.wamid,'entregue',now());e.purge(s,now());save();}
tick();setInterval(tick,5000);
const config=process.env, pilotPath=path.join(folder,'piloto.json');
let pilot=fs.existsSync(pilotPath)?JSON.parse(fs.readFileSync(pilotPath,'utf8')):{lines:[],events:[],tests:{}};
function storePilot(){fs.writeFileSync(pilotPath+'.tmp',JSON.stringify(pilot),{mode:0o600});fs.renameSync(pilotPath+'.tmp',pilotPath);}
async function graph(endpoint,body){
 if(!config.META_TOKEN||!/^v\d+\.\d+$/.test(config.META_VERSION||''))throw Error('Configure META_TOKEN e META_VERSION no servidor.');
 const res=await fetch('https://graph.facebook.com/'+config.META_VERSION+'/'+endpoint,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+config.META_TOKEN,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)});
 const data=await res.json();if(!res.ok)throw Error('Meta: '+(data.error?.message||res.status));return data;
}
async function action(d,user){
 const admin=user==='admin', requireAdmin=()=>{if(!admin)throw Error('Ação exclusiva do administrador.');};
 const c=s.convs.find(v=>v.id===d.id), l=s.lines.find(v=>v.id===d.id);
 switch(d.action){
 case 'pausa':if(live&&s.settings.globalPause)requireAdmin();s.settings.globalPause=!s.settings.globalPause;break;
 case 'linha':if(!l)throw Error('Linha inválida');l.paused=!l.paused;break;
 case 'assumir':e.takeOver(s,d.id,user,now());break;
 case 'devolver':e.giveBack(s,d.id,user,now());break;
 case 'pago':requireAdmin();e.confirmPayment(s,d.id,user,'admin',now());break;
 case 'mensagem':if(!c||!d.text?.trim())throw Error('Digite uma mensagem.');
 if(d.tipo==='cliente'&&live)throw Error('Simulação indisponível no modo real.');
 if(d.tipo==='cliente'){const line=s.lines.find(v=>v.id===c.lineId),lead=s.leads.find(v=>v.id===c.leadId);e.inbound(s,{id:randomBytes(12).toString('hex'),phoneNumberId:line.phoneNumberId,from:lead.phone,text:d.text,at:now()},now());}
 else e.staffReply(s,c.id,user,d.text,now());break;
 case 'csv':{const rows=e.parseCsv(d.text);if(d.preview)return {rows:rows.slice(0,6),total:rows.length-1};
 let fresh=0;for(const row of rows.slice(1)){const obj=Object.fromEntries(Object.entries(d.map).map(([key,index])=>[key,row[index]]));const item=lead(obj,now());if(!item.phone&&s.leads.some(l=>l.source===item.source&&l.company===item.company))continue;if(!e.addLead(s,item,user,now()).duplicate)fresh++;}save();return {fresh};}
 case 'autorizar':{const row=s.leads.find(l=>l.id===d.id);if(!row?.consent||row.optOut)throw Error('Autorização indisponível.');row.requestConfirmed=true;break;}
 case 'cadastro':{const item=lead(d,now());if(d.consent?.trim()&&d.source?.trim()&&item.phone){item.consent={text:d.consent,purpose:'contato comercial',source:item.source,date:item.sourceDate};item.requestConfirmed=d.requestConfirmed===true;}e.addLead(s,item,user,now());break;}
 case 'config':{requireAdmin();const v=s.services[0];const num=k=>{const n=Number(d[k]);if(!Number.isFinite(n)||n<0||n>100000)throw Error('Valor inválido');return n;};const price=num('price'),floor=num('floor'),daily=num('daily'),monthly=num('monthly'),limit=num('limit');if(floor>price||floor<=0)throw Error('Confira o piso e o preço.');Object.assign(v,{price,floor,deliverables:d.scope,deadline:d.deadline,conditions:[d.terms],recurring:d.recurring});Object.assign(s.settings,{[live?'realDailyCap':'simDailyCap']:daily,[live?'realMonthlyCap':'simMonthlyCap']:monthly,dailyApproaches:Math.floor(limit)});if(d.url){const u=new URL(d.url);if(u.protocol!=='https:')throw Error('Use HTTPS no portfólio');s.portfolio=[{segment:'',title:'Projeto da Z Sites',url:u.href}];}break;}
 case 'descobrir':{requireAdmin();if(!/^\d+$/.test(config.META_WABA||''))throw Error('Configure META_WABA no servidor.');let after='',lines=[];do{const data=await graph(config.META_WABA+'/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating'+(after?'&after='+encodeURIComponent(after):''));lines.push(...data.data);after=data.paging?.next&&data.paging?.cursors?.after;}while(after);pilot.lines=lines;storePilot();
 if(live){
 const tier=await graph(config.META_WABA+'?fields=whatsapp_business_manager_messaging_limit');
 const limits={TIER_50:50,TIER_250:250,TIER_2K:2000,TIER_10K:10000,TIER_100K:100000,TIER_250K:250000,TIER_UNLIMITED:100000000};
 sharedLimit=limits[tier.whatsapp_business_manager_messaging_limit]||0;
 const approved=await graph(config.META_WABA+'/message_templates?fields=name,language,status,components&limit=100');
 for(const t of s.templates){let n=0;const expected=t.text.replace(/\{\{\w+\}\}/g,()=> '{{'+(++n)+'}}');t.approved=approved.data.some(x=>x.name===t.name&&x.language==='pt_BR'&&x.status==='APPROVED'&&x.components.length===1&&x.components[0].type==='BODY'&&x.components[0].text===expected);}
 const rate=Number(config.VITOR_TEMPLATE_MAX_BRL);
 if(!Number.isFinite(rate)||rate<=0)throw Error('Configure um limite superior de custo por modelo em reais.');
 s.settings.templateCost=rate;s.lines.forEach(l=>l.connected=false);
 for(const item of lines){const l=s.lines.find(l=>l.phoneNumberId===item.id)||e.addLine(s,{name:item.verified_name,phone:item.display_phone_number,phoneNumberId:item.id,owner:'Equipe'},user,now());
 const p=pilot.tests[item.id+':'+config.VITOR_TEST_PHONE];l.connected=item.quality_rating!=='RED'&&sharedLimit>0;l.receiveVerified=!!p?.replied;l.sendVerified=!!p?.delivered;}
 verifiedAt=Date.now();save();}
 return {ok:true};}
 case 'teste':{requireAdmin();const own=config.VITOR_TEST_PHONE;
 
 if(!pilot.lines.some(l=>l.id===d.id)||!own)throw Error('Descubra as linhas e configure seu telefone de teste.');
 const key=d.id+':'+own,p=pilot.tests[key];if(!p?.incoming||Date.now()-p.incoming>=23*3600000)throw Error('Envie uma mensagem do seu telefone de teste à linha para abrir a janela.');
 if(p.status)throw Error('Teste já registrado. Confira o status e responda pelo celular.');
 p.status='solicitação em andamento';storePilot();
 try{const data=await graph(d.id+'/messages',{messaging_product:'whatsapp',to:own,type:'text',text:{body:'Aqui é o Vitor, assistente virtual da Z Sites. Responda OK para confirmar o teste.'}});p.wamid=data.messages[0].id;p.status='aceita pela API';}catch(err){p.status='verificar antes de repetir';throw err;}finally{storePilot();}return {ok:true};}
 default:throw Error('Ação desconhecida');}
 e.log(s,user,d.action,now());tick();return {ok:true};
}
// Reserve a conservative maximum in BRL before each model call, including network failures.
async function receive(m,line){
 if(s.seenEvents.includes(m.id))return;
 const event={id:m.id,phoneNumberId:line,from:m.from,text:m.text.body,at:Number(m.timestamp)*1000};
 const l=s.leads.find(l=>l.phone===m.from),c=s.convs.find(c=>c.leadId===l?.id&&s.lines.find(x=>x.id===c.lineId)?.phoneNumberId===line);
 const cost=Number(config.VITOR_AI_MAX_BRL),day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date()),month=day.slice(0,7);
 const spent=s.aiSpend??={day,month,d:0,m:0};if(day!==spent.day){spent.day=day;spent.d=0;}if(month!==spent.month){spent.month=month;spent.m=0;}
 if(c?.mode!=='humano'&&!l?.optOut&&!s.settings.globalPause&&config.VITOR_AI_ENABLED==='1'&&config.LOVABLE_API_KEY&&config.VITOR_AI_MODEL&&cost>0&&spent.d+cost<=Number(config.VITOR_AI_DAILY_BRL)&&spent.m+cost<=Number(config.VITOR_AI_MONTHLY_BRL)){
   const last=c?.lastInbound;spent.d+=cost;spent.m+=cost;save();
   try{const classified=await classify(event.text,l?.service||'');if(c?.lastInbound===last)event.classified=classified;}catch{}
 }
 e.inbound(s,event,Date.now());save();
}
if(live){let refreshing=false;setInterval(async()=>{if(refreshing||!verifiedAt)return;refreshing=true;try{await action({action:'descobrir'},'admin');}catch{verifiedAt=0;s.lines.forEach(l=>l.connected=false);s.alerts.push('Confira a autorização, a tarifa e os limites da Meta em Meus números.');save();}finally{refreshing=false;}},600000);}
const same=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);};
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost'),send=(code,body,type='application/json')=>{res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(type==='application/json'?JSON.stringify(body):body);};
 try{
 if(url.pathname==='/webhook'&&req.method==='GET'){if(config.META_VERIFY&&url.searchParams.get('hub.mode')==='subscribe'&&same(url.searchParams.get('hub.verify_token')||'',config.META_VERIFY))return send(200,url.searchParams.get('hub.challenge'),'text/plain');return send(403,{});}
 if(url.pathname==='/webhook'&&req.method==='POST'){let raw='';for await(const b of req){raw+=b;if(raw.length>2e6)throw Error('Evento grande');}if(!config.META_SECRET||!same(req.headers['x-hub-signature-256']||'','sha256='+createHmac('sha256',config.META_SECRET).update(raw).digest('hex')))return send(403,{});
 for(const entry of JSON.parse(raw).entry||[])for(const change of entry.changes||[]){const v=change.value,line=v.metadata?.phone_number_id;if(!pilot.lines.some(l=>l.id===line))continue;
 for(const m of v.messages||[]){if(m.from!==config.VITOR_TEST_PHONE){if(live&&s.lines.some(l=>l.phoneNumberId===line)&&m.type==='text'){await receive(m,line);}continue;}if(pilot.events.includes(m.id))continue;pilot.events.push(m.id);const key=line+':'+m.from,p=pilot.tests[key]??={};p.incoming=Math.max(p.incoming||0,Number(m.timestamp)*1000);p.lastText=m.text?.body||'';if(p.wamid&&p.lastText.trim().toLowerCase()==='ok')p.replied=true;}
 if(live){for(const echo of v.message_echoes||[]){e.inbound(s,{id:echo.id,phoneNumberId:line,from:echo.to,text:echo.text?.body||'[Mensagem pelo celular]',at:Number(echo.timestamp)*1000,echo:true},Date.now());}save();}
 for(const st of v.statuses||[]){if(live){const state={delivered:'entregue',read:'lida',failed:'falha'}[st.status];if(state)e.statusUpdate(s,st.id+st.status,st.id,state,Date.now());save();}const p=pilot.tests[line+':'+config.VITOR_TEST_PHONE];if(p?.wamid===st.id){if(['delivered','read'].includes(st.status))p.delivered=true;p.status=st.status;}}}storePilot();return send(200,{});}
 if(url.pathname==='/interesse'&&req.method==='GET'){const l=live?s.lines.find(x=>x.connected):null;
 const phone=l?.phone.replace(/\D/g,'');return send(200,'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Orçamento · Z Sites</title><main style="max-width:520px;margin:8vh auto;padding:20px;font:18px system-ui"><h1>Solicitar orçamento à Z Sites</h1><form method="POST"><p><input required name="company" maxlength="100" placeholder="Empresa"></p><p><input required name="phone" placeholder="WhatsApp com DDD"></p><p><select name="service"><option>Site</option><option>Aplicativo</option><option>Automação de WhatsApp</option></select></p><label><input required type="checkbox" name="ok" value="sim"> Autorizo a Z Sites a falar comigo por WhatsApp sobre este orçamento.</label><p><button>Solicitar atendimento</button></p></form>'+(phone?'<a href="https://wa.me/'+phone+'">Iniciar conversa no WhatsApp</a>':'')+'</main>','text/html');}
 if(url.pathname==='/interesse'&&req.method==='POST'){let raw='';for await(const b of req){raw+=b;if(raw.length>4096)throw Error('Formulário muito grande');}const f=new URLSearchParams(raw);if(f.get('ok')!=='sim')throw Error('Confirme a autorização');const row=lead({...Object.fromEntries(f),source:'Formulário público',reason:'Solicitou orçamento; verificar titularidade do telefone',intent:'alta'},Date.now());row.consent={text:'Autorizo a Z Sites a falar comigo por WhatsApp sobre este orçamento.',purpose:'contato comercial',source:'Formulário público',date:new Date().toISOString()};e.addLead(s,row,'formulário',Date.now());save();return send(200,'Pedido registrado. A equipe vai conferir os dados.','text/plain');}
 const [user,...pass]=Buffer.from((req.headers.authorization||'').replace(/^Basic /,''),'base64').toString().split(':');
 if(!Object.hasOwn(keys,user)||!same(keys[user],pass.join(':'))){res.writeHead(401,{'WWW-Authenticate':'Basic realm="Vitor"'});return res.end('Entre com sua conta do painel.');}
 if(req.method==='GET'&&url.pathname==='/')return send(200,fs.readFileSync(path.join(dir,'index.html'),'utf8'),'text/html');
 if(req.method==='GET'&&url.pathname==='/state')return send(200,{user,live,leads:s.leads.map(l=>({...l,...e.explain(l,s)})),convs:s.convs,lines:s.lines,queue:s.outbox,tasks:s.tasks,metrics:e.funnel(s),report:e.weekly(s,now()),settings:s.settings,catalog:user==='admin'?s.services:[],pilot,alerts:s.alerts});
 if(req.method==='POST'&&url.pathname==='/action'&&req.headers['content-type']==='application/json'&&(!req.headers.origin||new URL(req.headers.origin).host===req.headers.host)){let raw='';for await(const b of req){raw+=b;if(raw.length>500000)throw Error('Arquivo muito grande');}return send(200,await action(JSON.parse(raw),user));}
 send(404,{});
 }catch(err){send(400,{error:err.message});}
}).listen(port,config.VITOR_HOST||'127.0.0.1',()=>console.log('Painel Vitor: http://localhost:'+port));
