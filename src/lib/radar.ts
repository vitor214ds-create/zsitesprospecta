export const stages = ["A verificar", "Em conversa", "Encerrado"] as const;
export type Stage = typeof stages[number];
export type Lead = {
  source: string; name: string; network: string; evidence: string; state: Stage;
  contact?: string; contactLabel?: string; note?: string; date?: string; service?: string;
};
export const storageKey = "zsites.radar.v1";
export const initialLead: Lead = {
  name: "Thierry Mabboux", network: "LinkedIn", state: "A verificar",
  service: "Site e loja virtual para marca de esmaltes",
  evidence: "O anunciante procura uma empresa para criar o site, integrar o e-commerce e desenvolver uma área de vendedores. Convidou os interessados a enviar mensagem privada no LinkedIn.",
  source: "https://br.linkedin.com/jobs/view/designer-web-%2B-e-commerce-at-thierry-mabboux-4491654079",
  contact: "https://br.linkedin.com/in/thierrymabboux/pt",
  contactLabel: "Perfil do anunciante",
  note: "Fonte consultada em 01/12/2026. Confirme no anúncio se o projeto continua aberto.",
};
export const publishedRequests: Lead[] = [
  {name:"Lucas G.",network:"Workana",service:"Site institucional para clínica odontológica",state:"A verificar",date:"2026-12-01",
   evidence:"O comprador pediu um site responsivo para apresentar a equipe, os serviços, a localização e o contato da clínica.",
   source:"https://www.workana.com/pt/job/desenvolvimento-de-site-institucional-simples-para-clinica-odontologica",
   note:"Pedido publicado em 01/12. Consulte a disponibilidade e envie sua proposta pelo projeto."},
  {name:"Dra. Joyce",network:"99Freelas",service:"Página para agendamento de consultas",state:"A verificar",date:"2026-11-29",
   evidence:"A médica quer apresentar o atendimento e facilitar o agendamento pelo celular. Pediu valor total, prazo, exemplos e custos de hospedagem discriminados.",
   source:"https://www.99freelas.com.br/project/criacao-de-landing-page-para-apresentacao-profissional-e-agendamento-801822?fs=t",
   note:"A compradora indicou o chat do 99Freelas para conversar sobre o projeto."}
];
export function safeLink(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch { /* An incomplete URL is not a contact. */ }
  return "";
}
export function sourceKey(source: string) {
  const url = new URL(source);
  for (const key of Array.from(url.searchParams.keys())) {
    if (key.startsWith("utm_") || ["trackingId", "trk"].includes(key)) url.searchParams.delete(key);
  }
  return url.href.replace(/\/$/, "");
}
export function readLeads(raw: string | null): Lead[] {
  if (raw === null) return [...publishedRequests,initialLead];
  const records: unknown = JSON.parse(raw);
  if (!Array.isArray(records)) throw Error("Formato inválido");
  const saved=records.filter((r): r is Lead => r && !!safeLink(r.source) &&
    ["name","network","evidence"].every(k => typeof r[k] === "string") &&
    ["contact","contactLabel","date","note","service"].every(k => r[k] === undefined || typeof r[k] === "string") &&
    stages.includes(r.state));
  return mergeLeads(saved,publishedRequests);
}
export function mergeLeads(previous: Lead[], incoming: Lead[]) {
  const known = new Set(previous.map(r => sourceKey(r.source)));
  const fresh = incoming.filter(row => {
    const key = sourceKey(row.source);
    if (known.has(key)) return false;
    known.add(key);
    return true;
  });
  return [...fresh, ...previous];
}
export function brazilDate(d: Date) {
  return new Intl.DateTimeFormat("sv-SE", {timeZone: "America/Sao_Paulo"}).format(d);
}
export function searches(phrase: string, days: number, now: number): [string,string][] {
  const q = encodeURIComponent;
  const term = '"' + phrase.replaceAll('"', '').trim() + '"';
  const since = brazilDate(new Date(now - days * 86400000));
  const google = (domain: string) => "https://www.google.com/search?q=" +
    q("site:" + domain + " " + term) + "&tbs=qdr:" + (days === 1 ? "d" : days === 7 ? "w" : "m");
  const linkedinPeriod = days === 1 ? "past-24h" : days === 7 ? "past-week" : "past-month";
  return [
    ["LinkedIn", "https://www.linkedin.com/search/results/content/?keywords=" + q(phrase) + "&datePosted=" + q(JSON.stringify([linkedinPeriod]))],
    ["X / Twitter", "https://x.com/search?f=live&q=" + q(term + " lang:pt since:" + since)],
    ["Facebook", google("facebook.com")], ["Instagram", google("instagram.com")], ["Threads", google("threads.com")],
    ["YouTube", google("youtube.com/watch")],
    ["Bluesky", "https://bsky.app/search?q=" + q(term + " lang:pt since:" + since)],
  ];
}
type PublicPost = {uri?: string; author?: {did?: string; handle?: string; displayName?: string}; record?: {text?: string; createdAt?: string}};
export function candidate(post: PublicPost, since: number, now: number): Lead | null {
  const text = post?.record?.text;
  const created = Date.parse(post?.record?.createdAt ?? "");
  const match = /^at:\/\/(did:[^/]+)\/app\.bsky\.feed\.post\/([a-z0-9._~-]+)$/i.exec(post?.uri ?? "");
  if (!match?.[1] || match[1] !== post.author?.did || typeof text !== "string" ||
      !Number.isFinite(created) || created < since || created > now) return null;
  const t = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (!/\b(site|sites|website|landing page|loja virtual|e-commerce)\b/.test(t) ||
      !/(preciso|procur[oa]|indica|orcamento|busco|contratar|recomend|quem (faz|cria))/.test(t) ||
      /(se (voce )?precisa|precisa de um site\?|crio sites|criamos sites|faco sites|ofereco|meus servicos|trabalhe conosco|vaga clt|tutorial|estou aprendendo)/.test(t)) return null;
  const profile = "https://bsky.app/profile/" + encodeURIComponent(match[1]);
  return {name: post.author.displayName || post.author.handle || match[1], network: "Bluesky",
    state: "A verificar", evidence: text, date: brazilDate(new Date(created)), contact: profile,
    contactLabel: "Perfil do autor", source: profile + "/post/" + match[2],
    note: "Resultado por palavras-chave. Confira o contexto e a disponibilidade na publicação."};
}
export async function searchBluesky(query: string, days: number) {
  const now = Date.now(), since = now - days * 86400000;
  const params = new URLSearchParams({q: query, lang: "pt", sort: "latest", limit: "70", since: new Date(since).toISOString()});
  const result = await fetch("https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?" + params,
    {credentials: "omit", signal: AbortSignal.timeout(12000)});
  if (!result.ok) throw Error("Serviço indisponível");
  const data = await result.json();
  if (!Array.isArray(data.posts)) throw Error("Resposta inválida");
  const leads = data.posts.map((post: PublicPost) => candidate(post, since, now)).filter((r: Lead | null): r is Lead => !!r) as Lead[];
  return {examined: data.posts.length as number, leads};
}
