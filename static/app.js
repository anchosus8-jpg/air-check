const districts = [
  { name: "Алмалинский", latitude: 43.257, longitude: 76.911 },
  { name: "Ауэзовский", latitude: 43.234, longitude: 76.817 },
  { name: "Алатауский", latitude: 43.285, longitude: 76.778 },
  { name: "Бостандыкский", latitude: 43.198, longitude: 76.916 },
  { name: "Жетысуский", latitude: 43.307, longitude: 76.925 },
  { name: "Медеуский", latitude: 43.230, longitude: 76.980 },
  { name: "Наурызбайский", latitude: 43.167, longitude: 76.783 },
  { name: "Турксибский", latitude: 43.323, longitude: 76.982 },
];
const reportKinds = {
  clean: { title: "Воздух чистый", color: "clean" },
  smoke: { title: "Пахнет гарью", color: "smoke" },
  haze: { title: "Плохая видимость", color: "haze" },
};
const deviceId = getDeviceId();
let selectedKind = "clean";
let currentPm25 = null;
let currentWindDirection = null;
let map;
let reportLayer;
let windLayer;
let toastTimer;

function getDeviceId() {
  const key = "aircheck-device-id";
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function formatNumber(number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 }).format(number);
}

function updateCalculator() {
  const hours = Number(document.querySelector("#hoursRange").value);
  document.querySelector("#hoursValue").value = `${hours} ${hours === 1 ? "час" : hours < 5 ? "часа" : "часов"}`;
  if (currentPm25 === null) return;
  const perDay = (currentPm25 * hours) / (24 * 22);
  document.querySelector("#cigaretteDay").textContent = formatNumber(perDay);
  document.querySelector("#cigaretteWeek").textContent = formatNumber(perDay * 7);
  document.querySelector("#cigaretteMonth").textContent = formatNumber(perDay * 30);
}

function districtLabel(value) {
  return value;
}

async function loadAirForDistrict(name) {
  const district = districts.find((item) => item.name === name);
  if (!district) return;
  const url = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  url.search = new URLSearchParams({
    latitude: district.latitude,
    longitude: district.longitude,
    current: "pm2_5,us_aqi",
    timezone: "Asia/Almaty",
  });
  const response = await fetch(url);
  if (!response.ok) throw new Error("Сервис качества воздуха временно недоступен");
  const data = await response.json();
  const value = Number(data.current?.pm2_5);
  if (!Number.isFinite(value)) throw new Error("Нет данных по качеству воздуха");
  return value;
}

function airCategory(value) {
  if (value <= 15) return { label: "Хороший", title: "Воздух хороший", description: "Низкий уровень мелких частиц PM2.5", category: "good" };
  if (value <= 35) return { label: "Умеренный", title: "Есть загрязнение", description: "Чувствительным людям стоит быть внимательнее", category: "moderate" };
  return { label: "Высокий", title: "Воздух загрязнён", description: "Старайтесь меньше находиться у дорог", category: "bad" };
}

async function loadAir() {
  const name = document.querySelector("#districtSelect").value;
  try {
    currentPm25 = await loadAirForDistrict(name);
    const category = airCategory(currentPm25);
    document.querySelector("#airScore").textContent = Math.round(currentPm25);
    document.querySelector("#airTitle").textContent = category.title;
    document.querySelector("#airDescription").textContent = `${category.description} · ${districtLabel(name)} район`;
    const status = document.querySelector("#airStatus");
    status.className = `status-chip ${category.category}`;
    status.innerHTML = `<i></i>${category.label}`;
    const score = document.querySelector("#airScoreWrap");
    score.className = `air-score ${category.category}`;
    document.querySelector("#scaleMarker").style.left = `${Math.max(3, Math.min(97, currentPm25 / 75 * 100))}%`;
    updateCalculator();
  } catch (error) {
    document.querySelector("#airTitle").textContent = "Нет данных о воздухе";
    document.querySelector("#airDescription").textContent = error.message;
    document.querySelector("#airStatus").className = "status-chip";
    document.querySelector("#airStatus").innerHTML = "<i></i>Нет данных";
    currentPm25 = null;
    document.querySelector("#cigaretteDay").textContent = "—";
    document.querySelector("#cigaretteWeek").textContent = "—";
    document.querySelector("#cigaretteMonth").textContent = "—";
  }
}

