import {collect,type Bulletin} from "./mentions";
const snapshot="https://github.com/vitor214ds-create/zsitesprospecta/releases/download/radar-publico/mentions.json";
let cache:{until:number;value:Promise<Bulletin & {mode:string}>}|undefined;
export async function bulletin(){
  const now=Date.now();
  if(!cache || cache.until<now){
    const value=(async()=>{
      let archived:Bulletin|undefined;
      try{
        const res=await fetch(snapshot,{signal:AbortSignal.timeout(4500)});
        if(res.ok){
          const data=await res.json();
          if(Array.isArray(data.rows)&&Array.isArray(data.coverage)&&Number.isFinite(Date.parse(data.checked)))archived=data;
        }
      }catch{/* The on-demand collector also works before the first scheduled run. */}
      if(archived && now-Date.parse(archived.checked)<75*60000)return {...archived,mode:"Coleta em segundo plano"};
      const fresh=await collect();
      const rows=new Map((archived?.rows||[]).filter(r=>Date.parse(r.published)>now-7*86400000).map(r=>[r.source,r]));
      fresh.rows.forEach(r=>rows.set(r.source,r));
      return {...fresh,rows:[...rows.values()].sort((a,b)=>b.published.localeCompare(a.published)).slice(0,400),mode:"Consulta ao abrir o painel"};
    })();
    cache={until:now+120000,value};
  }
  return Response.json(await cache.value,{headers:{"Cache-Control":"public, max-age=60, s-maxage=120"}});
}
