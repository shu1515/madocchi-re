        /* ---------------- danmaku engine ---------------- */
        function spawnDanmaku(w, text) {
          var layer = w.refs.layer;
          if (!w.danmaku || !winVisible(w) || !text) return;
          if (layer.childElementCount > 60) return;
          var span = document.createElement("span");
          span.className = "dm";
          span.textContent = text;
          /* 色は投稿者ごとのTwitchカラーではなく全コメント共通の1色に統一し、
             透明度も共通設定を使う（ツールバーの「弾幕を流す」行で変更できる） */
          span.style.color = state.dmColor;
          span.style.opacity = String(state.dmOpacity);
          layer.appendChild(span);
          var W = layer.clientWidth, H = layer.clientHeight;
          var sw = span.offsetWidth;
          if (!W || !H) { span.remove(); return; }
          var laneH = 32;
          var lanes = Math.max(1, Math.floor(H / laneH));
          var now = performance.now();
          var best = 0, bestT = Infinity;
          for (var i = 0; i < lanes; i++) {
            var t = w.laneFree[i] || 0;
            if (t < bestT) { bestT = t; best = i; }
          }
          var speed = state.dmSpeed * (0.92 + Math.random() * 0.16);
          var dur = ((W + sw) / speed) * 1000;
          w.laneFree[best] = now + (sw / speed) * 1000 + 140;
          span.style.top = (best * laneH + 5) + "px";
          var anim = span.animate(
            [{ transform: "translateX(" + W + "px)" }, { transform: "translateX(" + (-sw) + "px)" }],
            { duration: dur, easing: "linear" }
          );
          anim.onfinish = function () { span.remove(); };
          anim.oncancel = function () { span.remove(); };
        }

        /* ---------------- Twitch chat IRC (anonymous, read-only) ---------------- */
        function setDot(w, cls, title) {
          w.refs.dot.className = "dot" + (cls ? " " + cls : "");
          w.refs.dot.title = title;
        }
        function syncIRC(w) {
          var should = w.danmaku && w.channel && winVisible(w);
          if (should) {
            if (!w.ws) ircConnect(w);
          } else {
            ircDisconnect(w);
            setDot(w, "", "弾幕チャット：未接続");
          }
        }
        function ircDisconnect(w) {
          w.wsManual = true;
          if (w.reconnectTimer) { clearTimeout(w.reconnectTimer); w.reconnectTimer = null; }
          if (w.ws) { try { w.ws.close(); } catch (e) {} w.ws = null; }
        }
        function ircConnect(w) {
          w.wsManual = false;
          setDot(w, "connecting", "弾幕チャット：接続中…");
          var ws;
          try { ws = new WebSocket("wss://irc-ws.chat.twitch.tv:443"); }
          catch (e) { scheduleReconnect(w); return; }
          w.ws = ws;
          var channel = w.channel;
          ws.onopen = function () {
            ws.send("CAP REQ :twitch.tv/tags twitch.tv/commands");
            ws.send("PASS SCHMOOPIIE");
            ws.send("NICK justinfan" + Math.floor(10000 + Math.random() * 89999));
            ws.send("JOIN #" + channel);
            w.backoff = 3000;
            setDot(w, "on", "弾幕チャット：接続中（#" + channel + "）");
          };
          ws.onmessage = function (ev) {
            var lines = String(ev.data).split("\r\n");
            for (var k = 0; k < lines.length; k++) handleIRCLine(w, lines[k]);
          };
          ws.onclose = function () {
            if (w.ws === ws) w.ws = null;
            if (!w.wsManual) scheduleReconnect(w);
          };
          ws.onerror = function () { try { ws.close(); } catch (e) {} };
        }
        function scheduleReconnect(w) {
          if (w.reconnectTimer) return;
          setDot(w, "connecting", "弾幕チャット：再接続待ち…");
          w.reconnectTimer = setTimeout(function () {
            w.reconnectTimer = null;
            if (w.danmaku && w.channel && winVisible(w) && !w.ws) ircConnect(w);
          }, w.backoff);
          w.backoff = Math.min(30000, w.backoff * 2);
        }
        function handleIRCLine(w, line) {
          if (!line) return;
          if (line.indexOf("PING") === 0) {
            if (w.ws && w.ws.readyState === 1) w.ws.send("PONG :tmi.twitch.tv");
            return;
          }
          var tags = {};
          var rest = line;
          if (rest.charAt(0) === "@") {
            var sp = rest.indexOf(" ");
            var raw = rest.slice(1, sp);
            rest = rest.slice(sp + 1);
            raw.split(";").forEach(function (kv) {
              var eq = kv.indexOf("=");
              if (eq > 0) tags[kv.slice(0, eq)] = kv.slice(eq + 1);
            });
          }
          if (rest.indexOf(" PRIVMSG ") === -1) return;
          var trail = rest.indexOf(" :");
          if (trail === -1) return;
          var msg = rest.slice(trail + 2);
          if (tags.emotes) msg = stripEmotes(msg, tags.emotes);
          msg = msg.replace(/\s+/g, " ").trim();
          if (msg) spawnDanmaku(w, msg);
        }
        function stripEmotes(msg, emotes) {
          var ranges = [];
          emotes.split("/").forEach(function (part) {
            var colon = part.indexOf(":");
            if (colon === -1) return;
            part.slice(colon + 1).split(",").forEach(function (r) {
              var d = r.split("-");
              if (d.length === 2) ranges.push([parseInt(d[0], 10), parseInt(d[1], 10)]);
            });
          });
          if (!ranges.length) return msg;
          var chars = msg.split("");
          ranges.forEach(function (rg) {
            for (var i = rg[0]; i <= rg[1] && i < chars.length; i++) chars[i] = "";
          });
          return chars.join("");
        }

