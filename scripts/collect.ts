import {writeFile, readFile} from "node:fs/promises";
import {collect, classify, type Bulletin, type Mention} from "../src/lib/mentions.ts";
const current=await collect(process.env.YOUTUBE_API_KEY, process.env.YOUTUBE_VIDEO_IDS, {x:process.env.X_BEARER_TOKEN,facebook:process.env.FACEBOOK_PAGE_TOKEN,fbPosts:process.env.FACEBOOK_PUBLIC_POST_IDS,instagram:process.env.INSTAGRAM_TOKEN,igMedia:process.env.INSTAGRAM_PUBLIC_MEDIA_IDS});
// Public search may require authentication. Sample public events when that search cannot run.
const bluesky=current.coverage.find(source=>source.network==="Bluesky");
if(bluesky && bluesky.status!=="Consultada") {
  const events=await new Promise<{opened:boolean;rows:Mention[]}>(resolve=>{
    const socket=new WebSocket("wss://jetstream.us-east.bsky.network/xrpc/network.bsky.jetstream.subscribeEvents?collections=app.bsky.feed.post&kinds=commit",["xrpc.v1.json"]);
    const rows=new Map<string,Mention>();let opened=false;
    const timer=setTimeout(()=>{finish();socket.close();},30000);
    function finish(){clearTimeout(timer);resolve({opened,rows:[...rows.values()]});}
    socket.onopen=()=>{opened=true;};
    socket.onerror=finish;socket.onclose=finish;
    socket.onmessage=event=>{
      try{
        const e=JSON.parse(String(event.data)).payload;
        if(e?.collection!=="app.bsky.feed.post" || !/^did:[\w:.-]+$/.test(e.did) || !/^[\w.~-]+$/.test(e.rkey))return;
        const profile="https://bsky.app/profile/"+encodeURIComponent(e.did),source=profile+"/post/"+e.rkey;
        rows.delete(source);
        const post=e.record;
        if(e.operation==="delete"||!post?.langs?.some((v:string)=>/^pt(?:-|$)/i.test(v))||typeof post.text!=="string")return;
        const intent=classify(post.text),time=Date.parse(post.createdAt);
        if(intent===null||!Number.isFinite(time)||time<Date.now()-7*86400000||time>Date.now()+60000)return;
        rows.set(source,{source,profile,author:e.did,text:post.text.slice(0,320),network:"Bluesky",published:new Date(time).toISOString(),intent});
      }catch{/* Ignore incomplete stream records. */}
    };
  });
  if(events.opened){
    current.rows.push(...events.rows);
    bluesky.status="Fluxo público amostrado por até 30 segundos";
    bluesky.count=events.rows.length;
  }
}
let previous:Bulletin["rows"]=[];
try {
  const last=JSON.parse(await readFile("previous.json","utf8"));
  previous=last.rows.filter((r:Bulletin["rows"][number])=>Date.parse(r.published)>Date.now()-7*86400000);
} catch(e) { if ((e as NodeJS.ErrnoException).code!=="ENOENT") throw e; }
previous=previous.map(r=>({...r,intent:classify(r.text)===true}));
const combined=new Map([...previous,...current.rows].map(r=>[r.source,r]));
current.rows=[...combined.values()].sort((a,b)=>b.published.localeCompare(a.published)).slice(0,400);
await writeFile("mentions.json",JSON.stringify(current));
console.log(current.coverage);
