import {writeFile, readFile} from "node:fs/promises";
import {collect, type Bulletin} from "../src/lib/mentions.ts";
const current=await collect(process.env.YOUTUBE_API_KEY, process.env.YOUTUBE_VIDEO_IDS, {x:process.env.X_BEARER_TOKEN,facebook:process.env.FACEBOOK_PAGE_TOKEN,fbPosts:process.env.FACEBOOK_PUBLIC_POST_IDS,instagram:process.env.INSTAGRAM_TOKEN,igMedia:process.env.INSTAGRAM_PUBLIC_MEDIA_IDS});
let previous:Bulletin["rows"]=[];
try {
  const last=JSON.parse(await readFile("previous.json","utf8"));
  previous=last.rows.filter((r:Bulletin["rows"][number])=>Date.parse(r.published)>Date.now()-7*86400000);
} catch(e) { if ((e as NodeJS.ErrnoException).code!=="ENOENT") throw e; }
const combined=new Map([...previous,...current.rows].map(r=>[r.source,r]));
current.rows=[...combined.values()].sort((a,b)=>b.published.localeCompare(a.published)).slice(0,400);
await writeFile("mentions.json",JSON.stringify(current));
console.log(current.coverage);
