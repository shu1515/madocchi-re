        function parseChannel(raw) {
          if (!raw) return "";
          var s = String(raw).trim();
          var m = s.match(/twitch\.tv\/([A-Za-z0-9_]+)/);
          if (m) s = m[1];
          s = s.replace(/^[@#]/, "").replace(/\/.*$/, "").toLowerCase();
          return /^[a-z0-9_]{3,25}$/.test(s) ? s : null;
        }

        function playerURL(ch) {
          return "https://player.twitch.tv/?channel=" + encodeURIComponent(ch) +
            "&" + PARENT_QS + "&autoplay=true&muted=true";
        }
        function chatURL(ch) {
          return "https://www.twitch.tv/embed/" + encodeURIComponent(ch) + "/chat?" +
            PARENT_QS + (DARKCHAT ? "&darkpopout" : "");
        }

        function setChannel(w, ch, fromUser) {
          if (ch === null) {
            w.refs.input.classList.add("err");
            setTimeout(function () { w.refs.input.classList.remove("err"); }, 900);
            return;
          }
          w.channel = ch;
          w.refs.input.value = ch;
          w.refs.name.textContent = ch || "";
          if (ch) {
            w.refs.openLink.href = "https://www.twitch.tv/" + encodeURIComponent(ch);
            w.refs.openLink.style.display = "";
          } else {
            w.refs.openLink.removeAttribute("href");
            w.refs.openLink.style.display = "none";
          }
          /* チャンネルを変えたら古いプレイヤーを必ず破棄してから作り直す
             （残すと前の配信が裏で再生し続け、音量操作もずれる） */
          if (w.rendered) teardownPlayer(w);
          w.rendered = false;
          renderWindow(w);
          syncIRC(w);
          saveState();
        }

        function teardownPlayer(w) {
          if (w.player) { try { w.player.pause(); } catch (e) {} w.player = null; }
          w.playerReady = false;
          w.volUnsupported = false;
          w.lastVolApplied = -1;
          var holder = w.refs.playerWrap.querySelector(".player-holder");
          if (holder) holder.remove();
          var old = w.refs.playerWrap.querySelector("iframe.player");
          if (old) old.remove();
        }

        function renderWindow(w) {
          var visible = winVisible(w);
          if (!visible) {
            if (w.rendered) {
              teardownPlayer(w);
              w.refs.chatFrame.removeAttribute("src");
              w.rendered = false;
            }
            return;
          }
          if (!w.channel) {
            w.refs.empty.style.display = "flex";
            return;
          }
          w.refs.empty.style.display = "none";
          if (w.rendered) return;
          w.refs.chatFrame.src = chatURL(w.channel);
          w.rendered = true;
          /* まず公式 Embed JS（Twitch.Player）で作る：このAPI経由でないと
             setVolume / setMuted で窓ごとの音量を操作できない。
             SDK が読み込めなかった環境では素の iframe にフォールバックし、
             その窓は volUnsupported として音量操作の対象外にする */
          if (window.Twitch && window.Twitch.Player) {
            var holder = document.createElement("div");
            holder.className = "player-holder";
            holder.id = "tw-player-" + w.i;
            w.refs.playerWrap.insertBefore(holder, w.refs.layer);
            try {
              var tp = new window.Twitch.Player(holder.id, {
                width: "100%",
                height: "100%",
                channel: w.channel,
                parent: parentHosts(),
                autoplay: true,
                muted: true
              });
              w.player = tp;
              tp.addEventListener(window.Twitch.Player.READY, function () {
                w.playerReady = true;
                w.lastVolApplied = -1;
                applyVolumeToWindow(w);
                updateVolumeUI();
              });
            } catch (e) {
              w.player = null;
              holder.remove();
              renderFallbackPlayer(w);
            }
          } else {
            renderFallbackPlayer(w);
          }
        }

        function renderFallbackPlayer(w) {
          w.volUnsupported = true;
          var f = document.createElement("iframe");
          f.className = "player";
          f.title = "Twitchプレイヤー";
          f.setAttribute("allowfullscreen", "");
          f.setAttribute("allow", "autoplay; fullscreen; encrypted-media; picture-in-picture; speaker-selection");
          f.src = playerURL(w.channel);
          w.refs.playerWrap.insertBefore(f, w.refs.layer);
          updateVolumeUI();
        }

        /* ---------------- volume engine ----------------
           面積比はレイアウトの分割比（state.col / state.row）から出す。
           スロット（表示位置）ごとの面積割合：
             1窓: [1]
             2窓: [col, 1-col]
             3窓: [col, (1-col)*row, (1-col)*(1-row)]（左が縦長）
             4窓: [col*row, (1-col)*row, col*(1-row), (1-col)*(1-row)]
           サイズ連動 ON の実効音量は「一番大きい窓＝マスター音量」とし、
           他の窓は面積比で下げる。面積 8:2 なら大きい窓がマスター100%、
           小さい窓がその 2/8＝25% になり、音量比も 8:2 になる。
           連動 OFF の実効音量は マスター × 窓ごとの個別音量。 */
        function slotAreas() {
          var n = state.count, c = state.col, r = state.row;
          if (n === 1) return [1];
          if (n === 2) return [c, 1 - c];
          if (n === 3) return [c, (1 - c) * r, (1 - c) * (1 - r)];
          return [c * r, (1 - c) * r, c * (1 - r), (1 - c) * (1 - r)];
        }
        function areaOfWindow(w) {
          var s = slotOf(w);
          if (s < 0 || s >= state.count) return 0;
          return slotAreas()[s];
        }
        function volumeFactor(w) {
          if (!state.volLink) return state.winVolumes[w.i];
          var areas = slotAreas();
          var max = 0;
          areas.forEach(function (a) { if (a > max) max = a; });
          if (!max) return 1;
          return areaOfWindow(w) / max;
        }
        function effectiveVolume(w) {
          if (!winVisible(w)) return 0;
          var v = state.masterVolume * volumeFactor(w);
          return Math.min(1, Math.max(0, v));
        }
        function applyVolumeToWindow(w) {
          if (!w.player || !w.playerReady) return;
          var eff = effectiveVolume(w);
          var muted = state.masterMuted || eff <= 0;
          var key = Math.round(eff * 200) + (muted ? ":m" : "");
          if (w.lastVolApplied === key) return;
          w.lastVolApplied = key;
          try {
            w.player.setVolume(eff);
            w.player.setMuted(muted);
          } catch (e) {}
        }
        function applyAllVolumes() {
          wins.forEach(applyVolumeToWindow);
          updateVolumeUI();
        }

        function setChat(w, on) {
          w.chat = on;
          w.refs.chatWrap.classList.toggle("closed", !on);
          w.refs.chatBtn.setAttribute("aria-pressed", String(on));
          w.refs.centerChat.setAttribute("aria-pressed", String(on));
          saveState();
        }

        function setDanmaku(w, on) {
          w.danmaku = on;
          w.refs.dmBtn.setAttribute("aria-pressed", String(on));
          if (!on) { w.refs.layer.innerHTML = ""; w.laneFree = {}; }
          syncIRC(w);
          updateDmAllBtn();
          saveState();
        }

