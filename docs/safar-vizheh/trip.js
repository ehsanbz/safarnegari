'use strict';

const $ = (id) => document.getElementById(id);
const fa = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 });
const persianDate = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'full', timeZone: 'UTC' });
const DAY = 86400000;
const dates = Array.from({ length: 8 }, (_, index) => new Date(Date.UTC(2027, 0, 29) + index * DAY));
const iso = (date) => date.toISOString().slice(0, 10);
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Moscow' });
const dateLabel = (index) => persianDate.format(dates[index]);

function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('russia-winter:' + key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem('russia-winter:' + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

const todayIndex = dates.findIndex((date) => iso(date) === today);
$('today-status').textContent = todayIndex >= 0
  ? 'امروز در بازهٔ سفر است: ' + dateLabel(todayIndex)
  : today < iso(dates[0]) ? 'سفر از جمعه ۹ بهمن آغاز می‌شود.' : 'بازهٔ سفر به پایان رسیده است.';

for (const id of ['day-select', 'journal-day']) {
  dates.forEach((date, index) => $(id).add(new Option(dateLabel(index), index)));
  $(id).value = String(Math.max(0, todayIndex));
}
function showDay() {
  $('day-status').textContent = dateLabel(Number($('day-select').value)) + ' · برنامهٔ اختصاصی این روز در بروشور نیامده است. برنامهٔ تأییدشده برای هر مقصد در بخش بعدی راهنماست.';
}
$('day-select').addEventListener('change', showDay);
showDay();

const places = [
  ['مسکو', 55.7558, 37.6173, 'مقصد اصلی'],
  ['میدان سرخ و کلیسای کازان', 55.7546, 37.6215, 'مسکو'],
  ['خیابان آربات', 55.7495, 37.5948, 'مسکو'],
  ['گالری ترتیاکوف', 55.7415, 37.6209, 'مسکو؛ ساختمان تاریخی'],
  ['موزهٔ فضانوردی', 55.8225, 37.6396, 'مسکو'],
  ['مورمانسک', 68.9707, 33.0749, 'مقصد اصلی'],
  ['یادبود آلیوشا', 68.993, 33.071, 'مورمانسک'],
  ['یخ‌شکن لنین', 68.9824, 33.0651, 'مورمانسک'],
  ['تریبِرکا', 69.1667, 35.1333, 'گشت اختیاری']
];
const towns = { moscow: places[0], murmansk: places[5] };
const map = window.L && L.map('tripMap', { scrollWheelZoom: false });
if (map) {
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  const route = [places[0].slice(1, 3), places[5].slice(1, 3)];
  L.polyline(route, { color: '#0f766e', dashArray: '7 8' }).addTo(map);
  map.fitBounds(route, { padding: [30, 30] });
} else {
  $('tripMap').textContent = 'نقشه بارگیری نشد. پیوندهای مکان‌ها را از فهرست باز کنید.';
}
for (const [name, lat, lng, detail] of places) {
  const link = element('a', name + ' · ' + detail);
  link.href = 'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lng + '#map=14/' + lat + '/' + lng;
  if (map) {
    const marker = L.marker([lat, lng]).bindPopup(element('strong', name)).addTo(map);
    link.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      map.setView([lat, lng], 14);
      marker.openPopup();
    });
  }
  $('map-places').append(link);
}

