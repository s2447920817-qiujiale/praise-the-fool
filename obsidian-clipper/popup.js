const el = id => document.getElementById(id)
const say = text => { el('status').textContent = text }
const value = id => el(id).value.trim()
let page, drafts = {}

function clean(name) {
  return name.replace(/[\\/:*?"<>|#^[\]\x00-\x1f]/g, ' ').trim().replace(/[. ]+$/, '')
}

function note() {
  const title = value('title') || '未命名'
  const file = [...value('folder').split('/').map(clean).filter(Boolean),
    Array.from(clean(title)).slice(0, 65).join('') || '未命名'].join('/')
  const content = '# ' + title + '\n\n' + value('body') + '\n'
  return {file, content}
}

function preview() {
  const key = value('mode')
  el('body').value = drafts[key] ?? (page[key] + '\n\n---\n来源：<' + page.url + '>')
  say(page[key] ? '可编辑预览，图片保留网页链接。' : '未提取到正文，请选择文字后重试。')
}

async function loadPage() {
  el('retry').disabled = true
  say('正在读取网页…')
  let timer
  try {
    const [tab] = await chrome.tabs.query({active:true, currentWindow:true})
    if (!/^https?:/.test(tab?.url || '')) throw Error('请在普通网页使用，浏览器内部页不支持剪藏。')
    const [{result}] = await Promise.race([
      chrome.scripting.executeScript({target:{tabId:tab.id}, func:extractPage}),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('提取超时，请等网页加载完再重试。')), 10000)
      })
    ])
    if (!result) throw Error('网页未返回内容，请刷新后重试。')
    page = result
    drafts = {}
    el('title').value = page.title
    el('mode').querySelector('[value=selection]').disabled = !page.selection
    el('mode').value = page.selection ? 'selection' : 'article'
    preview()
  } catch (err) {
    say('提取失败：' + err.message)
  } finally {
    clearTimeout(timer)
    el('mode').disabled = !page
    el('retry').disabled = false
  }
}

el('body').oninput = () => { drafts[value('mode')] = el('body').value }
el('mode').onchange = preview
el('retry').onclick = loadPage
for (const key of ['vault','folder']) {
  el(key).oninput = () => chrome.storage.local.set({[key]:el(key).value}).catch(() => say('设置保存失败'))
}
for (const action of ['copy','download','save']) {
  el(action).onclick = async () => {
    if (!value('body')) return say('请先提取或填写正文。')
    const {file, content} = note()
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
    } catch (err) { say('操作失败，请尝试下载 .md。' + err.message) }
  }
}
el('mode').disabled = true
chrome.storage.local.get(['vault','folder']).then(settings => {
  for (const key of ['vault','folder']) if (!el(key).value) el(key).value = settings[key] || ''
})
loadPage()
