import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, Radar, Search, Bookmark, Plus } from "lucide-react";
import { brazilDate, initialLead, publishedRequests, mergeLeads, readLeads, safeLink, searches, searchBluesky, stages, storageKey, type Lead, type Stage } from "../lib/radar";
import { Advertisers } from "../components/Advertisers";
import { Mentions } from "../components/Mentions";
import "../lib/radar.css";

const title = "Radar de prospecção · Z Sites";
export const Route = createFileRoute("/")({
  head: () => ({meta: [{ title }, { name: "description", content: "Pesquise pedidos públicos de criação de sites e acompanhe as conversas com os compradores." }]}),
  component: Dashboard,
});
function External({href, label, primary = false}: {href: string; label: string; primary?: boolean}) {
  return <a className={primary ? "rad-link strong" : "rad-link"} href={href} target="_blank" rel="noopener noreferrer">{label}<ArrowUpRight size={15} aria-hidden /></a>;
}
function Dashboard() {
  const [tab, setTab] = useState("Menções");
  const [leads, setLeads] = useState<Lead[]>([...publishedRequests,initialLead]);
  const current = useRef(leads);
  const [now, setNow] = useState(0);
  const [storage, setStorage] = useState("Registros salvos neste navegador.");
  const [phrase, setPhrase] = useState("preciso de um site");
  const [days, setDays] = useState(7);
  const [filter, setFilter] = useState("Todos");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [formNote, setFormNote] = useState("");
  useEffect(() => {
    function load() {
      try {
        const rows = readLeads(localStorage.getItem(storageKey));
        current.current = rows;
        setLeads(rows);
      } catch { setStorage("Armazenamento indisponível ou inválido. Confira antes de fechar a página."); }
    }
    function changed(event: StorageEvent) { if (!event.key || event.key === storageKey) load(); }
    load();
    setNow(Date.now());
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  function update(change: (rows: Lead[]) => Lead[]) {
    let previous = current.current;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw !== null) previous = readLeads(raw);
    } catch { /* Keep the records already available in this tab. */ }
    const next = change(previous);
    current.current = next;
    setLeads(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch { setStorage("Alterações disponíveis somente nesta sessão. O navegador impediu o salvamento."); }
    return next.length - previous.length;
  }
  async function scan() {
    if (busy || !phrase.trim()) return;
    setBusy(true);
    setStatus("Consultando publicações…");
    try {
      const result = await searchBluesky(phrase.trim(), days);
      const added = update(rows => mergeLeads(rows, result.leads));
      if (added) setFilter("Todos");
      setStatus("Publicações examinadas: " + result.examined + ". Novos pedidos para conferir: " + added + ".");
    } catch { setStatus("O Bluesky não respondeu à consulta. Abra a busca Bluesky abaixo para conferir diretamente na rede."); }
    finally { setBusy(false); }
  }
  function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, data = new FormData(form);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const source = safeLink(value("source")), contact = safeLink(value("contact"));
    if (!source || (value("contact") && !contact)) { setFormNote("Informe endereços completos com https://."); return; }
    if (!value("name") || !value("evidence")) { setFormNote("Preencha o autor e o pedido."); return; }
    const host = new URL(source).hostname;
    if (/(^|\.)(workana\.com|99freelas\.com\.br|freelancer\.com(\.br)?)$/.test(host) && contact && new URL(contact).hostname !== host) {
      setFormNote("Use o canal de resposta do próprio projeto."); return;
    }
    const row: Lead = {source, contact, name: value("name"), network: host, evidence: value("evidence"),
      date: value("date"), state: "A verificar", note: "Publicação conferida manualmente pela equipe."};
    const added = update(rows => mergeLeads(rows, [row]));
    if (!added) { setFormNote("Essa publicação já está entre os pedidos salvos."); return; }
    form.reset(); setFormNote("Pedido salvo."); setFilter("Todos");
  }
  function exportVitor() {
    const cell = (v: string) => '"' + v.replaceAll('"','""') + '"';
    const rows = [["Empresa","Serviço","Origem","Motivo"],...leads.map(r=>[r.name,r.service || "",r.source,r.evidence])];
    const url = URL.createObjectURL(new Blob(["\uFEFF"+rows.map(row=>row.map(cell).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a"); a.href=url; a.download="pedidos-radar.csv"; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const shown = leads.filter(r => filter === "Todos" || r.state === filter);
  return <div className="radar"><header className="rad-bar"><div><Radar aria-hidden size={24}/><b>Z Sites</b><span>Prospecção</span> <a href="/vitor.html" style={{color:"inherit"}}>Abrir Vitor</a></div></header>
    <main className="rad-main"><h1>Radar de prospecção</h1><p className="rad-intro">Acompanhe conversas sobre sites e encontre empresas que anunciam no Brasil.</p>
    <nav className="panel-nav" aria-label="Áreas do radar">{["Menções","Anunciantes","Pedidos salvos"].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</nav>{tab==="Pedidos salvos"&&<button onClick={exportVitor}>Exportar pedidos para o Vitor</button>}
    {tab==="Menções"&&<div className="rad-panel"><h2>Quem já pediu um site?</h2><p>Confira os pedidos publicados por uma clínica odontológica e uma médica que precisa de uma página de agendamento.</p><button onClick={()=>setTab("Pedidos salvos")}>Ver pedidos com projeto publicado</button></div>}
    {tab==="Menções"&&<Mentions saved={new Set(leads.map(r=>r.source))} onSave={r=>update(rows=>mergeLeads(rows,[r]))}/>}
    {tab==="Anunciantes"&&<Advertisers/>}
    {tab==="Pedidos salvos"&&<>
    <section className="rad-panel"><h2><Search size={20}/>Pesquisar nas redes</h2>
      <div className="rad-fields"><label>Frase do comprador<input maxLength={140} value={phrase} onChange={e => setPhrase(e.target.value)} /></label>
        <label>Período<select value={days} onChange={e => setDays(Number(e.target.value))}><option value={1}>Últimas 24 horas</option><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option></select></label></div>
      <button className="strong rad-scan" disabled={!now || busy || !phrase.trim()} onClick={scan}>{busy ? "Pesquisando…" : "Buscar pedidos no Bluesky"}</button>
      <p role="status" className="rad-note">{status}</p>
      <div className="rad-actions">{now > 0 && phrase.trim() && searches(phrase.trim(), days, now).map(([label, url]) => <External key={label} label={label} href={url}/>)}</div>
      <p className="rad-note">Os atalhos abrem buscas para revisão. Instagram, Threads e YouTube usam páginas indexadas pelo Google.</p>
    </section>
    <section aria-label="Pedidos salvos"><div className="rad-heading"><h2><Bookmark size={20}/>Pedidos salvos <span>{shown.length}</span></h2>
      <label>Etapa<select value={filter} onChange={e => setFilter(e.target.value)}>{["Todos", ...stages].map(s => <option key={s}>{s}</option>)}</select></label></div>
      {!shown.length && <p>Nenhum pedido nesta etapa.</p>}
      {shown.map(r => <article className="rad-panel" key={r.source}><div className="rad-meta">{r.network}{r.date && " · " + r.date.split("-").reverse().join("/")}</div>
        <h3>{r.service || r.name}</h3>{r.service && <p>{r.name}</p>}
        <p className="rad-evidence">{r.evidence}</p><p className="rad-note">{r.note}</p>
        <div className="rad-cardfoot"><div className="rad-actions"><External primary href={r.source} label="Ver publicação"/>{safeLink(r.contact) && r.contact !== r.source && <External href={safeLink(r.contact)} label={r.contactLabel || "Contato indicado"}/>}</div>
        <select aria-label={"Etapa de " + r.name} value={r.state} onChange={e => update(rows => rows.map(x => x.source === r.source ? {...x, state: e.target.value as Stage} : x))}>{stages.map(s => <option key={s}>{s}</option>)}</select></div>
      </article>)}</section>
    <details className="rad-panel"><summary><Plus size={18}/>Registrar pedido de outra rede</summary><form onSubmit={record}>
      <label>Autor ou empresa<input name="name" maxLength={120} required/></label><label>Publicação original<input name="source" type="url" placeholder="https://…" required/></label>
      <label>Data da publicação<input name="date" type="date" max={now ? brazilDate(new Date(now)) : undefined} required/></label>
      <label>O que o comprador pediu?<textarea name="evidence" rows={3} maxLength={650} required/></label>
      <label>Link de contato indicado pelo comprador (opcional)<input name="contact" type="url" placeholder="Perfil, Instagram ou https://wa.me/…"/></label>
      <label className="rad-check"><input type="checkbox" required/>Conferi o autor, a data e o canal na publicação original.</label>
      <button className="strong">Salvar pedido</button><p role="status">{formNote}</p></form></details></>}<footer>{storage}</footer></main></div>;
}
