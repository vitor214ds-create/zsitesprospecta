import test from 'node:test';
import assert from 'node:assert/strict';
import {e,seed,clock} from './base.mjs';
const setup=()=>{const s=seed();run(s);return s;};
const run=(s,at=clock)=>e.tick(s,at,e.simTransport());
function incoming(s,text,id='ev1',index=0,opts={}){const c=s.convs[index],l=s.leads.find(l=>l.id===c.leadId);return e.inbound(s,{id,phoneNumberId:s.lines.find(l=>l.id===c.lineId).phoneNumberId,from:l.phone,text,at:clock},clock,opts);}
test('1 · O telefone público fica em pesquisa',()=>{const s=setup();assert.equal(s.leads.length,3);assert.equal(s.convs.some(c=>c.leadId===s.leads[2].id),false);});
test('2 · Abordagem autorizada usa modelo e linha atribuída',()=>{const s=setup();assert.equal(s.outbox.length,2);assert.match(s.outbox[0].text,/Barbearia Horizonte/);assert.equal(s.outbox[0].template,'zsites_retorno_orcamento');assert.notEqual(s.outbox[0].lineId,s.outbox[1].lineId);});
test('3 · Resposta entra e sai pela segunda linha',()=>{const s=setup();incoming(s,'Quanto custa?', 'in',1);run(s);assert.equal(s.outbox.at(-1).lineId,s.lines[1].id);assert.match(s.outbox.at(-1).text,/560/);});
test('4 · Evento duplicado gera uma resposta',()=>{const s=setup();incoming(s,'Quanto custa?');incoming(s,'Quanto custa?');assert.equal(s.outbox.filter(m=>m.kind==='resposta').length,1);});
test('5 · Oferta de R$ 450 não gera proposta abaixo do piso',()=>{const s=setup();incoming(s,'Fecho por R$ 450');assert.equal(s.convs[0].proposals.length,0);assert.ok(!s.outbox.at(-1).text.includes('499'));});
test('6 · Aceite explícito da versão entregue mantém pagamento pendente',()=>{const s=setup();incoming(s,'pelo whatsapp');run(s);incoming(s,'aceito','ev2');assert.equal(s.convs[0].acceptedVersion,1);assert.equal(s.convs[0].payment,'pendente');});
test('7 · Descadastro cancela retorno inclusive durante atendimento humano',()=>{const s=setup();incoming(s,'amanhã às 14h');assert.equal(s.tasks[0].status,'agendada');e.takeOver(s,s.convs[0].id,'Ana',clock);incoming(s,'remova meu contato','ev2');assert.equal(s.tasks[0].status,'cancelada');assert.ok(s.leads[0].optOut);});
test('8 · Atendente assume durante preparação',()=>{const s=setup();const r=incoming(s,'quanto custa?','ev',0,{deferCommit:true});e.takeOver(s,r.conv.id,'Ana',clock);assert.equal(e.commit(s,r.conv.id,r.draft,clock),false);});
test('9 · Queda de linha preserva a conversa e a outra linha atende',()=>{const s=setup();e.setLineConnected(s,s.lines[0].id,false,clock);incoming(s,'quanto custa?');incoming(s,'quanto custa?','ev2',1);run(s);assert.equal(s.outbox.at(-2).status,'fila');assert.equal(s.outbox.at(-1).status,'aceita pela API');});
test('10 · Teto diário suspende abordagens pagas',()=>{const s=seed();s.settings.simDailyCap=s.settings.templateCost;run(s);assert.match(s.outbox[1].reason,/Teto/);assert.equal(s.spentDay,s.settings.templateCost);});
test('11 · Reinício preserva pendência e isola entrega incerta',()=>{const s=seed();s.settings.simDailyCap=0;run(s);s.outbox[0].status='enviando';const restored=e.recover(JSON.stringify(s));restored.settings.simDailyCap=5;run(restored);assert.equal(restored.outbox[0].status,'incerta');assert.equal(restored.outbox[1].status,'aceita pela API');});
