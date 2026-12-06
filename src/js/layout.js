        /* ---------------- layout & splitters ---------------- */
        function applyLayout() {
          var n = state.count, c = state.col, r = state.row;
          var g = state.theater ? 0 : 8;
          stage.style.setProperty("--gap", g + "px");
          stage.style.gap = g + "px";
          if (n === 1) {
            stage.style.gridTemplateColumns = "1fr";
            stage.style.gridTemplateRows = "1fr";
          } else {
            stage.style.gridTemplateColumns = c + "fr " + (1 - c) + "fr";
            stage.style.gridTemplateRows = n === 2 ? "1fr" : r + "fr " + (1 - r) + "fr";
          }
          var place = {
            1: [[1, 1, 2, 2]],
            2: [[1, 1, 2, 2], [2, 1, 3, 2]],
            3: [[1, 1, 2, 3], [2, 1, 3, 2], [2, 2, 3, 3]],
            4: [[1, 1, 2, 2], [2, 1, 3, 2], [1, 2, 2, 3], [2, 2, 3, 3]]
          }[n];
          for (var s = 0; s < wins.length; s++) {
            var w = wins[state.order[s]];
            if (s < n) {
              w.el.style.display = "flex";
              w.el.style.gridColumn = place[s][0] + " / " + place[s][2];
              w.el.style.gridRow = place[s][1] + " / " + place[s][3];
            } else {
              w.el.style.display = "none";
            }
            /* 左下の「窓N」ラベルは中身ではなく表示位置の番号に合わせる
               （交換すると番号は位置に残り、中身だけが入れ替わる） */
            w.refs.num.textContent = "窓" + (s + 1);
            renderWindow(w);
            syncIRC(w);
          }
          positionSplitters();
          /* 分割比が変われば面積比も変わるため、サイズ連動の音量も追従させる
             （スプリッターのドラッグ中も含め、レイアウトが決まるたびに呼ぶ） */
          applyAllVolumes();
        }

        function positionSplitters() {
          var n = state.count;
          var W = stage.clientWidth, H = stage.clientHeight;
          var g = state.theater ? 0 : 8;
          /* シアター中もスプリッターを生かす（すき間ゼロなので位置は境界そのもの） */
          if (n >= 2) {
            splitV.classList.remove("hidden");
            splitV.style.left = ((W - g) * state.col + g / 2) + "px";
          } else splitV.classList.add("hidden");
          if (n >= 3) {
            splitH.classList.remove("hidden");
            splitH.style.top = ((H - g) * state.row + g / 2) + "px";
            if (n === 3) {
              var x = (W - g) * state.col + g;
              splitH.style.left = x + "px";
              splitH.style.width = (W - x) + "px";
            } else {
              splitH.style.left = "0px";
              splitH.style.width = "100%";
            }
          } else splitH.classList.add("hidden");
        }

        function dragSplitter(el, isV) {
          el.addEventListener("pointerdown", function (e) {
            e.preventDefault();
            el.setPointerCapture(e.pointerId);
            stage.classList.add("dragging");
            var move = function (ev) {
              var rect = stage.getBoundingClientRect();
              var g = state.theater ? 0 : 8;
              var ratio;
              if (isV) ratio = (ev.clientX - rect.left - g / 2) / (rect.width - g);
              else ratio = (ev.clientY - rect.top - g / 2) / (rect.height - g);
              ratio = Math.min(0.85, Math.max(0.15, ratio));
              if (isV) state.col = ratio; else state.row = ratio;
              applyLayout();
            };
            var up = function () {
              stage.classList.remove("dragging");
              saveState();
              el.removeEventListener("pointermove", move);
              el.removeEventListener("pointerup", up);
              el.removeEventListener("pointercancel", up);
            };
            el.addEventListener("pointermove", move);
            el.addEventListener("pointerup", up);
            el.addEventListener("pointercancel", up);
          });
          /* ダブルクリックで均等（50%）に戻す */
          el.addEventListener("dblclick", function () {
            if (isV) state.col = 0.5; else state.row = 0.5;
            applyLayout();
            saveState();
          });
        }
        dragSplitter(splitV, true);
        dragSplitter(splitH, false);
        window.addEventListener("resize", positionSplitters);

