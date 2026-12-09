// Vitor: commercial agent engine. Pure, deterministic and serializable so it runs the same in
// the panel (simulation), in tests and in the local background worker (scripts/vitor-server.ts).
export type Role = "admin" | "atendente";
export type Intent = "alta" | "média" | "baixa" | "sem sinal";
export type Consent = { text: string; purpose: "contato comercial" | "atendimento"; source: string; date: string };
export type Line = {
  id: string; name: string; phone: string; phoneNumberId: string; owner: string;
  registered: boolean; receiveVerified: boolean; sendVerified: boolean;
  connected: boolean; paused: boolean; sentToday: number; lastEvent?: string; error?: string;
};
export type Lead = {
  id: string; name: string; company: string; phone: string; city: string; state: string; segment: string;
  service: string; source: string; sourceDate: string; reason: string; need: string; intent: Intent;
  site: "sem site" | "site não localizado nessa fonte" | "tem site" | "tem site e pediu reformulação";
  requestConfirmed: boolean; optOut: boolean; consent?: Consent; lineId?: string; assignee?: string;
};
export type MsgStatus = "fila" | "bloqueada" | "enviando" | "aceita pela API" | "entregue" | "lida" | "falha" | "incerta" | "cancelada";
export type Outgoing = {
  sentAt?: number; staff?: string; id: string; convId: string; leadId: string; lineId: string; text: string; template?: string;
  kind: "abordagem" | "resposta" | "retorno"; status: MsgStatus; reason?: string; cost: number;
  createdAt: number; dueAt: number; wamid?: string;
};
export type Proposal = { version: number; service: string; deliverables: string; price: number; recurring: string; conditions: string; deadline: string; status: "enviada" | "aceita" | "substituída" };
export type Conversation = {
  id: string; leadId: string; lineId: string; mode: "agente" | "humano"; assignee: string;
  messages: { from: "cliente" | "agente" | "atendente" | "sistema"; text: string; at: number }[];
  lastInbound?: number; summary: string; agreement: string; nextAction: string; handoff?: string;
  draft?: { id: string; text: string }; proposals: Proposal[]; acceptedVersion?: number;
  payment: "pendente" | "confirmado"; production: boolean; rounds: number; objections: string[];
};
export type Task = { id: string; convId: string; dueAt: number; timezone: string; subject: string; status: "agendada" | "cancelada" | "executada" };
export type Service = { id: string; name: string; price: number | null; floor: number | null; deliverables: string; deadline: string; recurring: string; conditions: string[] };
export type Template = { name: string; purpose: string; text: string; approved: boolean };
export type Settings = {
  mode: "simulação" | "real"; globalPause: boolean; dailyApproaches: number; perLine: number;
  distribution: "igual" | "por atendente" | "por segmento"; segmentLine: Record<string, string>;
  realDailyCap: number; realMonthlyCap: number; simDailyCap: number; simMonthlyCap: number;
  templateCost: number; retentionDays: number; paymentLink: string; startHour: number; endHour: number;
};
export type State = {
  seq: number; day: string; month: string; spentDay: number; spentMonth: number;
  settings: Settings; lines: Line[]; leads: Lead[]; convs: Conversation[]; outbox: Outgoing[]; tasks: Task[];
  services: Service[]; portfolio: { segment: string; title: string; url: string }[]; templates: Template[];
  seenEvents: string[]; alerts: string[]; audit: { at: number; who: string; what: string }[]; locks: string[];
};
export type Inbound = { id: string; phoneNumberId: string; from: string; name?: string; text: string; at: number; echo?: boolean; classified?: string };
export type SendResult = { result: "aceita"; wamid: string } | { result: "falha"; error: string } | { result: "incerta" };
export type Transport = (m: Outgoing, line: Line) => SendResult;

const DAY = 86400000, TZ = "America/Sao_Paulo";
export const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const digits = (v: string) => v.replace(/\D/g, "");
function id(s: State, p: string) { s.seq += 1; return p + s.seq; }
export function log(s: State, who: string, what: string, at: number) { s.audit.unshift({ at, who, what }); s.audit.length = Math.min(s.audit.length, 500); }
function alert(s: State, text: string) { if (!s.alerts.includes(text)) s.alerts.unshift(text); }
export function spParts(now: number) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "numeric", hourCycle: "h23", weekday: "short" }).formatToParts(new Date(now)).map(x => [x.type, x.value]));
  return { y: Number(p["year"]), m: Number(p["month"]), d: Number(p["day"]), hour: Number(p["hour"]), weekday: String(p["weekday"]) };
}
export const spTime = (now: number) => new Date(now).toLocaleString("pt-BR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" });

