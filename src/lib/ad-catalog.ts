import {safeLink} from "./radar.ts";
export type Ad = {source:string; name:string; sector:string; network:string; checked:string; profile:string; site:string; phone:string; whatsapp:string; city:string; verification:string};
const fb="https://www.facebook.com/";
function meta(id:string,name:string,sector:string,profile:string,phone="",whatsapp="",site="",city=""):Ad{
  return {source:fb+"ads/library/?id="+id,name,sector,network:"Meta",checked:"2026-12-01",profile:fb+profile+"/",phone,whatsapp,site,city,verification:"Ativo na biblioteca na data da conferência"};
}
export const catalog:Ad[]=[
  meta("1659077505336507","Bruno Durão Advocacia","Advocacia","brunoduraoadv","(21) 2018-7918","552120187918","https://dapadvocacia.com.br/"),
  meta("2168694917025406","RGO Advocacia","Advocacia","61564861259348"),
  meta("2004340833437144","E-Goulart Advocacia","Advocacia","e.goulart.advocacia"),
  meta("25219894557693734","Azevedo Advocacia Especializada","Advocacia","100082948954069"),
  meta("1178357644401703","Gabriel Tavares Advocacia","Advocacia","adv.gabrieltavares"),
  meta("1883717112506908","Beatriz Quirol Advocacia","Advocacia","61565111337541"),
  meta("2299491917258322","Omint Odonto e Estética","Clínica odontológica","omintodontoestetica","(11) 2132-4003","5511933559381","https://www.omint.com.br/omint-odonto-e-estetica/","São Paulo/SP"),
  meta("268590609398790","Clínica Ciclo Odonto","Clínica odontológica","clinicacicloodonto","(31) 98468-4044","5531984684044","","Ouro Preto/MG"),
  meta("1064663375837367","Clínica Odontológica Implant & Esthetic","Clínica odontológica","clinicaimplantesthetic","(69) 3228-9586","5569993150458","","Porto Velho/RO"),
  meta("1506158324465362","Carvalho Odontologia Ribeirão","Clínica odontológica","61559743178324","(16) 99365-2147","5516993652147","","Ribeirão Preto/SP"),
  meta("1223900713281248","Clínica Odontológica Luz Dente","Clínica odontológica","clinicaluzdente","(69) 3225-3909","5569992428455","","Porto Velho/RO"),
  meta("857636816595689","Kairós Clínica Odontológica","Clínica odontológica","Kairosodonto","(11) 2629-9895","","","Mauá/SP"),
];
export const adLibraries=(term:string)=>{
  const q=encodeURIComponent(term.trim());
  return [
    {name:"Meta",scope:"Facebook e Instagram · Brasil · filtro de anúncios ativos",url:"https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&search_type=keyword_unordered&q="+q},
    {name:"Google e YouTube",scope:"Brasil · digite o nome do anunciante ou o domínio na biblioteca",url:"https://adstransparency.google.com/?region=BR"},
    {name:"LinkedIn",scope:"Busca por palavra-chave · confira o país e as datas da peça",url:"https://www.linkedin.com/ad-library/search?keyword="+q+"&countries=BR"},
    {name:"TikTok",scope:"Top Ads · selecione Brasil e o setor. Catálogo de criativos selecionados.",url:"https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/en"},
  ];
};
export function findAds(all:Ad[], query:string,hasPhone:boolean,hasSite:boolean){
  const fold=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\badvogad[oa]s?\b/g,"advocacia").replace(/\bclinicas\b/g,"clinica");
  const words=fold(query).trim().split(/\s+/).map(w=>/^advogad[oa]s?$/.test(w)?"advocacia":w);
  return all.filter(a=>words.every(w=>fold([a.name,a.sector,a.city,a.network].join(" ")).includes(w))&&(!hasPhone||a.phone||a.whatsapp)&&(!hasSite||a.site));
}
export function validEvidence(source:string,network:string){
  const url=safeLink(source);if(!url)return false;
  const u=new URL(url),h=u.hostname.replace(/^www\./,"");
  if(network==="Meta")return h==="facebook.com" && /^\/ads\/library\/?$/.test(u.pathname) && /^\d+$/.test(u.searchParams.get("id")||"");
  if(network==="Google e YouTube")return h==="adstransparency.google.com" && u.pathname.includes("/creative/");
  if(network==="LinkedIn")return h==="linkedin.com" && /^\/ad-library\/detail\//.test(u.pathname);
  if(network==="TikTok")return (h==="ads.tiktok.com"||h==="library.tiktok.com") && /detail|\/ad\//.test(u.pathname);
  return false;
}
export function validAd(a:Ad){return a && typeof a.name==="string" && a.name.trim() && typeof a.sector==="string" && validEvidence(a.source,a.network) &&
  /^\d{4}-\d{2}-\d{2}$/.test(a.checked) && [a.phone,a.whatsapp,a.profile,a.site,a.city,a.verification].every(x=>typeof x==="string") &&
  (!a.profile||safeLink(a.profile))&&(!a.site||safeLink(a.site))&&(!a.whatsapp||/^\d{10,15}$/.test(a.whatsapp))&&(!a.phone||/^[+\d ()-]{8,23}$/.test(a.phone));}
