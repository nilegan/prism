// ---------------------------------------------------------------
// Настройки
// ---------------------------------------------------------------
// Вариант 1 — Discord. Создай вебхук в настройках нужного канала
// (Настройки канала → Интеграции → Вебхуки → Создать вебхук) и
// вставь ссылку сюда.
const DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/1533779112626360331/tjw_53g-Q_Lzh5TN8uvpSiXVS5R5JvBuWWdP9xnbQDPKt3aBqBm4ehKyQ8OceCqZ04EN";

// Вариант 2 — Google Таблицы. Вставь сюда URL веб-приложения
// Google Apps Script (как его сделать — см. README.md). Если этот
// URL задан, сайт также проверяет по таблице, не подавал ли уже
// кто-то заявку с таким же ником, и блокирует повтор.
const GOOGLE_SCRIPT_URL = "";

// Если оба поля пустые, форма просто покажет сообщение об успехе —
// данные никуда не улетят, кроме как в консоль браузера.

const MAX_MODS = 3;

// ---------------------------------------------------------------
// Элементы
// ---------------------------------------------------------------
const form = document.getElementById("whitelist-form");
const nicknameInput = document.getElementById("nickname");
const versionSelect = document.getElementById("version");
const loaderGroup = document.getElementById("loader-group");
const loaderInput = document.getElementById("loader");
const modsList = document.getElementById("mods-list");
const addModBtn = document.getElementById("add-mod");
const commentInput = document.getElementById("comment");
const statusEl = document.getElementById("form-status");
const submitBtn = form.querySelector(".submit-btn");
const submitBtnLabel = submitBtn.querySelector("span");

// ---------------------------------------------------------------
// Переключатель загрузчика (Forge / NeoForge / Не принципиально)
// ---------------------------------------------------------------
loaderGroup.addEventListener("click", (e) => {
  const btn = e.target.closest(".segmented-btn");
  if (!btn) return;

  [...loaderGroup.querySelectorAll(".segmented-btn")].forEach((b) => {
    b.setAttribute("aria-checked", "false");
  });
  btn.setAttribute("aria-checked", "true");
  loaderInput.value = btn.dataset.value;
});

// ---------------------------------------------------------------
// Динамические поля модов (максимум MAX_MODS), у каждой строки —
// свой переключатель «Мод / Модпак»
// ---------------------------------------------------------------
function renumberMods() {
  const rows = [...modsList.querySelectorAll(".mod-row")];
  rows.forEach((row, i) => {
    row.querySelector(".mod-index").textContent = i + 1;
    row.querySelector(".mod-input").name = `mod${i + 1}`;
  });
  addModBtn.disabled = rows.length >= MAX_MODS;
  addModBtn.textContent =
    rows.length >= MAX_MODS
      ? "максимум 3 мода"
      : "+ добавить ещё мод";
}

function modRowTemplate() {
  return `
    <span class="mod-index"></span>
    <input type="text" class="mod-input" placeholder="Название мода или модпака" maxlength="80">
    <div class="type-toggle" role="radiogroup" aria-label="Тип: мод или модпак">
      <button type="button" class="type-btn" data-value="Мод" role="radio" aria-checked="true">Мод</button>
      <button type="button" class="type-btn" data-value="Модпак" role="radio" aria-checked="false">Модпак</button>
    </div>
    <button type="button" class="remove-mod" aria-label="Убрать мод">×</button>
  `;
}

function addModRow() {
  const rows = modsList.querySelectorAll(".mod-row");
  if (rows.length >= MAX_MODS) return;

  const row = document.createElement("div");
  row.className = "mod-row";
  row.innerHTML = modRowTemplate();
  modsList.appendChild(row);
  renumberMods();
  row.querySelector(".mod-input").focus();
}

addModBtn.addEventListener("click", addModRow);

modsList.addEventListener("click", (e) => {
  const removeBtn = e.target.closest(".remove-mod");
  if (removeBtn) {
    removeBtn.closest(".mod-row").remove();
    renumberMods();
    return;
  }

  const typeBtn = e.target.closest(".type-btn");
  if (typeBtn) {
    const group = typeBtn.closest(".type-toggle");
    [...group.querySelectorAll(".type-btn")].forEach((b) =>
      b.setAttribute("aria-checked", "false")
    );
    typeBtn.setAttribute("aria-checked", "true");
  }
});

function resetModsToOne() {
  [...modsList.querySelectorAll(".mod-row")].slice(1).forEach((r) => r.remove());
  const firstRow = modsList.querySelector(".mod-row");
  firstRow.querySelector(".mod-input").value = "";
  const [firstType, secondType] = firstRow.querySelectorAll(".type-btn");
  firstType.setAttribute("aria-checked", "true");
  secondType.setAttribute("aria-checked", "false");
  renumberMods();
}

// ---------------------------------------------------------------
// Валидация
// ---------------------------------------------------------------
const NICK_RE = /^[A-Za-z0-9_]{3,16}$/;

function setInvalid(el, isInvalid) {
  el.classList.toggle("invalid", isInvalid);
}

function validate() {
  let ok = true;
  statusEl.classList.remove("form-status-ok");
  statusEl.textContent = "";

  const nickValid = NICK_RE.test(nicknameInput.value.trim());
  setInvalid(nicknameInput, !nickValid);
  if (!nickValid) ok = false;

  const versionValid = Boolean(versionSelect.value);
  setInvalid(versionSelect, !versionValid);
  if (!versionValid) ok = false;

  const loaderValid = Boolean(loaderInput.value);
  loaderGroup.style.outline = loaderValid ? "none" : "1px solid rgba(236,72,153,0.7)";
  loaderGroup.style.borderRadius = "12px";
  if (!loaderValid) ok = false;

  if (!ok) {
    statusEl.textContent = "Проверь ник (3–16 символов, латиница/цифры/«_»), версию и загрузчик.";
  }

  return ok;
}