export function createState(): State {
  return {
    seq: 0, day: "", month: "", spentDay: 0, spentMonth: 0,
    settings: { mode: "simulação", globalPause: false, dailyApproaches: 40, perLine: 20, distribution: "igual", segmentLine: {},
      realDailyCap: 0, realMonthlyCap: 0, simDailyCap: 5, simMonthlyCap: 50, templateCost: 0.35, retentionDays: 180,
      paymentLink: "", startHour: 8, endHour: 19 },
    lines: [], leads: [], convs: [], outbox: [], tasks: [],
    services: [
      { id: "site", name: "Site padrão", price: 560, floor: 499, deliverables: "Site de até 5 seções, adaptado ao celular, botão de WhatsApp, formulário de contato e publicação", deadline: "7 dias úteis após o briefing", recurring: "Domínio e hospedagem não inclusos (cobrança do provedor escolhido)", conditions: ["R$ 520 à vista no Pix", "R$ 560 em 2x sem juros"] },
      { id: "agenda", name: "Agenda integrada ao site", price: null, floor: null, deliverables: "A definir pela equipe", deadline: "A definir", recurring: "Pode haver mensalidade da ferramenta de agenda", conditions: [] },
      { id: "automacao", name: "Automação de WhatsApp", price: null, floor: null, deliverables: "Qualificação com a equipe", deadline: "A definir", recurring: "Custos de mensagens da Meta", conditions: [] },
      { id: "app", name: "Aplicativo", price: null, floor: null, deliverables: "Qualificação com a equipe", deadline: "A definir", recurring: "A definir", conditions: [] },
    ],
    portfolio: [], templates: [
      { name: "zsites_retorno_orcamento", purpose: "pedido de orçamento", approved: false, text: "Oi, {{nome}}! Aqui é a assistente virtual da Z Sites. Você pediu informações sobre um site para a {{empresa}}. Posso te mostrar um exemplo voltado ao seu tipo de negócio?" },
      { name: "zsites_retorno_agendado", purpose: "retorno combinado", approved: false, text: "Oi, {{nome}}! Aqui é a assistente virtual da Z Sites, retornando como combinado sobre {{assunto}}. Podemos continuar?" },
    ],
    seenEvents: [], alerts: [], audit: [], locks: [],
  };
}

// ---------- Leads ----------
export function explain(l: Lead, s?: State): { priority: "alta" | "média" | "baixa"; why: string; next: string } {
  const consent = l.consent ? `autorizou ${l.consent.purpose} (${l.consent.source})` : "ainda não autorizou contato";
  if (l.optOut) return { priority: "baixa", why: "Pediu para não receber mensagens comerciais.", next: "Não contatar por nenhuma linha." };
  const conv = s?.convs.find(c => c.leadId === l.id);
  const priority = l.intent === "alta" ? "alta" : l.intent === "média" || l.site === "tem site e pediu reformulação" ? "média" : "baixa";
  const why = `Prioridade ${priority}. ${l.reason}. Necessidade: ${l.need || l.site}. Contato: ${consent}.`;
  const next = conv ? conv.nextAction : l.consent ? "O agente envia a primeira abordagem pelo modelo aprovado no próximo horário comercial." : "Pesquisar e qualificar a empresa; a equipe decide se pede autorização por um canal permitido.";
  return { priority, why, next };
}
export function addLead(s: State, input: Omit<Lead, "id" | "optOut">, who: string, now: number) {
  const phone = digits(input.phone);
  const found = phone ? s.leads.find(l => digits(l.phone) === phone) : undefined;
  if (found) { if (input.consent && !found.consent) found.consent = input.consent; return { lead: found, duplicate: true }; }
  const lead: Lead = { ...input, phone, id: id(s, "lead"), optOut: s.leads.some(l => l.optOut && digits(l.phone) === phone) };
  s.leads.push(lead); log(s, who, `Lead ${lead.company || lead.name} registrado (${lead.source})`, now);
  return { lead, duplicate: false };
}
export function recordConsent(s: State, leadId: string, c: Consent, who: string, now: number) {
  const l = s.leads.find(x => x.id === leadId); if (!l) throw Error("Lead não encontrado");
  l.consent = c; log(s, who, `Autorização registrada para ${l.company}: "${c.text}"`, now);
}
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  const sep = (text.split("\n")[0] ?? "").includes(";") ? ";" : ",";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true; else if (ch === sep) { row.push(cell.trim()); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  return rows;
}

