/**
 * 代理「带数据」入口：生成一个本地 HTML
 * --------------------------------------------------------------------------
 * 为什么不是「带数据的长链接」：
 *   链接要整段塞进网址，动辄 8～10KB，微信/短信里经常被截断，也容易被“安全提示”拦住。
 *
 * 为什么不是「独立网页 + 自己写库」：
 *   file:// 打开的页面不能写站点的 IndexedDB（不同源），这是浏览器硬限制。
 *
 * 所以这一版走 iframe 桥接：
 *   1. 这个 HTML 里内嵌整份数据（base64，避免转义把 JSON 破坏掉）；
 *   2. 页面里放一个 iframe，指向站点上的 boot.html（同源的“写库桥”）；
 *   3. iframe 加载完 → postMessage 把数据交给它 → 桥页在自己这一侧写进 stall3；
 *   4. 桥页回一条 stall-boot-ok → 本页 location.replace 到 agent.html?code=…，直接进代理界面。
 *
 * 对方只要双击这个 HTML（手机上用浏览器打开），数据就落进那台设备的站点库里，
 * 之后再打开代理链接就是同一份数据，不需要再导入。
 *
 * 注意：本文件生成的是「文本」，不参与应用运行；改样式改文案都在这里。
 */

/** UTF-8 → base64（保留中文代理名/商品名） */
function toBase64 (text) {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  bytes.forEach(b => { bin += String.fromCharCode(b) })
  return btoa(bin)
}

/**
 * @param {{code:string, name:string, origin:string, pack:object}} opts
 *   origin: 站点根地址（必须带结尾斜杠），例如 https://example.com/app/
 *   pack:   agentBundle() 的结果（{agent, seed:{collections,settings,meta}}）
 * @returns {{fileName:string, html:string}}
 */
export function agentBootHtml ({ code, name, origin, pack }) {
  const safeName = String(name || '代理').replace(/[\\/:*?"<>|]/g, '')
  const payload = toBase64(JSON.stringify(pack))
  const agentUrl = origin + 'agent.html?code=' + encodeURIComponent(code)
  const bootUrl = origin + 'boot.html'

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
<title>${safeName} · 83摊盈助手代理入口</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
    padding: 28px 20px; background: #f3f4ef; color: #22302b;
    font-family: -apple-system, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  }
  .card { width: min(520px, 100%); background: #fff; border-radius: 18px; padding: 26px 22px; border: 1px solid #dfe3dc; }
  h1 { font-size: 20px; margin: 0 0 6px; letter-spacing: -.3px; }
  .sub { font-size: 13px; color: #6b7a73; line-height: 1.8; margin: 0 0 18px; }
  .state { display: flex; align-items: center; gap: 10px; font-size: 14px; padding: 12px 14px; border-radius: 12px; background: #eef4f0; color: #1f6b52; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: #2f9c7a; animation: pulse 1.2s infinite; }
  @keyframes pulse { 0%,100% { opacity: .35 } 50% { opacity: 1 } }
  .hint { font-size: 12.5px; color: #6b7a73; line-height: 1.9; margin-top: 14px; }
  a.btn { display: block; text-align: center; margin-top: 16px; padding: 12px; border-radius: 12px; background: #1f6b52; color: #fff; text-decoration: none; font-size: 15px; font-weight: 600; }
  a.btn[hidden] { display: none; }
  iframe { width: 1px; height: 1px; border: 0; opacity: 0; position: fixed; left: -9999px; }
</style>
</head>
<body>
  <div class="card">
    <h1>${safeName} · 代理入口</h1>
    <p class="sub">这份文件里有店主发来的整份数据（商品、库存、历史单）。打开它会把数据写进这台设备的浏览器，然后进入代理界面。</p>
    <div class="state"><span class="dot"></span><b id="msg">正在写入数据…</b></div>
    <div class="hint" id="tip">不要关闭这个页面。写入通常 1～2 秒，完成后会自动跳到代理页。</div>
    <a class="btn" id="go" href="${agentUrl}" hidden>立即打开代理页</a>
  </div>

  <iframe id="boot" src="${bootUrl}" title="数据写入桥"></iframe>

<script>
(function () {
  var PACK = "${payload}";
  var AGENT_URL = ${JSON.stringify(agentUrl)};
  var boot = document.getElementById('boot');
  var msg = document.getElementById('msg');
  var tip = document.getElementById('tip');
  var go = document.getElementById('go');

  function send () {
    try {
      boot.contentWindow.postMessage({ type: 'stall-boot', pack: PACK }, '*');
    } catch (e) {
      fallback('浏览器不允许自动写入：' + e.message);
    }
  }

  function fallback (text) {
    msg.textContent = '需要手动点一下';
    tip.textContent = text + ' 。如果这里一直没反应，可能是浏览器拦了跨源 iframe，点下面的按钮直接进入代理页（首次可能没有数据，需要店主再发一次）。';
    go.hidden = false;
  }

  boot.addEventListener('load', function () {
    send();
    /* 桥页可能加载稍慢，补两次，重复写入是幂等的（整份覆盖） */
    setTimeout(send, 1200);
    setTimeout(send, 2600);
  });

  window.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.type === 'stall-boot-ok') {
      msg.textContent = '数据已写入，正在打开代理页…';
      tip.textContent = '如果没有自动跳转，点下面的按钮。';
      go.hidden = false;
      setTimeout(function () { location.replace(AGENT_URL); }, 500);
    } else if (d.type === 'stall-boot-error') {
      fallback('写入失败：' + (d.message || '未知原因'));
    }
  });

  setTimeout(function () {
    if (!go.hidden) return;
    msg.textContent = '还在写入，可以先点下面按钮试试';
    go.hidden = false;
  }, 8000);
})();
<\/script>
</body>
</html>`
  return { fileName: '代理-' + safeName + '-' + code + '-入口.html', html }
}
