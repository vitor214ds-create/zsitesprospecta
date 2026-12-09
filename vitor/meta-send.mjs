// A separate short-lived process lets the synchronous queue checkpoint its state before dispatch.
let input='';for await(const piece of process.stdin)input+=piece;
const {line,body}=JSON.parse(input);
try{
 const r=await fetch('https://graph.facebook.com/'+process.env.META_VERSION+'/'+line+'/messages',{method:'POST',headers:{Authorization:'Bearer '+process.env.META_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
 const j=await r.json();
 if(r.ok&&j.messages?.[0]?.id)console.log(JSON.stringify({result:'aceita',wamid:j.messages[0].id}));
 else if(r.status>=400&&r.status<500)console.log(JSON.stringify({result:'falha',error:j.error?.message||'Meta recusou a mensagem'}));
 else console.log('{"result":"incerta"}');
}catch{console.log('{"result":"incerta"}');}