// ---------- Lines ----------
export function addLine(s: State, l: Omit<Line, "id" | "sentToday" | "registered" | "receiveVerified" | "sendVerified" | "connected" | "paused">, who: string, now: number) {
  if (s.lines.some(x => x.phoneNumberId === l.phoneNumberId)) throw Error("Este identificador já está cadastrado");
  const line: Line = { ...l, id: id(s, "line"), sentToday: 0, registered: true, receiveVerified: false, sendVerified: false, connected: true, paused: false };
  s.lines.push(line); log(s, who, `Linha ${line.name} cadastrada`, now); return line;
}
export function setLineConnected(s: State, lineId: string, connected: boolean, now: number, error = "") {
  const l = s.lines.find(x => x.id === lineId); if (!l) return;
  l.connected = connected;
  if (connected) delete l.error; else {
    l.error = error || "Conexão perdida. Abra Meus números → Reconectar e refaça a autorização no fluxo oficial da Meta.";
    const open = s.convs.filter(c => c.lineId === lineId).length;
    alert(s, `Linha ${l.name} desconectada: fila pausada. ${open} conversa(s) preservada(s) aguardando reconexão.`);
  }
  log(s, "sistema", `Linha ${l.name} ${connected ? "reconectada" : "desconectada"}`, now);
}

// ---------- Budget / checks ----------
function caps(s: State) { return s.settings.mode === "real" ? [s.settings.realDailyCap, s.settings.realMonthlyCap] : [s.settings.simDailyCap, s.settings.simMonthlyCap]; }
function rollover(s: State, now: number) {
  const p = spParts(now), day = `${p.y}-${p.m}-${p.d}`, month = `${p.y}-${p.m}`;
  if (s.day !== day) { s.day = day; s.spentDay = 0; s.lines.forEach(l => (l.sentToday = 0)); s.alerts = s.alerts.filter(a => !a.startsWith("Teto diário")); }
  if (s.month !== month) { s.month = month; s.spentMonth = 0; }
}
export function inWindow(c: Conversation, now: number) { return c.lastInbound !== undefined && now - c.lastInbound < DAY; }
export function preflight(s: State, m: Outgoing, now: number): { block?: string; hold?: string } {
  const lead = s.leads.find(l => l.id === m.leadId), conv = s.convs.find(c => c.id === m.convId), line = s.lines.find(l => l.id === m.lineId);
  if (!lead || !conv || !line) return { block: "Registro incompleto. Revise o lead." };
  if (lead.optOut) return { block: "Contato descadastrado. Nenhuma ação comercial permitida." };
  if (conv.mode === "humano" && !m.staff) return { block: "Atendente assumiu a conversa. Resposta automática cancelada." };
  if ((m.kind === "abordagem" && (!lead.requestConfirmed || lead.consent?.purpose !== "contato comercial")) || (m.kind !== "resposta" && !lead.consent)) return { block: "Sem autorização de contato registrada. Peça autorização por um canal permitido." };
  if (s.settings.globalPause) return { hold: "Todos os envios estão pausados. Retome em Caixa de entrada." };
  if (!line.connected) return { hold: `Linha ${line.name} desconectada. Reconecte em Meus números.` };
  if (line.paused) return { hold: `Linha ${line.name} pausada pela equipe.` };
  if (s.settings.mode === "real" && m.template && !s.templates.some(t=>t.name===m.template&&t.approved)) return {hold:"Modelo pendente de aprovação."};
  if (s.settings.mode === "real" && (!line.sendVerified || !line.receiveVerified)) return { hold: "Envio da linha ainda não verificado com a Meta." };
  const free = inWindow(conv, now);
  if (!free) {
    const t = s.templates.find(x => x.name === m.template);
    if (!t) return { hold: "Fora da janela de 24 horas: é preciso um modelo aprovado." };
    if (!t.approved) return { hold: `Modelo ${t.name} ainda não aprovado pela Meta.` };
  }
  if (m.kind === "abordagem") {
    const day = (t: number) => new Intl.DateTimeFormat("sv-SE",{timeZone:TZ}).format(t);
    const sent = s.outbox.filter(x=>x.kind==="abordagem" && x.sentAt && day(x.sentAt)===day(now) && ["aceita pela API","entregue","lida","incerta","enviando"].includes(x.status));
    if(sent.length>=s.settings.dailyApproaches || sent.filter(x=>x.lineId===line.id).length>=s.settings.perLine)return {hold:"Teto de abordagens do dia atingido."};
    const p = spParts(now);
    if (["Sat", "Sun"].includes(p.weekday) || p.hour < s.settings.startHour || p.hour >= s.settings.endHour) return { hold: "Fora do horário comercial. Será enviada no próximo dia útil." };
  }
  const cost = m.template || !free ? s.settings.templateCost : 0; const [d, mo] = caps(s);
  if (cost > 0 && (s.spentDay + cost > (d ?? 0) || s.spentMonth + cost > (mo ?? 0))) {
    alert(s, `Teto diário ou mensal atingido (${s.settings.mode}). Envios pagos pausados; mensagens recebidas continuam visíveis.`);
    return { hold: "Teto de gasto atingido. Aumente o teto ou aguarde o próximo período." };
  }
  m.cost = cost; return {};
}

