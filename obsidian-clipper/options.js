let list=[],current,login
function show(){
  el('restBox').hidden=value('target')!=='rest'
  el('wikiBox').hidden=value('target')!=='wiki'
}
async function load(id){
  current=list.find(p=>p.id===id)
  const key='login:'+id
  const state=await chrome.storage.session.get([key,'apiKey','token'])
  login=state[key]||(id==='default'?{apiKey:state.apiKey,token:state.token}:{})
  populate(list,current)
  fill({...current,...login})
  el('name').value=current.name
  show()
}
async function save(){
  const p={id:current.id,name:value('name')||'我的配置'}
  for(const k of prefKeys) p[k]=el(k).type==='checkbox'?el(k).checked:value(k)
  const manuallyChanged=value('token')!==(login.token||'')
  login={...login,apiKey:value('apiKey'),secret:value('secret'),token:value('token')}
  if(manuallyChanged||current.appId!==p.appId){
    login.expiry=0
    login.renew=''
    if(!manuallyChanged) login.token=''
  }
  list=list.map(x=>x.id===p.id?p:x)
  current=p
  await chrome.storage.local.set({profiles:list,active:p.id})
  await chrome.storage.session.set({['login:'+p.id]:login})
  el('token').value=login.token
  populate(list,p)
  say('已保存 · '+p.name)
}
function click(id,fn){
  el(id).onclick=async()=>{el(id).disabled=true;try{await fn()}catch(e){say(e.message)}finally{el(id).disabled=false}}
}
el('target').onchange=show
el('profiles').onchange=()=>load(value('profiles'))
click('save',save)
click('new',async()=>{
  const id=crypto.randomUUID()
  list.push({id,name:'新配置'})
  await load(id)
  el('name').select()
})
click('delete',async()=>{
  if(list.length<2) return say('请保留一套配置。')
  if(!confirm('删除配置「'+current.name+'」？不会删除笔记。'))return
  await chrome.storage.session.remove('login:'+current.id)
  list=list.filter(p=>p.id!==current.id)
  await load(list[0].id)
  await save()
})
click('ping',async()=>{
  if(!value('apiKey'))throw Error('请先填写 API Key。')
  await allow(new URL(value('endpoint')).protocol+'//127.0.0.1')
  const res=await fetch(value('endpoint')+'/vault/',{headers:{Authorization:'Bearer '+value('apiKey')},redirect:'error',signal:AbortSignal.timeout(5000)})
  say(res.ok?'连接成功，已通过仓库认证。':'连接失败 HTTP '+res.status)
})
el('callback').value=chrome.identity.getRedirectURL('feishu')
click('login',async()=>{
  if(!value('appId')||!value('secret')) throw Error('请填写应用 ID 和密钥。')
  await allow(api)
  await save()
  const state=crypto.randomUUID(),redirect_uri=value('callback'),verifier=crypto.randomUUID()+crypto.randomUUID()
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))
  const challenge=btoa(String.fromCharCode(...new Uint8Array(digest))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
  const params=new URLSearchParams({client_id:current.appId,redirect_uri,response_type:'code',state,scope:'offline_access wiki:wiki docx:document',code_challenge:challenge,code_challenge_method:'S256'})
  const ret=new URL(await chrome.identity.launchWebAuthFlow({url:'https://accounts.feishu.cn/open-apis/authen/v1/authorize?'+params,interactive:true}))
  if(!ret.href.startsWith(redirect_uri+'?')||ret.searchParams.get('state')!==state||!ret.searchParams.get('code'))throw Error('回调校验失败或授权已取消。')
  login=await exchange(current,{secret:value('secret'),apiKey:value('apiKey')},{grant_type:'authorization_code',code:ret.searchParams.get('code'),redirect_uri,code_verifier:verifier})
  el('token').value=login.token
  say('飞书授权成功。')
})
click('logout',async()=>{
  login={apiKey:value('apiKey')}
  el('token').value=el('secret').value=''
  await chrome.storage.session.set({['login:'+current.id]:login})
  await chrome.storage.session.remove('token')
  say('已移除本机飞书凭证。')
})
async function wikiGet(path){
  await allow(api)
  await save()
  const data=await requestJson('/open-apis/wiki/v2/'+path,await wikiAuth(current,login))
  login=(await chrome.storage.session.get('login:'+current.id))['login:'+current.id]
  el('token').value=login.token
  return data
}
click('spaces',async()=>{
  const data=await wikiGet('spaces?page_size=50')
  el('list').replaceChildren(new Option('选择空间',''),...(data.items||[]).map(x=>new Option(x.name,x.space_id)))
  say('已取得 '+(data.items?.length||0)+' 个空间。')
})
el('list').onchange=()=>{el('space').value=value('list');el('parent').value=''}
click('locate',async()=>{
  const link=new URL(value('wikiUrl'))
  const node=link.pathname.match(/^\/wiki\/([a-zA-Z0-9_-]+)/)?.[1]
  if(!node||!link.hostname.endsWith('.feishu.cn'))throw Error('请粘贴飞书知识库 /wiki/ 链接。')
  const r=await wikiGet('spaces/get_node?token='+encodeURIComponent(node))
  el('space').value=r.node.space_id
  el('parent').value=r.node.node_token
  say('已定位到 '+r.node.title+'，请保存配置。')
})
async function init(){
  const data=await profiles()
  list=data.list
  await load(data.current.id)
  login=data.login
  fill({...current,...login})
  for(const script of await chrome.scripting.getRegisteredContentScripts()){
    if(!script.id.startsWith('marks-'))continue
    const b=document.createElement('button')
    b.textContent='停用 '+script.matches[0]
    b.onclick=async()=>{
      await chrome.scripting.unregisterContentScripts({ids:[script.id]})
      await chrome.permissions.remove({origins:script.matches})
      b.remove()
      say('已停用，刷新站点后生效。')
    }
    el('sites').append(b)
  }
}
init().catch(e=>say(e.message))
