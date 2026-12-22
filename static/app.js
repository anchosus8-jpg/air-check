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
let reportZoneLayer;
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

function bindChartTooltip(chart, points, tooltipId, createContent) {
  const tooltip = document.querySelector(`#${tooltipId}`);
  if (!tooltip) return;

  const showTooltip = (element) => {
    const point = points[Number(element.dataset.chartPoint)];
    if (!point) return;
    const content = createContent(point);
    tooltip.replaceChildren();

    const header = document.createElement("div");
    header.className = "chart-tooltip-header";
    const heading = document.createElement("span");
    heading.textContent = content.heading;
    header.appendChild(heading);
    if (content.badge) {
      const badge = document.createElement("span");
      badge.className = `chart-tooltip-badge ${content.badgeClass || ""}`;
      badge.textContent = content.badge;
      header.appendChild(badge);
    }

    const value = document.createElement("strong");
    value.className = "chart-tooltip-value";
    value.textContent = content.value;
    tooltip.append(header, value);
    content.details.forEach((detail) => {
      const line = document.createElement("span");
      line.className = "chart-tooltip-detail";
      line.textContent = detail;
      tooltip.appendChild(line);
    });

    element.setAttribute("aria-label", content.accessibleLabel);
    element.setAttribute("aria-describedby", tooltip.id);
    tooltip.hidden = false;

    const panel = chart.parentElement;
    const panelRect = panel.getBoundingClientRect();
    const svgPoint = chart.createSVGPoint();
    svgPoint.x = point.x;
    svgPoint.y = point.y;
    const screenPoint = svgPoint.matrixTransform(chart.getScreenCTM());
    const anchorX = screenPoint.x - panelRect.left;
    const anchorY = screenPoint.y - panelRect.top;
    const left = Math.max(8, Math.min(
      anchorX - tooltip.offsetWidth / 2,
      panel.clientWidth - tooltip.offsetWidth - 8,
    ));
    const above = anchorY - tooltip.offsetHeight - 12;
    const top = above >= 8
      ? above
      : Math.min(anchorY + 12, panel.clientHeight - tooltip.offsetHeight - 8);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${Math.max(8, top)}px`;
  };

  const hideTooltip = () => {
    tooltip.hidden = true;
  };
  chart.querySelectorAll(".chart-point").forEach((point) => {
    point.addEventListener("pointerenter", () => showTooltip(point));
    point.addEventListener("pointerleave", hideTooltip);
    point.addEventListener("focus", () => showTooltip(point));
    point.addEventListener("blur", hideTooltip);
  });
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
    hourly: "pm2_5",
    past_days: "1",
    forecast_days: "1",
    timezone: "Asia/Almaty",
  });
  const response = await fetch(url);
  if (!response.ok) throw new Error("Сервис качества воздуха временно недоступен");
  return response.json();
}

function airCategory(value) {
  if (value <= 15) return { label: "Хороший", title: "Воздух хороший", description: "Низкий уровень мелких частиц PM2.5", category: "good" };
  if (value <= 35) return { label: "Умеренный", title: "Есть загрязнение", description: "Чувствительным людям стоит быть внимательнее", category: "moderate" };
  return { label: "Высокий", title: "Воздух загрязнён", description: "Старайтесь меньше находиться у дорог", category: "bad" };
}

async function loadAir() {
  const districtSelect = document.querySelector("#districtSelect");
  if (!districtSelect) return;
  const name = document.querySelector("#districtSelect").value;
  try {
    const data = await loadAirForDistrict(name);
    const value = data.current?.pm2_5;
    if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("Нет данных по качеству воздуха");
    currentPm25 = value;
    renderAirTrend(data.hourly, data.current.time);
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
    renderAirTrend(null);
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
  if (!document.querySelector("#temperature")) return;
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: 43.2389,
    longitude: 76.8897,
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,weather_code,visibility",
    hourly: "temperature_2m,precipitation_probability,weather_code",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    forecast_days: "7",
    timezone: "Asia/Almaty",
  });
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Не удалось загрузить погоду");
    const { current, hourly, daily } = await response.json();
    const [description, icon] = weatherDescription(current.weather_code);
    document.querySelector("#temperature").textContent = `${Math.round(current.temperature_2m)}°`;
    document.querySelector("#weatherDescription").textContent = description;
    document.querySelector("#weatherIcon").textContent = icon;
    document.querySelector("#feelsLike").textContent = `Ощущается как ${Math.round(current.apparent_temperature)}°`;
    document.querySelector("#windSpeed").textContent = `${Math.round(current.wind_speed_10m)} ${windDirection(current.wind_direction_10m)}`;
    currentWindDirection = current.wind_direction_10m;
    document.querySelector("#humidity").textContent = `${current.relative_humidity_2m}%`;
    document.querySelector("#visibility").textContent = `${(current.visibility / 1000).toFixed(1)} км`;
    updateWeatherTip(current);
    updateWindOverlay();
    renderHourlyForecast(hourly, current.time);
    renderDailyForecast(daily);
  } catch (error) {
    document.querySelector("#weatherDescription").textContent = "Погода недоступна";
    document.querySelector("#feelsLike").textContent = error.message;
    const windLabel = document.querySelector("#windMapLabel");
    if (windLabel) windLabel.textContent = "Ветер недоступен";
    showWeatherForecastError(error.message);
  }
}

function updateWeatherTip(current) {
  const title = document.querySelector("#weatherTipTitle");
  const message = document.querySelector("#weatherTip");
  if (!title || !message) return;
  const code = current.weather_code;
  if (current.temperature_2m <= 0) {
    title.textContent = "Оденьтесь потеплее";
    message.textContent = `На улице ${Math.round(current.temperature_2m)}°, ощущается как ${Math.round(current.apparent_temperature)}°.`;
  } else if ([71, 73, 75, 77, 85, 86].includes(code)) {
    title.textContent = "Снег и скользкие тротуары";
    message.textContent = "Выбирайте обувь с хорошим сцеплением и оставьте время на дорогу.";
  } else if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) {
    title.textContent = "Не забудьте зонт";
    message.textContent = "В прогнозе осадки — лёгкая непромокаемая одежда может пригодиться.";
  } else if (current.wind_speed_10m >= 25) {
    title.textContent = "Сегодня ветрено";
    message.textContent = `Ветер до ${Math.round(current.wind_speed_10m)} км/ч: на открытых участках будет прохладнее.`;
  } else if ([45, 48].includes(code)) {
    title.textContent = "На дорогах может быть туман";
    message.textContent = "Будьте внимательны за рулём и закладывайте больше времени на дорогу.";
  } else {
    title.textContent = "Проверьте прогноз перед выходом";
    message.textContent = "Условия могут меняться в течение дня — следите за почасовым графиком ниже.";
  }
}

function renderAirTrend(hourly, currentTime) {
  const chart = document.querySelector("#airTrendChart");
  if (!chart) return;
  const summary = document.querySelector("#airTrendSummary");
  if (!hourly?.time?.length || !hourly.pm2_5?.length) {
    chart.innerHTML = '<text class="chart-empty" x="360" y="100" text-anchor="middle">Почасовой прогноз недоступен</text>';
    summary.textContent = "Нет данных";
    return;
  }

  const currentIndex = hourly.time.findIndex((time) => time === currentTime);
  const end = currentIndex >= 0 ? currentIndex + 1 : hourly.time.length;
  const start = Math.max(0, end - 24);
  const values = hourly.pm2_5.slice(start, end).map((value, index) => ({
    value,
    time: hourly.time[start + index],
  })).filter((point) => typeof point.value === "number" && Number.isFinite(point.value));
  if (values.length < 2) {
    chart.innerHTML = '<text class="chart-empty" x="360" y="100" text-anchor="middle">Недостаточно данных для тренда</text>';
    summary.textContent = "Нет данных";
    return;
  }

  const width = 720;
  const height = 190;
  const left = 42;
  const right = 18;
  const top = 18;
  const bottom = 34;
  const min = Math.max(0, Math.min(...values.map((point) => point.value)) - 3);
  const max = Math.max(...values.map((point) => point.value)) + 3;
  const points = values.map((point, index) => ({
    ...point,
    x: left + (index / (values.length - 1)) * (width - left - right),
    y: top + ((max - point.value) / (max - min || 1)) * (height - top - bottom),
  }));
  const path = points.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const first = values[0].value;
  const last = values[values.length - 1].value;
  summary.textContent = last < first ? "Уровень снижается" : last > first ? "Уровень растёт" : "Без заметных изменений";
  const visiblePoints = points.filter((_, index) => index % 6 === 0 || index === points.length - 1);
  chart.innerHTML = `
    <defs><linearGradient id="airTrendFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#6f9b72" stop-opacity=".2"/><stop offset="100%" stop-color="#6f9b72" stop-opacity="0"/></linearGradient></defs>
    ${[0, 1, 2].map((step) => {
      const y = top + (step / 2) * (height - top - bottom);
      const label = Math.round(max - (step / 2) * (max - min));
      return `<line class="chart-grid" x1="${left}" y1="${y}" x2="${width - right}" y2="${y}"/><text class="chart-axis-label" x="${left - 10}" y="${y + 3}" text-anchor="end">${label}</text>`;
    }).join("")}
    <path class="chart-area" d="${path} L${points[points.length - 1].x},${height - bottom} L${points[0].x},${height - bottom} Z"/>
    <path class="chart-line air-line" d="${path}"/>
    ${visiblePoints.map((point, index) => `<circle class="chart-point air-point" cx="${point.x}" cy="${point.y}" r="4" data-chart-point="${index}" tabindex="0" aria-label="${point.time.slice(11, 16)} · ${formatNumber(point.value)} мкг/м³"/><text class="chart-axis-label" x="${point.x}" y="${height - 10}" text-anchor="middle">${point.time.slice(11, 16)}</text>`).join("")}`;
  bindChartTooltip(chart, visiblePoints, "airChartTooltip", (point) => {
    const category = airCategory(point.value);
    const time = point.time.slice(11, 16);
    return {
      heading: "Качество воздуха",
      badge: category.label,
      badgeClass: category.category,
      value: `PM2.5 · ${formatNumber(point.value)} мкг/м³`,
      details: [`${time} · модельная оценка`],
      accessibleLabel: `Качество воздуха в ${time}: PM2.5 ${formatNumber(point.value)} микрограмм на кубический метр, ${category.label}`,
    };
  });
}

function renderHourlyForecast(hourly, currentTime) {
  const chart = document.querySelector("#hourlyChart");
  if (!chart) return;
  const message = document.querySelector("#hourlySource");
  if (!hourly?.time?.length || !hourly.temperature_2m?.length) {
    chart.innerHTML = '<text class="chart-empty" x="360" y="125" text-anchor="middle">Почасовой прогноз недоступен</text>';
    message.textContent = "Не удалось получить прогноз на ближайшие часы.";
    return;
  }

  const currentIndex = hourly.time.findIndex((time) => time >= currentTime);
  const start = Math.max(0, currentIndex);
  const data = hourly.time.slice(start, start + 24).map((time, index) => ({
    time,
    temperature: hourly.temperature_2m[start + index],
    precipitation: hourly.precipitation_probability?.[start + index],
    weatherCode: hourly.weather_code?.[start + index],
  })).filter((item) => typeof item.temperature === "number" && Number.isFinite(item.temperature));
  if (data.length < 2) {
    chart.innerHTML = '<text class="chart-empty" x="360" y="125" text-anchor="middle">Недостаточно данных для графика</text>';
    message.textContent = "Почасовой прогноз временно недоступен.";
    return;
  }

  const width = 720;
  const height = 250;
  const left = 42;
  const right = 18;
  const top = 26;
  const bottom = 34;
  const temperatures = data.map((item) => item.temperature);
  const min = Math.floor(Math.min(...temperatures) - 2);
  const max = Math.ceil(Math.max(...temperatures) + 2);
  const points = data.map((item, index) => ({
    ...item,
    x: left + (index / (data.length - 1)) * (width - left - right),
    y: top + ((max - item.temperature) / (max - min || 1)) * (height - top - bottom),
  }));
  const path = points.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const visiblePoints = points.filter((_, index) => index % 3 === 0);
  chart.innerHTML = `
    ${[0, 1, 2].map((step) => {
      const y = top + (step / 2) * (height - top - bottom);
      const label = Math.round(max - (step / 2) * (max - min));
      return `<line class="chart-grid" x1="${left}" y1="${y}" x2="${width - right}" y2="${y}"/><text class="chart-axis-label" x="${left - 10}" y="${y + 3}" text-anchor="end">${label}°</text>`;
    }).join("")}
    ${points.filter((_, index) => index % 3 === 0).map((point) => {
      const chance = typeof point.precipitation === "number" ? Math.max(0, Math.min(100, point.precipitation)) : 0;
      const barHeight = (chance / 100) * (height - top - bottom);
      return `<rect class="precipitation-bar" x="${point.x - 4}" y="${height - bottom - barHeight}" width="8" height="${barHeight}" rx="4"><title>${point.time.slice(11, 16)} · осадки ${chance}%</title></rect>`;
    }).join("")}
    <path class="chart-line temperature-line" d="${path}"/>
    ${visiblePoints.map((point, index) => `<circle class="chart-point temperature-point" cx="${point.x}" cy="${point.y}" r="4" data-chart-point="${index}" tabindex="0" aria-label="${point.time.slice(11, 16)} · ${Math.round(point.temperature)}°"/><text class="chart-axis-label" x="${point.x}" y="${height - 10}" text-anchor="middle">${point.time.slice(11, 16)}</text>`).join("")}`;
  bindChartTooltip(chart, visiblePoints, "weatherChartTooltip", (point) => {
    const [description, icon] = weatherDescription(point.weatherCode);
    const time = point.time.slice(11, 16);
    const isCurrentHour = typeof currentTime === "string"
      && point.time.slice(0, 13) === currentTime.slice(0, 13);
    const precipitation = typeof point.precipitation === "number"
      ? `${Math.round(point.precipitation)}%`
      : "нет данных";
    return {
      heading: isCurrentHour ? "Погода сейчас" : "Погода по часам",
      badge: `${icon} ${description}`,
      badgeClass: "weather",
      value: `${Math.round(point.temperature)}°`,
      details: [`${time} · температура`, `Осадки: ${precipitation}`],
      accessibleLabel: `Погода в ${time}: ${Math.round(point.temperature)} градусов, ${description}, осадки ${precipitation}`,
    };
  });

  const samples = data.filter((_, index) => index % 4 === 0).slice(0, 6);
  document.querySelector("#hourlyCards").innerHTML = samples.map((item) => {
    const [description, icon] = weatherDescription(item.weatherCode);
    const chance = typeof item.precipitation === "number" ? `${Math.round(item.precipitation)}%` : "—";
    return `<div class="hourly-card"><span>${item.time.slice(11, 16)}</span><strong>${Math.round(item.temperature)}°</strong><i>${icon}</i><small>${chance} осадков</small><em>${description}</em></div>`;
  }).join("");
  message.textContent = "Прогноз на 24 часа · температура и вероятность любых осадков · Open-Meteo";
}

function renderDailyForecast(daily) {
  const container = document.querySelector("#dailyForecast");
  if (!container) return;
  if (!daily?.time?.length) {
    container.innerHTML = '<div class="empty-state">Прогноз на неделю временно недоступен.</div>';
    return;
  }
  const days = daily.time.slice(0, 7).map((date, index) => {
    const [description, icon] = weatherDescription(daily.weather_code?.[index]);
    const label = new Intl.DateTimeFormat("ru-RU", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Almaty" })
      .format(new Date(`${date}T12:00:00`));
    const min = daily.temperature_2m_min?.[index];
    const max = daily.temperature_2m_max?.[index];
    const chance = daily.precipitation_probability_max?.[index];
    return `<article class="daily-card panel"><span>${label}</span><i>${icon}</i><strong>${typeof max === "number" ? `${Math.round(max)}°` : "—"}</strong><small>от ${typeof min === "number" ? `${Math.round(min)}°` : "—"}</small><em>${description}</em><small class="daily-precipitation">${typeof chance === "number" ? `${Math.round(chance)}% осадков` : "Осадки: —"}</small></article>`;
  });
  container.innerHTML = days.join("");
}

function showWeatherForecastError(message) {
  const source = document.querySelector("#hourlySource");
  const chart = document.querySelector("#hourlyChart");
  const daily = document.querySelector("#dailyForecast");
  if (source) source.textContent = message;
  if (chart) chart.innerHTML = '<text class="chart-empty" x="360" y="125" text-anchor="middle">Прогноз временно недоступен</text>';
  if (daily) daily.innerHTML = `<div class="empty-state">${escapeHtml(message)}</div>`;
}

function getNewYearDate() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Almaty", year: "numeric", month: "numeric", day: "numeric" })
    .formatToParts(now).reduce((result, part) => {
      if (part.type !== "literal") result[part.type] = Number(part.value);
      return result;
    }, {});
  const year = parts.year + 1;
  const date = `${year}-01-01`;
  const daysAhead = Math.ceil(
    (Date.UTC(year, 0, 1) - Date.UTC(parts.year, parts.month - 1, parts.day)) / 86400000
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
  if (!document.querySelector("#snowSummary")) return;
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

function updateCountdown() {
  const days = document.querySelector("#countdownDays");
  if (!days) return;
  const targetYear = getNewYearDate().year;
  const newYearInAlmaty = Date.UTC(targetYear, 0, 1) - 5 * 60 * 60 * 1000;
  const remaining = Math.max(0, newYearInAlmaty - Date.now());
  const seconds = Math.floor(remaining / 1000);
  document.querySelector("#countdownDays").textContent = Math.floor(seconds / 86400);
  document.querySelector("#countdownHours").textContent = String(Math.floor((seconds % 86400) / 3600)).padStart(2, "0");
  document.querySelector("#countdownMinutes").textContent = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  document.querySelector("#countdownSeconds").textContent = String(seconds % 60).padStart(2, "0");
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
    reportZoneLayer.clearLayers();
    reports.forEach((report) => {
      const kind = reportKinds[report.kind];
      const location = [report.latitude, report.longitude];
      const zoneRadius = report.kind === "smoke" ? 400 : report.kind === "haze" ? 600 : 0;
      if (zoneRadius) {
        const zoneColor = report.kind === "smoke" ? "#d7a24f" : "#bd6658";
        L.circle(location, {
          radius: zoneRadius,
          color: zoneColor,
          fillColor: zoneColor,
          fillOpacity: 0.17,
          opacity: 0.5,
          weight: 1.5,
          interactive: false,
        }).addTo(reportZoneLayer);
      }
      const icon = L.divIcon({
        className: "",
        html: `<div class="map-marker ${kind.color}" aria-hidden="true"></div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      const zoneDescription = zoneRadius
        ? `<br><span class="map-popup-zone">Условный радиус зоны: ${zoneRadius} м</span>`
        : "";
      L.marker(location, { icon }).bindPopup(
        `<strong>${kind.title}</strong>${escapeHtml(report.district)} район${zoneDescription}${report.note ? `<br>${escapeHtml(report.note)}` : ""}<br><span style="color:#88938b">${formatAge(report.age_minutes)}</span>`
      ).addTo(reportLayer);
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
  const mapElement = document.querySelector("#map");
  if (!mapElement) return;
  if (!window.L) {
    mapElement.innerHTML = '<div class="empty-state">Карта не загрузилась. Список наблюдений доступен ниже.</div>';
    return;
  }
  map = L.map("map", { scrollWheelZoom: false }).setView([43.245, 76.89], 10);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 18,
  }).addTo(map);
  reportZoneLayer = L.layerGroup().addTo(map);
  reportLayer = L.layerGroup().addTo(map);
  windLayer = L.layerGroup().addTo(map);
  updateWindOverlay();
}