// ---------- Outbox ----------
function queue(s: State, conv: Conversation, text: string, kind: Outgoing["kind"], now: number, template?: string, dueAt = now) {
  const m: Outgoing = { id: id(s, "msg"), convId: conv.id, leadId: conv.leadId, lineId: conv.lineId, text, kind, status: "fila", cost: 0, createdAt: now, dueAt };
  if (template) m.template = template;
  s.outbox.push(m); return m;
}
function fill(t: string, v: Record<string, string>) { return t.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? ""); }
function pickLine(s: State, lead: Lead) {
  const usable = s.lines.filter(l => l.connected && !l.paused && l.sentToday < s.settings.perLine);
  if (s.settings.distribution === "por segmento") { const want = s.settings.segmentLine[norm(lead.segment)]; return usable.find(l => l.id === want); }
  if (s.settings.distribution === "por atendente" && lead.assignee) return usable.find(l => l.owner === lead.assignee);
  return [...usable].sort((a, b) => a.sentToday - b.sentToday)[0];
}
function enqueueApproaches(s: State, now: number) {
  let today = s.lines.reduce((n, l) => n + l.sentToday, 0);
  for (const lead of s.leads) {
    if (today >= s.settings.dailyApproaches) break;
    if (!lead.phone || !lead.consent || lead.consent.purpose !== "contato comercial" || lead.optOut || s.convs.some(c => c.leadId === lead.id)) continue;
    if (!lead.requestConfirmed || !norm(lead.service).includes("site")) continue; // the template text says "você pediu": only for confirmed requests
    const line = pickLine(s, lead); if (!line) continue;
    const conv = newConv(s, lead, line);
    const t = s.templates.find(x => x.purpose === "pedido de orçamento");
    queue(s, conv, fill(t?.text ?? "", { nome: lead.name.split(" ")[0] ?? lead.name, empresa: lead.company }), "abordagem", now, t?.name);
    conv.nextAction = "Aguardando envio da primeira abordagem."; line.sentToday++; today++;
  }
}
function newConv(s: State, lead: Lead, line: Line): Conversation {
  lead.lineId = line.id;
  const c: Conversation = { id: id(s, "conv"), leadId: lead.id, lineId: line.id, mode: "agente", assignee: lead.assignee ?? line.owner, messages: [], summary: lead.reason, agreement: "Nenhum combinado ainda.", nextAction: "", proposals: [], payment: "pendente", production: false, rounds: 0, objections: [] };
  s.convs.push(c); return c;
}
export function simTransport(fail: (m: Outgoing) => SendResult | null = () => null): Transport {
  return m => fail(m) ?? { result: "aceita", wamid: "wamid.SIM." + m.id };
}
export function tick(s: State, now: number, send: Transport) {
  rollover(s, now);
  for (const t of s.tasks) if (t.status === "agendada" && t.dueAt <= now) {
    const c = s.convs.find(x => x.id === t.convId); t.status = "executada";
    if (!c) continue;
    const lead = s.leads.find(l => l.id === c.leadId);
    const tp = s.templates.find(x => x.purpose === "retorno combinado");
    queue(s, c, inWindow(c, now) ? `Oi! Retornando como combinado sobre ${t.subject}. Podemos continuar?` : fill(tp?.text ?? "", { nome: lead?.name.split(" ")[0] ?? "", assunto: t.subject }), "retorno", now, inWindow(c, now) ? undefined : tp?.name);
  }
  if (!s.settings.globalPause) enqueueApproaches(s, now);
  for (const m of s.outbox) {
    if (m.status !== "fila" || m.dueAt > now || s.locks.includes(m.convId)) continue;
    const check = preflight(s, m, now);
    if (check.block) { m.status = m.kind === "resposta" ? "cancelada" : "bloqueada"; m.reason = check.block; continue; }
    if (check.hold) { m.reason = check.hold; continue; }
    const line = s.lines.find(l => l.id === m.lineId)!;
    m.sentAt = now; m.status = "enviando"; delete m.reason;
    const r = send(m, line);
    if (r.result === "aceita") {
      m.status = "aceita pela API"; m.wamid = r.wamid; s.spentDay += m.cost; s.spentMonth += m.cost;
      const c = s.convs.find(x => x.id === m.convId)!; c.messages.push({ from: m.staff ? "atendente" : "agente", text: m.text, at: now });
      if (m.kind === "abordagem") c.nextAction = "Aguardar resposta do cliente.";
    } else if (r.result === "falha") { m.status = "falha"; m.reason = r.error; }
    else { if(s.settings.mode==="real"){s.settings.globalPause=true; s.spentDay+=m.cost; s.spentMonth+=m.cost;} m.status = "incerta"; m.reason = "Falha de rede após o envio: confirme pelo status da Meta antes de reenviar."; }
  }
}
export function statusUpdate(s: State, eventId: string, wamid: string, status: "entregue" | "lida" | "falha", now: number) {
  if (s.seenEvents.includes(eventId)) return false; s.seenEvents.push(eventId);
  const m = s.outbox.find(x => x.wamid === wamid); if (!m) return true;
  const order: MsgStatus[] = ["aceita pela API", "entregue", "lida"];
  if (status === "falha" || order.indexOf(status) > order.indexOf(m.status)) m.status = status;
  log(s, "meta", `Status ${status} para ${m.id}`, now); return true;
}
export function reconcile(s: State, msgId: string, delivered: boolean) {
  const m = s.outbox.find(x => x.id === msgId); if (!m || m.status !== "incerta") return;
  if (delivered) m.status = "aceita pela API"; else { m.status = "fila"; delete m.reason; }
}
/** After a restart, anything caught mid-send is uncertain: never resend it blindly. */
export function recover(raw: string): State {
  const s = JSON.parse(raw) as State; s.locks = [];
  for (const m of s.outbox) if (m.status === "enviando") { if(s.settings.mode==="real")s.settings.globalPause=true; m.status = "incerta"; m.reason = "O servidor reiniciou durante o envio. Confirme o status antes de repetir."; }
  return s;
}

