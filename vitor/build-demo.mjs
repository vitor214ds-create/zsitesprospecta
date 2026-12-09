import fs from 'node:fs';
import ts from 'typescript';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const dir=path.dirname(fileURLToPath(import.meta.url)),read=f=>fs.readFileSync(path.join(dir,f),'utf8');
const core=ts.transpileModule(read('../src/lib/vitor/engine.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const base=read('base.mjs').split('export const clock')[1].replaceAll('export function','function');
const server=read('server.mjs');
const action=server.slice(server.indexOf('async function action'),server.indexOf(" case 'descobrir'"))+" default:throw Error('Use o painel instalado para conectar uma linha oficial.');}e.log(s,user,d.action,now());tick();return {ok:true}}";
const client=read('index.html').split('<script>')[1].split('</script>')[0];
const boot=`const module={exports:{}};const exports=module.exports;(()=>{ ${core} })(); const e=module.exports; const clock${base}
const live=false,user='admin',start=Date.now(),now=()=>clock+Date.now()-start;
const randomBytes=()=>({toString:()=>crypto.randomUUID()});let s=seed();try{const raw=localStorage.getItem('vitor.demo.v1');if(raw)s=e.recover(raw)}catch{}
function save(){try{localStorage.setItem('vitor.demo.v1',JSON.stringify(s))}catch{}}
function tick(){e.tick(s,now(),e.simTransport());for(const m of s.outbox)if(m.status==='aceita pela API')e.statusUpdate(s,'sim:'+m.id,m.wamid,'entregue',now());save()}
${action}
function demoState(){tick();return {user,live,leads:s.leads.map(l=>({...l,...e.explain(l,s)})),convs:s.convs,lines:s.lines,queue:s.outbox,settings:s.settings,metrics:e.funnel(s),report:e.weekly(s,now()),catalog:s.services,pilot:{lines:[],tests:{}},alerts:s.alerts}}
`;
let js=client.replace(/async function call\(data\)\{.*?\}\nasync function load\(\)\{.*?\}\n/s,"async function call(data){return action(data,user)}\nasync function load(){S=demoState();render()}\n").replace('Formulário de orçamento</a>','Guia do projeto</a>').replace('href="/interesse"','href="https://github.com/vitor214ds-create/zsitesprospecta"');
fs.mkdirSync(path.join(dir,'../public'),{recursive:true});
fs.writeFileSync(path.join(dir,'../public/vitor.html'),read('index.html').split('<script>')[0]+'<script>'+boot+js+'</script></html>');
