        /* ---------------- audio output device (拡張機能用) ----------------
           ページ単体での音声出力先切り替えは廃止した。配信（Twitch埋め込み）は
           別ドメインのドキュメントで音を出しており、ブラウザにはページ側から
           その音を別の出力デバイスへ回す手段がない（ページ全体の既定を変える
           API は標準搭載されておらず、埋め込みへ渡るかもブラウザ次第）。
           そのため右上のボタン群（デバイス取得／選んで適用／テスト音／
           窓を再読込）は、押しても配信の音が切り替わらない「動作しない
           ボタン」になっていたので削除した。
           出力先の切り替えは拡張機能「まどっち音声ブリッジ」が担当する。
           ここのセレクトは拡張へ渡す出力先の選択にだけ使う。deviceId は
           オリジンごとに値が違うため、拡張側で対応デバイスを探せるよう
           ラベルと列挙順（pageOuts）も一緒に持つ。 */
        var sinkSel = document.getElementById("sinkSel");
        var pageOuts = []; /* 列挙した出力デバイス（"default" を除く列挙順）。拡張側との対応付け（ラベル／順番）に使う */

        function selectedSinkLabel() {
          var o = sinkSel.options[sinkSel.selectedIndex];
          return o ? o.textContent : "既定のデバイス";
        }
        function refreshDevices() {
          var md = navigator.mediaDevices;
          if (!md || !md.enumerateDevices) return;
          md.enumerateDevices().then(function (devs) {
            var outs = devs.filter(function (d) { return d.kind === "audiooutput"; });
            pageOuts = outs.filter(function (d) { return d.deviceId !== "default"; });
            sinkSel.innerHTML = '<option value="">既定のデバイス</option>';
            outs.forEach(function (d, i) {
              if (d.deviceId === "default") return;
              var o = document.createElement("option");
              o.value = d.deviceId;
              o.textContent = d.label || ("出力デバイス " + (i + 1));
              sinkSel.appendChild(o);
            });
            if (state.sinkId) sinkSel.value = state.sinkId;
          }).catch(function () {});
        }
        sinkSel.addEventListener("change", function () {
          state.sinkId = sinkSel.value;
        });
        if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
          navigator.mediaDevices.addEventListener("devicechange", function () { refreshDevices(); });
        }

