        /* ---------------- 窓の交換 ----------------
           窓ヘッダーの交換ボタンを押した窓を「交換元」として選び、続けて
           別の窓の交換ボタンを押すと、その2窓の表示位置が入れ替わる
           （1⇔2、1⇔3、2⇔3 など、表示中の窓すべてのペアが対象）。
           入れ替えるのは state.order（位置と中身の対応）だけなので、
           配信もチャットも再読み込みされず再生したまま位置が変わる。
           ハイパーシアター中はヘッダーが出ないため、シアターバーの
           窓番号ボタンでも同じ2ステップ操作ができる */
        var swapArm = -1; /* 交換元として選択中の窓番号（-1 = 未選択） */
        var theaterSwapSeg = document.getElementById("theaterSwapSeg");
        var theaterSwapWrap = document.getElementById("theaterSwapWrap");
        var swapHint = document.getElementById("swapHint");
        var theaterSwapBtns = [];
        for (var sbi = 0; sbi < 4; sbi++) {
          (function (s) {
            var b = document.createElement("button");
            b.type = "button";
            b.textContent = "窓" + (s + 1);
            b.setAttribute("aria-pressed", "false");
            b.addEventListener("click", function () { onSwapPick(state.order[s]); peekUI(); });
            theaterSwapSeg.appendChild(b);
            theaterSwapBtns.push(b);
          })(sbi);
        }
        function onSwapPick(i) {
          if (state.count < 2 || !wins[i] || !winVisible(wins[i])) return;
          if (swapArm === -1) {
            swapArm = i;
          } else if (swapArm === i) {
            swapArm = -1; /* 同じ窓をもう一度押したら取り消し */
          } else {
            var a = swapArm;
            swapArm = -1;
            var sa = state.order.indexOf(a), sb = state.order.indexOf(i);
            if (sa !== -1 && sb !== -1 && sa !== sb) {
              var t = state.order[sa];
              state.order[sa] = state.order[sb];
              state.order[sb] = t;
              applyLayout();
              saveState();
            }
          }
          updateSwapUI();
        }
        function cancelSwap() {
          swapArm = -1;
          updateSwapUI();
        }
        function updateSwapUI() {
          wins.forEach(function (w) {
            var src = w.i === swapArm;
            w.el.classList.toggle("swap-source", src);
            w.refs.swapBtn.setAttribute("aria-pressed", String(src));
          });
          document.body.classList.toggle("swap-arming", swapArm !== -1);
          theaterSwapBtns.forEach(function (b, s) {
            b.style.display = s < state.count ? "" : "none";
            b.setAttribute("aria-pressed", String(swapArm !== -1 && state.order[s] === swapArm));
          });
          if (theaterSwapWrap) theaterSwapWrap.style.display = state.count >= 2 ? "" : "none";
          if (swapArm !== -1) {
            swapHint.textContent = "窓" + (state.order.indexOf(swapArm) + 1) + " を選択中：交換先の窓を選んでください（同じ窓をもう一度押すか Esc で取消）";
            swapHint.classList.add("show");
          } else {
            swapHint.classList.remove("show");
          }
        }

