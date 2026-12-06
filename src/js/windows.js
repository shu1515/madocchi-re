        var stage = document.getElementById("stage");
        var splitV = document.getElementById("splitV");
        var splitH = document.getElementById("splitH");

        /* ---------------- windows ---------------- */
        function buildWindow(i) {
          var el = document.createElement("section");
          el.className = "win";
          el.innerHTML =
            '<div class="win-head">' +
              '<span class="dot" title="弾幕チャット接続状態"></span>' +
              '<span class="win-name"></span>' +
              '<span class="win-vol" title="この窓の実効音量（マスターボリューム×サイズ連動または窓ごとの設定）"></span>' +
              '<input type="text" class="win-input" placeholder="Twitch ID / URL" autocomplete="off" spellcheck="false" />' +
              '<button type="button" class="load-btn">表示</button>' +
              '<button type="button" class="icon-btn dm-btn" aria-pressed="false" title="この窓の弾幕 ON/OFF">' + ICON_DM + '</button>' +
              '<button type="button" class="icon-btn chat-btn" aria-pressed="true" title="チャット欄を開閉">' + ICON_CHAT + '</button>' +
              '<button type="button" class="icon-btn swap-btn" aria-pressed="false" title="この窓を別の窓と交換（押してから、交換先の窓の交換ボタンを押す）">' + ICON_SWAP + '</button>' +
              '<button type="button" class="icon-btn fs-btn" title="この窓をフルスクリーン">' + ICON_FS + '</button>' +
              '<a class="icon-btn tw-open" href="#" target="_blank" rel="noopener" title="Twitchで開く（埋め込みがブロックされる場合）" style="display:none">' + ICON_EXT + '</a>' +
            '</div>' +
            '<div class="win-body">' +
              '<div class="player-wrap">' +
                '<div class="win-empty">' + ICON_MONITOR + '<div class="big">配信が未設定です</div><div>上の欄にTwitch IDかURLを入れて「表示」を押してください</div></div>' +
                '<div class="dm-layer"></div>' +
                '<button type="button" class="center-chat" aria-pressed="true">' + ICON_CHAT + '<span>チャット</span></button>' +
                '<span class="win-num"></span>' +
              '</div>' +
              '<div class="chat-wrap"><iframe title="Twitchチャット" allowfullscreen></iframe></div>' +
            '</div>';
          var w = {
            i: i,
            el: el,
            channel: "",
            chat: true,
            danmaku: !REDUCED,
            rendered: false,
            player: null,
            playerReady: false,
            volUnsupported: false,
            lastVolApplied: -1,
            laneFree: {},
            ws: null,
            wsManual: false,
            reconnectTimer: null,
            backoff: 3000,
            refs: {
              dot: el.querySelector(".dot"),
              name: el.querySelector(".win-name"),
              volBadge: el.querySelector(".win-vol"),
              input: el.querySelector(".win-input"),
              load: el.querySelector(".load-btn"),
              dmBtn: el.querySelector(".dm-btn"),
              chatBtn: el.querySelector(".chat-btn"),
              swapBtn: el.querySelector(".swap-btn"),
              fsBtn: el.querySelector(".fs-btn"),
              openLink: el.querySelector(".tw-open"),
              playerWrap: el.querySelector(".player-wrap"),
              empty: el.querySelector(".win-empty"),
              layer: el.querySelector(".dm-layer"),
              centerChat: el.querySelector(".center-chat"),
              chatWrap: el.querySelector(".chat-wrap"),
              chatFrame: el.querySelector(".chat-wrap iframe"),
              num: el.querySelector(".win-num")
            }
          };
          w.refs.num.textContent = "窓" + (i + 1);

          /* 中央のチャットボタンは出しっぱなしにしない：窓の上でポインターの
             進入・移動・押下を検知したら表示し、操作が止まって数秒たったら
             消す。窓の外へ出たらその場で消す。動画（iframe）の上では親側に
             移動イベントが届かないため、進入とボタン自体の上の操作で検知する */
          var chatPeekTimer = null;
          function peekChatBtn() {
            w.refs.playerWrap.classList.add("chat-peek");
            if (chatPeekTimer) clearTimeout(chatPeekTimer);
            chatPeekTimer = setTimeout(function () {
              chatPeekTimer = null;
              w.refs.playerWrap.classList.remove("chat-peek");
            }, 2600);
          }
          function hideChatBtn() {
            if (chatPeekTimer) { clearTimeout(chatPeekTimer); chatPeekTimer = null; }
            w.refs.playerWrap.classList.remove("chat-peek");
          }
          w.refs.playerWrap.addEventListener("pointerenter", peekChatBtn);
          w.refs.playerWrap.addEventListener("pointermove", peekChatBtn);
          w.refs.playerWrap.addEventListener("pointerdown", peekChatBtn);
          w.refs.playerWrap.addEventListener("pointerleave", hideChatBtn);

          el.addEventListener("pointerdown", function () { setActive(i); });
          w.refs.load.addEventListener("click", function () { setChannel(w, parseChannel(w.refs.input.value), true); });
          w.refs.input.addEventListener("keydown", function (e) { if (e.key === "Enter") setChannel(w, parseChannel(w.refs.input.value), true); });
          w.refs.dmBtn.addEventListener("click", function () { setDanmaku(w, !w.danmaku); });
          w.refs.chatBtn.addEventListener("click", function () { setChat(w, !w.chat); });
          w.refs.swapBtn.addEventListener("click", function () { onSwapPick(w.i); });
          w.refs.centerChat.addEventListener("click", function () { setChat(w, !w.chat); });
          w.refs.fsBtn.addEventListener("click", function () {
            if (document.fullscreenElement === el) document.exitFullscreen();
            else if (el.requestFullscreen) el.requestFullscreen().catch(function () {});
          });
          stage.insertBefore(el, splitV);
          return w;
        }

        var wins = [buildWindow(0), buildWindow(1), buildWindow(2), buildWindow(3)];

        /* 窓の表示位置（スロット）と中身の対応：state.order[スロット] = 窓番号。
           窓の交換はこの並びを入れ替えるだけなので、再生中の配信やチャットは
           読み直されず、位置だけがそのまま入れ替わる。表示中かどうかの判定は
           窓番号ではなくスロット位置で行う */
        function slotOf(w) { return state.order.indexOf(w.i); }
        function winVisible(w) { return slotOf(w) < state.count; }

        function setActive(i) {
          state.active = i;
          wins.forEach(function (w, j) { w.el.classList.toggle("active", j === i && !state.theater); });
          saveState();
        }

