import puppeteer from "puppeteer-core";

const BASE = process.env.GOLDBOX_URL || "http://localhost:12000";
const failures = [];
const pageErrors = [];

function check(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
  } else {
    failures.push(message);
    console.log(`  ✗ ${message}`);
  }
}

async function clickText(page, text) {
  const clicked = await page.evaluate((needle) => {
    const buttons = Array.from(document.querySelectorAll("button"));
    const target = buttons.find((button) => (button.innerText || "").includes(needle) && !button.disabled);
    if (!target) return false;
    target.click();
    return true;
  }, text);
  if (!clicked) throw new Error(`Кнопка не найдена: ${text}`);
}

async function waitText(page, text, timeout = 15000) {
  await page.waitForFunction(
    (needle) => document.body && document.body.innerText.includes(needle),
    { timeout },
    text
  );
}

async function state(page) {
  return page.evaluate(() => (window.__goldbox ? window.__goldbox.state() : null));
}

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"]
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });

  console.log("1. Загрузка GoldBox");
  await page.goto(`${BASE}/?debug=1`, { waitUntil: "networkidle2" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle2" });
  await waitText(page, "GOLDBOX");
  check(true, "приложение загрузилось");

  console.log("2. AI Game Creator (демо-шаблон)");
  await clickText(page, "AI");
  await waitText(page, "Сделать через нейросеть");
  await page.click(".ai-examples button");
  await page.click(".ai-demo-toggle input");
  await clickText(page, "Создать игру");
  await waitText(page, "Открыть в редакторе", 20000);
  const summary = await page.evaluate(() => document.querySelector(".ai-result")?.innerText || "");
  check(summary.includes("ДЕМО-ШАБЛОН"), "демо явно помечено как шаблон");
  check(!summary.includes("Сделано с помощью нейросети"), "демо не получает AI-отметку");
  await clickText(page, "Открыть в редакторе");
  await waitText(page, "Запустить игру");
  check(true, "проект открылся в редакторе");
  await new Promise((resolve) => setTimeout(resolve, 700));
  const blockState = await page.evaluate(() => ({
    toast: document.querySelector(".toast")?.innerText || "",
    blocks: document.querySelectorAll(".blocklyDraggable").length
  }));
  check(!blockState.toast.includes("Не удалось загрузить блоки"), "визуальные блоки загрузились без ошибок");
  check(blockState.blocks > 0, "визуальные блоки отрисованы в рабочей области");
  const blocksBeforeSearch = blockState.blocks;
  await page.type('input[placeholder="Поиск блоков..."]', "Изменить счётчик");
  await page.waitForSelector(".block-search-results button", { timeout: 5000 });
  await page.click(".block-search-results button");
  await new Promise((resolve) => setTimeout(resolve, 500));
  const blocksAfterSearch = await page.evaluate(() => document.querySelectorAll(".blocklyDraggable").length);
  check(blocksAfterSearch === blocksBeforeSearch + 1, "поиск блоков добавляет блок в рабочую область");
  await page.click('[title="Отменить изменение блоков"]');
  await new Promise((resolve) => setTimeout(resolve, 500));
  const blocksAfterUndo = await page.evaluate(() => document.querySelectorAll(".blocklyDraggable").length);
  check(blocksAfterUndo === blocksBeforeSearch, "Undo удаляет добавленный блок");
  await page.click('[title="Повторить изменение блоков"]');
  await new Promise((resolve) => setTimeout(resolve, 500));
  const blocksAfterRedo = await page.evaluate(() => document.querySelectorAll(".blocklyDraggable").length);
  check(blocksAfterRedo === blocksBeforeSearch + 1, "Redo возвращает удалённый блок");
  await page.click('[title="Отменить изменение блоков"]');
  await new Promise((resolve) => setTimeout(resolve, 400));

  console.log("3. Кастомизация персонажа");
  await clickText(page, "Игрок");
  await clickText(page, "Настроить внешность");
  await waitText(page, "Внешность игрока");
  await clickText(page, "Волосы");
  await clickText(page, "Длинные");
  await clickText(page, "Готово");
  await new Promise((resolve) => setTimeout(resolve, 1200));
  const hair = await page.evaluate(() => {
    const raw = localStorage.getItem("goldbox.draft.v3");
    return raw ? JSON.parse(raw).player?.appearance?.hairStyle : null;
  });
  check(hair === "long", "выбранная причёска сохраняется в проекте");

  console.log("4. Редактор NPC и диалогов");
  await clickText(page, "NPC");
  await clickText(page, "Хранитель");
  await clickText(page, "Диалог");
  await waitText(page, "Реплики");
  const dialogueEditor = await page.evaluate(() => document.querySelector(".dialogue-editor")?.innerText || "");
  check(dialogueEditor.includes("Реплики") || dialogueEditor.includes("Привет"), "редактор диалогов открылся с репликами");
  await page.evaluate(() => {
    const close = document.querySelector(".dialogue-editor .close-modal");
    if (close) close.click();
  });

  console.log("5. Запуск игры и физика персонажа");
  await clickText(page, "Запустить игру");
  await page.waitForFunction(() => Boolean(window.__goldbox), { timeout: 20000 });
  await new Promise((resolve) => setTimeout(resolve, 800));
  const start = await state(page);
  check(Boolean(start && start.player), "рантайм сообщает позицию игрока");
  check(start.objects.some((object) => object.name === "Кристалл 1"), "объекты проекта загружены в игру");
  check(start.zones.length >= 6, "триггерные области загружены в игру");

  await page.keyboard.down("w");
  await new Promise((resolve) => setTimeout(resolve, 900));
  await page.keyboard.up("w");
  const moved = await state(page);
  check(moved.player[2] < start.player[2] - 0.2, `игрок идёт вперёд (${start.player[2].toFixed(2)} → ${moved.player[2].toFixed(2)})`);

  await page.keyboard.press("Space");
  let peak = moved.player[1];
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 70));
    const current = await state(page);
    peak = Math.max(peak, current.player[1]);
  }
  check(peak > moved.player[1] + 0.25, `прыжок поднимает игрока (${moved.player[1].toFixed(2)} → ${peak.toFixed(2)})`);
  await new Promise((resolve) => setTimeout(resolve, 1200));
  await page.keyboard.press("v");
  await new Promise((resolve) => setTimeout(resolve, 300));
  const firstPerson = await page.evaluate(() => document.body.innerText);
  check(firstPerson.includes("1-е лицо"), "камера переключается на вид от первого лица");
  await page.keyboard.press("v");
  await new Promise((resolve) => setTimeout(resolve, 300));
  const thirdPerson = await page.evaluate(() => document.body.innerText);
  check(thirdPerson.includes("3-е лицо"), "камера возвращается к третьему лицу");

  console.log("6. Триггер области и выполнение блоков");
  const crystal = start.objects.find((object) => object.name === "Кристалл 1");
  await page.evaluate(({ x, y, z }) => window.__goldbox.teleport(x, y, z), { x: crystal.position[0], y: 1, z: crystal.position[2] });
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const afterTrigger = await state(page);
  check((afterTrigger.counters.score || 0) >= 1, `блок изменил счётчик (score=${afterTrigger.counters.score})`);
  const hudText = await page.evaluate(() => document.body.innerText);
  check(hudText.includes("Кристалл собран"), "блок изменил реальный игровой интерфейс");
  check(hudText.includes("Счёт: 1"), "UI подставил значение счётчика");

  console.log("7. Диалог NPC и действие ответа");
  const npc = start.npcs[0];
  await page.evaluate(({ x, y, z }) => window.__goldbox.teleport(x, y, z), { x: npc.x + 1, y: 1, z: npc.z + 1 });
  await new Promise((resolve) => setTimeout(resolve, 700));
  await page.keyboard.press("e");
  await new Promise((resolve) => setTimeout(resolve, 900));
  const dialogueText = await page.evaluate(() => document.querySelector(".dialogue-box")?.innerText || "");
  check(/хранитель/i.test(dialogueText), `диалог NPC открылся в игре (${dialogueText.slice(0, 60)})`);
  check(dialogueText.includes("Что нужно сделать?"), "варианты ответа отображаются");
  if (dialogueText) {
    await clickText(page, "Что нужно сделать?");
    await new Promise((resolve) => setTimeout(resolve, 400));
    await clickText(page, "Принято");
    await new Promise((resolve) => setTimeout(resolve, 800));
  }
  const afterAnswer = await page.evaluate(() => ({
    text: document.body.innerText,
    open: Boolean(document.querySelector(".dialogue-box"))
  }));
  check(afterAnswer.text.includes("Задание принято") || !afterAnswer.open, "ответ запустил действие и закрыл/продвинул диалог");

  await page.screenshot({ path: "/tmp/goldbox-e2e-play.png" });

  console.log("7b. Ручное редактирование AI-проекта");
  await page.click('[title="Выйти"]');
  await waitText(page, "Запустить игру");
  await new Promise((resolve) => setTimeout(resolve, 600));
  const objectsBeforeEdit = await page.evaluate(() => JSON.parse(localStorage.getItem("goldbox.draft.v3") || "null")?.objects?.length ?? 0);
  await page.evaluate(() => {
    const button = Array.from(document.querySelectorAll(".tool-btn")).find((item) => (item.textContent || "").trim().endsWith("Куб"));
    if (button) button.click();
  });
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const objectsAfterEdit = await page.evaluate(() => JSON.parse(localStorage.getItem("goldbox.draft.v3") || "null")?.objects?.length ?? 0);
  check(objectsAfterEdit === objectsBeforeEdit + 1, `объект добавлен вручную в AI-проект (${objectsBeforeEdit} → ${objectsAfterEdit})`);

  console.log("8. Выход и публикация AI-игры");
  await page.evaluate(() => {
    const raw = localStorage.getItem("goldbox.draft.v3");
    const project = JSON.parse(raw);
    project.aiGenerated = true;
    project.title = "Город нейросети";
    project.aiPrompts = [{ prompt: "город", at: new Date().toISOString(), provider: "openai-compatible" }];
    localStorage.setItem("goldbox.draft.v3", JSON.stringify(project));
    const projectsRaw = localStorage.getItem("goldbox.projects.v3");
    if (projectsRaw) {
      const projects = JSON.parse(projectsRaw);
      projects[project.id] = project;
      localStorage.setItem("goldbox.projects.v3", JSON.stringify(projects));
    }
  });
  await page.reload({ waitUntil: "networkidle2" });
  await waitText(page, "Запустить игру");
  await clickText(page, "Опубликовать");
  await waitText(page, "Открывай игры", 15000);
  await waitText(page, "Сделано с помощью нейросети", 10000);
  const discover = await page.evaluate(() => document.body.innerText);
  check(discover.includes("Город нейросети"), "AI-проект опубликован и виден в библиотеке");
  check(discover.includes("Сделано с помощью нейросети"), "на карточке отображается AI-отметка");

  await clickText(page, "Играть");
  await page.waitForFunction(() => Boolean(window.__goldbox), { timeout: 20000 });
  const playBadge = await page.evaluate(() => document.querySelector(".play-topbar .ai-badge")?.innerText || "");
  check(playBadge.includes("Сделано с помощью нейросети"), "отметка видна на странице запущенной игры");
  await page.screenshot({ path: "/tmp/goldbox-e2e-published.png" });
  await page.click('[title="Выйти"]');

  console.log("9. Сохранение и повторная загрузка проекта");
  await page.waitForFunction(() => document.body.innerText.includes("Studio"));
  await new Promise((resolve) => setTimeout(resolve, 1200));
  await page.reload({ waitUntil: "networkidle2" });
  await waitText(page, "Запустить игру");
  const persisted = await page.evaluate(() => {
    const raw = localStorage.getItem("goldbox.draft.v3");
    const project = raw ? JSON.parse(raw) : null;
    return { title: project?.title, ai: project?.aiGenerated, hair: project?.player?.appearance?.hairStyle, objects: project?.objects?.length };
  });
  check(persisted.ai === true, "AI-признак пережил перезагрузку");
  check(persisted.hair === "long", "внешность персонажа пережила перезагрузку");
  check(persisted.objects >= 15, `объекты проекта пережили перезагрузку (${persisted.objects})`);

  console.log("");
  if (pageErrors.length) {
    console.log("Ошибки страницы:");
    for (const error of pageErrors) console.log("  !", error);
  }
  check(pageErrors.filter((error) => !/favicon|WebGL|GPU|deprecated/i.test(error)).length === 0, "нет ошибок JavaScript в консоли");

  if (failures.length) {
    console.log(`\nПровалено проверок: ${failures.length}`);
    process.exitCode = 1;
  } else {
    console.log("\nВсе E2E-проверки пройдены");
  }
} finally {
  await browser.close();
}
