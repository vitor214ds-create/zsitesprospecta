import {useEffect,useState,type FormEvent} from "react";
import { Building2, BookOpen, ArrowUpRight } from "lucide-react";
import {adLibraries,catalog,findAds,validAd,validEvidence,type Ad} from "../lib/ad-catalog";
import {brazilDate,safeLink} from "../lib/radar";

const storage="zsites.ads.v1";
function readSaved():Ad[]{ const a=JSON.parse(localStorage.getItem(storage)||"[]"); return Array.isArray(a)?a.filter(validAd):[]; }
function out(label:string,url:string){return <a className="rad-link" href={url} target="_blank" rel="noopener noreferrer">{label}<ArrowUpRight size={14}/></a>;}
type ProviderAd={ad_archive_id?:string;is_active?:boolean;page_name?:string;snapshot?:{page_name?:string;page_profile_uri?:string;link_url?:string}};
function fromProvider(value:ProviderAd, query:string, checked:string):Ad|null{
  const id=value?.ad_archive_id,name=value?.page_name||value?.snapshot?.page_name;
  if(value?.is_active!==true || !id || !/^\d+$/.test(id) || !name)return null;
  const site=safeLink(value.snapshot?.link_url),profile=safeLink(value.snapshot?.page_profile_uri);
  let whatsapp="",destination=site;
  if(site){
    const u=new URL(site);
    if(["wa.me","api.whatsapp.com"].includes(u.hostname)){
      const phone=u.hostname==="wa.me"?u.pathname.slice(1):u.searchParams.get("phone")||"";
      if(/^\d{10,15}$/.test(phone))whatsapp=phone;
      destination="";
    }
  }
  return {name,source:"https://www.facebook.com/ads/library/?id="+id,sector:"Busca por "+query,network:"Meta",checked,profile,
    site:destination,phone:"",whatsapp,city:"",verification:"Provedor indicou anúncio ativo · conferir segmento e destino"};
}
export function Advertisers(){
  const [query,setQuery]=useState(""),[phone,setPhone]=useState(false),[site,setSite]=useState(false),[network,setNetwork]=useState("Todas");
  const [extra,setExtra]=useState<Ad[]>([]),[notice,setNotice]=useState(""),[key,setKey]=useState(""),[busy,setBusy]=useState(false);
  const [next,setNext]=useState<{term:string;token:string}|null>(null),[onlineNote,setOnlineNote]=useState("");
  useEffect(()=>{function read(){try{setExtra(readSaved());}catch{setNotice("Não foi possível ler os registros deste navegador.");}}read();window.addEventListener("storage",read);return()=>window.removeEventListener("storage",read);},[]);
  function save(rows:Ad[]){
    let existing=extra;
    try{existing=readSaved();}catch{/* Retain this tab's current records. */}
    const combined=[...new Map([...existing,...rows].map(a=>[a.source,a])).values()];
    setExtra(combined);
    try{localStorage.setItem(storage,JSON.stringify(combined));return true;}catch{return false;}
  }
  async function online(token=""){
    const term=query.trim();
    if(!term||!key.trim()||busy)return;
    setBusy(true);
    try{
      const res=await fetch("https://www.searchapi.io/api/v1/search",{method:"POST",credentials:"omit",headers:{Authorization:"Bearer "+key.trim(),"Content-Type":"application/json"},
        body:JSON.stringify({engine:"meta_ad_library",q:term,country:"BR",active_status:"active",...(token?{next_page_token:token}:{})}),signal:AbortSignal.timeout(30000)});
      if(!res.ok)throw Error(res.status===401?"Chave recusada.":res.status===429?"Cota esgotada.":"Consulta indisponível.");
      const d=await res.json();
      if(!Array.isArray(d.ads))throw Error("O provedor não retornou uma lista.");
      const list=d.ads.map((v:ProviderAd)=>fromProvider(v,term,brazilDate(new Date()))).filter((a:Ad|null):a is Ad=>!!a);
      const persisted=save(list);
      setNext(d.pagination?.next_page_token?{term,token:d.pagination.next_page_token}:null);
      setOnlineNote(list.length+" anúncios ativos recebidos nesta página."+(persisted?"":" Registros disponíveis somente nesta sessão."));
    }catch(e){setOnlineNote((e instanceof Error?e.message:"Falha ao consultar.")+" A biblioteca oficial continua acessível.");}finally{setBusy(false);}
  }
  function manual(e:FormEvent<HTMLFormElement>){
    e.preventDefault(); const f=e.currentTarget,data=new FormData(f),val=(k:string)=>String(data.get(k)||"").trim();
    const platform=val("network"),source=val("source");
    if(!validEvidence(source,platform)){setNotice("Use o link permanente da peça na biblioteca escolhida.");return;}
    const row:Ad={source,name:val("name"),sector:val("sector"),network:platform,site:val("site"),phone:val("phone"),profile:val("profile"),city:val("city"),whatsapp:val("wa").replace(/[^\d]/g,""),checked:brazilDate(new Date()),verification:"Conferido pela equipe na biblioteca"};
    if(!validAd(row)){setNotice("Confira nome, telefone, WhatsApp com DDI e links completos em https://.");return;}
    const saved=save([row]);f.reset();setQuery("");setPhone(false);setSite(false);setNetwork("Todas");setNotice(saved?"Anúncio salvo neste navegador.":"Registro disponível somente nesta sessão.");
  }
  const all=[...new Map([...catalog,...extra].map(a=>[a.source,a])).values()];
  const shown=findAds(all,query,phone,site).filter(a=>network==="Todas"||a.network===network);
  const libraries=adLibraries(query);
  return <section><div className="rad-panel"><h2><Building2 size={20}/>Pesquisar anunciantes</h2>
    <div className="rad-fields"><label>Segmento, empresa ou cidade<input type="search" placeholder="Advogado, clínica, Ribeirão Preto…" maxLength={100} value={query} onChange={e=>{setQuery(e.target.value);setNext(null);}}/></label>
    <label>Plataforma<select value={network} onChange={e=>setNetwork(e.target.value)}>{["Todas",...libraries.map(l=>l.name)].map(l=><option key={l}>{l}</option>)}</select></label></div>
    <div className="quick">{["Advogado","Clínica",""].map(q=><button key={q} onClick={()=>{setQuery(q);setNext(null);}}>{q||"Limpar busca"}</button>)}</div>
    <div className="rad-actions checks"><label><input type="checkbox" checked={phone} onChange={e=>setPhone(e.target.checked)}/>Com telefone ou WhatsApp</label><label><input type="checkbox" checked={site} onChange={e=>setSite(e.target.checked)}/>Com site ou destino publicado</label></div>
    </div><div className="rad-heading"><h2>Campanhas conferidas <span>{shown.length}</span></h2></div>
    <p className="rad-note">Cada ficha identifica a data da conferência. A veiculação pode mudar. O contato é o canal comercial publicado pela empresa.</p>
    <div className="ad-grid">{shown.map(a=><article className="rad-panel campaign" key={a.source}><div className="rad-meta">{a.network} · {a.sector}</div><h3>{a.name}</h3><p>{a.city}</p><small>{a.verification} · {a.checked.split("-").reverse().join("/")}</small>
    <dl><dt>Telefone</dt><dd>{a.phone?<a href={"tel:"+(a.phone.startsWith("+")?"":"+55")+a.phone.replace(/\D/g,"")}>{a.phone}</a>:"Não informado"}</dd><dt>Site ou destino</dt><dd>{a.site?<a href={a.site} target="_blank" rel="noreferrer">{new URL(a.site).hostname}</a>:"Não confirmado"}</dd></dl>
    <div className="rad-actions">{out("Ver anúncio",a.source)}{a.profile&&out("Perfil",a.profile)}{a.whatsapp&&out("WhatsApp", "https://wa.me/"+a.whatsapp)}</div></article>)}</div>
    {!shown.length&&<p className="rad-panel">Nenhuma ficha corresponde aos filtros. Consulte as bibliotecas abaixo para ampliar sua pesquisa.</p>}
    <section className="rad-panel"><h2><BookOpen size={19}/>Bibliotecas de anúncios</h2><div className="library-grid">{libraries.filter(l=>network==="Todas"||network===l.name).map(l=><div key={l.name}>{out(l.name,l.url)}<p className="rad-note">{l.scope}</p></div>)}</div></section>
    <details className="rad-panel"><summary>Registrar anúncio conferido</summary><form onSubmit={manual}><label>Anunciante<input name="name" required maxLength={120}/></label><label>Segmento<input name="sector" required maxLength={100}/></label>
    <label>Biblioteca<select name="network">{libraries.map(l=><option key={l.name}>{l.name}</option>)}</select></label><label>Link do anúncio individual<input required type="url" name="source"/></label>
    <label>Cidade e estado, se publicados<input name="city"/></label><label>Site ou destino divulgado<input type="url" name="site"/></label><label>Perfil comercial<input type="url" name="profile"/></label><label>Telefone publicado<input type="tel" name="phone"/></label><label>WhatsApp publicado, com DDI<input name="wa" type="tel" placeholder="55 + DDD + número"/></label>
    <label className="rad-check"><input required type="checkbox"/>Conferi a veiculação ativa e os dados comerciais na fonte hoje.</label><button className="strong">Salvar anúncio</button><p role="status">{notice}</p></form></details>
    <details className="rad-panel"><summary>Consulta integrada da Meta com SearchApi</summary><p className="rad-note">Opcional para quem já tem uma conta SearchApi. Cada página consultada usa a cota do provedor. A chave fica na memória desta aba e é enviada diretamente à SearchApi. A pesquisa gratuita na biblioteca acima dispensa chave.</p><label>Chave SearchApi<input type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)}/></label><div className="rad-actions checks"><button disabled={!query.trim()||!key||busy} onClick={()=>online()}>Consultar uma página para este termo</button>{next?.term===query.trim()&&next&&<button disabled={busy||!key} onClick={()=>online(next.token)}>Consultar próxima página</button>}</div><p role="status">{busy?"Consultando a Meta via SearchApi…":onlineNote}</p></details></section>;
}