// ---------- Team controls ----------
export function takeOver(s: State, convId: string, who: string, now: number) {
  const c = s.convs.find(x => x.id === convId); if (!c) return;
  c.mode = "humano"; c.assignee = who; delete c.draft;
  for (const m of s.outbox) if (m.convId === convId && m.status === "fila" && m.kind === "resposta") { m.status = "cancelada"; m.reason = "Atendente assumiu a conversa."; }
  c.nextAction = `${who} conduz a conversa.`; log(s, who, `Assumiu a conversa ${convId}`, now);
}
export function giveBack(s: State, convId: string, who: string, now: number) {
  const c = s.convs.find(x => x.id === convId); if (!c) return;
  c.mode = "agente"; delete c.handoff; c.nextAction = "Agente retoma a partir do último combinado."; log(s, who, `Devolveu a conversa ${convId} ao agente`, now);
}
export function staffReply(s: State, convId: string, who: string, text: string, now: number) {
  const c = s.convs.find(x => x.id === convId); if (!c) return;
  if (c.mode !== "humano") takeOver(s, convId, who, now);
  queue(s, c, text, "resposta", now).staff = who;
  s.outbox[s.outbox.length - 1]!.status = "fila";
}
export function confirmPayment(s: State, convId: string, who: string, role: Role, now: number) {
  if (role !== "admin") throw Error("Somente o administrador confirma pagamento");
  const c = s.convs.find(x => x.id === convId); if (!c || c.acceptedVersion === undefined) throw Error("Não há aceite registrado");
  c.payment = "confirmado"; log(s, who, `Pagamento conferido manualmente na conversa ${convId}`, now);
}
export function can(role: Role, action: "preços" | "modelos" | "ativação" | "pagamento" | "linhas") { return role === "admin" || action === "linhas" && false; }