const variables = ['temperature_2m_min', 'temperature_2m_max', 'snowfall_sum', 'wind_speed_10m_max'];
let weatherRun = 0;
async function getWeather(city, start, end, archive) {
  const [, latitude, longitude] = city;
  const params = new URLSearchParams({
    latitude, longitude, start_date: start, end_date: end,
    daily: variables.join(','), timezone: 'Europe/Moscow'
  });
  const base = archive ? 'https://archive-api.open-meteo.com/v1/archive' : 'https://api.open-meteo.com/v1/forecast';
  const response = await fetch(base + '?' + params, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('weather response');
  const data = (await response.json()).daily;
  if (!Array.isArray(data?.time) || !data.time.length) throw new Error('empty weather response');
  return data;
}

function renderWeather(groups) {
  const table = element('table', '');
  const header = table.createTHead().insertRow();
  for (const title of ['تاریخ', 'کمینه °C', 'بیشینه °C', 'برف سانتی‌متر', 'باد کیلومتر/ساعت']) {
    header.append(element('th', title));
  }
  const body = table.createTBody();
  for (const [group, data] of groups) {
    const heading = element('th', group);
    heading.colSpan = 5;
    heading.scope = 'rowgroup';
    body.insertRow().append(heading);
    data.time.forEach((date, index) => {
      const row = body.insertRow();
      row.insertCell().textContent = persianDate.format(new Date(date + 'T00:00:00Z'));
      for (const field of variables) {
        const value = data[field]?.[index];
        row.insertCell().textContent = Number.isFinite(value) ? fa.format(value) : 'نامشخص';
      }
    });
  }
  $('weather-results').replaceChildren(table);
  $('weather-results').hidden = false;
}

$('weather-city').addEventListener('change', () => {
  weatherRun++;
  $('weather-results').hidden = true;
  $('weather-status').textContent = 'برای شهر انتخاب‌شده، نمایش را بزنید.';
});

$('weather-load').addEventListener('click', async () => {
  const run = ++weatherRun;
  const city = towns[$('weather-city').value];
  $('weather-status').textContent = 'در حال دریافت دادهٔ ' + city[0] + '…';
  $('weather-results').hidden = true;
  const horizon = iso(new Date(Date.parse(today) + 15 * DAY));
  const available = dates.filter((date) => iso(date) >= today && iso(date) <= horizon);
  const jobs = [];
  if (available.length) {
    jobs.push(getWeather(city, iso(available[0]), iso(available.at(-1)), false)
      .then((data) => ['پیش‌بینی روزهای در دسترس', data]));
  } else {
    for (const year of [2026, 2025, 2024]) {
      jobs.push(getWeather(city, year + '-01-29', year + '-02-05', true)
        .then((data) => ['مقایسهٔ تاریخی · ' + fa.format(year).replace('٬', ''), data]));
    }
  }
  const results = await Promise.allSettled(jobs);
  if (run !== weatherRun) return;
  const groups = results.filter((result) => result.status === 'fulfilled').map((result) => result.value);
  if (!groups.length) {
    $('weather-status').textContent = 'دریافت داده ممکن نشد. دوباره تلاش کنید.';
    return;
  }
  $('weather-status').textContent = city[0] + ' · ' + (
    available.length ? 'پیش‌بینی برای روزهایی که در بازهٔ سرویس هستند.' :
      'دادهٔ مدل برای روزهای مشابه در سال‌های گذشته. پیش‌بینی سفر هنوز در دسترس نیست یا بازهٔ آن گذشته است.'
  ) + (groups.length < jobs.length ? ' بخشی از داده‌ها دریافت نشد.' : '');
  renderWeather(groups);
});

function number(input) {
  const normalized = input.value.trim().replace(/[۰-۹٠-٩]/g, (digit) =>
    String(digit.charCodeAt(0) - (digit >= '۰' ? 1776 : 1632)))
    .replace(/[٬,\s]/g, '').replace('٫', '.');
  const value = Number(normalized);
  return /^\d+(?:\.\d+)?$/.test(normalized) && Number.isFinite(value) && value >= 0 ? value : null;
}

function readForm(form) {
  return Object.fromEntries(new FormData(form));
}

function fillForm(form, values) {
  for (const [key, value] of Object.entries(values)) {
    if (form.elements.namedItem(key)) form.elements.namedItem(key).value = value;
  }
}

function getNumber(form, field) {
  return number(form.elements.namedItem(field));
}

const budget = $('budget');
function showBudget() {
  const total = 1950 + (getNumber(budget, 'visa') ?? 0) + (getNumber(budget, 'flight') ?? 0)
    + 15 * Math.floor(getNumber(budget, 'meals') ?? 0) + (getNumber(budget, 'extras') ?? 0);
  $('budget-total').textContent = 'برآورد مجموع ' + fa.format(total) + ' دلار';
}
fillForm(budget, load('budget', {}));
budget.addEventListener('input', () => {
  save('budget', readForm(budget));
  showBudget();
});
budget.addEventListener('submit', (event) => event.preventDefault());
showBudget();

const currency = $('currency');
currency.addEventListener('input', () => {
  const amount = getNumber(currency, 'usd');
  const rate = getNumber(currency, 'rate');
  $('currency-result').textContent = amount !== null && rate > 0
    ? fa.format(amount * rate) + ' روبل' : 'مبلغ و نرخ معتبر را وارد کنید.';
});
currency.addEventListener('submit', (event) => event.preventDefault());

const packing = [
  ['cabin', 'گذرنامه، ویزا و نسخهٔ آفلاین مدارک'],
  ['cabin', 'بلیت‌ها، اطلاعات تماس گروه و نشانی اقامتگاه'],
  ['cabin', 'داروهای شخصی، عینک و لوازم ضروری یک شب'],
  ['cabin', 'گوشی، شارژر و پاوربانک مطابق مقررات شرکت هواپیمایی'],
  ['cabin', 'کلاه گرم، گردن‌پوش و دستکش عایق'],
  ['hold', 'لایهٔ پایهٔ حرارتی و لایهٔ میانی گرم'],
  ['hold', 'کاپشن بادگیر و شلوار مناسب برف'],
  ['hold', 'جوراب گرم و چکمهٔ عایق با کفی مناسب برف'],
  ['hold', 'دستکش و جوراب اضافه برای شب رصد'],
  ['hold', 'کرم مرطوب‌کننده و محافظ لب']
];
let packed = load('packed', {});
function showPacking() {
  const mode = $('packing-mode').value;
  const items = packing.map(([type, label], index) => ({ type, label, index }))
    .filter((item) => mode === 'all' || item.type === mode);
  $('packing-list').replaceChildren(...items.map(({ label, index }) => {
    const row = element('label', '');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = Boolean(packed[index]);
    box.addEventListener('change', () => {
      packed[index] = box.checked;
      const persisted = save('packed', packed);
      showProgress(items, persisted);
    });
    row.append(box, ' ' + label);
    return row;
  }));
  showProgress(items, true);
}
function showProgress(items, persisted) {
  const count = items.filter(({ index }) => packed[index]).length;
  $('packing-progress').textContent = fa.format(count) + ' از ' + fa.format(items.length) + ' مورد آماده است.'
    + (persisted ? '' : ' ذخیره روی این مرورگر در دسترس نیست.');
}
$('packing-mode').addEventListener('change', showPacking);
showPacking();

const notes = load('notes', {});
function showNote() {
  $('journal-text').value = notes[$('journal-day').value] ?? '';
  $('journal-status').textContent = '';
}
function listNotes() {
  const entries = Object.entries(notes).filter(([index, note]) => dates[index] && typeof note === 'string' && note);
  $('saved-journal').replaceChildren(...entries.map(([index, note]) => {
    const item = element('article', '');
    item.append(element('strong', dateLabel(Number(index))), element('p', note));
    return item;
  }));
}
$('journal-day').addEventListener('change', showNote);
$('journal').addEventListener('submit', (event) => {
  event.preventDefault();
  notes[$('journal-day').value] = $('journal-text').value.trim();
  $('journal-status').textContent = save('notes', notes) ? 'ذخیره شد.' : 'ذخیره روی این مرورگر ممکن نشد.';
  listNotes();
});
showNote();
listNotes();

const phrases = [
  ['سلام', 'Здравствуйте', 'زدراست‌ووی‌تیه'],
  ['متشکرم', 'Спасибо', 'سپاسیبا'],
  ['انگلیسی صحبت می‌کنید؟', 'Вы говорите по-английски?', 'وی گاواریته پا آنگلیسکی؟'],
  ['ایستگاه مترو کجاست؟', 'Где станция метро?', 'گدیه ستانتسیا مترو؟'],
  ['فرودگاه کجاست؟', 'Где аэропорт?', 'گدیه آئراپورت؟'],
  ['برای هتل رزرو دارم.', 'У меня бронь в отеле.', 'او مینیا برونْ و آتِله.'],
  ['قیمت چقدر است؟', 'Сколько это стоит?', 'سکولکا اِتا استوئیت؟'],
  ['می‌توانم با کارت پرداخت کنم؟', 'Можно оплатить картой?', 'موژنا آپلاتیت کارتای؟'],
  ['صورت‌حساب لطفاً.', 'Счёт, пожалуйста.', 'شیوت، پاژالوستا.'],
  ['لطفاً کمک کنید.', 'Помогите, пожалуйста.', 'پاماگیتِه، پاژالوستا.'],
  ['آمبولانس خبر کنید.', 'Вызовите скорую помощь.', 'ویزَویتِه سکورویو پاموش.']
];
function showPhrases() {
  const query = $('phrase-search').value.trim().toLocaleLowerCase();
  const matches = phrases.filter((phrase) => phrase.join(' ').toLocaleLowerCase().includes(query));
  const rows = matches.map(([meaning, russian, pronunciation]) => {
    const row = document.createElement('tr');
    const original = element('td', russian);
    original.lang = 'ru';
    original.dir = 'ltr';
    row.append(element('td', meaning), original, element('td', pronunciation));
    return row;
  });
  if (!rows.length) {
    const row = document.createElement('tr');
    const cell = element('td', 'عبارتی پیدا نشد.');
    cell.colSpan = 3;
    row.append(cell);
    rows.push(row);
  }
  $('phrase-list').replaceChildren(...rows);
}
$('phrase-search').addEventListener('input', showPhrases);
showPhrases();

const card = $('emergency-card');
fillForm(card, load('card', {}));
card.addEventListener('submit', (event) => {
  event.preventDefault();
  $('emergency-status').textContent = save('card', readForm(card)) ? 'کارت ذخیره شد.' : 'ذخیرهٔ کارت ممکن نشد.';
});
$('clear-card').addEventListener('click', () => {
  card.reset();
  $('emergency-status').textContent = save('card', {}) ? 'کارت پاک شد.' : 'پاک کردن دادهٔ ذخیره‌شده ممکن نشد.';
});
