        /* ---------------- favorites ---------------- */
        var favChips = document.getElementById("favChips");
        function renderFavorites() {
          favChips.innerHTML = "";
          state.favorites.forEach(function (f, idx) {
            var chip = document.createElement("span");
            chip.className = "chip";
            var main = document.createElement("button");
            main.type = "button";
            main.className = "chip-main";
            main.textContent = f.name;
            main.title = f.id + " を選択中の窓に表示";
            main.addEventListener("click", function () {
              var aw = wins[state.active];
              var target = (aw && winVisible(aw)) ? aw : wins[state.order[0]];
              setChannel(target, f.id, false);
              target.refs.input.value = f.id;
            });
            var del = document.createElement("button");
            del.type = "button";
            del.className = "chip-del";
            del.textContent = "×";
            del.title = f.name + " を削除";
            del.setAttribute("aria-label", f.name + " を削除");
            del.addEventListener("click", function () {
              state.favorites.splice(idx, 1);
              renderFavorites();
              saveState();
            });
            chip.appendChild(main);
            chip.appendChild(del);
            favChips.appendChild(chip);
          });
        }
        document.getElementById("favAdd").addEventListener("click", function () {
          var nameEl = document.getElementById("favName");
          var idEl = document.getElementById("favId");
          var id = parseChannel(idEl.value);
          if (id === null || id === "") {
            idEl.classList.add("err");
            setTimeout(function () { idEl.classList.remove("err"); }, 900);
            return;
          }
          state.favorites.push({ name: nameEl.value.trim() || id, id: id });
          nameEl.value = "";
          idEl.value = "";
          renderFavorites();
          saveState();
        });

