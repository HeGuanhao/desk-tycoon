// This small script also runs when the main ES module fails to load.
// Avoid echoing exception text, server URLs or any seat information.
;(() => {
  const card = document.querySelector('#problem')
  const notice = card.querySelector('p')
  const code = card.querySelector('strong')
  const copy = card.querySelector('[data-copy-problem]')
  const queue = []
  const seen = new Set()
  function show() {
    if (!queue.length) {
      card.hidden = true
      return
    }
    code.textContent = queue[0][0]
    notice.textContent = queue[0][1]
    copy.textContent = '复制错误码'
    card.hidden = false
  }
  function issue(message) {
    const parts = /^\[(DT-[A-Z]\d{3})\] (.+)$/.exec(message)
    if (!parts || seen.has(parts[1])) return
    seen.add(parts[1])
    queue.push(parts.slice(1))
    if (queue.length === 1) show()
  }
  card.querySelector('[data-close-problem]').onclick = () => { queue.shift(); show() }
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(code.textContent)
      copy.textContent = '已复制'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(code)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      copy.textContent = '已选中，请复制'
    }
  }
  const failed = () => issue('[DT-W502] 页面运行遇到问题。请刷新页面，刷新后先确认最近一次操作是否生效。')
  window.addEventListener('desk-problem', (event) => issue(event.detail))
  window.addEventListener('error', (event) => {
    if (event.target instanceof HTMLScriptElement)
      issue('[DT-W503] 部分程序文件未能加载。请确认服务仍在运行，刷新页面后重试。')
    else if (event.target === window && event.message !== 'Script error.') failed()
  }, true)
  window.addEventListener('unhandledrejection', (event) => {
    if (event.reason?.name !== 'AbortError') failed()
  })
})()
