        /* ---------------- hyper theater ---------------- */
        var theaterBtn = document.getElementById("theaterBtn");
        var theaterExit = document.getElementById("theaterExit");
        var peekTimer = null;
        function setTheater(on, skipFs) {
          state.theater = on;
          document.body.classList.toggle("theater", on);
          theaterBtn.setAttribute("aria-pressed", String(on));
          if (on && !skipFs && document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch(function () {});
          }
          if (!on && !skipFs && document.fullscreenElement) document.exitFullscreen().catch(function () {});
          applyLayout();
          setActive(state.active);
          if (on) peekUI();
        }
        theaterBtn.addEventListener("click", function () { setTheater(!state.theater, false); });
        theaterExit.addEventListener("click", function () { setTheater(false, false); });
        document.addEventListener("fullscreenchange", function () {
          if (!document.fullscreenElement && state.theater) setTheater(false, true);
        });
        function peekUI() {
          if (!state.theater) return;
          document.body.classList.add("ui-peek");
          if (peekTimer) clearTimeout(peekTimer);
          peekTimer = setTimeout(function () { document.body.classList.remove("ui-peek"); }, 2600);
        }
        document.addEventListener("mousemove", peekUI);
        document.addEventListener("pointerdown", peekUI);
        /* プレイヤー（Twitch埋め込み）をクリックするとキーボードフォーカスが
           iframe の中へ移り、以降のキー入力はすべて埋め込み側へ届いて、
           ページ側のショートカット（1キー・矢印キー）が一切効かなくなる。
           プレイヤーがフォーカスを取ったら即座にページ側へ戻し、ショート
           カットが常に効くようにする。クリック自体（ミュート解除など）は
           ポインター操作なので影響しない。チャット欄の iframe は文字入力に
           使うため戻さない */
        window.addEventListener("blur", function () {
          var ae = document.activeElement;
          /* プレイヤーは Embed JS が作る iframe（.player-holder 内）か、
             フォールバックの iframe.player のどちらか。チャット欄の iframe は
             文字入力用なので対象外（player-wrap の中にあるものだけ戻す） */
          if (!ae || ae.tagName !== "IFRAME") return;
          if (!ae.classList.contains("player") && !ae.closest(".player-wrap")) return;
          if (ae.closest(".chat-wrap")) return;
          setTimeout(function () {
            if (document.activeElement !== ae) return;
            stage.tabIndex = -1;
            stage.focus({ preventScroll: true });
            if (document.activeElement === ae) ae.blur();
          }, 0);
        });
        document.addEventListener("keydown", function (e) {
          /* Esc はまず交換の選択解除に使う（シアター終了より優先） */
          if (e.key === "Escape" && swapArm !== -1) { cancelSwap(); return; }
          if (e.key === "Escape" && state.theater && !document.fullscreenElement) setTheater(false, true);
          /* 「1」キーでハイパーシアターを ON/OFF。判定は e.key だけに頼らない：
             日本語IMEがONだと e.key が全角の「１」になったり、変換中は
             "Process" になったりして e.key === "1" では一致せず「押しても
             変わらない」になるため、物理キー位置の e.code（Digit1／Numpad1）
             を主判定にする。入力欄・選択欄にフォーカスがあるときと、修飾キー
             との併用時（ブラウザのショートカット）は除く */
          var oneKey = e.code === "Digit1" || e.code === "Numpad1" || e.key === "1" || e.key === "１";
          if (oneKey && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing) {
            var t1 = e.target;
            var tag1 = (t1 && t1.tagName) || "";
            var editable1 = !!(t1 && t1.isContentEditable);
            var range1 = tag1 === "INPUT" && t1.type === "range";
            if ((tag1 !== "INPUT" || range1) && tag1 !== "TEXTAREA" && tag1 !== "SELECT" && !editable1) {
              e.preventDefault();
              setTheater(!state.theater, false);
              return;
            }
          }
          /* シアター中は矢印キーでも分割比率を微調整できる（入力欄にフォーカスがあるときは除く） */
          if (!state.theater) return;
          var tag = (e.target && e.target.tagName) || "";
          if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
          var step = e.shiftKey ? 0.005 : 0.02;
          var used = true;
          if (e.key === "ArrowLeft" && state.count >= 2) state.col = Math.min(0.85, Math.max(0.15, state.col - step));
          else if (e.key === "ArrowRight" && state.count >= 2) state.col = Math.min(0.85, Math.max(0.15, state.col + step));
          else if (e.key === "ArrowUp" && state.count >= 3) state.row = Math.min(0.85, Math.max(0.15, state.row - step));
          else if (e.key === "ArrowDown" && state.count >= 3) state.row = Math.min(0.85, Math.max(0.15, state.row + step));
          else used = false;
          if (used) { e.preventDefault(); peekUI(); applyLayout(); saveState(); }
        });

