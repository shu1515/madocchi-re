        /* ---------------- volume controls ----------------
           マスターボリュームはツールバーの細いバーとシアターバーの両方に
           同じスライダーを置き、常に同期させる。サイズ連動の ON/OFF と
           ミュートも両方から操作できる。窓ごとの行は設定パネル内に置き、
           連動 ON のときは面積比から決まる割合を表示（操作不可）、
           OFF のときは個別音量として編集できる */
        var masterVolEl = document.getElementById("masterVol");
        var masterVolVal = document.getElementById("masterVolVal");
        var masterMuteBtn = document.getElementById("masterMuteBtn");
        var masterMuteLabel = document.getElementById("masterMuteLabel");
        var volLinkBtn = document.getElementById("volLinkBtn");
        var theaterMasterVolEl = document.getElementById("theaterMasterVol");
        var theaterMasterVolVal = document.getElementById("theaterMasterVolVal");
        var theaterMuteBtn = document.getElementById("theaterMuteBtn");
        var theaterVolLinkBtn = document.getElementById("theaterVolLinkBtn");
        var volRowsEl = document.getElementById("volRows");
        var volNoteEl = document.getElementById("volNote");
        var volRowRefs = [];
        wins.forEach(function (w, i) {
          var row = document.createElement("div");
          row.className = "vol-row";
          var label = document.createElement("span");
          label.className = "vol-row-label";
          var slider = document.createElement("input");
          slider.type = "range";
          slider.min = "0"; slider.max = "100"; slider.step = "1";
          slider.setAttribute("aria-label", "窓ごとの音量");
          var eff = document.createElement("span");
          eff.className = "vol-row-eff";
          slider.addEventListener("input", function () {
            state.winVolumes[i] = (parseInt(slider.value, 10) || 0) / 100;
            applyAllVolumes();
            saveState();
          });
          row.appendChild(label);
          row.appendChild(slider);
          row.appendChild(eff);
          volRowsEl.appendChild(row);
          volRowRefs.push({ row: row, label: label, slider: slider, eff: eff });
        });
        function updateVolumeUI() {
          if (!masterVolEl) return;
          var pct = Math.round(state.masterVolume * 100);
          [masterVolEl, theaterMasterVolEl].forEach(function (el) {
            if (el && document.activeElement !== el) el.value = String(pct);
          });
          masterVolVal.textContent = pct + "%";
          if (theaterMasterVolVal) theaterMasterVolVal.textContent = pct + "%";
          masterMuteBtn.setAttribute("aria-pressed", String(state.masterMuted));
          masterMuteLabel.textContent = state.masterMuted ? "音を出す" : "ミュート";
          masterMuteBtn.title = state.masterMuted
            ? "いまは全体がミュート中です。押すと音が出ます"
            : "全体をミュートします";
          if (theaterMuteBtn) {
            theaterMuteBtn.setAttribute("aria-pressed", String(state.masterMuted));
            theaterMuteBtn.textContent = state.masterMuted ? "音を出す" : "ミュート";
          }
          volLinkBtn.setAttribute("aria-pressed", String(state.volLink));
          if (theaterVolLinkBtn) theaterVolLinkBtn.setAttribute("aria-pressed", String(state.volLink));
          var anyUnsupported = false;
          wins.forEach(function (w, i) {
            var visible = winVisible(w);
            var eff = effectiveVolume(w);
            var effPct = Math.round(eff * 100);
            if (visible && w.channel && w.volUnsupported) anyUnsupported = true;
            w.refs.volBadge.textContent = (visible && w.channel) ? ("音量 " + effPct + "%") : "";
            var rr = volRowRefs[i];
            if (!rr) return;
            rr.row.style.display = visible ? "" : "none";
            if (!visible) return;
            var slot = slotOf(w);
            rr.label.textContent = "窓" + (slot + 1) + "：" + (w.channel || "未設定") +
              "（面積 " + Math.round(areaOfWindow(w) * 100) + "%）";
            rr.slider.disabled = state.volLink;
            rr.slider.title = state.volLink
              ? "サイズ連動がONのため、面積比から自動で決まります"
              : "この窓の個別音量（実効音量＝マスター×この値）";
            var shown = state.volLink ? Math.round(volumeFactor(w) * 100) : Math.round(state.winVolumes[i] * 100);
            if (document.activeElement !== rr.slider) rr.slider.value = String(shown);
            rr.eff.textContent = "実効 " + effPct + "%" +
              (state.masterMuted ? "（ミュート中）" : "") +
              (w.channel && w.volUnsupported ? " ※この窓は音量操作不可" : "");
          });
          if (volNoteEl) volNoteEl.hidden = !anyUnsupported;
        }
        function setMasterVolume(pct, unmuteOnDrag) {
          if (!(pct >= 0 && pct <= 100)) pct = 0;
          state.masterVolume = pct / 100;
          if (unmuteOnDrag && pct > 0 && state.masterMuted) state.masterMuted = false;
          applyAllVolumes();
          saveState();
        }
        function toggleMasterMute() {
          state.masterMuted = !state.masterMuted;
          applyAllVolumes();
          saveState();
        }
        function toggleVolLink() {
          state.volLink = !state.volLink;
          applyAllVolumes();
          saveState();
        }
        masterVolEl.addEventListener("input", function () { setMasterVolume(parseInt(masterVolEl.value, 10), true); });
        if (theaterMasterVolEl) theaterMasterVolEl.addEventListener("input", function () { setMasterVolume(parseInt(theaterMasterVolEl.value, 10), true); peekUI(); });
        masterMuteBtn.addEventListener("click", toggleMasterMute);
        if (theaterMuteBtn) theaterMuteBtn.addEventListener("click", function () { toggleMasterMute(); peekUI(); });
        volLinkBtn.addEventListener("click", toggleVolLink);
        if (theaterVolLinkBtn) theaterVolLinkBtn.addEventListener("click", function () { toggleVolLink(); peekUI(); });