// ---------- Inbound + agent ----------
export function inbound(s: State, e: Inbound, now: number, opts: { deferCommit?: boolean } = {}) {
  if (s.seenEvents.includes(e.id)) return { duplicate: true as const };
  s.seenEvents.push(e.id); 
  const line = s.lines.find(l => l.phoneNumberId === e.phoneNumberId);
  if (!line) { alert(s, `Mensagem recebida para um identificador não cadastrado (${e.phoneNumberId}).`); return { duplicate: false as const }; }
  line.lastEvent = spTime(e.at); line.receiveVerified = true;
  let lead = s.leads.find(l => digits(l.phone) === digits(e.from));
  if (!lead) lead = addLead(s, { name: e.name ?? "Contato do WhatsApp", company: "", phone: e.from, city: "", state: "", segment: "", service: "", source: "WhatsApp (cliente iniciou)", sourceDate: new Date(e.at).toISOString(), reason: "Cliente iniciou a conversa", need: "A descobrir", intent: "média", site: "site não localizado nessa fonte", requestConfirmed: false }, "sistema", now).lead;
  if (!lead.consent) lead.consent = { text: "Cliente iniciou a conversa pelo WhatsApp", purpose: "atendimento", source: line.name, date: new Date(e.at).toISOString() };
  let c = s.convs.find(x => x.leadId === lead.id && x.lineId === line.id) ?? newConv(s, lead, line);
  if (e.echo) { // message the team sent from the phone (coexistence): the AI must not talk over it
    c.messages.push({ from: "atendente", text: "(pelo celular) " + e.text, at: e.at });
    if (c.mode === "agente") takeOver(s, c.id, line.owner, now); return { duplicate: false as const, conv: c };
  }
  c.messages.push({ from: "cliente", text: e.text.slice(0, 2000), at: e.at }); c.lastInbound = Math.max(c.lastInbound ?? 0, e.at);
  if (/\b(pare|parar|descadastr\w*|remova meu contato|remova meu numero|nao quero (mais )?receber|sair da lista)\b/.test(norm(e.text))) {
    optOut(s, lead, now); delete c.draft; return { duplicate: false as const, conv: c };
  }
  if (lead.optOut) return { duplicate: false as const, conv: c };
  if (c.mode === "humano") { c.nextAction = `Nova mensagem aguardando ${c.assignee}.`; return { duplicate: false as const, conv: c }; }
  if (s.locks.includes(c.id)) return { duplicate: false as const, conv: c };
  s.locks.push(c.id);
  const draft = prepare(s, c, lead, e.classified || e.text, now);
  if (!opts.deferCommit) commit(s, c.id, draft, now);
  return { duplicate: false as const, conv: c, draft };
}
export function commit(s: State, convId: string, draftId: string | undefined, now: number) {
  s.locks = s.locks.filter(x => x !== convId);
  const c = s.convs.find(x => x.id === convId);
  if (!c || !draftId || c.draft?.id !== draftId || c.mode !== "agente") return false;
  queue(s, c, c.draft.text, "resposta", now); delete c.draft; return true;
}
function handoff(c: Conversation, why: string) {
  c.handoff = `${c.summary}. ${why}`; c.mode = "humano"; c.nextAction = "Atendente: " + why;
}
function proposalText(p: Proposal) {
  return `Resumo da proposta v${p.version}: ${p.service}. Entregáveis: ${p.deliverables}. Total: ${brl(p.price)}. Custos recorrentes: ${p.recurring}. Condições: ${p.conditions}. Prazo: ${p.deadline}. Responda "aceito" para confirmar esta versão.`;
}
/** Server-side guard: nothing reaches a customer as a commitment without passing it. */
export function validateOffer(s: State, serviceId: string, price: number) {
  const sv = s.services.find(x => x.id === serviceId);
  if (!sv || sv.price === null || sv.floor === null) return { ok: false, why: "Serviço sem regra de preço cadastrada" };
  if (price < sv.floor) return { ok: false, why: "Preço abaixo da condição autorizada" };
  return { ok: true, why: "" };
}
function propose(s: State, c: Conversation, price: number, conditions: string) {
  const sv = s.services.find(x => x.id === "site")!;
  if (!validateOffer(s, "site", price).ok || !sv.deliverables || !sv.deadline || !sv.recurring || !conditions) {
    handoff(c, "A responsável precisa confirmar as condições e o escopo."); return undefined;
  }
  c.proposals.forEach(p => { if (p.status === "enviada") p.status = "substituída"; });
  const p: Proposal = { version: c.proposals.length + 1, service: sv.name, deliverables: sv.deliverables, price, recurring: sv.recurring, conditions, deadline: sv.deadline, status: "enviada" };
  c.proposals.push(p); c.nextAction = `Proposta v${p.version} enviada; aguardar aceite.`; return proposalText(p);
}
function prepare(s: State, c: Conversation, lead: Lead, raw: string, now: number) {
  const t = norm(raw.trim()), site = s.services.find(x => x.id === "site")!;
  let reply = "";
  const money = /(?:r\$\s*|por\s+|em\s+)(\d{2,5})/.exec(t), offered = money ? Number(money[1]) : NaN;
  if (/\b(pare|parar|para de mandar|remov\w* (o )?meu (contato|numero)|descadastr\w*|nao quero (mais )?receber|sair da lista)\b/.test(t)) {
    optOut(s, lead, now);
    reply = "Pronto, removemos seu contato. A Z Sites não enviará mais mensagens comerciais para este número.";
  } else if (/(falar com (uma |um )?(pessoa|atendente|humano|responsavel)|reclama|absurdo|cobranca indevida|nao reconheco|estorno|cobraram)/.test(t)) {
    handoff(c, /cobr|estorno|reconheco/.test(t) ? "Cliente contesta cobrança." : /reclama|absurdo/.test(t) ? "Cliente fez uma reclamação." : "Cliente pediu para falar com uma pessoa.");
    reply = "Vou chamar uma pessoa da equipe para continuar com você. Ela já recebe o resumo da conversa.";
  } else if (/amanha.*?(\d{1,2})\s*(h|:00|horas)/.test(t)) {
    const hour = Number(/amanha.*?(\d{1,2})\s*(h|:00|horas)/.exec(t)?.[1] ?? 14), p = spParts(now);
    const due = Date.UTC(p.y, p.m - 1, p.d + 1, hour + 3); // São Paulo is UTC-3 (no DST since 2019)
    const subject = lead.service || "o site";
    s.tasks.push({ id: id(s, "task"), convId: c.id, dueAt: due, timezone: TZ, subject, status: "agendada" });
    c.agreement = `Retorno em ${spTime(due)} (horário de Brasília) sobre ${subject}.`; c.nextAction = c.agreement;
    reply = `Combinado! Retorno amanhã às ${hour}h (horário de Brasília) para falarmos sobre ${subject}.`;
  } else if ((/aplicativo|automacao|\bapp\b|agenda integrada/.test(norm(lead.service) + " " + t))) {
    handoff(c, "Confirmar escopo e orçamento com a equipe."); return undefined;
  } else if (/^(aceito|fechado|fechou|pode fazer|vamos fechar|topo|de acordo)[.! ]*$/.test(t) && !(offered < (c.proposals.at(-1)?.price ?? site.price ?? 0))) {
    const p = c.proposals.find(x => x.status === "enviada");
    if (p && c.messages.some(m => m.from === "agente" && m.text.startsWith("Resumo da proposta v" + p.version + ":"))) { p.status = "aceita"; c.acceptedVersion = p.version; c.agreement = `Aceite comercial da proposta v${p.version} (${brl(p.price)}).`; c.nextAction = "Coletar briefing; pagamento pendente de conferência.";
      reply = `Ótimo, aceite registrado na proposta v${p.version}. Para o briefing: quais serviços e fotos você quer mostrar no site?` + (s.settings.paymentLink ? ` Pagamento: ${s.settings.paymentLink}` : "");
    } else reply = propose(s, c, c.rounds ? (c.proposals.at(-1)?.price ?? site.price!) : site.price!, site.conditions.join(" / ")) ?? "";
  } else if (Number.isFinite(offered) && /(fecho|faz|consegue|pago|desconto|por)/.test(t)) {
    c.objections.push("preço"); c.rounds++;
    if (offered >= site.price!) reply = propose(s, c, site.price!, site.conditions.join(" / ")) ?? "";
    else if (offered >= site.floor! && validateOffer(s, "site", offered).ok) reply = propose(s, c, offered, site.conditions.join(" / ")) ?? "";
    else if (c.rounds === 1) { const cond = site.conditions[0] ?? ""; const price = Number(/(\d{3,5})/.exec(cond)?.[1] ?? site.price);
      reply = `O pacote padrão fica em ${brl(site.price!)}. O que pesa mais para você: o valor total ou a forma de pagamento?`;
      c.agreement = `Valor de referência: ${brl(site.price!)}.`; void price;
    } else { handoff(c, `Cliente insiste em ${brl(offered)}, fora das condições autorizadas. Falta decisão da responsável.`); reply = "Vou levar sua proposta para a responsável e ela te responde por aqui."; }
  } else if (/(direto no site|agenda integrada|escolher o horario|agendamento online)/.test(t)) {
    handoff(c, "Cliente quer agenda integrada ao site: escopo sem preço cadastrado. Confirmar valor.");
    reply = "Agenda direto no site muda o escopo. Vou confirmar o valor com a equipe e te retorno por aqui.";
  } else if (/(aplicativo|\bapp\b|automacao|chatbot|robo)/.test(t)) {
    const sv = s.services.find(x => x.id === (/(automacao|chatbot|robo)/.test(t) ? "automacao" : "app"))!;
    if (sv.price === null) { handoff(c, `Interesse em ${sv.name}; não há regra de orçamento cadastrada.`); reply = `${sv.name} depende do que precisa ser feito. Me conta em uma frase qual tarefa você quer resolver? A equipe prepara o valor.`; }
  } else if (/(quanto|preco|valor|custa|orcamento)/.test(t)) {
    c.objections.length; reply = /(barbear|salao|clinica|consult|agend)/.test(t + norm(lead.segment))
      ? `O site padrão fica em ${brl(site.price!)}. Você quer que o cliente marque pelo seu WhatsApp ou precisa escolher o horário direto no site?`
      : `O site padrão fica em ${brl(site.price!)}. Você já tem as fotos e textos do negócio ou precisa de ajuda com o conteúdo?`;
    c.nextAction = "Esclarecer escopo e enviar proposta.";
  } else if (/(prazo|demora|quando fica)/.test(t) && site.deadline) {
    c.objections.push("prazo"); reply = `O prazo do site padrão é ${site.deadline}. Quer que eu te mande o resumo da proposta?`;
  } else if (/(exemplo|portf|trabalho|\bsim\b|pode mostrar|quero ver)/.test(t)) {
    const ex = s.portfolio.find(p => norm(p.segment) === norm(lead.segment)) ?? s.portfolio[0];
    if (ex) reply = `Este é um trabalho real nosso: ${ex.title} — ${ex.url}. Quer um site nessa linha para o seu negócio?`;
    else { handoff(c, "Cliente pediu exemplo e não há portfólio cadastrado."); reply = "Vou pedir para a equipe te enviar um exemplo real."; }
  } else if (/(whatsapp|pelo zap)/.test(t)) {
    reply = propose(s, c, site.price!, site.conditions.join(" / ")) ?? "";
  } else if (/(confia|golpe|seguro|garantia)/.test(t)) {
    c.objections.push("confiança"); handoff(c, "Cliente tem dúvidas de confiança; precisa de contato humano."); reply = "Entendo. Vou pedir para a responsável falar com você e mostrar nossos trabalhos.";
  } else {
    handoff(c, "Dúvida sem resposta na base comercial."); reply = "Boa pergunta. Vou confirmar com a equipe para não te passar nada errado.";
  }
  if (!reply) return undefined;
  c.summary = summarize(c, lead);
  c.draft = { id: id(s, "draft"), text: reply }; return c.draft.id;
}
function summarize(c: Conversation, l: Lead) {
  const parts = [`${l.company || l.name}${l.segment ? ` (${l.segment})` : ""} quer ${l.service || "um site"}`];
  if (c.objections.length) parts.push(`objeções: ${[...new Set(c.objections)].join(", ")}`);
  if (c.proposals.length) parts.push(`última proposta v${c.proposals.length}`);
  return parts.join("; ");
}
export function optOut(s: State, lead: Lead, now: number) {
  for (const l of s.leads) if (digits(l.phone) === digits(lead.phone)) l.optOut = true;
  const convs = new Set(s.convs.filter(c => s.leads.find(l => l.id === c.leadId)?.optOut).map(c => c.id));
  for (const t of s.tasks) if (convs.has(t.convId) && t.status === "agendada") t.status = "cancelada";
  for (const m of s.outbox) if (convs.has(m.convId) && m.status === "fila") { m.status = "cancelada"; m.reason = "Descadastro do cliente"; }
  log(s, "sistema", `Descadastro aplicado em todas as linhas para ${lead.company || lead.name}`, now);
}

