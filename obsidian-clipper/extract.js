// Runs in the active tab's isolated world. Keep dependencies inside the function.
function extractPage() {
  function urlOf(raw) {
    if (!raw) return ''
    try {
      const url = new URL(raw, document.baseURI)
      if (/^https?:$/.test(url.protocol)) return url.href.replaceAll('(', '%28').replaceAll(')', '%29')
    } catch {}
    return ''
  }
  function render(node) {
    if (node.nodeType === 3) return node.data.replace(/\s+/g, ' ').replace(/([\\*`[\]<>])/g, '\\$1')
    if (node.nodeType !== 1 || node.matches('script,style,noscript,nav,footer,aside,form,button,svg,iframe,[hidden],[aria-hidden=true]')) return ''
    const tag = node.localName
    if (tag === 'br') return '\n'
    if (tag === 'pre') {
      const fence = '`'.repeat(Math.max(3, ...(node.textContent.match(/`+/g) || []).map(x => x.length + 1)))
      return '\n\n' + fence + '\n' + node.textContent + '\n' + fence + '\n\n'
    }
    if (tag === 'img') {
      const url = urlOf(node.currentSrc || node.getAttribute('data-src') || node.getAttribute('src'))
      return url ? '![' + node.alt.replace(/[\[\]]/g, '') + '](' + url + ')' : ''
    }
    const inner = Array.from(node.childNodes, render).join('')
    const text = inner.trim()
    if (!text) return inner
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
  const root = document.querySelector('article') || document.querySelector('main,[role=main]') || document.body
  return {
    title: document.title, url: location.href,
    selection: window.getSelection()?.toString().trim() || '',
    article: render(root).replace(/\n{3,}/g, '\n\n').trim() || document.body.innerText.trim()
  }
}
