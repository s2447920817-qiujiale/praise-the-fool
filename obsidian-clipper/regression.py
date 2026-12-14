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
 assert len(cases)==8 and all(row[-1]=='通过' for row in cases)