function weatherDescription(code) {
  if (code === 0) return ["Ясно", "☀"];
  if ([1, 2].includes(code)) return ["Переменная облачность", "◐"];
  if (code === 3) return ["Пасмурно", "☁"];
  if ([45, 48].includes(code)) return ["Туман", "≋"];
  if ([51, 53, 55, 56, 57].includes(code)) return ["Морось", "☂"];
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return ["Дождь", "☂"];
  if ([71, 73, 75, 77, 85, 86].includes(code)) return ["Снег", "❄"];
  if ([95, 96, 99].includes(code)) return ["Гроза", "ϟ"];
  return ["Погода в Алматы", "☁"];
}

async function loadWeather() {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: 43.2389,
    longitude: 76.8897,
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,weather_code,visibility",
    timezone: "Asia/Almaty",
  });
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Не удалось загрузить погоду");
    const { current } = await response.json();
    const [description, icon] = weatherDescription(current.weather_code);
    document.querySelector("#temperature").textContent = `${Math.round(current.temperature_2m)}°`;
    document.querySelector("#weatherDescription").textContent = description;
    document.querySelector("#weatherIcon").textContent = icon;
    document.querySelector("#feelsLike").textContent = `Ощущается как ${Math.round(current.apparent_temperature)}°`;
    document.querySelector("#windSpeed").textContent = `${Math.round(current.wind_speed_10m)} ${windDirection(current.wind_direction_10m)}`;
    currentWindDirection = current.wind_direction_10m;
    document.querySelector("#humidity").textContent = `${current.relative_humidity_2m}%`;
    document.querySelector("#visibility").textContent = `${(current.visibility / 1000).toFixed(1)} км`;
    updateWindOverlay();
  } catch (error) {
    document.querySelector("#weatherDescription").textContent = "Погода недоступна";
    document.querySelector("#feelsLike").textContent = error.message;
    document.querySelector("#windMapLabel").textContent = "Ветер недоступен";
  }
}

function getNewYearDate() {
  const now = new Date();
  const year = now.getFullYear() + 1;
  const date = `${year}-01-01`;
  const daysAhead = Math.ceil(
    (Date.UTC(year, 0, 1) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000
  );
  return { date, year, daysAhead };
}

function showSnowUnavailable(message) {
  document.querySelector("#snowSummary").textContent = message;
  document.querySelector("#snowDescription").textContent = "";
  document.querySelector("#snowProbability").textContent = "—";
  document.querySelector("#snowfallAmount").textContent = "—";
  document.querySelector("#snowTemperature").textContent = "—";
}

async function loadNewYearForecast() {
  const target = getNewYearDate();
  document.querySelector("#snowForecastDate").textContent = `1 ЯНВАРЯ ${target.year}`;
  if (target.daysAhead > 16) {
    showSnowUnavailable("Пока рано для прогноза");
    document.querySelector("#snowDescription").textContent = "Прогноз появится примерно за 16 дней до Нового года.";
    return;
  }

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: 43.2389,
    longitude: 76.8897,
    daily: "weather_code,precipitation_probability_max,snowfall_sum,temperature_2m_min,temperature_2m_max",
    timezone: "Asia/Almaty",
    forecast_days: "16",
  });

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Сервис прогноза временно недоступен");
    const { daily } = await response.json();
    const index = daily?.time?.indexOf(target.date) ?? -1;
    if (index < 0) throw new Error("Модель пока не публикует прогноз на эту дату");

    const snowfallValue = daily.snowfall_sum?.[index];
    const precipitationValue = daily.precipitation_probability_max?.[index];
    const minimumValue = daily.temperature_2m_min?.[index];
    const maximumValue = daily.temperature_2m_max?.[index];
    const codeValue = daily.weather_code?.[index];
    const snowfall = typeof snowfallValue === "number" && Number.isFinite(snowfallValue) ? snowfallValue : null;
    const precipitationChance = typeof precipitationValue === "number" && Number.isFinite(precipitationValue) ? precipitationValue : null;
    const minimum = typeof minimumValue === "number" && Number.isFinite(minimumValue) ? minimumValue : null;
    const maximum = typeof maximumValue === "number" && Number.isFinite(maximumValue) ? maximumValue : null;
    const code = typeof codeValue === "number" && Number.isFinite(codeValue) ? codeValue : -1;
    const hasSnowfall = snowfall !== null && snowfall > 0;
    const [description] = weatherDescription(code);

    document.querySelector("#snowIcon").textContent = hasSnowfall ? "❄" : "☃";
    document.querySelector("#snowSummary").textContent = hasSnowfall
      ? "Снегопад есть в прогнозе модели"
      : "Снегопад пока не прогнозируется";
    document.querySelector("#snowDescription").textContent = `${description} · прогноз на весь день 1 января`;
    document.querySelector("#snowProbability").textContent = precipitationChance !== null
      ? `${Math.round(precipitationChance)}%`
      : "нет данных";
    document.querySelector("#snowfallAmount").textContent = snowfall !== null
      ? `${snowfall.toLocaleString("ru-RU", { maximumFractionDigits: 1 })} см`
      : "нет данных";
    document.querySelector("#snowTemperature").textContent = minimum !== null && maximum !== null
      ? `${Math.round(minimum)}°…${Math.round(maximum)}°`
      : "нет данных";
    document.querySelector("#snowDisclaimer").textContent =
      "Прогноз модели Open-Meteo на весь день 1 января и он может измениться. Вероятность осадков не равна вероятности именно снегопада.";
  } catch (error) {
    showSnowUnavailable("Прогноз пока недоступен");
    document.querySelector("#snowDescription").textContent = error.message;
  }
}

