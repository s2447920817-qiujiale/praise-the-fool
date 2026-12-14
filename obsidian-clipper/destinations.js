async function allow(origin){
  if(!await chrome.permissions.request({origins:[origin+'/*']})) throw Error('未授权连接目标服务。')
}
async function saveLocal({file,content}){
  const base=value('endpoint'), secret=value('apiKey')
  if(!secret) throw Error('请填写 Obsidian Local REST API 密钥。')
  if(!['http://127.0.0.1:27123','https://127.0.0.1:27124'].includes(base)) throw Error('无效地址')
  await allow(new URL(base).origin.replace(/:\d+$/,''))
  const send=(path,method='GET',body,type='text/markdown')=>fetch(base+'/vault/'+path.split('/').map(encodeURIComponent).join('/'),{
    method,body,headers:{Authorization:'Bearer '+secret,'Content-Type':type},redirect:'error',signal:AbortSignal.timeout(15000)
  })
  const check=await send(file+'.md')
  if(check.ok) throw Error('已存在同名笔记，请修改文件名。')
  if(check.status!==404) throw Error('检查笔记失败 HTTP '+check.status)
  const urls=[...new Set(Array.from(content.matchAll(/!\[[^\]]*\]\((https:\/\/[^\s)]+)\)/g),m=>m[1]))]
  let saved=0
  if(el('images').checked){
    const folder=file.split('/').slice(0,-1).join('/')
    const batch=crypto.randomUUID().slice(0,12)
    for(const [i,url] of urls.slice(0,30).entries()){
      say('正在处理图片 '+(i+1)+' / '+Math.min(30,urls.length))
      try{
        const r=await fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)})
        const type=r.headers.get('Content-Type')?.split(';')[0]
        if(!r.ok || !/^image\/(png|jpeg|webp|gif|avif)$/.test(type) || Number(r.headers.get('content-length'))>10485760) continue
        const data=await r.blob()
        if(data.size>10485760) continue
        const rel='assets/'+batch+'-'+i+'.'+type.split('/')[1]
        if((await send([folder,rel].filter(Boolean).join('/'),'PUT',data,type)).ok){
          content=content.replaceAll(']('+url+')',']('+rel+')')
          saved++
        }
      } catch { /* Preserve unavailable links. */ }
    }
  }
  const write=await send(file+'.md','PUT',content)
  if(!write.ok) throw Error('写入失败 HTTP '+write.status+'，已上传图片 '+saved+' 张')
  say('已写入 '+file+'.md'+(el('images').checked?' · 图片本地化 '+saved+'/'+urls.length:''))
}
async function saveWiki({content}){
  const space=value('space'), parent=value('parent'), token=value('token')
  if(!/^\d+$/.test(space)||!token) throw Error('请填写知识空间数字 ID 和用户令牌。')
  if(!confirm('将当前笔记全文和来源网址发送至飞书空间 '+space+'？')) return
  await allow('https://open.feishu.cn')
  async function post(path,body){
    const r=await fetch('https://open.feishu.cn/open-apis/'+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
    const result=await r.json()
    if(!r.ok || result.code!==0) throw Error(result.msg || 'HTTP '+r.status)
    return result.data
  }
  const {node}=await post('wiki/v2/spaces/'+space+'/nodes',{obj_type:'docx',node_type:'origin',title:value('title')||'拾页',...(parent?{parent_node_token:parent}:{})})
  try{
    const id=encodeURIComponent(node.obj_token)
    const lines=content.match(/[^\n]{1,800}/gu)||[]
    for(let i=0;i<lines.length;i+=30){
      say('正在写入飞书文档 '+i+' / '+lines.length)
      const children=lines.slice(i,i+30).map(text=>({block_type:2,text:{elements:[{text_run:{content:text}}]}}))
      await post('docx/v1/documents/'+id+'/blocks/'+id+'/children?document_revision_id=-1',{children,index:-1})
      if(i+30<lines.length) await new Promise(r=>setTimeout(r,400))
    }
    say('已写入飞书知识库，请在指定节点查看。')
  }catch(e){throw Error('飞书已建文档，正文未写完，请先检查再重试。'+e.message)}
}
