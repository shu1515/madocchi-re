        /* ---------------- Chrome extension bridge ----------------
           拡張機能「まどっち音声ブリッジ」との連携。
           ページ → 拡張：window.postMessage({source:"madocchi-page", type, requestId, deviceId})
           を投げ、拡張の content script が chrome.runtime 経由で service worker
           へ中継する。service worker は tabCapture でこのタブの音声を取得し、
           offscreen document 内の audio 要素で setSinkId(選択デバイス) を
           使って再生し直す（元のタブはミュートされる）。
           捕まえられるのはタブ全体の混ざった音だけなので、窓ごとの振り分けは
           できない。ビューアを複数タブ開けばタブごとの振り分けは可能。
           拡張本体のファイルはこのページに同梱し、ダウンロードして
           chrome://extensions のデベロッパーモードで読み込む形にする。
           拡張 v1.1.0 での修正：tabCapture は「拡張がそのページで呼び出されて
           いる」か「対象サイトへのホスト権限がある」場合にだけ許可され、
           どちらも無いと "Extension has not been invoked for the current page
           (see activeTab permission)" で開始に失敗する。そのため manifest に
           host_permissions（全サイト）と activeTab を追加した。あわせて、
           合図の中継はトップフレームだけに限定した（iframe 側からも中継すると
           開始リクエストが二重に飛んで競合する）。それでも呼び出しエラーが
           出る環境では、拡張アイコンのポップアップから開始する（ポップアップを
           開く操作自体が、そのタブでの拡張の呼び出しとして扱われる）。
           拡張 v1.2.0 での修正：runtime.sendMessage は拡張内の全コンテキストへ
           一斉送信されるため、background と offscreen が互い宛ての合図にも
           "unknown type" で即答し、本来の応答と競合して先勝ちしていた
           （開始が「失敗: unknown type」になり、状態によってはタブだけ
           ミュートされて音が消えた）。全合図に target（background /
           offscreen）を持たせ、自分宛てでない合図と未知の type には
           応答しないようにした。あわせて開始失敗時はタブのミュートを
           必ず解除する。デバイス取得も修理：deviceId はオリジンごとに
           値が違うため、ページの ID は拡張側で使えない。ページからは
           ラベルと列挙順も渡し、offscreen が自分の側で列挙し直して
           対応付ける。デバイス一覧は MADOCCHI_LIST_DEVICES →
           OFFSCREEN_LIST_DEVICES の経路で取得し、ページの連携確認と
           ポップアップの一覧表示に使う。
           拡張 v1.3.0 での修正：(1) 開始時に "Cannot capture a tab with
           an active stream." が出て、ページを再読み込みしても直らない
           不具合。offscreen はページ再読み込みや service worker 再起動
           でも残り続け、中のストリームがタブキャプチャを握ったままに
           なっていた。開始前に releaseCapture() で offscreen を閉じて
           キャプチャを完全解放してから取り直し（解放が間に合わない
           場合は少し待って1回だけ再試行）、すでに同じタブを再生中の
           再開始はキャプチャし直さず出力先の適用だけに切り替えた。
           それでも解消しない場合は、AudioPick など別拡張がそのタブを
           キャプチャしている可能性をエラー文で案内する。(2) 拡張側で
           デバイスが1件しか取れない不具合：マイク許可がないと
           enumerateDevices は既定の1件しか返さないため、ポップアップ
           （拡張のページ）で getUserMedia の許可を取ってから列挙し直す
           導線にした（許可は拡張全体で効くので offscreen 側でも全件
           見えるようになる）。あわせて開始の冪等化：開始済みなら
           再キャプチャせず、取得した streamId は必ず offscreen に
           消費させ、開始に失敗したときは offscreen を閉じて自拡張の
           状態を完全リセットする（未消費の streamId がキャプチャ予約
           として残ると、以降の開始がすべて同じエラーで失敗するため。
           AudioPick を無効化しても再現したことから、自拡張側の残留が
           本命と判断した）。
           拡張 v1.4.0 での修正：ポップアップの「デバイス許可を取って
           取り直す」を押すと "Permission dismissed" になり許可が取れない
           不具合。Chrome の拡張ポップアップは、許可ダイアログが出ると
           フォーカスを失って閉じてしまい、進行中の getUserMedia が
           「dismissed（破棄）」として拒否される（ポップアップ内で直接
           許可を求める方式自体が成立しない）。そこで許可取得は
           ポップアップから切り離し、専用のタブページ permission.html で
           行うようにした：ポップアップのボタンはそのページを新しいタブで
           開くだけにし、ページ側のボタン操作で getUserMedia を呼ぶ。
           タブは閉じないため許可ダイアログに応答でき、許可は拡張全体
           （offscreen 含む）で効くので全デバイスが列挙できるようになる。
           すでにブロック済みでダイアログ自体が出ない場合の復旧手順
           （アドレスバーのアイコンからサイト設定でマイクを許可）も
           permission.html に明示した。マイクはデバイス名の列挙にだけ
           使い、取得したトラックは即停止する（録音・送信はしない）。 */
        var EXT_FILES = {};
        EXT_FILES["manifest.json"] = [
          '{',
          '  "manifest_version": 3,',
          '  "name": "まどっち音声ブリッジ",',
          '  "version": "1.4.0",',
          '  "description": "まどっちのタブ音声を、選んだ出力デバイスで再生し直す拡張機能",',
          '  "permissions": ["tabCapture", "offscreen", "tabs", "activeTab"],',
          '  "host_permissions": ["*://*/*"],',
          '  "background": { "service_worker": "background.js" },',
          '  "content_scripts": [',
          '    {',
          '      "matches": ["*://*/*"],',
          '      "js": ["content.js"],',
          '      "run_at": "document_start",',
          '      "all_frames": false',
          '    }',
          '  ],',
          '  "action": { "default_popup": "popup.html", "default_title": "まどっち音声ブリッジ" }',
          '}'
        ].join("\n");
        EXT_FILES["content.js"] = [
          '"use strict";',
          '/* ページと拡張の橋渡し。ページからの合図（source が madocchi-page の',
          '   postMessage）だけを service worker へ中継し、結果をページへ返す。',
          '   合図の名前空間が一致しないページでは何もしない。',
          '   橋渡しはトップフレームだけで行う：iframe（Twitch埋め込み等）側でも',
          '   中継すると開始リクエストが二重に飛び、キャプチャが競合するため。 */',
          'if (window.top === window) {',
          'document.documentElement.setAttribute("data-madocchi-ext", "1.4.0");',
          'function announce() {',
          '  window.postMessage({ source: "madocchi-ext", type: "MADOCCHI_EXT_READY", version: "1.4.0" }, "*");',
          '}',
          'announce();',
          'window.addEventListener("DOMContentLoaded", announce);',
          'window.addEventListener("message", function (ev) {',
          '  if (ev.source !== window) return;',
          '  var d = ev.data;',
          '  if (!d || d.source !== "madocchi-page") return;',
          '  if (typeof d.type !== "string" || d.type.indexOf("MADOCCHI_") !== 0) return;',
          '  chrome.runtime.sendMessage({ type: d.type, target: "background", deviceId: d.deviceId || "", deviceLabel: d.deviceLabel || "", deviceIndex: (typeof d.deviceIndex === "number" ? d.deviceIndex : -1) }, function (res) {',
          '    var err = chrome.runtime.lastError;',
          '    window.postMessage({',
          '      source: "madocchi-ext",',
          '      type: "MADOCCHI_EXT_RESPONSE",',
          '      requestId: d.requestId,',
          '      ok: !err && !!(res && res.ok),',
          '      response: res || null,',
          '      error: err ? err.message : ((res && res.error) || "")',
          '    }, "*");',
          '  });',
          '});',
          'chrome.runtime.onMessage.addListener(function (msg) {',
          '  if (msg && msg.type === "BRIDGE_STATE") {',
          '    window.postMessage({ source: "madocchi-ext", type: "MADOCCHI_EXT_STATE", state: msg.state }, "*");',
          '  }',
          '});',
          '}'
        ].join("\n");
        EXT_FILES["background.js"] = [
          '"use strict";',
          '/* service worker。tabCapture で対象タブの音声ストリームIDを取り、',
          '   offscreen document に渡して選んだデバイスで再生させる。',
          '   再生開始後は元のタブをミュートし、二重に鳴らないようにする',
          '   （キャプチャはミュートより前段で取られるため音は途切れない）。 */',
          'var captureTabId = null;',
          'var starting = false;',
          'var currentDeviceId = "";',
          'var currentDeviceLabel = "";',
          'var currentDeviceIndex = -1;',
          'var lastStatus = "idle";',
          'function notifyTab(tabId, state) {',
          '  if (tabId == null) return;',
          '  chrome.tabs.sendMessage(tabId, { type: "BRIDGE_STATE", state: state }).catch(function () {});',
          '}',
          'async function ensureOffscreen() {',
          '  var url = chrome.runtime.getURL("offscreen.html");',
          '  var contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [url] });',
          '  if (contexts.length) return;',
          '  await chrome.offscreen.createDocument({',
          '    url: "offscreen.html",',
          '    reasons: ["USER_MEDIA"],',
          '    justification: "タブの音声を選んだ出力デバイスで再生するため"',
          '  });',
          '}',
          'async function resolveTabId(sender) {',
          '  if (sender.tab && sender.tab.id != null) return sender.tab.id;',
          '  if (captureTabId != null) return captureTabId;',
          '  var tabs = await chrome.tabs.query({ active: true, currentWindow: true });',
          '  return tabs.length ? tabs[0].id : null;',
          '}',
          'async function releaseCapture() {',
          '  /* 既存のキャプチャを完全に解放する。offscreen document を閉じると',
          '     その中の MediaStream が破棄され、タブキャプチャも解除される。',
          '     offscreen はページの再読み込みや service worker の再起動でも',
          '     残り続けるため、captureTabId が null でも実体側を必ず閉じる。',
          '     残ったまま開始し直すと getMediaStreamId が',
          '     "Cannot capture a tab with an active stream." で失敗し続け、',
          '     ページを再読み込みしても直らない（v1.2.0 までの不具合）。 */',
          '  try { await chrome.runtime.sendMessage({ type: "OFFSCREEN_STOP", target: "offscreen" }); } catch (e) {}',
          '  try { await chrome.offscreen.closeDocument(); } catch (e) {}',
          '  if (captureTabId != null) {',
          '    try { await chrome.tabs.update(captureTabId, { muted: false }); } catch (e) {}',
          '  }',
          '  captureTabId = null;',
          '  lastStatus = "idle";',
          '}',
          'async function startCapture(tabId, deviceId, deviceLabel, deviceIndex) {',
          '  if (starting) return { ok: false, error: "開始処理中です。少し待ってからもう一度押してください。" };',
          '  starting = true;',
          '  try {',
          '    currentDeviceId = deviceId || "";',
          '    currentDeviceLabel = deviceLabel || "";',
          '    currentDeviceIndex = (typeof deviceIndex === "number" ? deviceIndex : -1);',
          '    /* すでに同じタブを再生中なら、キャプチャし直さず出力先だけ適用する',
          '       （キャプチャ中のタブへ getMediaStreamId を再び呼ぶと',
          '       "active stream" エラーになるため） */',
          '    if (captureTabId === tabId) {',
          '      var rs = await chrome.runtime.sendMessage({ type: "OFFSCREEN_SET_DEVICE", target: "offscreen", deviceId: currentDeviceId, deviceLabel: currentDeviceLabel, deviceIndex: currentDeviceIndex });',
          '      return rs || { ok: true };',
          '    }',
          '    /* 前回のキャプチャが残っていると開始できないため、先に完全解放する */',
          '    await releaseCapture();',
          '    try {',
          '      var streamId;',
          '      try {',
          '        streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });',
          '      } catch (e1) {',
          '        /* 解放の反映が間に合わない場合に備え、少し待ってもう一度だけ解放して取り直す */',
          '        if (String((e1 && e1.message) || e1).indexOf("active stream") === -1) throw e1;',
          '        await new Promise(function (r) { setTimeout(r, 600); });',
          '        await releaseCapture();',
          '        streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });',
          '      }',
          '      /* 取得した streamId は必ず offscreen の getUserMedia で消費させる。',
          '         消費されないまま残ると、その streamId がタブのキャプチャ予約として',
          '         残り続け、以降の開始がすべて "active stream" で失敗する */',
          '      await ensureOffscreen();',
          '      var res = await chrome.runtime.sendMessage({ type: "OFFSCREEN_START", target: "offscreen", streamId: streamId, deviceId: currentDeviceId, deviceLabel: currentDeviceLabel, deviceIndex: currentDeviceIndex });',
          '      if (res && res.ok) {',
          '        captureTabId = tabId;',
          '        await chrome.tabs.update(tabId, { muted: true });',
          '        lastStatus = "capturing";',
          '      } else {',
          '        /* 失敗時は自拡張の状態を完全リセットする：offscreen を閉じて',
          '           未消費の streamId／中途半端なキャプチャを破棄し、ミュートも戻す',
          '           （リセットしないと次回以降の開始も同じエラーで失敗し続ける） */',
          '        await releaseCapture();',
          '        try { await chrome.tabs.update(tabId, { muted: false }); } catch (e) {}',
          '      }',
          '      return res;',
          '    } catch (e2) {',
          '      /* streamId 取得後に例外で落ちた場合も、残留物を作らないよう完全リセットしてからエラーを返す */',
          '      await releaseCapture();',
          '      try { await chrome.tabs.update(tabId, { muted: false }); } catch (e) {}',
          '      throw e2;',
          '    }',
          '  } finally {',
          '    starting = false;',
          '  }',
          '}',
          'async function stopCapture() {',
          '  var tabId = captureTabId;',
          '  await releaseCapture();',
          '  return tabId;',
          '}',
          'chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {',
          '  (async function () {',
          '    try {',
          '      if (msg.target === "offscreen") { return; }',
          '      if (msg.type === "MADOCCHI_PING") {',
          '        sendResponse({ ok: true, version: "1.4.0", capturing: captureTabId != null, deviceId: currentDeviceId, status: lastStatus });',
          '      } else if (msg.type === "MADOCCHI_START") {',
          '        var tabId = await resolveTabId(sender);',
          '        if (tabId == null) { sendResponse({ ok: false, error: "対象タブが見つかりません" }); return; }',
          '        var tabInfo = null;',
          '        try { tabInfo = await chrome.tabs.get(tabId); } catch (e) {}',
          '        if (!tabInfo || !/^https?:\\/\\//.test(tabInfo.url || "")) { sendResponse({ ok: false, error: "このページはキャプチャできません（chrome:// などのブラウザ内蔵ページが対象になっています）。ビューアを開いているタブを前面にして実行してください。" }); return; }',
          '        var r = await startCapture(tabId, msg.deviceId, msg.deviceLabel, msg.deviceIndex);',
          '        sendResponse(r || { ok: true });',
          '        if (r && r.ok) notifyTab(tabId, { capturing: true, deviceId: currentDeviceId });',
          '      } else if (msg.type === "MADOCCHI_SET_DEVICE") {',
          '        currentDeviceId = msg.deviceId || "";',
          '        currentDeviceLabel = msg.deviceLabel || "";',
          '        currentDeviceIndex = (typeof msg.deviceIndex === "number" ? msg.deviceIndex : -1);',
          '        if (captureTabId != null) {',
          '          var r2 = await chrome.runtime.sendMessage({ type: "OFFSCREEN_SET_DEVICE", target: "offscreen", deviceId: currentDeviceId, deviceLabel: currentDeviceLabel, deviceIndex: currentDeviceIndex });',
          '          sendResponse(r2 || { ok: true });',
          '        } else {',
          '          sendResponse({ ok: true, note: "次回開始時に適用されます" });',
          '        }',
          '      } else if (msg.type === "MADOCCHI_STOP") {',
          '        var t = await stopCapture();',
          '        sendResponse({ ok: true });',
          '        if (t != null) notifyTab(t, { capturing: false, deviceId: currentDeviceId });',
          '      } else if (msg.type === "MADOCCHI_OPEN_PERMISSION") {',
          '        /* 許可はポップアップ内では取れない（ダイアログでポップアップが閉じて Permission dismissed になる）ため、専用タブを開く */',
          '        await chrome.tabs.create({ url: chrome.runtime.getURL("permission.html") });',
          '        sendResponse({ ok: true });',
          '      } else if (msg.type === "MADOCCHI_LIST_DEVICES") {',
          '        await ensureOffscreen();',
          '        var rd = await chrome.runtime.sendMessage({ type: "OFFSCREEN_LIST_DEVICES", target: "offscreen" });',
          '        sendResponse(rd || { ok: false, error: "offscreenから応答がありませんでした" });',
          '      } else if (msg.type === "OFFSCREEN_STATUS") {',
          '        lastStatus = msg.status || lastStatus;',
          '        if (captureTabId != null) notifyTab(captureTabId, { capturing: captureTabId != null, deviceId: currentDeviceId, detail: msg.detail || "" });',
          '        sendResponse({ ok: true });',
          '      } else {',
          '        /* 未知のtypeや自分宛てでない合図には応答しない。応答してしまうと、runtime.sendMessage は拡張内の全コンテキストへ一斉送信されるため、本来の宛先（offscreen等）の正常な応答と競合し、先に応答した "unknown type" が勝って開始が失敗する（v1.1.0までの不具合） */',
          '      }',
          '    } catch (e) {',
          '      var em = String((e && e.message) || e);',
          '      if (em.indexOf("has not been invoked") !== -1 || em.indexOf("activeTab") !== -1) {',
          '        em = "拡張機能がこのページで呼び出されていません。ツールバーの拡張機能アイコンをクリックしてポップアップを開き、そこの「開始」を押してください（ポップアップを開く操作が、そのタブでの拡張機能の呼び出しになります）。拡張機能を入れ直した場合は chrome://extensions で再読み込みもしてください。元のエラー: " + em;',
          '      } else if (em.indexOf("active stream") !== -1) {',
          '        em = "このタブはすでにキャプチャ中のため開始できませんでした。拡張機能側の状態は完全リセットしたので、もう一度「開始」を押してみてください。それでも同じエラーが続く場合は、chrome://extensions でこの拡張機能を一度削除してから読み込み直してください（過去の失敗で残ったキャプチャ予約は、拡張の入れ直しで消えます）。画面共有や他のキャプチャ系拡張機能が同じタブを使っている場合も同じエラーになります。元のエラー: " + em;',
          '      } else if (em.indexOf("cannot be captured") !== -1 || em.indexOf("Chrome pages") !== -1) {',
          '        em = "このページはキャプチャできません（ブラウザ内蔵ページが対象になっています）。ビューアを開いているタブを前面にして実行してください。元のエラー: " + em;',
          '      }',
          '      sendResponse({ ok: false, error: em });',
          '    }',
          '  })();',
          '  return true;',
          '});',
          'chrome.tabs.onRemoved.addListener(function (tabId) {',
          '  if (tabId === captureTabId) { captureTabId = null; lastStatus = "idle"; }',
          '});'
        ].join("\n");
        EXT_FILES["offscreen.html"] = [
          '<!doctype html>',
          '<html lang="ja">',
          '<head><meta charset="utf-8"><title>まどっち音声ブリッジ offscreen</title></head>',
          '<body>',
          '<audio id="player" autoplay></audio>',
          '<script src="offscreen.js"><\/script>',
          '</body>',
          '</html>'
        ].join("\n");
        EXT_FILES["offscreen.js"] = [
          '"use strict";',
          '/* offscreen document。タブ音声の MediaStream を audio 要素で受け、',
          '   setSinkId で選んだ出力デバイスから再生する。テスト音で切り替えが',
          '   確認できたのと同じ、メディア要素への直接指定の経路。 */',
          'var player = document.getElementById("player");',
          'var stream = null;',
          'async function resolveDeviceId(id, label, index) {',
          '  /* deviceId はオリジンごとに異なる値になるため、ページ（ビューアの配信元）で取得したIDは拡張側ではそのまま使えない。拡張側で列挙し直し、ID→ラベル→順番の順で対応するデバイスを探す */',
          '  var devs = await navigator.mediaDevices.enumerateDevices();',
          '  var outs = devs.filter(function (d) { return d.kind === "audiooutput" && d.deviceId !== "default"; });',
          '  if (!id) return "";',
          '  var i;',
          '  for (i = 0; i < outs.length; i++) { if (outs[i].deviceId === id) return id; }',
          '  if (label) { for (i = 0; i < outs.length; i++) { if (outs[i].label && outs[i].label === label) return outs[i].deviceId; } }',
          '  if (typeof index === "number" && index >= 0 && index < outs.length) return outs[index].deviceId;',
          '  return "";',
          '}',
          'async function applyDevice(id, label, index) {',
          '  if (typeof player.setSinkId !== "function") throw new Error("このブラウザは setSinkId に未対応です");',
          '  var resolved = await resolveDeviceId(id || "", label || "", (typeof index === "number" ? index : -1));',
          '  await player.setSinkId(resolved);',
          '}',
          'function report(status, detail) {',
          '  chrome.runtime.sendMessage({ type: "OFFSCREEN_STATUS", target: "background", status: status, detail: detail || "" }).catch(function () {});',
          '}',
          'chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {',
          '  (async function () {',
          '    try {',
          '      if (msg.target !== "offscreen") { return; }',
          '      if (msg.type === "OFFSCREEN_LIST_DEVICES") {',
          '        var allDevs = await navigator.mediaDevices.enumerateDevices();',
          '        var outList = allDevs.filter(function (d) { return d.kind === "audiooutput"; }).map(function (d) { return { deviceId: d.deviceId, label: d.label || "" }; });',
          '        sendResponse({ ok: true, devices: outList });',
          '      } else if (msg.type === "OFFSCREEN_START") {',
          '        /* 前のストリームが残っているとタブキャプチャを握ったままになり、',
          '           次の開始が "active stream" で失敗するため、先に必ず止める */',
          '        if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }',
          '        player.srcObject = null;',
          '        stream = await navigator.mediaDevices.getUserMedia({',
          '          audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: msg.streamId } }',
          '        });',
          '        player.srcObject = stream;',
          '        await applyDevice(msg.deviceId || "", msg.deviceLabel || "", msg.deviceIndex);',
          '        await player.play();',
          '        report("capturing", "");',
          '        sendResponse({ ok: true });',
          '      } else if (msg.type === "OFFSCREEN_SET_DEVICE") {',
          '        await applyDevice(msg.deviceId || "", msg.deviceLabel || "", msg.deviceIndex);',
          '        report("capturing", "device applied");',
          '        sendResponse({ ok: true });',
          '      } else if (msg.type === "OFFSCREEN_STOP") {',
          '        if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }',
          '        player.srcObject = null;',
          '        report("idle", "");',
          '        sendResponse({ ok: true });',
          '      } else {',
          '        /* 未知のtypeや自分宛てでない合図には応答しない（background宛ての合図へ応答すると本来の応答と競合し "unknown type" が勝ってしまう。v1.1.0までの不具合の主因） */',
          '      }',
          '    } catch (e) {',
          '      if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }',
          '      player.srcObject = null;',
          '      report("error", String((e && e.message) || e));',
          '      sendResponse({ ok: false, error: String((e && e.message) || e) });',
          '    }',
          '  })();',
          '  return true;',
          '});'
        ].join("\n");
        EXT_FILES["popup.html"] = [
          '<!doctype html>',
          '<html lang="ja">',
          '<head>',
          '<meta charset="utf-8">',
          '<style>',
          '  body { font-family: sans-serif; width: 300px; margin: 12px; font-size: 13px; }',
          '  select { width: 100%; margin: 6px 0; min-height: 32px; }',
          '  button { min-height: 32px; margin: 2px 2px 2px 0; }',
          '  #st { color: #555; min-height: 1.4em; }',
          '</style>',
          '</head>',
          '<body>',
          '<b>まどっち音声ブリッジ</b>',
          '<div>このタブの音声の出力先</div>',
          '<select id="dev"><option value="">既定のデバイス</option></select>',
          '<button type="button" id="labels">デバイス許可ページを開く</button>',
          '<div style="color:#555;font-size:12px;line-height:1.5;margin:2px 0 4px;">デバイスが1件しか出ないときはここから。許可はポップアップ内では取れない（ダイアログでポップアップが閉じて Permission dismissed になる）ため、専用タブで取ります。</div>',
          '<div>',
          '  <button type="button" id="start">開始</button>',
          '  <button type="button" id="apply">出力先を適用</button>',
          '  <button type="button" id="stop">停止</button>',
          '</div>',
          '<p id="st">ビューアのページからも操作できます。</p>',
          '<script src="popup.js"><\/script>',
          '</body>',
          '</html>'
        ].join("\n");
        EXT_FILES["popup.js"] = [
          '"use strict";',
          'var sel = document.getElementById("dev");',
          'var statusEl = document.getElementById("st");',
          'async function loadDevices() {',
          '  /* まず background 経由で offscreen に列挙させる（実際に再生する側の一覧と一致し、ポップアップ自身の列挙が空になる環境でも取得できる）。失敗したら自分で列挙し、それも失敗したら理由をステータスに出す */',
          '  var list = null;',
          '  try {',
          '    var r = await chrome.runtime.sendMessage({ type: "MADOCCHI_LIST_DEVICES", target: "background" });',
          '    if (r && r.ok && Array.isArray(r.devices)) list = r.devices;',
          '  } catch (e) {}',
          '  if (!list) {',
          '    try {',
          '      var devs = await navigator.mediaDevices.enumerateDevices();',
          '      list = devs.filter(function (d) { return d.kind === "audiooutput"; });',
          '    } catch (e) {',
          '      statusEl.textContent = "デバイス取得に失敗: " + ((e && e.message) || e);',
          '      return;',
          '    }',
          '  }',
          '  var cur = sel.value;',
          '  sel.innerHTML = "";',
          '  var def = document.createElement("option");',
          '  def.value = ""; def.textContent = "既定のデバイス";',
          '  sel.appendChild(def);',
          '  list.filter(function (d) { return d.deviceId !== "default"; }).forEach(function (d, i) {',
          '    var o = document.createElement("option");',
          '    o.value = d.deviceId;',
          '    o.textContent = d.label || ("出力デバイス " + (i + 1));',
          '    sel.appendChild(o);',
          '  });',
          '  sel.value = cur;',
          '  if (sel.options.length <= 1) statusEl.textContent = "出力デバイスが既定の1件しか取得できていません。上の「デバイス許可ページを開く」から開いたタブでマイクを許可してください（許可がないと全デバイスは列挙されません）。許可後にこのポップアップを開き直すと全件表示されます。";',
          '}',
          'function send(type) {',
          '  var opt = sel.options[sel.selectedIndex];',
          '  chrome.runtime.sendMessage({ type: type, target: "background", deviceId: sel.value, deviceLabel: sel.value && opt ? opt.textContent : "", deviceIndex: sel.selectedIndex - 1 }, function (r) {',
          '    if (chrome.runtime.lastError) { statusEl.textContent = "失敗: " + chrome.runtime.lastError.message; return; }',
          '    statusEl.textContent = r && r.ok ? "完了しました" : ("失敗: " + ((r && r.error) || "不明"));',
          '  });',
          '}',
          'document.getElementById("labels").addEventListener("click", async function () {',
          '  /* v1.3.0 まではポップアップ内で直接 getUserMedia を呼んでいたが、',
          '     許可ダイアログが出るとポップアップがフォーカスを失って閉じ、',
          '     要求が "Permission dismissed" で拒否されて許可が取れなかった。',
          '     ポップアップ内では許可を求めず、専用タブ permission.html を開く',
          '     だけにする。タブ側で許可を取れば拡張全体（offscreen 含む）で',
          '     全デバイスが列挙できるようになる */',
          '  statusEl.textContent = "許可ページを新しいタブで開きます。そのタブで「許可を求める」を押してマイクを許可してください。";',
          '  try {',
          '    await chrome.tabs.create({ url: chrome.runtime.getURL("permission.html") });',
          '  } catch (e) {',
          '    try {',
          '      var r = await chrome.runtime.sendMessage({ type: "MADOCCHI_OPEN_PERMISSION", target: "background" });',
          '      if (!r || !r.ok) throw e;',
          '    } catch (e2) {',
          '      statusEl.textContent = "許可ページを開けませんでした: " + ((e2 && e2.message) || e2) + "。拡張機能を v1.4.0 に入れ直してからもう一度試してください。";',
          '    }',
          '  }',
          '});',
          'document.getElementById("start").addEventListener("click", function () { send("MADOCCHI_START"); });',
          'document.getElementById("apply").addEventListener("click", function () { send("MADOCCHI_SET_DEVICE"); });',
          'document.getElementById("stop").addEventListener("click", function () { send("MADOCCHI_STOP"); });',
          'loadDevices();',
          'chrome.runtime.sendMessage({ type: "MADOCCHI_PING", target: "background" }, function (r) {',
          '  if (r && r.ok) statusEl.textContent = r.capturing ? "再生中（出力先は拡張機能が担当）" : "待機中";',
          '});'
        ].join("\n");
        EXT_FILES["permission.html"] = [
          '<!doctype html>',
          '<html lang="ja">',
          '<head>',
          '<meta charset="utf-8">',
          '<title>まどっち音声ブリッジ — デバイス許可</title>',
          '<style>',
          '  body { font-family: sans-serif; max-width: 640px; margin: 32px auto; padding: 0 16px 40px; font-size: 14px; line-height: 1.7; color: #18181b; }',
          '  h1 { font-size: 18px; margin: 0 0 8px; }',
          '  button { min-height: 40px; padding: 0 16px; margin: 4px 4px 4px 0; font-size: 14px; cursor: pointer; }',
          '  #req { background: #9146ff; color: #fff; border: 1px solid #9146ff; border-radius: 6px; font-weight: 700; }',
          '  #st { font-weight: 700; min-height: 1.6em; margin: 12px 0; }',
          '  #st.ok { color: #2f9e44; } #st.bad { color: #c92a2a; }',
          '  .box { background: #f2f2f4; border: 1px solid #d7d7de; border-radius: 8px; padding: 12px 16px; margin: 12px 0; }',
          '  ul { margin: 6px 0; padding-left: 20px; }',
          '  #devs { margin: 6px 0; padding-left: 20px; }',
          '</style>',
          '</head>',
          '<body>',
          '<h1>まどっち音声ブリッジ — デバイス許可</h1>',
          '<p>出力デバイスの<strong>名前をすべて表示</strong>するために、マイクの許可が必要です。これはブラウザの仕様で、許可がないとデバイスは既定の1件しか列挙されません。</p>',
          '<div class="box">',
          '  <b>マイクの音を録ることはありません。</b>',
          '  <ul>',
          '    <li>許可は「デバイス名を列挙できるようにする」ためだけに使います</li>',
          '    <li>許可を取る処理ではマイクを一瞬だけ開き、すぐに停止します（録音・保存・外部送信はしません）</li>',
          '    <li>許可はこの拡張機能に対してだけ効きます</li>',
          '  </ul>',
          '</div>',
          '<button type="button" id="req">許可を求める</button>',
          '<button type="button" id="reload">デバイスを取り直す</button>',
          '<button type="button" id="close">このタブを閉じる</button>',
          '<p id="st">まだ許可を取っていません。下の「取り直す」で現在の見え方も確認できます。</p>',
          '<div>いま見えている出力デバイス:</div>',
          '<ul id="devs"><li>（未取得）</li></ul>',
          '<div class="box" id="help" hidden>',
          '  <b>許可ダイアログが出ない／前に閉じてしまった場合</b>',
          '  <ul>',
          '    <li>このタブのアドレスバー左端のアイコン（鍵／調整アイコン）をクリック → 「サイトの設定」→「マイク」を「許可」に変える</li>',
          '    <li>変えたらこのタブに戻って「デバイスを取り直す」を押す（それでも出なければタブを再読み込みして「許可を求める」をもう一度）</li>',
          '    <li>「ブロック中」と表示される場合は、上記で許可に変えない限りダイアログは二度と出ません</li>',
          '  </ul>',
          '</div>',
          '<p>許可が取れたら、このタブを閉じてビューアに戻り、拡張機能のポップアップを開き直してください。デバイスが全件表示されます。</p>',
          '<script src="permission.js"><\/script>',
          '</body>',
          '</html>'
        ].join("\n");
        EXT_FILES["permission.js"] = [
          '"use strict";',
          'var statusEl = document.getElementById("st");',
          'var devsEl = document.getElementById("devs");',
          'var helpEl = document.getElementById("help");',
          'function setStatus(text, kind) { statusEl.textContent = text; statusEl.className = kind || ""; }',
          'async function listDevices() {',
          '  try {',
          '    var devs = await navigator.mediaDevices.enumerateDevices();',
          '    var outs = devs.filter(function (d) { return d.kind === "audiooutput" && d.deviceId !== "default"; });',
          '    devsEl.innerHTML = "";',
          '    if (!outs.length) {',
          '      var li0 = document.createElement("li"); li0.textContent = "既定のデバイスのみ（名前は取得できていません）"; devsEl.appendChild(li0);',
          '      return 0;',
          '    }',
          '    outs.forEach(function (d, i) {',
          '      var li = document.createElement("li");',
          '      li.textContent = d.label || ("（名前なし）出力デバイス " + (i + 1));',
          '      devsEl.appendChild(li);',
          '    });',
          '    var named = outs.filter(function (d) { return !!d.label; }).length;',
          '    return named;',
          '  } catch (e) {',
          '    setStatus("デバイス取得に失敗: " + ((e && e.message) || e), "bad");',
          '    return 0;',
          '  }',
          '}',
          'document.getElementById("req").addEventListener("click", async function () {',
          '  /* このページはタブとして開かれるため、ポップアップと違い',
          '     許可ダイアログが出ても閉じない。ここで取った許可は拡張全体で効く */',
          '  setStatus("許可を求めています…ブラウザのダイアログで「許可」を押してください。", "");',
          '  try {',
          '    var s = await navigator.mediaDevices.getUserMedia({ audio: true });',
          '    s.getTracks().forEach(function (t) { t.stop(); });',
          '    helpEl.hidden = true;',
          '    var named = await listDevices();',
          '    if (named > 0) setStatus("許可が取れました。出力デバイス " + named + " 件の名前が取得できています。このタブを閉じて、ビューアとポップアップに戻ってください。", "ok");',
          '    else setStatus("許可処理は終わりましたが、デバイス名がまだ取得できていません。「デバイスを取り直す」を押してください。", "bad");',
          '  } catch (e) {',
          '    var msg = String((e && e.message) || e);',
          '    helpEl.hidden = false;',
          '    if (e && e.name === "NotAllowedError") {',
          '      setStatus("許可が取れませんでした: " + msg + "。ダイアログで閉じた／ブロックした場合は再表示されないため、下の手順でアドレスバーから手動で許可に変えてください。", "bad");',
          '    } else {',
          '      setStatus("許可が取れませんでした: " + msg + "。下の手順も確認してください。", "bad");',
          '    }',
          '  }',
          '});',
          'document.getElementById("reload").addEventListener("click", async function () {',
          '  var named = await listDevices();',
          '  if (named > 0) { setStatus("出力デバイス " + named + " 件の名前が取得できています。許可は取れている状態です。", "ok"); helpEl.hidden = true; }',
          '  else { setStatus("まだデバイス名が取得できていません（既定の1件のみ）。「許可を求める」を押してください。", ""); }',
          '});',
          'document.getElementById("close").addEventListener("click", function () { window.close(); });',
          '(async function () {',
          '  var named = await listDevices();',
          '  if (named > 0) setStatus("すでに許可が取れています。出力デバイス " + named + " 件が見えています。このタブは閉じて構いません。", "ok");',
          '  try {',
          '    if (navigator.permissions && navigator.permissions.query) {',
          '      var p = await navigator.permissions.query({ name: "microphone" });',
          '      if (p.state === "denied") { helpEl.hidden = false; setStatus("マイクがブロック中です。ダイアログは出ないため、下の手順でアドレスバーから許可に変えてください。", "bad"); }',
          '    }',
          '  } catch (e) {}',
          '})();'
        ].join("\n");
        EXT_FILES["README.md"] = [
          '# まどっち音声ブリッジ',
          '',
          'まどっちのタブ音声を、選んだ出力デバイスで再生し直す Chrome 拡張機能です。',
          '',
          '## 入れ方',
          '',
          '1. このフォルダのファイルをすべて同じフォルダに置く',
          '2. Chrome で chrome://extensions を開き、右上の「デベロッパーモード」を ON にする',
          '3. 「パッケージ化されていない拡張機能を読み込む」でこのフォルダを選ぶ',
          '4. ビューアのページを再読み込みし、「連携を確認」で接続を確認する',
          '',
          '## 使い方',
          '',
          '- ビューア側の「音声出力先」でデバイスを選び、「拡張でこのタブの音を切り替える」を押す',
          '- 開始中は元のタブがミュートされ、拡張機能側から選んだデバイスで音が出る',
          '- 再生中に出力先を変えると、拡張機能側へもそのまま適用される',
          '- 止めるときは「拡張の音声を停止」（元のタブのミュートも解除される）',
          '- 拡張機能のアイコンのポップアップからも開始・適用・停止ができる',
          '',
          '## できること・できないこと',
          '',
          '- できる：タブ単位での出力先の切り替え（ビューアを複数タブ開けばタブごとに振り分け可能）',
          '- できない：1つのタブの中の窓ごとの振り分け（タブの音は混ざって届くため）',
          '- 捕まえて再生し直す分だけ、わずかな遅延がある',
          '',
          '## うまくいかないとき',
          '',
          '- 「Extension has not been invoked for the current page」と出たら、このフォルダが v1.1.0 以降か確認し、chrome://extensions で拡張機能を削除して読み込み直す。それでも出る場合は、ツールバーの拡張機能アイコンをクリックしてポップアップを開き、そこの「開始」を押す（ポップアップを開く操作が、そのタブでの拡張機能の呼び出しになる）',
          '- 「失敗: unknown type」と出て音が消えたら、このフォルダが v1.4.0 か確認し、chrome://extensions で拡張機能を削除して読み込み直す（v1.1.0 までは、background と offscreen が互い宛ての合図に "unknown type" で応答して競合する不具合があった）',
          '- ポップアップやビューアで拡張側のデバイスが取れない・1件しか出ない場合は、ポップアップの「デバイス許可ページを開く」を押して開いた専用タブ（permission.html）でマイク許可を与えてから、ポップアップを開き直す（許可がないと enumerateDevices は既定の1件しか返さない。AudioPick など許可取得済みの拡張は全件見える。デバイス一覧は background 経由で offscreen から取得し、出力先はラベルと順番で対応付ける）',
          '- 「許可が取れませんでした: Permission dismissed」と出たら、このフォルダが v1.4.0 か確認し、入れ直す（v1.3.0 まではポップアップ内で直接 getUserMedia を呼んでいたが、許可ダイアログでポップアップが閉じて要求が破棄されていた。v1.4.0 では専用タブで許可を取る）。専用タブでもダイアログが出ない場合は、そのタブのアドレスバーのアイコンからサイト設定でマイクを許可に変える（手順は専用タブ内に記載）',
          '- 「Cannot capture a tab with an active stream.」と出たら、このフォルダが v1.4.0 か確認し、入れ直す（v1.2.0 までは前回のキャプチャや未消費の streamId が拡張側に残ったまま開始し直すとこのエラーで失敗し、ページを再読み込みしても直らなかった。v1.3.0 では開始前に前回のキャプチャを解放してから取り直し、失敗時は状態を完全リセットする）。それでも出る場合は、拡張機能を削除して読み込み直す（過去の失敗で残ったキャプチャ予約が消える）。画面共有や AudioPick など他のキャプチャ系拡張機能が同じタブを使っている場合も同じエラーになる（タブキャプチャは1タブに1つまで）',
          '- chrome:// などのブラウザ内蔵ページはキャプチャできない。ビューアを開いているタブで実行すること',
          '- 拡張機能のファイルを差し替えたら、chrome://extensions で再読み込み（または削除して読み込み直し）をすること。差し替えだけでは古い版が動き続ける',
          '',
          '## プライバシー',
          '',
          '音声はこのPC内でのみ処理され、外部へ送信されません。ページとの合図（開始・停止・出力先）以外の通信はしません。'
        ].join("\n");

        var extStatusEl = document.getElementById("extStatus");
        var extStartBtn = document.getElementById("extStart");
        var extStopBtn = document.getElementById("extStop");
        var extInstalled = false;
        var extCapturing = false;
        var extReqSeq = 0;
        var extPending = {};
        function setExtStatus(text, kind) {
          extStatusEl.textContent = text;
          extStatusEl.className = kind || "";
        }
        function updateExtUI() {
          extStartBtn.setAttribute("aria-pressed", String(extCapturing));
          extStartBtn.textContent = extCapturing ? "拡張で再生中（出力先は「音声出力先」で変更）" : "拡張でこのタブの音を切り替える";
          extStopBtn.disabled = !extCapturing;
        }
        /* 拡張へ渡す出力先一式。deviceId はオリジンごとに値が違うため、
           拡張側で対応デバイスを探せるようラベルと列挙順も一緒に渡す。 */
        function extDevicePayload() {
          var idx = -1;
          for (var i = 0; i < pageOuts.length; i++) {
            if (pageOuts[i].deviceId === state.sinkId) { idx = i; break; }
          }
          return {
            deviceId: state.sinkId,
            deviceLabel: state.sinkId ? selectedSinkLabel() : "",
            deviceIndex: idx
          };
        }
        function extSend(type, payload) {
          payload = payload || {};
          return new Promise(function (resolve, reject) {
            var id = ++extReqSeq;
            var timer = setTimeout(function () {
              delete extPending[id];
              reject(new Error("拡張機能から応答がありません。未インストールか、このページで読み込まれていません。"));
            }, 3000);
            extPending[id] = { resolve: resolve, reject: reject, timer: timer };
            window.postMessage({ source: "madocchi-page", type: type, requestId: id, deviceId: payload.deviceId || "", deviceLabel: payload.deviceLabel || "", deviceIndex: (typeof payload.deviceIndex === "number" ? payload.deviceIndex : -1) }, "*");
          });
        }
        window.addEventListener("message", function (ev) {
          if (ev.source !== window) return;
          var d = ev.data;
          if (!d || d.source !== "madocchi-ext") return;
          if (d.type === "MADOCCHI_EXT_READY") {
            if (!extInstalled) { extInstalled = true; pingExt(); }
          } else if (d.type === "MADOCCHI_EXT_RESPONSE") {
            var p = extPending[d.requestId];
            if (!p) return;
            delete extPending[d.requestId];
            clearTimeout(p.timer);
            if (d.ok) p.resolve(d.response || {});
            else p.reject(new Error(d.error || "拡張機能がエラーを返しました"));
          } else if (d.type === "MADOCCHI_EXT_STATE" && d.state) {
            extCapturing = !!d.state.capturing;
            updateExtUI();
            if (extCapturing) setExtStatus("拡張機能がこのタブの音声を再生中です。出力先は「音声出力先」で変更できます。", "ok");
            else setExtStatus("拡張機能と連携中（待機中）。", "ok");
          }
        });
        function pingExt() {
          return extSend("MADOCCHI_PING").then(function (res) {
            extInstalled = true;
            extCapturing = !!res.capturing;
            updateExtUI();
            var base = extCapturing
              ? "拡張機能と連携中：このタブの音声を再生中です。"
              : "拡張機能と連携中（v" + (res.version || "?") + "）。「拡張でこのタブの音を切り替える」で開始できます。";
            setExtStatus(base, "ok");
            /* 拡張側（offscreen）でもデバイス一覧が取れるか照合する。
               旧版の拡張ではこの合図に対応していないため、失敗しても連携自体は成立として扱う。 */
            extSend("MADOCCHI_LIST_DEVICES").then(function (lr) {
              if (!lr || !Array.isArray(lr.devices)) return;
              var outs = lr.devices.filter(function (d) { return d.deviceId !== "default"; });
              var note = "拡張側の出力デバイス " + outs.length + " 件を確認しました。";
              if (state.sinkId) {
                var lbl = selectedSinkLabel();
                var match = outs.some(function (d) { return d.label && d.label === lbl; });
                note += match
                  ? "選択中の「" + lbl + "」は拡張側でも見つかりました。"
                  : "選択中のデバイス名は拡張側で見つからなかったため、開始時は一覧の順番で対応付けます。";
              }
              if (!extCapturing) setExtStatus(base + note, "ok");
            }).catch(function () {});
            return res;
          }).catch(function (e) {
            extInstalled = false;
            setExtStatus("拡張機能が見つかりません。下の「拡張機能のダウンロードと入れ方」から入れて、このページを再読み込みしてください。", "warn");
            throw e;
          });
        }
        document.getElementById("extPing").addEventListener("click", function () {
          setExtStatus("拡張機能を確認中…", "");
          pingExt().catch(function () {});
        });
        extStartBtn.addEventListener("click", function () {
          setExtStatus("拡張機能で音声の取得を開始しています…", "");
          extSend("MADOCCHI_START", extDevicePayload()).then(function () {
            extInstalled = true;
            extCapturing = true;
            updateExtUI();
            setExtStatus("拡張機能がこのタブの音声を「" + selectedSinkLabel() + "」で再生しています。元のタブはミュートされています。出力先を変えると拡張側にも適用されます。", "ok");
          }).catch(function (e) {
            setExtStatus("開始できませんでした：" + e.message, extInstalled ? "bad" : "warn");
          });
        });
        extStopBtn.addEventListener("click", function () {
          extSend("MADOCCHI_STOP").then(function () {
            extCapturing = false;
            updateExtUI();
            setExtStatus("拡張機能の再生を止めました。元のタブのミュートも解除されています。", "ok");
          }).catch(function (e) {
            setExtStatus("停止できませんでした：" + e.message, "bad");
          });
        });
        /* 再生中に出力先が変わったら、拡張側へもそのまま伝える */
        sinkSel.addEventListener("change", function () {
          if (!extCapturing) return;
          extSend("MADOCCHI_SET_DEVICE", extDevicePayload()).then(function () {
            setExtStatus("出力先を「" + selectedSinkLabel() + "」に変更し、拡張機能にも適用しました。", "ok");
          }).catch(function (e) {
            setExtStatus("拡張機能への出力先適用に失敗しました：" + e.message, "bad");
          });
        });

        /* ----- 拡張機能ファイルのダウンロード（ZIP / 個別） ----- */
        function downloadBlob(blob, name) {
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = name;
          document.body.appendChild(a);
          a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
        }
        var crcTable = null;
        function crc32(bytes) {
          if (!crcTable) {
            crcTable = [];
            for (var n = 0; n < 256; n++) {
              var c = n;
              for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
              crcTable[n] = c >>> 0;
            }
          }
          var crc = 0xFFFFFFFF;
          for (var i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
          return (crc ^ 0xFFFFFFFF) >>> 0;
        }
        function makeZipBlob(files) {
          var enc = new TextEncoder();
          var chunks = [], central = [], offset = 0;
          var names = Object.keys(files);
          names.forEach(function (name) {
            var nameBytes = enc.encode(name);
            var data = enc.encode(files[name]);
            var crc = crc32(data);
            var lh = new DataView(new ArrayBuffer(30));
            lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true);
            lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
            lh.setUint32(14, crc, true);
            lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
            lh.setUint16(26, nameBytes.length, true);
            chunks.push(new Uint8Array(lh.buffer), nameBytes, data);
            var ch = new DataView(new ArrayBuffer(46));
            ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true);
            ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
            ch.setUint32(16, crc, true);
            ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
            ch.setUint16(28, nameBytes.length, true);
            ch.setUint32(42, offset, true);
            central.push(new Uint8Array(ch.buffer), nameBytes);
            offset += 30 + nameBytes.length + data.length;
          });
          var centralSize = central.reduce(function (s, c) { return s + c.length; }, 0);
          var end = new DataView(new ArrayBuffer(22));
          end.setUint32(0, 0x06054b50, true);
          end.setUint16(8, names.length, true); end.setUint16(10, names.length, true);
          end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
          return new Blob(chunks.concat(central, [new Uint8Array(end.buffer)]), { type: "application/zip" });
        }
        document.getElementById("extZip").addEventListener("click", function () {
          downloadBlob(makeZipBlob(EXT_FILES), "madocchi-audio-bridge.zip");
          setExtStatus("拡張機能一式をダウンロードしました。展開して、chrome://extensions のデベロッパーモードで読み込んでください。", "");
          document.getElementById("extDetails").open = true;
        });
        (function renderExtFileList() {
          var box = document.getElementById("extFileList");
          Object.keys(EXT_FILES).forEach(function (name) {
            var b = document.createElement("button");
            b.type = "button";
            b.textContent = name;
            b.title = name + " をダウンロード";
            b.addEventListener("click", function () {
              downloadBlob(new Blob([EXT_FILES[name]], { type: "text/plain;charset=utf-8" }), name);
            });
            box.appendChild(b);
          });
        })();
        /* content script が先に読み込まれていれば html 要素に目印が付く。
           付いていなくても ping の応答で判定する（announce を取りこぼす場合があるため）。 */
        if (document.documentElement.getAttribute("data-madocchi-ext")) extInstalled = true;
        updateExtUI();
        setTimeout(function () { pingExt().catch(function () {}); }, 600);

