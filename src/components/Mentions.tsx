import { useEffect, useRef, useState } from "react";
import { Activity, ArrowUpRight, RefreshCw } from "lucide-react";
import { classify, normalize, type Bulletin, type Mention } from "../lib/mentions";
import { safeLink, type Lead } from "../lib/radar";

const streamURL = "wss://jetstream.us-east.bsky.network/xrpc/network.bsky.jetstream.subscribeEvents?collections=app.bsky.feed.post&kinds=commit";
function shortTime(date: string) {
  return new Date(date).toLocaleString("pt-BR", { timeZone:"America/Sao_Paulo", day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit" });
}
export function Mentions({onSave, saved}:{onSave:(r:Lead)=>void; saved:Set<string>}) {
  const [data,setData]=useState<(Bulletin & {mode:string})|null>(null);
  const [loading,setLoading]=useState(false),[error,setError]=useState(""),[revision,refresh]=useState(0);
  const [kind,setKind]=useState("Todas"),[network,setNetwork]=useState("Todas"),[term,setTerm]=useState("");
  const [listen,setListen]=useState(false),[live,setLive]=useState<Mention[]>([]),[connection,setConnection]=useState("");
  const deleted=useRef(new Set<string>());
  const known=useRef(new Set<string>());
  useEffect(()=>{known.current=new Set([...(data?.rows||[]),...live].map(r=>r.source));},[data,live]);
  useEffect(()=>{
    let closed=false, pending=false;
    const ctrl=new AbortController();
    async function pull(){
      if(pending)return;
      pending=true;setLoading(true);
      try{
        const res=await fetch("/api/radar/mentions",{signal:ctrl.signal});
        if(!res.ok)throw Error();
        const next=await res.json();
        if(!Array.isArray(next.rows)||!Array.isArray(next.coverage)||!next.checked)throw Error();
        if(!closed){setData(next);setError("");}
      }catch{if(!closed)setError("Não foi possível atualizar agora. Tente novamente em instantes.");}
      finally{pending=false;if(!closed)setLoading(false);}
    }
    void pull();const timer=window.setInterval(pull,120000);
    return ()=>{closed=true;ctrl.abort();window.clearInterval(timer);};
  },[revision]);
  useEffect(()=>{
    if(!listen)return;
    let closed=false,socket:WebSocket|undefined,timer=0,attempt=0;
    const queue=new Map<string,Mention>();
    const flush=window.setInterval(()=>{
      if(!queue.size)return;
      const incoming=[...queue.values()].reverse();queue.clear();
      setLive(old=>[...new Map([...incoming,...old.filter(o=>!incoming.some(n=>n.source===o.source))].map(r=>[r.source,r])).values()].slice(0,200));
    },1800);
    function start(){
      if(closed)return;
      setConnection("Conectando ao Bluesky…");
      socket=new WebSocket(streamURL,["xrpc.v1.json"]);
      socket.onopen=()=>{if(!closed){attempt=0;setConnection("Conectado ao fluxo público do Bluesky");}};
      socket.onmessage=({data})=>{
        if(closed || typeof data!=="string")return;
        try{
          const e=JSON.parse(data).payload;
          if(!e||e.collection!=="app.bsky.feed.post"||!/^did:[\w:.-]+$/.test(e.did)||!/^[\w.~-]+$/.test(e.rkey))return;
          const profile="https://bsky.app/profile/"+encodeURIComponent(e.did),source=profile+"/post/"+e.rkey;
          if(e.operation==="delete"){queue.delete(source);if(known.current.has(source)){deleted.current.add(source);setLive(old=>old.filter(r=>r.source!==source));}return;}
          const record=e.record;if(!record||typeof record.text!=="string"||!record.langs?.some((l:string)=>/^pt(?:-|$)/i.test(l)))return;
          const intent=classify(record.text);if(intent===null||!Number.isFinite(Date.parse(record.createdAt)))return;
          deleted.current.delete(source);queue.set(source,{source,author:e.did,profile,text:record.text,network:"Bluesky",published:record.createdAt,intent});
        }catch{/* Ignore incomplete stream frames. */}
      };
      socket.onclose=()=>{if(closed)return;setConnection("Fluxo interrompido. Reconectando…");timer=window.setTimeout(start,Math.min(60000,3000*2**Math.min(attempt++,5)));};
    }
    start();
    return ()=>{closed=true;window.clearTimeout(timer);window.clearInterval(flush);socket?.close();};
  },[listen]);
  const rows=[...new Map([...(data?.rows||[]),...live].map(r=>[r.source,r])).values()]
    .filter(r=>!deleted.current.has(r.source)&&safeLink(r.source)).sort((a,b)=>b.published.localeCompare(a.published));
  const shown=rows.filter(r=>(kind!=="Possíveis pedidos"||r.intent)&&(network==="Todas"||r.network===network)&&normalize(r.text+" "+r.author).includes(normalize(term.trim())));
  return <section><div className="rad-panel feed-toolbar"><div className="rad-heading"><h2><Activity size={21}/>Monitor de menções</h2>
    <button disabled={loading} onClick={()=>refresh(x=>x+1)}><RefreshCw size={15}/> {loading?"Consultando…":"Atualizar lista"}</button></div>
    <p className="rad-note">{data?data.mode+" · última consulta em "+shortTime(data.checked)+" (Brasília)":"Buscando o último boletim das fontes públicas."}</p>
    <div className="rad-fields"><label>Filtrar texto ou autor<input type="search" placeholder="Site para clínica…" value={term} onChange={e=>setTerm(e.target.value)}/></label>
    <label>Interesse<select value={kind} onChange={e=>setKind(e.target.value)}><option>Todas</option><option>Possíveis pedidos</option></select></label>
    <label>Rede<select value={network} onChange={e=>setNetwork(e.target.value)}><option>Todas</option>{[...new Set([...(data?.coverage.map(c=>c.network)||[]),...rows.map(r=>r.network)])].map(n=><option key={n}>{n}</option>)}</select></label></div>
    <label className="rad-check"><input type="checkbox" checked={listen} onChange={e=>setListen(e.target.checked)}/>Ouvir publicações em português do Bluesky enquanto esta aba estiver aberta</label>
    <p className="rad-note" role="status">{listen?connection:""} {error}</p>
    <details><summary>Cobertura das fontes</summary><p className="rad-note">O boletim consulta amostras recentes. Cada fonte tem limites de acesso e volume. Uma menção pode ser uma conversa sobre tecnologia. Confira o contexto antes da abordagem.</p>
    <ul>{data?.coverage.map(c=><li key={c.network}><b>{c.network}</b> · {c.status}{c.status==="Consultada"?" · "+c.count+" nesta coleta":""}</li>)}</ul></details></div>
    <div className="rad-heading"><h2>Menções encontradas <span>{shown.length}</span></h2></div>
    {!shown.length&&<div className="rad-panel">{loading?"Carregando menções…":error&&!data?"A lista ainda não está disponível.":"Nenhuma menção disponível para esses filtros."}</div>}
    {shown.map(r=><article className="rad-panel" key={r.source}><div className="rad-meta">{r.network} · {shortTime(r.published)} · {r.intent?"Possível pedido":"Menção"}</div>
    <h3 className="mention-author">{r.author}</h3><p className="rad-evidence">{r.text}</p><div className="rad-actions">
    <a className="rad-link" href={r.source} target="_blank" rel="noreferrer">Publicação <ArrowUpRight size={14}/></a>
    {safeLink(r.profile)&&<a className="rad-link" href={r.profile} target="_blank" rel="noreferrer">Perfil</a>}
    <button disabled={saved.has(r.source)} onClick={()=>onSave({name:r.author,source:r.source,network:r.network,state:"A verificar",evidence:r.text,date:r.published.slice(0,10),contact:safeLink(r.profile),note:"Salvo do monitor. Confira o interesse no contexto da publicação."})}>{saved.has(r.source)?"Pedido salvo":"Salvar para qualificar"}</button></div></article>)}</section>;
}
