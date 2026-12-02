export type Mention = {source:string; author:string; text:string; network:string; published:string; profile:string; intent:boolean};
export type Coverage = {network:string; status:string; count:number};
export type Bulletin = {checked:string; rows:Mention[]; coverage:Coverage[]};
const day = 86400000;
export const normalize = (v:string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function plain(input:string) {
  return input.replace(/<[^>]+>/g," ").replace(/&#(x[0-9a-f]+|[0-9]+);/gi,(_,n:string)=>{
    const code=n[0]?.toLowerCase()==="x"?parseInt(n.slice(1),16):Number(n);
    return code>0&&code<=0x10ffff?String.fromCodePoint(code):" ";
  }).replace(/&quot;/g,'"').replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();
}
export function classify(value:string) {
  const t=normalize(value);
  if(!/\b(sites?|websites?|landing pages?|lojas? virtua(?:l|is)|e-?commerce)\b/.test(t)) return null;
  if(/\b(testadores|tutorial|meus servicos|crio sites|criamos sites|faco sites|se voce precisa|voce precisa de um site)\b/.test(t))return false;
  const product="(?:sites?|websites?|landing pages?|lojas? virtua(?:l|is)|e-?commerce)";
  const request="(?:preciso|precisamos|quero|queremos|busco|buscamos|procuro|procuramos|alguem (?:me )?(?:indica|recomenda)|quem (?:faz|cria)|orcamento (?:para|de)|quanto custa)";
  const service="(?:(?:de|um|uma|novo|nova|meu|minha|o|a|para|fazer|criar|desenvolver|reformular|refazer|contratar|alguem|profissional|empresa|que|faca|crie|crie-me|construa|montar|construir|criacao|desenvolvimento|do|da|pelo|por|favor|sabe|quem|faz|cria|atualizar)\\s+){0,10}";
  return new RegExp("\\b"+request+"\\s+"+service+product+"\\b").test(t);
}
function item(source:string,author:string,text:string,network:string,published:string,profile:string): Mention | null {
  if(typeof text!=="string" || !author || !source.startsWith("https://")) return null;
  const excerpt=plain(text), intent=classify(excerpt), timestamp=Date.parse(published);
  if(intent===null || !Number.isFinite(timestamp) || timestamp<Date.now()-7*day || timestamp>Date.now()+60000) return null;
  return {source,author,text:excerpt.slice(0,320),network,published:new Date(timestamp).toISOString(),profile,intent};
}
async function json(url:string,token="") {
  const r=await fetch(url,{signal:AbortSignal.timeout(8000),headers:{Accept:"application/json",...(token?{Authorization:"Bearer "+token}:{})}});
  if(!r.ok) throw Error("HTTP "+r.status);
  return r.json();
}
async function bluesky(){
  const params=new URLSearchParams({q:"site",lang:"pt",limit:"100",sort:"latest",since:new Date(Date.now()-7*day).toISOString()});
  const data=await json("https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?"+params);
  if(!Array.isArray(data.posts)) throw Error("formato");
  return data.posts.map((p:{uri:string;author:{did:string;handle:string};record:{text:string;createdAt:string}})=>{
    const m=/^at:\/\/(did:[^/]+)\/app\.bsky\.feed\.post\/([a-zA-Z0-9._~-]+)$/.exec(p.uri);
    if(!m || m[1]!==p.author.did) return null;
    const profile="https://bsky.app/profile/"+encodeURIComponent(p.author.did);
    return item(profile+"/post/"+m[2],p.author.handle,p.record.text,"Bluesky",p.record.createdAt,profile);
  });
}
async function tabnews(){
  const rows=await json("https://www.tabnews.com.br/api/v1/contents?strategy=new&with_children=true&per_page=50");
  if(!Array.isArray(rows)) throw Error("formato");
  const result=await Promise.all(rows.slice(0,50).map(async (p,i)=>{
    if(!p.owner_username || !p.slug) return null;
    const path=encodeURIComponent(p.owner_username)+"/"+encodeURIComponent(p.slug);
    let text=[p.title,p.body].filter(Boolean).join(" ");
    if(!p.body && i<6 && Date.parse(p.published_at)>=Date.now()-7*day) {
      try {const detail=await json("https://www.tabnews.com.br/api/v1/contents/"+path);text=[p.title,detail.body].filter(Boolean).join(" ");} catch { /* A public title may still contain the mention. */ }
    }
    return item("https://www.tabnews.com.br/"+path,p.owner_username,text,"TabNews",p.published_at,"https://www.tabnews.com.br/"+encodeURIComponent(p.owner_username));
  }));return result;
}
async function stack(){
  const since=Math.floor((Date.now()-7*day)/1000);
  const data=await json("https://api.stackexchange.com/2.3/comments?site=pt.stackoverflow&order=desc&sort=creation&filter=withbody&pagesize=100&fromdate="+since);
  if(!Array.isArray(data.items)) throw Error("formato");
  return data.items.map((c:{post_id:number;comment_id:number;body:string;creation_date:number;owner?:{display_name:string;link:string}})=>
    item("https://pt.stackoverflow.com/posts/comments/"+c.comment_id,c.owner?.display_name||"",c.body,"Stack Overflow em Português",new Date(c.creation_date*1000).toISOString(),c.owner?.link||""));
}
async function youtube(key:string, ids:string[]) {
  const result:(Mention|null)[]=[];
  for(const id of ids){
    const params=new URLSearchParams({part:"snippet",videoId:id,order:"time",maxResults:"100",textFormat:"plainText",key});
    const data=await json("https://www.googleapis.com/youtube/v3/commentThreads?"+params);
    if(!Array.isArray(data.items))throw Error("formato");
    for(const thread of data.items){
      const c=thread.snippet?.topLevelComment, s=c?.snippet;
      if(!s || !c.id)continue;
      result.push(item("https://www.youtube.com/watch?v="+id+"&lc="+encodeURIComponent(c.id),s.authorDisplayName,s.textDisplay,"YouTube",s.publishedAt,s.authorChannelUrl||""));
    }
  }
  return result;
}
type Access = { x?:string|undefined; facebook?:string|undefined; fbPosts?:string|undefined; instagram?:string|undefined; igMedia?:string|undefined };
async function recentX(token:string){
  const params=new URLSearchParams({query:'(site OR "landing page" OR "loja virtual") lang:pt -is:retweet',"tweet.fields":"created_at,author_id",expansions:"author_id","user.fields":"username",max_results:"100"});
  const data=await json("https://api.x.com/2/tweets/search/recent?"+params,token);
  if(!Array.isArray(data.data)&&data.meta?.result_count!==0)throw Error("formato");
  const handles=new Map<string,string>((data.includes?.users||[]).map((u:{id:string;username:string})=>[u.id,u.username]));
  return (data.data||[]).map((p:{author_id:string;id:string;text:string;created_at:string})=>{
    const name=handles.get(p.author_id);if(!name||!/^\d+$/.test(p.id))return null;
    const profile="https://x.com/"+encodeURIComponent(name);
    return item(profile+"/status/"+p.id,name,p.text,"X",p.created_at,profile);
  });
}
async function metaComments(network:"Facebook"|"Instagram",token:string,ids:string[]){
  const result:(Mention|null)[]=[];
  for(const id of ids){
    const instagram=network==="Instagram";
    const api=(instagram?"https://graph.instagram.com":"https://graph.facebook.com")+"/v27.0/"+id;
    const parent=instagram?await json(api+"?fields=permalink",token):null;
    if(instagram && !/^https:\/\/(www\.)?instagram\.com\//.test(parent?.permalink||""))continue;
    const fields=instagram?"id,text,from,timestamp":"id,message,from,created_time,permalink_url";
    const comments=await json(api+"/comments?limit=100&fields="+fields,token);
    if(!Array.isArray(comments.data))throw Error("formato");
    for(const c of comments.data){
      if(instagram){
        const name=c.from?.username;
        if(!name||!/^\d+$/.test(c.id))continue;
        const source=new URL(parent.permalink);source.searchParams.set("comment_id",c.id);
        result.push(item(source.href,name,c.text,network,c.timestamp,"https://www.instagram.com/"+encodeURIComponent(name)+"/"));
      }else if(typeof c.permalink_url==="string" && c.from?.name){
        result.push(item(c.permalink_url,c.from.name,c.message,network,c.created_time,""));
      }
    }
  }
  return result;
}
export async function collect(key="",videoList="",access:Access={}):Promise<Bulletin>{
  const feeds: [string,()=>Promise<(Mention|null)[]>][]=[["TabNews",tabnews],["Bluesky",bluesky],["Stack Overflow em Português",stack]];
  const videos=videoList.split(/[\s,]+/).filter(x=>/^[\w-]{11}$/.test(x)).slice(0,6);
  if(key && videos.length)feeds.push(["YouTube",()=>youtube(key,videos)]);
  const missing:{network:string;status:string;count:number}[]=[];
  if(access.x)feeds.push(["X",()=>recentX(access.x!)]);else missing.push({network:"X",status:"Requer acesso à API de pesquisa recente",count:0});
  for(const network of ["Facebook","Instagram"] as const){
    const ig=network==="Instagram", token=ig?access.instagram:access.facebook;
    const ids=((ig?access.igMedia:access.fbPosts)||"").split(/[\s,]+/).filter(id=>/^\d+(?:_\d+)?$/.test(id)).slice(0,6);
    if(token&&ids.length)feeds.push([network,()=>metaComments(network,token,ids)]);
    else missing.push({network,status:"Requer conta autorizada e publicações públicas selecionadas",count:0});
  }
  const results=await Promise.all(feeds.map(async ([network,fn])=>{
    try {const rows=(await fn()).filter((v):v is Mention=>v!==null);return {rows,info:{network,status:"Consultada",count:rows.length}};}
    catch{return {rows:[],info:{network,status:"Indisponível nesta coleta",count:0}};}
  }));
  const coverage=[...results.map(r=>r.info),...missing];
  if(!key || !videos.length)coverage.push({network:"YouTube",status:"Requer chave e vídeos monitorados",count:0});
  const rows=[...new Map(results.flatMap(r=>r.rows).map(r=>[r.source,r])).values()].sort((a,b)=>b.published.localeCompare(a.published));
  return {checked:new Date().toISOString(),rows,coverage};
}