function windDirection(degrees) {
  return ["С", "СВ", "В", "ЮВ", "Ю", "ЮЗ", "З", "СЗ"][Math.round(degrees / 45) % 8];
}

function updateWindOverlay() {
  if (!map || !windLayer || currentWindDirection === null) return;
  windLayer.clearLayers();
  const origin = [43.2389, 76.8897];
  const bearing = (currentWindDirection + 180) % 360;
  const radians = (bearing * Math.PI) / 180;
  const destination = [
    origin[0] + (5 * Math.cos(radians)) / 111.32,
    origin[1] + (5 * Math.sin(radians)) / (111.32 * Math.cos((origin[0] * Math.PI) / 180)),
  ];
  L.polyline([origin, destination], { color: "#e99a5c", dashArray: "5 7", opacity: 0.8, weight: 5 }).addTo(windLayer);
  const arrow = L.divIcon({
    className: "",
    html: `<span class="wind-arrow" style="transform:rotate(${bearing - 90}deg)">➤</span>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
  L.marker(destination, { icon: arrow, interactive: false }).addTo(windLayer);
  document.querySelector("#windMapLabel").textContent = `Ветер несёт на ${windDirection(bearing)}`;
}

function formatAge(minutes) {
  if (minutes < 1) return "только что";
  if (minutes < 60) return `${minutes} мин. назад`;
  return `${Math.floor(minutes / 60)} ч. назад`;
}

function renderReports(reports) {
  document.querySelector("#reportCount").textContent = reports.length;
  const feed = document.querySelector("#reportFeed");
  if (!reports.length) {
    feed.innerHTML = '<div class="empty-state">Пока нет свежих наблюдений. Поделитесь первым — это поможет соседям.</div>';
  } else {
    feed.innerHTML = reports.slice(0, 9).map((report) => {
      const kind = reportKinds[report.kind];
      return `<article class="report-item">
        <div class="report-item-top"><i class="legend-dot ${kind.color}"></i><span>${kind.title}</span><time>${formatAge(report.age_minutes)}</time></div>
        ${report.note ? `<p>${escapeHtml(report.note)}</p>` : ""}
        <p class="report-district">${escapeHtml(report.district)}</p>
        ${report.is_owner ? `<button class="delete-report" data-id="${report.id}" type="button">Удалить</button>` : ""}
      </article>`;
    }).join("");
  }
  if (reportLayer) {
    reportLayer.clearLayers();
    reports.forEach((report) => {
      const kind = reportKinds[report.kind];
      const icon = L.divIcon({ className: "", html: `<div class="map-marker ${kind.color}"></div>`, iconSize: [17, 17], iconAnchor: [8, 8] });
      L.marker([report.latitude, report.longitude], { icon }).bindPopup(`<strong>${kind.title}</strong>${escapeHtml(report.district)} район${report.note ? `<br>${escapeHtml(report.note)}` : ""}<br><span style="color:#88938b">${formatAge(report.age_minutes)}</span>`).addTo(reportLayer);
    });
  }
}

function escapeHtml(text) {
  const node = document.createElement("span");
  node.textContent = text;
  return node.innerHTML;
}

async function loadReports() {
  try {
    const response = await fetch("/api/reports", { headers: { "X-Device-ID": deviceId } });
    if (!response.ok) throw new Error("Не удалось загрузить наблюдения");
    renderReports(await response.json());
    document.querySelector("#feedStatus").textContent = "Наблюдения за последние 3 часа";
  } catch (error) {
    document.querySelector("#reportFeed").innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
  }
}

async function submitReport() {
  const button = document.querySelector("#submitReport");
  button.disabled = true;
  try {
    const response = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Device-ID": deviceId },
      body: JSON.stringify({
        district: document.querySelector("#reportDistrict").value,
        kind: selectedKind,
        note: document.querySelector("#reportNote").value,
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Не удалось добавить наблюдение");
    document.querySelector("#reportNote").value = "";
    await loadReports();
    showToast("Наблюдение добавлено — спасибо!");
  } catch (error) {
    showToast(error.message);
  } finally {
    button.disabled = false;
  }
}

async function deleteReport(id) {
  try {
    const response = await fetch(`/api/reports/${id}`, { method: "DELETE", headers: { "X-Device-ID": deviceId } });
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || "Не удалось удалить запись");
    }
    await loadReports();
    showToast("Наблюдение удалено");
  } catch (error) {
    showToast(error.message);
  }
}

function initMap() {
  if (!window.L) {
    document.querySelector("#map").innerHTML = '<div class="empty-state">Карта не загрузилась. Список наблюдений доступен ниже.</div>';
    return;
  }
  map = L.map("map", { scrollWheelZoom: false }).setView([43.245, 76.89], 10);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 18,
  }).addTo(map);
  reportLayer = L.layerGroup().addTo(map);
  windLayer = L.layerGroup().addTo(map);
  updateWindOverlay();
}

document.querySelector("#districtSelect").addEventListener("change", loadAir);
document.querySelector("#hoursRange").addEventListener("input", updateCalculator);
document.querySelectorAll(".observation-option").forEach((button) => {
  button.addEventListener("click", () => {
    selectedKind = button.dataset.kind;
    document.querySelectorAll(".observation-option").forEach((option) => option.classList.toggle("selected", option === button));
  });
});
document.querySelector("#submitReport").addEventListener("click", submitReport);
document.querySelector("#refreshButton").addEventListener("click", () => {
  loadWeather();
  loadAir();
  loadNewYearForecast();
  loadReports();
});
document.querySelector("#reportFeed").addEventListener("click", (event) => {
  const button = event.target.closest(".delete-report");
  if (button) deleteReport(button.dataset.id);
});
initMap();
const navTabs = document.querySelectorAll(".nav-tab");
navTabs.forEach((tab) => tab.addEventListener("click", () => {
  navTabs.forEach((item) => {
    const active = item === tab;
    item.classList.toggle("active", active);
    if (active) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
}));
if ("IntersectionObserver" in window) {
  const tabObserver = new IntersectionObserver((entries) => {
    const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!visible) return;
    navTabs.forEach((tab) => {
      const active = tab.dataset.section === visible.target.id;
      tab.classList.toggle("active", active);
      if (active) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    });
  }, { rootMargin: "-88px 0px -60% 0px", threshold: [0, 0.25, 0.5] });
  ["home", "weather", "snow"].forEach((id) => tabObserver.observe(document.getElementById(id)));
}
loadWeather();
loadNewYearForecast();
loadAir();
loadReports();
setInterval(loadReports, 60000);
