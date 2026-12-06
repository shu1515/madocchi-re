        /* ---------------- toolbar controls ---------------- */
        /* 設定パネルの開閉：通常時はツールバー1行目（窓の数・ハイパー
           シアター・弾幕・設定ボタン・バージョン）だけの細いバーにし、
           配信画面を画面上部から大きく表示する。拡張機能・お気に入り・
           弾幕の細かい設定は「設定」ボタンで開いたときだけ出す。
           開閉状態は保存され、次回もそのまま復元される */
        var toolbarPanel = document.getElementById("toolbarPanel");
        var uiToggle = document.getElementById("uiToggle");
        function applyUiOpen() {
          toolbarPanel.hidden = !state.uiOpen;
          uiToggle.setAttribute("aria-expanded", String(state.uiOpen));
        }
        uiToggle.addEventListener("click", function () {
          state.uiOpen = !state.uiOpen;
          applyUiOpen();
          saveState();
        });

        var countSeg = document.getElementById("countSeg");
        var theaterCountSeg = document.getElementById("theaterCountSeg");
        function syncCountSegs() {
          [countSeg, theaterCountSeg].forEach(function (seg) {
            if (!seg) return;
            seg.querySelectorAll("button[data-count]").forEach(function (x) {
              x.setAttribute("aria-pressed", String(parseInt(x.getAttribute("data-count"), 10) === state.count));
            });
          });
        }
        function setCount(n) {
          state.count = n;
          syncCountSegs();
          cancelSwap();
          if (!winVisible(wins[state.active])) setActive(state.order[0]);
          applyLayout();
          saveState();
        }
        [countSeg, theaterCountSeg].forEach(function (seg) {
          if (!seg) return;
          seg.addEventListener("click", function (e) {
            var b = e.target.closest("button[data-count]");
            if (!b) return;
            setCount(parseInt(b.getAttribute("data-count"), 10));
          });
        });

        var dmAllBtn = document.getElementById("dmAllBtn");
        var theaterDmBtn = document.getElementById("theaterDmBtn");
        function updateDmAllBtn() {
          var anyOn = wins.some(function (w) { return w.danmaku; });
          dmAllBtn.setAttribute("aria-pressed", String(anyOn));
          if (theaterDmBtn) theaterDmBtn.setAttribute("aria-pressed", String(anyOn));
        }
        function toggleAllDanmaku() {
          var anyOn = wins.some(function (w) { return w.danmaku; });
          wins.forEach(function (w) { setDanmaku(w, !anyOn); });
        }
        dmAllBtn.addEventListener("click", toggleAllDanmaku);
        /* ハイパーシアター中はツールバーが出ないため、シアターバーの
           弾幕ボタンでも同じ全窓ON/OFFができるようにする */
        if (theaterDmBtn) theaterDmBtn.addEventListener("click", function () { toggleAllDanmaku(); peekUI(); });

        document.getElementById("dmSend").addEventListener("click", sendOwnDanmaku);
        document.getElementById("dmText").addEventListener("keydown", function (e) {
          if (e.key === "Enter") sendOwnDanmaku();
        });
        function sendOwnDanmaku() {
          var el = document.getElementById("dmText");
          var text = el.value.trim();
          if (!text) return;
          wins.forEach(function (w) { if (w.channel) spawnDanmaku(w, text); });
          el.value = "";
        }
        document.getElementById("dmSpeed").addEventListener("input", function (e) {
          state.dmSpeed = parseInt(e.target.value, 10) || 170;
          saveState();
        });

        /* 弾幕の色（一色に統一）と透明度：変更したら表示中の弾幕にも
           その場で反映し、ブラウザに保存して次回も引き継ぐ */
        var dmColorEl = document.getElementById("dmColor");
        var dmOpacityEl = document.getElementById("dmOpacity");
        var dmOpacityVal = document.getElementById("dmOpacityVal");
        function applyDmStyle() {
          document.querySelectorAll(".dm-layer .dm").forEach(function (s) {
            s.style.color = state.dmColor;
            s.style.opacity = String(state.dmOpacity);
          });
        }
        dmColorEl.addEventListener("input", function (e) {
          if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) state.dmColor = e.target.value.toLowerCase();
          applyDmStyle();
          saveState();
        });
        dmOpacityEl.addEventListener("input", function (e) {
          var pct = parseInt(e.target.value, 10);
          if (!(pct >= 10 && pct <= 100)) pct = 100;
          state.dmOpacity = pct / 100;
          dmOpacityVal.textContent = pct + "%";
          applyDmStyle();
          saveState();
        });

