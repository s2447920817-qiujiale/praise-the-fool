from pathlib import Path
import subprocess,tempfile
base=Path(__file__).resolve().parent
source=(base/'extract.js').read_text()
test="""<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; img-src data:"><title>拾页测试</title><body><script>
(async()=>{
const results=[]
async function check(name,href,html,expected,scroll=false,select=false){
 const location=new URL(href)
"""+source+"""
 document.body.innerHTML=html
 if(select){const r=new Range();r.selectNodeContents(document.querySelector('article'));getSelection().removeAllRanges();getSelection().addRange(r)}
 const o=await extractPage(scroll)
 const actual=select?o.selection:o.article
 results.push([name,expected,actual,expected===actual?'通过':'差异'])
}
await check('普通正文','https://example.org','<article><p>正文</p></article>','正文')
await check('知乎多回答','https://www.zhihu.com/question/13/answer/22','<div class="AnswerItem" data-id="11"><a href="/question/13/answer/11"></a><div class="RichContent-inner">其他回答</div></div><div class="AnswerItem" data-id="22"><a href="/question/13/answer/22"></a><div class="RichContent-inner">目标回答</div></div>','目标回答')
await check('飞书嵌套块','https://test.feishu.cn/docx/abc','<div class="docx-content"><div data-block-id="a">父级正文<div data-block-id="b">子级正文</div></div></div>','父级正文\\n\\n子级正文',true)
await check('嵌入图片','https://example.org','<article>内容<img src="blob:https://example.org/test" alt="说明图"></article>','内容【图片未提取：说明图】')
await check('按选区剪藏','https://example.org','<article><b>重点</b>和<a href="https://example.org/">来源</a></article>','**重点**和[来源](https://example.org/)',false,true)
await check('小红书图集','https://www.xiaohongshu.com/explore/id','<div class="note-content">目标正文</div><div class="swiper-slide"><img src="https://example.org/a.png"></div><aside><div class="swiper-slide"><img src="https://example.org/other.png"></div></aside>','目标正文\\n\\n![](https://example.org/a.png)')
await check('推荐卡片在正文前','https://example.org','<aside><article>推荐卡片</article></aside><main><article>目标长文</article></main>','目标长文')
await check('微信正文','https://mp.weixin.qq.com/s/abc','<div id="js_content">目标正文</div><div>留言</div>','目标正文')
async function checkVideo(){
 const location=new URL('https://www.bilibili.com/video/BVexample123/?p=2')
 let mode='normal'
 const fetch=async address=>{
   if(mode==='offline')throw Error('offline')
   const link=new URL(address)
   const ok=data=>Response.json({code:0,data})
   if(link.pathname==='/x/web-interface/view')return ok({
     aid:123,bvid:'BVexample123',cid:111,title:'示例',pages:[{page:1,cid:111},{page:2,cid:222,part:'第二部分',duration:601}],
     stat:{view:10002,danmaku:0,like:12,coin:3,favorite:4,share:5,reply:6},
     subtitle:{list:[{subtitle_url:'https://i.example.hdslb.com/first'}]}
   })
   if(link.hostname==='api.bilibili.com'){
     if(link.pathname==='/x/v2/subtitle/web/view'&&mode==='directory'){
       const str=s=>Array.from(new TextEncoder().encode(s))
       const field=(k,b)=>[k*8+2,b.length,...b]
       const track=[...field(3,str('ai-zh')),...field(5,str('//i.example.hdslb.com/full'))]
       return new Response(Uint8Array.from(field(1,field(3,track))))
     }
     if(link.searchParams.get('cid')!=='222')throw Error('wrong cid')
     const make=(name,lan='zh-CN')=>({lan,subtitle_url:'https://i.example.hdslb.com/'+name})
     const variants={multi:[make('short'),make('long'),make('full','ai-zh')],short:[make('short')],gap:[make('gap')],long:[make('long')],directory:[make('short')],foreign:[make('bfs/ai_subtitle/prod/1232220'+'a'.repeat(32))],dupe:[make('dupe')]}
     if(variants[mode])return ok({cid:222,aid:123,subtitle:{subtitles:variants[mode]}})
     return ok({cid:mode==='wrong'?111:222,aid:123,subtitle:{subtitles:mode==='none'?[]:[
       {lan:'en',subtitle_url:'https://i.example.hdslb.com/en'},
       {lan:'zh-CN',subtitle_url:'//i.example.hdslb.com/second'}
     ]}})
   }
   const rows=Array.from({length:300},(_,i)=>({from:i*2,to:i*2+2,content:'模拟句'+i}))
   if(link.pathname==='/short')return Response.json({body:rows.slice(0,69)})
   if(link.pathname==='/long')return Response.json({body:[...rows,{from:800,to:802,content:'越界'}]})
   if(link.pathname==='/full')return Response.json({body:rows})
   if(link.pathname==='/gap')return Response.json({body:rows.filter((_,i)=>i<75||i>180)})
   if(link.pathname==='/dupe')return Response.json({body:[rows[0],...rows.reverse()]})
   return Response.json({body:[{from:62,content:link.pathname==='/second'?'测试字幕':'错误字幕'}]})
 }
"""+source+"""
 document.body.innerHTML='<h1>示例</h1><span class="video-like-info">1.2万</span>'
 const verify=(title,pass)=>results.push([title,true,pass,pass?'通过':'差异'])
 const v=await extractPage()
 verify('七项计数和零弹幕',JSON.stringify(v.stats)===JSON.stringify({views:10002,danmaku:0,likes:12,coins:3,collects:4,shares:5,comments:6}))
 verify('采集时间与正文快照',!!Date.parse(v.video.captured_at)&&v.article.includes('| 10002 | 0 | 12 | 3 | 4 | 5 | 6 |'))
 verify('第二分 P 暂停嵌入',v.article.includes('p=2&autoplay=0&cid=222'))
 verify('中文字幕与时间码',v.article.includes('00:01:02　测试字幕')&&v.captionCount===1)
 mode='wrong'
 const wrong=await extractPage()
 verify('拒绝错误分 P 字幕',wrong.captionCount===0)
 mode='none'
 const none=await extractPage()
 verify('无字幕仍保留统计',none.captionCount===0&&none.stats.likes===12&&none.warnings.length>0)
 mode='multi'
 const multi=await extractPage()
 verify('中文短轨和超长错轨不挤掉全长轨',multi.captionCount===300&&multi.video.subtitle_end===600&&multi.checks.overrun>0)
 verify('保留末句并标注分 P 时长',multi.article.endsWith('模拟句299')&&multi.article.includes('00:10:00 / 00:10:01'))
 mode='short'
 const short=await extractPage()
 verify('尾部缺失告警',short.tracks[0].notes.some(n=>n.includes('末尾'))&&short.article.includes('提醒'))
 mode='long'
 const long=await extractPage()
 verify('拒绝超长错轨',!long.captionCount&&long.checks.overrun>0)
 mode='foreign'
 const foreign=await extractPage()
 verify('拒绝相似 CID 前缀',!foreign.captionCount&&foreign.checks.foreign>0)
 mode='gap'
 const gap=await extractPage()
 verify('首尾齐全但中间有空档',gap.tracks[0].notes.some(n=>n.includes('空档')))
 mode='dupe'
 const dupe=await extractPage()
 verify('逆序乱序去重',dupe.captionCount===300&&dupe.article.endsWith('模拟句299'))
 mode='directory'
 const directory=await extractPage()
 verify('播放器目录分 P 字幕优先于残缺轨',directory.video.subtitle_end===600&&directory.tracks[0].trust===3)
 mode='offline'
 const offline=await extractPage()
 verify('缺失不写零，页面约数标明',offline.stats.likes===12000&&offline.counterText.includes('约 12000')&&!('comments' in offline.stats))
}
await checkVideo()
document.body.textContent=JSON.stringify(results)
})()
</script>"""
with tempfile.TemporaryDirectory() as tmp:
 p=Path(tmp)/'fixtures.html'
 p.write_text(test)
 out=subprocess.check_output(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless','--user-data-dir='+tmp+'/profile','--no-first-run','--disable-background-networking','--disable-sync','--virtual-time-budget=12000','--dump-dom',p.as_uri()],stderr=subprocess.DEVNULL,text=True)
 import json,html
 cases=json.loads(html.unescape(out.split('<body>')[-1].split('</body>')[0]))
 for name,expected,actual,status in cases: print(name,status)
 assert len(cases)==23 and all(row[-1]=='通过' for row in cases)
