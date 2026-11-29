# Ръководство за редактора: как се добавят въпроси в Get Prepped

Това ръководство е за автора на съдържанието. Не е нужно да пипаш код: всеки въпрос е отделен YAML файл,
а приложението ги намира само.

---

## 1. Бърз старт (5 минути)

1. Копирай шаблон от [раздел 4](#4-шаблони-за-6-те-типа-въпроси) в нов файл, например
   `src/content/questions/az-900/governance/single-my-topic-014.yaml`.
2. Попълни полетата и остави `status: draft`.
3. Пусни сайта локално и виж въпроса:
   ```
   npm run dev
   ```
   Отвори http://localhost:4321/get-prepped/az-900/practice/. Draft въпросите се виждат само тук, с етикет „Draft“.
4. Провери съдържанието:
   ```
   npm run validate
   ```
5. Когато си доволен, смени на `status: published`. От следващия deploy въпросът е на сайта.

---

## 2. Къде са въпросите

```
src/content/
├─ exams.yaml                      ← списък с изпитите (домейни, тегла, време, брой въпроси)
└─ questions/
   ├─ az-900/                      ← папка = id на изпита
   │  ├─ concepts/                 ← папка = id на домейна
   │  ├─ architecture/
   │  └─ governance/
   ├─ a-plus-core-1/
   │  ├─ mobile/
   │  ├─ networking/
   │  ├─ hardware/
   │  ├─ virtualization-cloud/
   │  └─ troubleshooting/
   └─ a-plus-core-2/
      ├─ operating-systems/
      ├─ security/
      ├─ software-troubleshooting/
      └─ operational-procedures/
```

Записките са отделно, по една папка на изпит: `notes/az-900/`, `notes/comptia-a-plus-core-1/`, `notes/comptia-a-plus-core-2/`
(никога не се качват в git).

**Правила, които валидаторът проверява:**

- Файлът е в `questions/<изпит>/<домейн>/` и полетата `exam` и `domain` в него съвпадат с папките.
- Разширението е `.yaml`, не `.yml`.
- Всеки `id` е **уникален** за целия сайт.

**Именуване (препоръка):**

| Какво | Формат | Пример |
|---|---|---|
| Име на файла | `<тип>-<тема>-<номер>.yaml` | `single-tags-004.yaml` |
| `id` | `<изпит>-<домейн>-<номер>`, само малки букви, цифри и тире | `az900-gov-004`, `ap1-net-012` |

Веднъж публикуван, **не сменяй `id`**: прогресът на потребителите (грешни отговори, история) се пази по `id`.

---

## 3. Общи полета (за всички типове)

| Поле | Задължително | Описание |
|---|---|---|
| `id` | да | Уникален идентификатор (виж по-горе). |
| `exam` | да | `az-900`, `a-plus-core-1` или `a-plus-core-2` |
| `domain` | да | AZ-900: `concepts`, `architecture`, `governance`. A+ Core 1: `mobile`, `networking`, `hardware`, `virtualization-cloud`, `troubleshooting`. A+ Core 2: `operating-systems`, `security`, `software-troubleshooting`, `operational-procedures` |
| `set` | не | Номер на **фиксиран тест** (`1`, `2`…). Виж [Фиксирани тестове](#фиксирани-тестове-test-1-test-2). |
| `objective` | не | Умението от study guide-а, например `Describe the purpose of tags`. |
| `difficulty` | да | `easy`, `medium` или `hard` |
| `type` | да | `single`, `multiple`, `categorize`, `ordering`, `matching`, `hotspot` |
| `status` | не | `draft` (по подразбиране е `published`). **Винаги започвай с `draft`.** |
| `tags` | не | Свободни етикети, например `[storage, redundancy]` |
| `prompt` | да | Текстът на въпроса, Markdown, минимум 10 знака. |
| `explanation` | да | Обяснение, Markdown, минимум 20 знака. **Обяснявай защо грешните отговори са грешни.** |
| `references` | да | Поне един линк. Разрешените сайтове са в `referenceHosts` на изпита (AZ-900: `learn.microsoft.com`; A+: CompTIA objectives плюс официална документация – Microsoft, Apple, man pages, RFC/IANA, NIST, OWASP, PCI SSC, EUR-Lex – и Wikipedia за общи хардуерни понятия). **Давай линк към конкретна документация**, не само към objectives; за други валидаторът дава предупреждение. |
| `image` | не | `{ src: ..., alt: ... }`. При hotspot `alt` описва диаграмата за незрящи потребители. |

### Markdown в `prompt` и `explanation`

- `**удебелено**`, `*курсив*`, списъци с `- `, `` `код` ``.
- **Един абзац:** ползвай `>-`. Редовете се сливат в едно изречение.
- **Няколко абзаца или списък:** ползвай `|-`. Редовете се запазват както са написани.

```yaml
prompt: >-
  Това е дълъг въпрос, разделен на
  няколко реда в файла, но показан като един абзац.
explanation: |-
  Първи абзац.

  - точка 1
  - точка 2
```

**Кавички:** ако текстът съдържа `:` или започва със специален знак, сложи го в двойни кавички:
`text: "Option: with a colon"`.

---

## 4. Шаблони за 6-те типа въпроси

### 4.1 Single choice (един верен отговор)

```yaml
id: az900-gov-014
exam: az-900
domain: governance
objective: Describe the purpose of tags
difficulty: easy
type: single
status: draft
tags: [tags]
prompt: >-
  Your scenario and question here?
options:
  - { id: a, text: "Correct answer" }
  - { id: b, text: "Plausible wrong answer" }
  - { id: c, text: "Plausible wrong answer" }
  - { id: d, text: "Plausible wrong answer" }
correct: a
explanation: |-
  Why **a** is right, and briefly why b, c and d are wrong.
references:
  - { title: "Page title", url: "https://learn.microsoft.com/..." }
```

- Поне 2 опции. `correct` е `id` на една от тях.
- Опциите се разбъркват при показване, така че редът във файла няма значение.

### 4.2 Multiple choice (няколко верни отговора)

```yaml
type: multiple
selectCount: 2            # по желание: показва „Select 2.“ и не позволява повече избори
prompt: Which **two** ...?
options:
  - { id: a, text: "Correct 1" }
  - { id: b, text: "Correct 2" }
  - { id: c, text: "Wrong" }
  - { id: d, text: "Wrong" }
correct: [a, b]
```

- Поне 3 опции и поне 2 верни. Поне една опция трябва да е грешна.
- `selectCount` трябва да е **равен** на броя верни отговори.

### 4.3 Categorize (разпредели в категории)

```yaml
type: categorize
prompt: Sort the services by ...
categories:
  - { id: iaas, text: "IaaS" }
  - { id: paas, text: "PaaS" }
items:
  - { id: vm, text: "Azure Virtual Machines", category: iaas }
  - { id: app, text: "Azure App Service", category: paas }
```

- Поне 2 категории и 2 елемента. **Всяка категория трябва да има поне един елемент.**
- Елементите се разбъркват при показване.

### 4.4 Ordering (подреди стъпки)

```yaml
type: ordering
prompt: Order ... from the **broadest** to the **narrowest**.
steps:                    # редът във файла = верният ред!
  - { id: mg, text: "Management group" }
  - { id: sub, text: "Subscription" }
  - { id: rg, text: "Resource group" }
```

- Поне 3 стъпки. **Пиши ги в правилния ред**: приложението ги разбърква само.

### 4.5 Matching (свържи двойки)

```yaml
type: matching
prompt: Match each tool to what it does.
left:
  - { id: azcopy, text: "AzCopy" }
  - { id: explorer, text: "Azure Storage Explorer" }
right:
  - { id: r-azcopy, text: "Command-line tool to copy blobs and files" }
  - { id: r-explorer, text: "Graphical app to manage storage" }
  - { id: r-extra, text: "A distractor that matches nothing" }   # по желание
pairs:
  - [azcopy, r-azcopy]
  - [explorer, r-explorer]
```

- Всеки елемент отляво трябва да има **точно една** двойка, и всеки отдясно се ползва най-много веднъж.
- Отдясно може да има излишни елементи (distractors).

### 4.6 Hotspot (клик върху зона от диаграма)

```yaml
type: hotspot
prompt: Select the element that represents ...
svg: diagrams/az-900/my-diagram.svg
image: { src: diagrams/az-900/my-diagram.svg, alt: "Short description of the whole diagram for screen readers." }
zones:
  - { id: a, label: "Large box on the left", shape: rect, coords: [5, 13, 40, 9] }
  - { id: b, label: "Circle in the middle", shape: circle, coords: [50, 50, 6] }
  - { id: c, label: "Triangle at the bottom", shape: polygon, coords: [40, 90, 50, 75, 60, 90] }
correct: [b]
```

Повече подробности в [раздел 5](#5-hotspot-диаграми-и-калибриране-на-зоните).

---

## 5. Hotspot: диаграми и калибриране на зоните

1. **Диаграмата** е SVG файл с атрибут `viewBox` в `public/diagrams/<изпит>/`.
   - Ползвай палитрата на сайта: сиви линии (`#64748B`, `#E2E8F0`), синьо за акцент (`#0369A1`), бял фон.
   - **Не пиши на диаграмата отговора.** Например не слагай етикет „Availability zone“, ако въпросът е „кое е availability zone?“.
   - Официалните Azure Architecture Icons са позволени само без промени и само в диаграми.
2. **Координатите на зоните** са в **проценти** от ширината и височината на диаграмата (0–100):
   - `rect`: `[x, y, ширина, височина]`, горният ляв ъгъл и размерите;
   - `circle`: `[cx, cy, r]`, като радиусът `r` е в % от **ширината**;
   - `polygon`: `[x1, y1, x2, y2, x3, y3, …]`.
   - Зоните, написани **по-късно**, са върху по-ранните, ако се застъпват.
3. **`label`** чете screen reader-ът. Описвай **позицията**, а не отговора: „Blue box 2 inside the Dublin box“, не „Availability zone“.
4. **Калибриране:** отвори Practice с `?debug=1`, например
   http://localhost:4321/get-prepped/az-900/practice/?debug=1. Всички зони се оцветяват с техните `id`.
   Нагласи числата, запази файла и презареди страницата.

Ако знаеш координатите в единици на viewBox (например x = 80 при ширина 800), процентът е `80 / 800 × 100 = 10`.

---

## 6. Правила за съдържанието (важно!)

Политиката на Microsoft за изпитите забранява споделяне на реални изпитни въпроси. Сайтът трябва да е **100% оригинален**.

✅ **Може:**
- Въпроси, написани от теб, по твоите записки и по публичния **Skills measured** от study guide-а.
- Факти от **Microsoft Learn** и документацията, преразказани със **свои думи**.
- Собствени сценарии: измислени ситуации като „онлайн магазин“, „банка“, „QA екип“.

❌ **Не може:**
- Въпроси от изпита, които си видял, или от сайтове с „dumps“ (ExamTopics и подобни).
- Сценарии, копирани от practice тестове: Contoso, Fabrikam, Tailwind Traders, Northwind, Litware…
  Тези имена ползва Microsoft; не ги използвай.
- Формата „Solution: … Does the solution meet the goal?“, копиран от practice тестове.
- Дълги изречения, копирани дословно от Learn. Една дефиниция с ключови думи е ОК; цели абзаци не са.
- Думите **official**, **certified**, **authentic** за сайта или за въпросите.

**Записките „A-Z Test hints“** съдържат сценарии от practice тестове. От тях ползвай **само фактите**, не формулировките.

Преди да публикуваш нова партида, провери за копирани фрази:

```
grep -riE "contoso|fabrikam|tailwind|northwind|meet the goal" src/content/questions
```

---

## 7. Работен процес и проверки

| Стъпка | Команда | Какво прави |
|---|---|---|
| Конвертиране на записки | `npm run notes` | `.docx` от `notes/<изпит>/` → Markdown в `notes/<изпит>/md/` |
| Преглед | `npm run dev` | локален сайт, показва и draft въпросите |
| Валидация | `npm run validate` | грешките посочват **файла и полето** |
| Тестове | `npm test` и `npx playwright test` | e2e тестът проверява, че **всеки** въпрос е решим |
| Build | `npm run build` | само `published` въпроси |

Валидацията и тестовете се пускат автоматично и в GitHub Actions. Ако някой въпрос е невалиден, сайтът **не се публикува**.

### Чести грешки на валидатора

| Съобщение | Причина и решение |
|---|---|
| `explanation: Too small` | Обяснението е под 20 знака. |
| `correct: "x" is not an option id` | `correct` сочи `id`, който не съществува в `options`. |
| `selectCount (3) must equal the number of correct answers (2)` | Поправи `selectCount` или `correct`. |
| `categories[2]: Category "saas" has no items` | Добави елемент за тази категория или я махни. |
| `left[1]: "x" has no pair` | Липсва двойка в `pairs`. |
| `(location): File must be in questions/az-900/governance/` | Файлът е в грешна папка или `domain` е грешен. |
| `Duplicate question id` | Смени `id` на новия въпрос. |
| `svg: Diagram not found` | Пътят в `svg` не отговаря на файл в `public/`. |
| `YAML syntax error … line N` | Обикновено липсваща кавичка или грешен отстъп. Ползвай 2 интервала. |
| `passingScore must be within 100–900` | Прагът е извън скалата `scoreMin`–`scoreMax` на изпита. |
| ⚠ `Not a learn.microsoft.com link` | Само предупреждение; провери дали източникът е надежден. |
| ⚠ `set 2 › Domain "hardware" has 10 question(s); the weights suggest 11` | Фиксираният тест не следва теглата на домейните. Добави/премести въпрос. |

---

## 8. Как се добавя нов изпит

Не са нужни промени в кода.

1. Добави запис в `src/content/exams.yaml`:
   ```yaml
   - id: ai-900
     code: 'AI-900'                       # по избор: име в header-а; иначе id с главни букви
     title: 'AI-900: Azure AI Fundamentals'
     vendor: Microsoft
     trademarkNotice: 'Azure and AI-900 are trademarks of Microsoft Corporation.'
     skillsOutlineDate: 'YYYY-MM-DD'      # от study guide-а
     scoreMin: 0                          # скала на доставчика: Microsoft 0–1000, CompTIA 100–900
     scoreMax: 1000
     passingScore: 700
     examMinutes: 45
     examQuestions: 40
     referenceHosts: [learn.microsoft.com]
     domains:
       - { id: domain-one, title: 'Name of domain 1 from the study guide', weightMin: 15, weightMax: 20 }   # примерни числа
       # … по един ред за всеки домейн, с теглата от study guide-а
   ```
   **Провери датата, теглата и времето в официалния study guide.**
2. Създай папки `src/content/questions/ai-900/<домейн>/` и добави въпроси.
3. Пусни `npm run images`, за да се генерира Open Graph изображение за новия изпит.
4. `npm run validate` → `npm run dev`. Новият изпит се появява в header-а, на началната страница, в sitemap-а и във footer-а
   (disclaimer-ът се сглобява от `vendor` и `trademarkNotice`).

**Изпит само с draft въпроси не се публикува.** В production build-а изпит без нито един `published` въпрос
е скрит навсякъде (страници, header, footer). В `npm run dev` се вижда, за да можеш да го прегледаш.

**Пълен изпит** изисква за всеки домейн поне толкова въпроса, колкото е неговият дял от `examQuestions`. При 40 въпроса
за AZ-900 това е 11 / 16 / 13. Ако някой домейн има по-малко, екранът за изпит го показва и другите домейни допълват.

### Фиксирани тестове (Test 1, Test 2)

Освен случаен изпит, може да има **фиксирани тестове**: всеки въпрос с `set: 1` влиза в „Test 1“, с `set: 2` в
„Test 2“ и т.н. Екранът за изпит тогава предлага Test 1 / Test 2 / Random. Фиксираният тест винаги съдържа всичките си
въпроси (само редът се разбърква), така че може да се повтаря и резултатите да се сравняват в Review.

Дръж разпределението по домейни като теглата: за A+ Core 1 с 45 въпроса на тест това е **6 / 10 / 11 / 5 / 13**
(mobile / networking / hardware / virtualization-cloud / troubleshooting), а за A+ Core 2 — **13 / 13 / 10 / 9**
(operating-systems / security / software-troubleshooting / operational-procedures). Валидаторът предупреждава, ако не съвпада.
Броят се само `published` въпросите.

---

## 9. Чеклист преди публикуване

- [ ] Въпросът е написан със свои думи, без имена и формати от practice тестове.
- [ ] Фактите са проверени в записките или в официалните източници (Microsoft Learn, CompTIA exam objectives).
- [ ] Обяснението казва защо верният отговор е верен **и** защо грешните са грешни.
- [ ] Има поне един работещ линк към разрешен източник (`referenceHosts`).
- [ ] Грешните опции са правдоподобни, без шеговити или очевидно глупави.
- [ ] Въпросът е проверен в `npm run dev` (и с `?debug=1` за hotspot).
- [ ] `npm run validate` минава.
- [ ] `status: published`.