// ---------------------------------------------------------------
// Сбор данных
// ---------------------------------------------------------------
function collectMods() {
  return [...modsList.querySelectorAll(".mod-row")]
    .map((row) => {
      const name = row.querySelector(".mod-input").value.trim();
      const checkedType = row.querySelector('.type-btn[aria-checked="true"]');
      const type = checkedType ? checkedType.dataset.value : "Мод";
      return name ? { name, type } : null;
    })
    .filter(Boolean);
}

// ---------------------------------------------------------------
// Проверка "этот ник уже подавал заявку" — через doGet Apps Script
// + JSONP (обычный fetch тут не подходит: Apps Script не отдаёт
// CORS-заголовки, и браузер не даст прочитать ответ на обычный
// cross-origin запрос).
// ---------------------------------------------------------------
function checkNicknameTaken(nickname) {
  return new Promise((resolve) => {
    if (!GOOGLE_SCRIPT_URL) {
      resolve(false);
      return;
    }

    const callbackName = `glintholdCheck_${Date.now()}`;
    const script = document.createElement("script");
    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      delete window[callbackName];
      script.remove();
    };

    window[callbackName] = (res) => {
      if (settled) return;
      settled = true;
      resolve(Boolean(res && res.taken));
      cleanup();
    };

    // если сервер не ответил за 5 секунд — не блокируем отправку
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(false);
      cleanup();
    }, 5000);

    script.onerror = () => {
      if (settled) return;
      settled = true;
      resolve(false);
      cleanup();
    };

    const url = new URL(GOOGLE_SCRIPT_URL);
    url.searchParams.set("action", "check");
    url.searchParams.set("nickname", nickname);
    url.searchParams.set("callback", callbackName);
    script.src = url.toString();
    document.body.appendChild(script);
  });
}

// ---------------------------------------------------------------
// Отправка в Discord
// ---------------------------------------------------------------
async function sendToDiscord(data) {
  const embed = {
    title: "Новая заявка на вайтлист — GLINTHOLD",
    color: 0x8b5cf6,
    fields: [
      { name: "Ник", value: data.nickname, inline: true },
      { name: "Версия", value: data.version, inline: true },
      { name: "Загрузчик", value: data.loader, inline: true },
      {
        name: "Моды/модпаки",
        value: data.mods.length
          ? data.mods.map((m) => `${m.name} (${m.type})`).join(", ")
          : "не указаны",
      },
    ],
  };
  if (data.comment) {
    embed.fields.push({ name: "Комментарий", value: data.comment });
  }

  await fetch(DISCORD_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ embeds: [embed] }),
  });
}

// ---------------------------------------------------------------
// Отправка в Google Таблицы (через Apps Script веб-приложение)
// ---------------------------------------------------------------
async function sendToGoogleSheets(data) {
  // Apps Script веб-приложения не отдают CORS-заголовки на POST,
  // поэтому шлём в режиме no-cors: ответ прочитать нельзя, но
  // строка в таблице всё равно появится (дедуп мы уже проверили
  // заранее через checkNicknameTaken).
  await fetch(GOOGLE_SCRIPT_URL, {
    method: "POST",
    mode: "no-cors",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      timestamp: new Date().toISOString(),
      nickname: data.nickname,
      version: data.version,
      loader: data.loader,
      mods: data.mods.map((m) => `${m.name} (${m.type})`).join("; "),
      comment: data.comment,
    }),
  });
}

// ---------------------------------------------------------------
// Отправка формы
// ---------------------------------------------------------------
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!validate()) return;

  const nickname = nicknameInput.value.trim();

  submitBtn.disabled = true;
  submitBtnLabel.textContent = "Проверяем…";

  const taken = await checkNicknameTaken(nickname);
  if (taken) {
    submitBtn.disabled = false;
    submitBtnLabel.textContent = "Отправить заявку";
    statusEl.textContent = `Заявка с ником «${nickname}» уже есть в списке. Если это ты — просто дождись рассмотрения.`;
    setInvalid(nicknameInput, true);
    return;
  }

  submitBtnLabel.textContent = "Отправляем…";

  const data = {
    nickname,
    version: versionSelect.value,
    loader: loaderInput.value,
    mods: collectMods(),
    comment: commentInput.value.trim(),
  };

  if (DISCORD_WEBHOOK_URL) {
    try {
      await sendToDiscord(data);
    } catch (err) {
      console.error("Не удалось отправить в Discord:", err);
    }
  }

  if (GOOGLE_SCRIPT_URL) {
    try {
      await sendToGoogleSheets(data);
    } catch (err) {
      console.error("Не удалось отправить в Google Таблицы:", err);
    }
  }

  submitBtn.disabled = false;
  submitBtnLabel.textContent = "Отправить заявку";

  statusEl.classList.add("form-status-ok");
  statusEl.textContent = "Заявка отправлена! Дождись рассмотрения администрацией сервера.";

  form.reset();
  loaderInput.value = "";
  [...loaderGroup.querySelectorAll(".segmented-btn")].forEach((b) =>
    b.setAttribute("aria-checked", "false")
  );
  resetModsToOne();
});

renumberMods();