// ---------- Results ----------
export function funnel(s: State, filter: (l: Lead) => boolean = () => true) {
  const leads = s.leads.filter(filter), ids = new Set(leads.map(l => l.id)), convs = s.convs.filter(c => ids.has(c.leadId));
  const sent = new Set(s.outbox.filter(m => ids.has(m.leadId) && ["entregue", "lida"].includes(m.status)).map(m => m.leadId));
  return { encontrados: leads.length, podiamReceber: leads.filter(l => l.consent && !l.optOut).length, receberam: sent.size,
    responderam: convs.filter(c => c.messages.some(m => m.from === "cliente")).length, proposta: convs.filter(c => c.proposals.length).length,
    aceitaram: convs.filter(c => c.acceptedVersion !== undefined).length, pagaram: convs.filter(c => c.payment === "confirmado").length };
}
export function weekly(s: State, now: number) {
  const recent = s.convs.filter(c => c.messages.some(m => m.at > now - 7 * DAY));
  const counts: Record<string, number> = {}; recent.forEach(c => new Set(c.objections).forEach(o => (counts[o] = (counts[o] ?? 0) + 1)));
  const examples = recent.flatMap(c => c.messages.filter(m => m.from === "cliente").slice(0, 1)).slice(0, 3)
    .map(m => m.text.replace(/\d{4,}/g, "••••").replace(/\b[A-ZÁ-Ú][a-zá-ú]+ [A-ZÁ-Ú][a-zá-ú]+\b/g, "[nome]"));
  const tips: string[] = [];
  if ((counts["preço"] ?? 0) > 0) tips.push("Avaliar se a condição à vista está clara na primeira resposta de preço (requer aprovação do administrador).");
  if (!s.portfolio.length) tips.push("Cadastrar ao menos um trabalho real no portfólio.");
  if (s.templates.some(t => !t.approved)) tips.push("Há modelos aguardando aprovação na Meta.");
  return { amostra: recent.length, objeções: counts, exemplos: examples, sugestões: tips };
}
export function purge(s: State, now: number) {
  const limit = now - s.settings.retentionDays * DAY;
  for (const c of s.convs) c.messages = c.messages.filter(m => m.at >= limit);
  s.audit = s.audit.filter(a => a.at >= limit);
}
