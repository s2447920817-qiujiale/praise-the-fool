// Runs in the active tab's isolated world. Keep dependencies inside the function.
async function extractPage(scroll = false) {
  function urlOf(raw) {
    if (!raw) return ''
    try {
      const url = new URL(raw, document.baseURI)
      if (/^https?:$/.test(url.protocol)) return url.href.replaceAll('(', '%28').replaceAll(')', '%29')
    } catch {}
    return ''
  }
  const warnings=new Set(), assets=new Map()
  const skipped='aside,nav,footer,[role=navigation],[hidden],[aria-hidden=true],.recommend-list,.comment-list,.related-posts'
  function picture(node) {
    let raw=node.getAttribute('data-original') || node.getAttribute('data-src') || node.currentSrc || node.getAttribute('src') || ''
    const alt=(node.alt||'').replace(/[\[\]\n]/g,'')
    if(node.localName==='canvas'||raw.startsWith('blob:')||raw.startsWith('data:image/')){
      try{
        const canvas=node.localName==='canvas'?node:document.createElement('canvas')
        if(node!==canvas){
          if(!node.naturalWidth || node.naturalWidth*node.naturalHeight>8000000) throw Error()
          canvas.width=node.naturalWidth
          canvas.height=node.naturalHeight
          canvas.getContext('2d').drawImage(node,0,0)
        }
        if(!canvas.width||!canvas.height||canvas.width*canvas.height>8000000) throw Error()
        if(!assets.has(raw||node)){
          const data=canvas.toDataURL('image/png')
          if(data.length>4000000||assets.size>=6) throw Error()
          assets.set(raw||node,{data,id:'shiye-asset-'+(assets.size+1)})
        }
        return '!['+alt+']('+assets.get(raw||node).id+')'
      }catch{
        warnings.add('有内嵌图或画板无法读取')
        return '【图片未提取：'+(alt||'内嵌图')+'】'
      }
    }
    const src=urlOf(raw)
    return src?'!['+alt+']('+src+')':''
  }
  function render(node) {
    if (node.nodeType === 3) return node.data.replace(/\s+/g, ' ').replace(/([\\*`[\]<>])/g, '\\$1')
    if (node.nodeType !== 1 || node.matches('script,style,noscript,nav,footer,aside,form,button,svg,iframe,[hidden],[aria-hidden=true]')) return ''
    if(node.matches(skipped)) return ''
    const tag = node.localName
    if (tag === 'br') return '\n'
    if (tag === 'pre') {
      const fence = '`'.repeat(Math.max(3, ...(node.textContent.match(/`+/g) || []).map(x => x.length + 1)))
      return '\n\n' + fence + '\n' + node.textContent + '\n' + fence + '\n\n'
    }
    if(tag==='img'||tag==='canvas') return picture(node)
    const inner = Array.from(node.childNodes, render).join('')
    const text = inner.trim()
    if (!text) return inner
    if(node.matches('[data-block-type="callout"],.callout')) return '\n\n> [!note]\n> '+text.replaceAll('\n','\n> ')+'\n\n'
    if(node.matches('[data-block-type^="heading"]')) return '\n\n'+'#'.repeat(Number(node.dataset.blockType.match(/[1-6]/)?.[0]||2))+' '+text+'\n\n'
    if (tag === 'mark') return '=='+text+'=='
    if (tag === 'em' || tag === 'i') return '*'+text+'*'
    if (tag === 'code') return '`'+text+'`'
    if (tag === 'table') {
      const rows=Array.from(node.rows,row=>Array.from(row.cells,cell=>cell.innerText.trim().replaceAll('|','&#124;').replaceAll('\n','<br>')))
      if (rows.length) {
        rows.splice(1,0,rows[0].map(()=> '---'))
        return '\n\n'+rows.map(row=>'| '+row.join(' | ')+' |').join('\n')+'\n\n'
      }
    }
    if (tag === 'a') {
      const href = urlOf(node.getAttribute('href'))
      if (href) return '[' + text + '](' + href + ')'
    }
    if (/^h[1-6]$/.test(tag)) return '\n\n' + '#'.repeat(Number(tag[1])) + ' ' + text + '\n\n'
    if (tag === 'li') return '\n' + (node.parentElement.localName === 'ol' ? '1. ' : '- ') + text
    if (tag === 'blockquote') return '\n\n> ' + text.replaceAll('\n', '\n> ') + '\n\n'
    if (/^(p|div|section|article|main|ul|ol|figure|tr)$/.test(tag)) return '\n\n' + text + '\n\n'
    if (tag === 'strong' || tag === 'b') return '**' + text + '**'
    return inner
  }
  const host=location.hostname
  const matches=domain=>host===domain || host.endsWith('.'+domain)
  const sources=[
    ['微信','mp.weixin.qq.com','#js_content','#activity-name','#js_name'],
    ['知乎','zhihu.com','.Post-RichTextContainer,.AnswerItem .RichContent-inner,.RichText.ztext','.Post-Title,.QuestionHeader-title','.AuthorInfo-name'],
    ['小红书','xiaohongshu.com','.note-content,#detail-desc','#detail-title','.author-wrapper .name'],
    ['飞书','feishu.cn','.docx-content,.doc-content,.wiki-content,[data-page-id]','.doc-title,.page-title'],
    ['飞书','larksuite.com','.docx-content,.doc-content,.wiki-content,[data-page-id]','.doc-title,.page-title'],
    ['B 站','bilibili.com','#v_desc,.video-desc-container,.opus-module-content','h1','.up-name'],
    ['YouTube','youtube.com','ytd-watch-metadata #description-inline-expander,#description-inline-expander,ytd-watch-metadata #description','h1.ytd-watch-metadata','#owner #channel-name'],
    ['Reddit','reddit.com','shreddit-post,.Post','h1'],
    ['X','x.com','article[data-testid=tweet]','[data-testid=twitterArticleTitle]','[data-testid=User-Name]'],
    ['X','twitter.com','article[data-testid=tweet]','[data-testid=twitterArticleTitle]','[data-testid=User-Name]']
  ]
  const [site,,selector,heading,byline]=sources.find(row=>matches(row[1])) || ['网页']
  const pick=q=>q && document.querySelector(q)
  const label=q=>pick(q)?.textContent.trim() || ''
  const meta=key=>pick('meta[property="'+key+'"],meta[name="'+key+'"]')?.content || ''
  const range=window.getSelection()
  let selection=range?.toString().trim()||''
  if(range?.rangeCount && !range.isCollapsed){
    const fragment=range.getRangeAt(0).cloneContents()
    selection=Array.from(fragment.childNodes,render).join('').replace(/\n{3,}/g,'\n\n').trim()||selection
  }
  const url=location.href
  const videoId=site==='B 站' && location.pathname.match(/^\/video\/(BV[a-zA-Z0-9]+|av\d+)(?:\/|$)/i)?.[1]
  if(videoId){
    const capturedAt=new Date()
    const part=Number(new URL(url).searchParams.get('p')||1)
    if(!Number.isSafeInteger(part)||part<1)return {error:'分 P 编号无效，请刷新视频页。'}
    const idQuery=/^av/i.test(videoId)?{aid:videoId.slice(2)}:{bvid:videoId}
    const sameVideo=d=>d && (idQuery.aid?String(d.aid)===idQuery.aid:d.bvid===videoId)
    const fields=[
      ['views','view','播放','.view-text,.video-info-detail-list .view'],
      ['danmaku','danmaku','弹幕','.dm-text,.danmaku-text,.video-info-detail-list .dm'],
      ['likes','like','点赞','.video-like-info,.like-info,.video-like .video-toolbar-item-text'],
      ['coins','coin','投币','.video-coin-info,.coin-info,.video-coin .video-toolbar-item-text'],
      ['collects','favorite','收藏','.video-fav-info,.collect-info,.video-fav .video-toolbar-item-text'],
      ['shares','share','转发','.video-share-info,.share-info,.video-share .video-toolbar-item-text'],
      ['comments','reply','评论','.total-reply,.reply-header .total,.reply-header .count,.comments .count']
    ]
    const snapshot=Object.fromEntries(fields.map(([key,,,selector])=>{
      const n=pick(selector)
      const text=(n?.getAttribute('title')||n?.textContent||'').replaceAll(',','')
      const m=text.match(/(\d+(?:\.\d+)?)\s*([万亿]?)/)
      return [key,m&&{value:Math.round(Number(m[1])*({万:1e4,亿:1e8}[m[2]]||1)),approx:!!m[2]}]
    }))
    const deadline=Date.now()+14500
    async function json(address,credentials='omit'){
      const remaining=deadline-Date.now()
      if(remaining<50)throw Error('timeout')
      const r=await fetch(address,{credentials,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(Math.min(4500,remaining))})
      if(!r.ok)throw Error('HTTP '+r.status)
      return r.json()
    }
    async function api(path,params){
      const r=await json('https://api.bilibili.com/x/'+path+'?'+new URLSearchParams(params),'include')
      if(r.code!==0||!r.data)throw Error('视频数据暂不可用')
      return r.data
    }
    const view=await api('web-interface/view',idQuery).catch(()=>null)
    const info=sameVideo(view)?view:null
    const pageInfo=info?.pages?.find(p=>Number(p.page)===part)
    const cid=Number(pageInfo?.cid||(part===1?info?.cid:0))||null
    if(info?.pages?.length&&!pageInfo)return {error:'找不到当前分 P，请刷新后重新提取。'}
    const stats={},values=[],fallback=[]
    for(const [key,prop,name] of fields){
      const raw=info?.stat?.[prop]
      const live=Number.isSafeInteger(raw)&&raw>=0
      const dom=snapshot[key]
      if(live||dom)stats[key]=live?raw:dom.value
      if(!live&&dom)fallback.push(name)
      values.push(live?String(raw):dom?(dom.approx?'约 ':'')+dom.value:'未获取')
    }
    const missing=fields.filter(([k])=>!(k in stats)).map(f=>f[2])
    if(missing.length)warnings.add('未获取：'+missing.join('、'))
    const cleanUrl='https://www.bilibili.com/video/'+(info?.bvid||videoId)+'/'+(part===1?'':'?p='+part)
    const player=new URLSearchParams({...idQuery,p:part,autoplay:0})
    if(cid)player.set('cid',cid)
    const clock=t=>{
      const n=Math.max(0,Math.floor(t||0))
      return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':')
    }
    let captions='',source='',trackCount=0,playerOK=false
    const tried=new Set()
    async function tryTracks(tracks){
      const rank=t=>({'zh-CN':0,'zh-Hans':0,'zh-TW':1,'zh-Hant':1,'ai-zh':2}[t.lan]??(/^zh/.test(t.lan)?1:3))
      for(const t of [...(tracks||[])].sort((a,b)=>rank(a)-rank(b))){
        if(captions||Date.now()>=deadline)break
        if(!t.subtitle_url||tried.has(t.subtitle_url))continue
        if(t.cid&&Number(t.cid)!==cid)continue
        tried.add(t.subtitle_url)
        try{
          const address=new URL(t.subtitle_url,'https://www.bilibili.com/')
          if(!/(^|\.)(hdslb\.com|bilibili\.com|bilivideo\.com|biliapi\.net)$/.test(address.hostname))continue
          if(address.searchParams.has('cid')&&Number(address.searchParams.get('cid'))!==cid)continue
          address.protocol='https:'
          trackCount++
          const result=await json(address.href)
          const rows=result.body?.filter(row=>typeof row.content==='string'&&row.content.trim())
          if(!rows?.length)continue
          captions=rows.map(row=>clock(row.from)+'　'+row.content.trim()).join('\n\n')
          source=t.lan_doc||t.lan||'平台字幕'
        }catch{}
      }
    }
    if(cid&&info?.aid){
      for(const path of ['player/v2','player/wbi/v2']){
        if(captions)break
        try{
          const data=await api(path,{aid:info.aid,bvid:info.bvid,cid})
          if(Number(data.cid)!==cid||(data.aid&&Number(data.aid)!==Number(info.aid)))continue
          playerOK=true
          await tryTracks(data.subtitle?.subtitles)
        }catch{}
      }
      if(!captions&&Number(info.cid)===cid)await tryTracks(info.subtitle?.list)
    }
    if(!captions){
      const track=Array.from(pick('video')?.textTracks||[]).find(t=>['subtitles','captions'].includes(t.kind)&&t.cues?.length)
      if(track){
        captions=Array.from(track.cues,c=>clock(c.startTime)+'　'+c.text).join('\n\n')
        source='播放器字幕轨'
      }else{
        captions=Array.from(document.querySelectorAll('.bpx-player-subtitle-panel-text,.subtitle-item-text,.bpx-player-subtitle-panel .subtitle-item .text'),n=>n.textContent.trim()).filter(Boolean).join('\n\n')
        if(captions)source='页面已加载部分'
      }
    }
    if(location.href!==url)return {error:'视频或分 P 已切换，请重新提取。'}
    if(!captions)warnings.add(trackCount?'字幕文件读取失败，请展开字幕列表后重试':playerOK?'当前分 P 没有可读取的字幕，请检查登录和字幕列表':'字幕接口未返回可用数据，请稍后重试')
    const title=info?.title||label('h1')||document.title
    const description=info?.desc||label('#v_desc,.video-desc-container')||meta('description')
    const author=info?.owner?.name||label('.up-name')
    const published=info?.pubdate?new Date(info.pubdate*1000).toISOString():meta('article:published_time')
    const article=[
      '[打开 B 站视频]('+cleanUrl+')'+(info?.pages?.length>1?' · P'+part+' '+pageInfo.part:''),
      '<iframe src="https://player.bilibili.com/player.html?'+player+'" width="100%" height="360" allowfullscreen></iframe>',
      '## 视频数据',
      '采集时间：'+capturedAt.toLocaleString('zh-CN',{hour12:false,timeZoneName:'short'})+' · 全稿统计',
      '| '+fields.map(f=>f[2]).join(' | ')+' |\n|'+fields.map(()=> ' ---: ').join('|')+'|\n| '+values.join(' | ')+' |',
      fallback.length?'页面读数：'+fallback.join('、'):'',
      description?'## 视频简介\n\n'+description:'',
      captions?'## 视频字幕 · '+source+'\n\n'+captions:''
    ].filter(Boolean).join('\n\n')
    return {site,url,sourceUrl:cleanUrl,title,author,published,description,selection,article,keywords:[...document.querySelectorAll('.tag-link')].map(n=>n.textContent.trim()).filter(Boolean),assets:[],warnings:[...warnings],stats,
      video:{bvid:info?.bvid||idQuery.bvid,cid,part,captured_at:capturedAt.toISOString(),subtitle:source||'未获取',page_counts:fallback},counterText:fields.map((f,i)=>f[2]+' '+values[i]).join(' · '),captionCount:captions?captions.split('\n\n').length:0}
  }
  const answer=site==='知乎'&&location.pathname.match(/\/answer\/(\d+)/)?.[1]
  let answerNode
  function generic(){
    const blocks=[...document.querySelectorAll('article,main,[role=main],.post-content,.entry-content,[itemprop=articleBody]')].filter(n=>!n.closest(skipped))
    const weight=n=>{
      const size=n.textContent.trim().length
      const links=Array.from(n.querySelectorAll('a'),a=>a.textContent.length).reduce((a,b)=>a+b,0)
      return (size-links+Math.min(n.querySelectorAll('p').length,40)*20+1)*(n.matches('article,.post-content,.entry-content,[itemprop=articleBody]')?1.6:1)
    }
    return blocks.map(n=>[weight(n),n]).sort((a,b)=>b[0]-a[0])[0]?.[1]||document.body
  }
  function rootOfPage(){
    if(answer){
      answerNode=Array.from(document.querySelectorAll('.AnswerItem,[itemprop=acceptedAnswer],[itemprop=suggestedAnswer]')).find(n=>
        n.dataset.id===answer || n.dataset.answerId===answer || Array.from(n.querySelectorAll('meta[itemprop=url],a[href*="/answer/"]')).some(a=>{
          if(a.closest('.RichContent-inner,.RichText'))return false
          try{return new URL(a.content||a.href,url).pathname.endsWith('/answer/'+answer)}catch{return false}
        }))
      return answerNode?.querySelector('.RichContent-inner,.RichText')||null
    }
    if(site==='知乎'&&/^\/question\/\d+\/?$/.test(location.pathname)) return pick('.QuestionRichText,.QuestionHeader-detail')||pick('.QuestionHeader-title')
    if(site==='小红书') return pick('.note-detail-mask .note-content,#noteContainer .note-content,[role=dialog] #detail-desc')||pick(selector)||generic()
    if(site==='Reddit') return pick('shreddit-post [slot=text-body],shreddit-post [id$="-post-rtjson-content"]')||pick(selector)||generic()
    if (site==='X') {
      const id=location.pathname.match(/status\/(\d+)/)?.[1]
      const target=id && pick('a[href$="/status/'+id+'"] time')
      if (target) return target.closest('article')
    }
    return pick(selector)||generic()
  }
  if(!rootOfPage()) return {error:'目标内容尚未加载，请展开指定回答或正文再试。'}
  function read(){
    const root=rootOfPage()
    let content=render(root).replace(/\n{3,}/g,'\n\n').trim() || root.innerText?.trim() || ''
    if(site==='知乎'&&!answer){
      const cover=urlOf(meta('og:image'))
      if(cover&&location.pathname.startsWith('/p/')&&!content.includes(cover))content='![封面]('+cover+')\n\n'+content
    }
    if(site==='小红书'){
      const scope=root.closest('#noteContainer,.note-detail-mask,[role=dialog],.note-container,article')||root.parentElement
      const imgs=Array.from(scope.querySelectorAll('.note-slider-img,.swiper-slide img')).filter(n=>!n.closest(skipped))
      for(const img of imgs){
        const md=picture(img)
        if(md&&!content.includes(md.slice(md.indexOf('](')))) content+='\n\n'+md
      }
    }
    if(site==='YouTube'){
      let captions=Array.from(document.querySelectorAll('ytd-transcript-segment-renderer .segment-text,.bpx-player-subtitle-panel-text,.subtitle-item-text'),e=>e.innerText).join('\n')
      if(!captions){
        const track=Array.from(pick('video')?.textTracks||[]).find(t=>t.cues?.length)
        if(track)captions=Array.from(track.cues,c=>c.text).join('\n')
      }
      if(!captions) warnings.add('未读取到字幕，可展开字幕列表后重试')
      const video=new URL(url).searchParams.get('v')
      const stats=Array.from(document.querySelectorAll('.view-text,.like-info,.coin-info,#info-container #info span'),e=>e.innerText.trim()).filter(Boolean)
      const embed=video && /^[\w-]+$/.test(video)?'https://www.youtube.com/embed/'+video:''
      content='[打开视频]('+url+')\n\n'+(embed?'<iframe src="'+embed+'" width="100%" height="360" allowfullscreen></iframe>\n\n':'')+stats.join(' · ')+'\n\n'+content+(captions?'\n\n## 已加载字幕\n\n'+captions:'')
    }
    return content.replace(/\n[ \t]+\n/g,'\n\n').replace(/\n{3,}/g,'\n\n').trim()
  }
  const title=label(heading)||meta('og:title')||document.title
  const author=answerNode?.querySelector('.AuthorInfo-name')?.textContent.trim()||label(byline)||meta('author')||meta('article:author')
  const published=meta('article:published_time')||pick('time')?.dateTime||label('#publish_time')
  const keywords=[...new Set([...(meta('keywords')||'').split(/[,，]/),...Array.from(document.querySelectorAll('meta[property="article:tag"],a[rel=tag],.tag-item,.topic-tag,#hash-tag'),n=>n.content||n.textContent)].map(t=>t.trim().replace(/^#/,'')).filter(t=>t&&t.length<30))].slice(0,15)
  const stats={}
  for(const [name,q] of Object.entries({views:'.view-text,[itemprop=interactionCount]',likes:'.like-info,.like-wrapper .count,[data-testid=like]',collects:'.collect-wrapper .count,.collect-info',comments:'.chat-wrapper .count,[data-testid=reply]',shares:'[data-testid=retweet]',coins:'.coin-info'})){
    const n=pick(q),m=(n?.content||n?.textContent||'').replaceAll(',','').match(/([\d.]+)\s*([万亿KkMm]?)/)
    if(m&&isFinite(Number(m[1]))) stats[name]=Math.round(Number(m[1])*({万:10000,亿:1e8,K:1000,M:1e6}[m[2].toUpperCase()]||1))
  }
  const pack=article=>({site,url,title,selection,author,published,article,keywords,stats,description:meta('description')||meta('og:description'),modified:meta('article:modified_time'),assets:[...assets.values()],warnings:[...warnings]})
  const segments=new Map(), order=[]
  function remember(key,text){
    if(!segments.has(key)) order.push(key)
    if(text) segments.set(key,text)
  }
  function collect(){
    if(site==='飞书') for(const block of rootOfPage().querySelectorAll('[data-block-id]')){
      if(!block.querySelector('[data-block-id]')) remember(block.dataset.blockId,render(block).trim())
      else{
        const own=block.cloneNode(true)
        own.querySelectorAll('[data-block-id]').forEach(n=>n.remove())
        const text=render(own).trim()
        if(text) remember(block.dataset.blockId,text)
      }
    }
    if(site==='X') for(const post of document.querySelectorAll('article[data-testid=tweet]')){
      const href=post.querySelector('a[href*="/status/"] time')?.closest('a')?.href
      const account=post.querySelector('[data-testid=User-Name] a')?.pathname
      if(href && account && location.pathname.toLowerCase().startsWith(account.toLowerCase()+'/status/')) remember(href,render(post).trim())
    }
  }
  if(scroll){
    let box=rootOfPage()
    while(box && !(box.scrollHeight>box.clientHeight+20 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box=box.parentElement
    box=box||document.scrollingElement
    const start=box.scrollTop
    try{
      box.scrollTop=0
      for(let i=0;i<50;i++){
        await new Promise(done=>setTimeout(done,230))
        if(location.href!==url) throw Error('网址已变化')
        collect()
        if(box.scrollTop+box.clientHeight>=box.scrollHeight-2) break
        box.scrollTop+=Math.max(250,Math.round(box.clientHeight*.8))
      }
      if(box.scrollTop+box.clientHeight<box.scrollHeight-2) warnings.add('未到页尾，请核对全文')
      if(site==='X'&&segments.size>1) warnings.add('同作者内容可能含其他帖子')
      const article=segments.size?order.map(k=>segments.get(k)).filter(Boolean).join('\n\n'):read()
      return pack(article)
    } finally {box.scrollTop=start}
  }
  return pack(read())
}
