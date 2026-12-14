const el = id => document.getElementById(id)
const say = text => { el('status').textContent = text }
const value = id => el(id).value.trim()
let page, drafts = {}

function clean(name) {
  return name.replace(/[\\/:*?"<>|#^[\]\x00-\x1f]/g, ' ').trim().replace(/[. ]+$/, '')
}
let tabId, quotes=[], recent=[]
const words=s=>s.split(/[\s,，]+/).map(t=>t.replace(/^#+/,'')).filter(Boolean)
const tags=()=>[...new Set(words(value('tags')))].filter(t=>!words(value('blocked')).includes(t))
function note() {
  const title=value('title')||'未命名'
  const name=Array.from(clean(value('filename')||title)).slice(0,65).join('')||'未命名'
  const file=[...value('folder').split('/').map(clean).filter(Boolean),...(el('bundle').checked?[name]:[]),name].join('/')
  const attrs={title,source:page?.url,author:value('author'),published:value('published'),created:new Date().toISOString(),tags:tags(),status:value('reading')}
  const yaml=Object.entries(attrs).filter(([,v])=>v&&v.length).map(([k,v])=>k+': '+JSON.stringify(v)).join('\n')
  const head=el('meta').checked?'---\n'+yaml+'\n---\n\n':''
  const content=head+'# '+title+'\n\n'+value('body')+'\n'+(!head&&page?'\n来源：<'+page.url+'>\n':'')
  return {file,content}
}
function preview(){
  const key=value('mode')
  el('body').value=drafts[key]??page[key]??''
  say(value('body')?'已提取 '+value('body').length+' 字符 · 本页高亮 '+quotes.length+' 条':'暂无内容，可选择文字或滚动提取。')
}
async function refreshQuotes(action){
  quotes=await updateMarks(tabId,action,page.url)
  page.quotes=quotes.map(q=>'> '+q.replaceAll('\n','\n> ')).join('\n\n')
  delete drafts.quotes
  el('mode').querySelector('[value=quotes]').textContent='本页高亮 ('+quotes.length+')'
}
async function loadPage(scroll=false) {
  if(Object.keys(drafts).length && !confirm('重新提取会替换已编辑的正文，是否继续？')) return
  for(const id of ['retry','scroll','mode','body','save','add','insert','clear']) el(id).disabled=true
  say(scroll?'正在滚动提取，请保持弹窗打开…':'正在读取网页…')
  let timer
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
    if(!/^https?:/.test(tab?.url||'')) throw Error('请在普通网页使用，浏览器内部页不支持剪藏。')
    const [{result}]=await Promise.race([
      chrome.scripting.executeScript({target:{tabId:tab.id},func:extractPage,args:[scroll]}),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('提取超时，请重试。')),20000)})
    ])
    if(!result) throw Error('未返回内容，请刷新网页再试。')
    const first=page?.url!==result.url
    page=result
    tabId=tab.id
    drafts={}
    if(first){
      el('title').value=page.title
      el('author').value=page.author
      el('published').value=page.published
      const host=new URL(page.url).hostname
      const auto=value('rules').split('\n').flatMap(line=>{
        const [domain,...list]=words(line)
        return domain && (host===domain || host.endsWith('.'+domain)) ? list : []
      })
      el('tags').value=auto.join(' ')
      el('tags').value=tags().join(' ')
    }
    el('site').textContent=page.site
    el('mode').querySelector('[value=selection]').disabled=!page.selection
    el('mode').value=!scroll&&page.selection?'selection':'article'
    await refreshQuotes('read')
    preview()
  } catch(e){say('提取失败：'+e.message)}
  finally{
    clearTimeout(timer)
    for(const id of ['retry','scroll','body','save']) el(id).disabled=false
    for(const id of ['mode','add','insert','clear']) el(id).disabled=!page
  }
}
el('retry').onclick=()=>loadPage()
el('scroll').onclick=()=>loadPage(true)
el('mode').onchange=preview
el('body').oninput=()=>{drafts[value('mode')]=el('body').value}
for(const id of ['add','insert','clear']) el(id).onclick=async()=>{
  try{
    if(id==='insert'){
      if(!page.quotes) return say('请先在网页中选中文字并高亮。')
      el('body').value+='\n\n'+page.quotes
      el('body').oninput()
      return say('已附加到正文末尾。')
    }
    if(id==='clear'&&!confirm('清空这个网址的全部高亮？')) return
    await refreshQuotes(id)
    if(id==='add') el('mode').value='quotes'
    preview()
  }catch(e){say(e.message)}
}
function showTarget(){
  const t=value('target')
  el('restBox').hidden=t!=='rest'
  el('wikiBox').hidden=t!=='wiki'
  el('save').textContent={uri:'发送到 Obsidian',wiki:'发送到飞书',rest:'写入 Obsidian'}[t]
}
function showRecent(){
  el('recent').replaceChildren(...recent.map(tag=>{
    const b=document.createElement('button')
    b.textContent='#'+tag
    b.onclick=()=>{el('tags').value=[...new Set([...tags(),tag])].join(' ')}
    return b
  }))
}
async function init(){
  for(const [area,keys] of [[chrome.storage.local,['vault','folder','meta','bundle','rules','blocked','target','endpoint','images','space','parent']],[chrome.storage.session,['apiKey','token']]]){
    const saved=await area.get(keys)
    for(const key of keys){
      const input=el(key), prop=input.type==='checkbox'?'checked':'value'
      if(key in saved) input[prop]=saved[key]
      input.oninput=()=>{
        if(key==='target') showTarget()
        area.set({[key]:input[prop]}).catch(()=>say('设置保存失败。'))
      }
    }
  }
  recent=(await chrome.storage.local.get('recent')).recent||[]
  showRecent()
  showTarget()
  await loadPage()
}
for (const action of ['copy','download','save']) {
  el(action).onclick = async () => {
    if (!value('body')) return say('请先提取或填写正文。')
    const {file, content} = note()
    el(action).disabled=true
    recent=[...new Set([...tags(),...recent])].slice(0,5)
    chrome.storage.local.set({recent})
    showRecent()
    try {
      if (action === 'copy') {
        await navigator.clipboard.writeText(content)
        return say('已复制 Markdown。')
      }
      if (action === 'download') {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([content], {type:'text/markdown;charset=utf-8'}))
        a.download = file.split('/').pop() + '.md'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 30000)
        return say('已请求下载，请检查浏览器下载列表。')
      }
      if(value('target')==='rest') return await saveLocal({file,content})
      if(value('target')==='wiki') return await saveWiki({file,content})
      const params = new URLSearchParams({file, content})
      if (value('vault')) params.set('vault', value('vault'))
      const url = 'obsidian://new?' + params.toString().replaceAll('+', '%20')
      if (url.length > 8000) {
        if (!confirm('长文将覆盖剪贴板并由 Obsidian 读取。也可以取消后下载 .md。是否继续？')) return
        await navigator.clipboard.writeText(content)
        params.delete('content')
        params.set('clipboard','true')
      }
      say('已请求打开 Obsidian，请在仓库中确认。')
      location.href = 'obsidian://new?' + params.toString().replaceAll('+', '%20')
    } catch (err) { say('操作失败，请尝试下载 .md。' + err.message) } finally { el(action).disabled=false }
  }
}

init().catch(e=>say(e.message))