const districtSelect = document.querySelector("#districtSelect");
if (districtSelect) districtSelect.addEventListener("change", loadAir);
const hoursRange = document.querySelector("#hoursRange");
if (hoursRange) hoursRange.addEventListener("input", updateCalculator);
document.querySelectorAll(".observation-option").forEach((button) => {
  button.addEventListener("click", () => {
    selectedKind = button.dataset.kind;
    document.querySelectorAll(".observation-option").forEach((option) => option.classList.toggle("selected", option === button));
  });
});
const submitButton = document.querySelector("#submitReport");
if (submitButton) submitButton.addEventListener("click", submitReport);
const refreshButton = document.querySelector("#refreshButton");
if (refreshButton) refreshButton.addEventListener("click", () => {
  const page = document.body.dataset.page;
  if (page === "smog") {
    loadAir();
    loadReports();
  } else if (page === "weather") {
    loadWeather();
  } else if (page === "new-year") {
    loadNewYearForecast();
  }
});
const reportFeed = document.querySelector("#reportFeed");
if (reportFeed) reportFeed.addEventListener("click", (event) => {
  const button = event.target.closest(".delete-report");
  if (button) deleteReport(button.dataset.id);
});
const page = document.body.dataset.page;
if (page === "smog") {
  initMap();
  loadAir();
  loadReports();
  setInterval(loadReports, 60000);
} else if (page === "weather") {
  loadWeather();
} else if (page === "new-year") {
  loadNewYearForecast();
  updateCountdown();
  setInterval(updateCountdown, 1000);
}
