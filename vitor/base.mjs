import * as e from '../src/lib/vitor/engine.ts';
export { e };
export const clock=Date.parse('2026-12-08T13:00:00Z');
export function lead(input,now){
 const val=k=>String(input[k]??'').trim().slice(0,1000);
 let phone=val('phone').replace(/\D/g,''); if([10,11].includes(phone.length))phone='55'+phone;
 if(phone&&!/^\d{10,15}$/.test(phone))throw Error('Confira o telefone com DDD.');
 if(!val('company')&&!val('name'))throw Error('Informe o nome da empresa.');
 return {name:val('name')||val('company'),company:val('company'),phone,city:val('city'),state:val('state'),segment:val('segment'),service:val('service')||'A qualificar',source:val('source')||'Equipe',sourceDate:new Date(now).toISOString(),reason:val('reason')||'Pesquisa comercial',need:val('need')||'A qualificar',intent:val('intent')||'sem sinal',site:val('site')||'site não localizado nessa fonte',requestConfirmed:false};
}
export function seed(now=clock){
 const s=e.createState();
 for(const [i,owner] of ['Atendente 1','Atendente 2'].entries()){
 const l=e.addLine(s,{name:'Linha simulada '+(i+1),owner,phone:'SIM-0'+(i+1),phoneNumberId:'SIM-'+(i+1)},'demo',now);l.receiveVerified=l.sendVerified=true;
 }
 s.templates.forEach(t=>t.approved=true);
 for(const [i,company] of ['Barbearia Horizonte','Clínica Ipê','Oficina da Vila'].entries()){
 const row=lead({company,phone:'550000000000'+i,city:'Campinas',state:'SP',segment:['Barbearia','Clínica','Oficina'][i],service:'Site',source:'Exemplo fictício',reason:i<2?'Solicitou orçamento de site':'Empresa encontrada em diretório',intent:i<2?'alta':'sem sinal'},now);
 if(i<2){row.requestConfirmed=true;row.consent={text:'Autorizo a Z Sites a retornar sobre meu orçamento de site por WhatsApp.',purpose:'contato comercial',source:'Formulário fictício',date:row.sourceDate};} e.addLead(s,row,'demo',now);
 } return s;
}
