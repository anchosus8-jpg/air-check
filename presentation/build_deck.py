from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt


ROOT = Path(__file__).resolve().parent
OUT = ROOT / "AI_CORE_Defense.pptx"
W, H = 13.333, 7.5
BG = "F6F7F1"
INK = "18352F"
MUTED = "64746E"
GREEN = "397457"
RED = "D66F52"
GOLD = "D6A94D"
PALE_GREEN = "E7EFE6"
PALE_RED = "F8E9E1"
WHITE = "FFFFFF"
FONT = "Aptos"


def rgb(value):
    return RGBColor.from_string(value)


def text(slide, value, x, y, w, h, size=16, color=INK, bold=False,
         align=PP_ALIGN.LEFT, valign=MSO_ANCHOR.TOP, font=FONT):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    frame = box.text_frame
    frame.clear()
    frame.word_wrap = True
    frame.margin_left = Inches(0)
    frame.margin_right = Inches(0)
    frame.margin_top = Inches(0)
    frame.margin_bottom = Inches(0)
    frame.vertical_anchor = valign
    paragraph = frame.paragraphs[0]
    paragraph.alignment = align
    paragraph.space_after = Pt(0)
    run = paragraph.add_run()
    run.text = value
    run.font.name = font
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = rgb(color)
    return box


def shape(slide, x, y, w, h, fill, rounded=True, line=None):
    kind = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    item = slide.shapes.add_shape(kind, Inches(x), Inches(y), Inches(w), Inches(h))
    item.fill.solid()
    item.fill.fore_color.rgb = rgb(fill)
    item.line.fill.background() if line is None else None
    if line:
        item.line.color.rgb = rgb(line)
    if rounded:
        item.adjustments[0] = 0.12
    return item


def line(slide, x1, y1, x2, y2, color=GREEN, width=1.5):
    item = slide.shapes.add_connector(
        MSO_CONNECTOR.STRAIGHT, Inches(x1), Inches(y1), Inches(x2), Inches(y2)
    )
    item.line.color.rgb = rgb(color)
    item.line.width = Pt(width)
    return item


def label(slide, value, x, y, w, fill=PALE_GREEN, color=GREEN):
    shape(slide, x, y, w, 0.34, fill)
    text(slide, value.upper(), x + 0.12, y + 0.055, w - 0.24, 0.22,
         9, color, True, valign=MSO_ANCHOR.MIDDLE)


def base(prs, section, number):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = rgb(BG)
    text(slide, "AIR CHECK  /  ALMATY", 0.55, 0.28, 4.0, 0.22, 9, GREEN, True)
    text(slide, section.upper(), 8.1, 0.28, 4.65, 0.22, 9, MUTED, True,
         PP_ALIGN.RIGHT)
    line(slide, 0.55, 0.62, 12.78, 0.62, "DDE4DC", 0.8)
    line(slide, 0.55, 7.03, 12.78, 7.03, "DDE4DC", 0.8)
    text(slide, "AI CORE  ·  ПЕТ-ПРОЕКТ", 0.55, 7.12, 4.0, 0.18, 8, MUTED)
    text(slide, f"{number:02d} / 10", 11.7, 7.1, 1.08, 0.2, 8, MUTED,
         align=PP_ALIGN.RIGHT)
    return slide


def heading(slide, title, subtitle=None):
    text(slide, title, 0.72, 0.9, 11.9, 0.64, 29, INK, True)
    if subtitle:
        text(slide, subtitle, 0.74, 1.62, 11.8, 0.45, 13, MUTED)


def bullet_card(slide, x, y, w, h, title, detail, accent=GREEN):
    shape(slide, x, y, w, h, WHITE)
    shape(slide, x, y, 0.08, h, accent, rounded=False)
    text(slide, title, x + 0.26, y + 0.2, w - 0.5, 0.38, 17, INK, True)
    text(slide, detail, x + 0.26, y + 0.68, w - 0.5, h - 0.82, 12, MUTED)


def cover(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = rgb(BG)
    shape(slide, 9.0, 0, 4.333, 7.5, PALE_GREEN, rounded=False)
    label(slide, "AI CORE · защита пет-проекта", 0.8, 0.78, 3.2)
    text(slide, "Air\nCheck", 0.78, 1.55, 6.7, 2.3, 54, INK, True)
    text(slide, "Погода и качество воздуха\nв Алматы — понятным языком", 0.83, 4.08, 7.2, 1.0, 23, GREEN, True)
    text(slide, "MVP · Flask · Open-Meteo · SQLite", 0.85, 5.38, 6.3, 0.34, 13, MUTED)
    text(slide, "Автор: ____________________     Группа: __________",
         0.85, 6.55, 7.1, 0.3, 12, INK)
    text(slide, "ALMATY", 9.6, 1.25, 2.6, 0.35, 16, GREEN, True)
    text(slide, "43.2389° N\n76.8897° E", 9.6, 1.78, 2.6, 0.8, 20, INK, True)
    shape(slide, 9.62, 3.25, 2.7, 2.7, WHITE)
    text(slide, "PM₂.₅", 9.95, 3.65, 2.0, 0.45, 26, GREEN, True)
    text(slide, "measure → understand\n→ share", 9.95, 4.4, 2.05, 0.8, 15, MUTED)
    text(slide, "AI CORE  ·  2026", 0.85, 7.05, 4.0, 0.18, 8, MUTED)
    return slide


def build():
    prs = Presentation()
    prs.slide_width = Inches(W)
    prs.slide_height = Inches(H)

    cover(prs)

    slide = base(prs, "Проблема", 2)
    heading(slide, "Погоду видно. Воздух — не всегда.",
            "Жителю Алматы не хватает простого ответа: что происходит рядом и как это понять?")
    bullet_card(slide, 0.78, 2.55, 3.75, 2.4, "Данные разрознены",
                "Температура и качество воздуха обычно приходится искать в разных местах.")
    bullet_card(slide, 4.8, 2.55, 3.75, 2.4, "Цифрам нужен контекст",
                "PM2.5 без короткого пояснения сложно использовать для повседневного решения.", RED)
    bullet_card(slide, 8.82, 2.55, 3.75, 2.4, "Районный опыт теряется",
                "Запах гари и плохую видимость важно сообщить соседям, а не только заметить.", GOLD)
    shape(slide, 0.78, 5.35, 11.78, 0.86, PALE_GREEN)
    text(slide, "Цель MVP", 1.05, 5.58, 1.5, 0.26, 13, GREEN, True)
    text(slide, "Собрать воздух, погоду и наблюдения жителей в одном понятном сервисе.",
         2.55, 5.55, 9.5, 0.35, 17, INK, True)

    slide = base(prs, "Идея", 3)
    heading(slide, "Три шага от данных к решению",
            "Air Check — городской дашборд, а не медицинский прибор и не официальный мониторинг.")
    steps = [
        ("01", "Измерить", "Показать модельный PM2.5 и условия погоды."),
        ("02", "Объяснить", "Показать динамику, район и понятный бытовой масштаб."),
        ("03", "Поделиться", "Добавить наблюдение жителей на карту и в ленту."),
    ]
    for i, (n, title, detail) in enumerate(steps):
        x = 0.85 + i * 4.12
        shape(slide, x, 2.65, 3.62, 2.22, WHITE)
        text(slide, n, x + 0.27, 2.9, 0.7, 0.45, 25, RED if i == 2 else GREEN, True)
        text(slide, title, x + 0.27, 3.53, 3.0, 0.4, 20, INK, True)
        text(slide, detail, x + 0.27, 4.06, 3.03, 0.55, 12, MUTED)
        if i < 2:
            line(slide, x + 3.7, 3.76, x + 4.0, 3.76, GOLD, 2)
    label(slide, "три страницы · одна закреплённая навигация", 0.9, 5.55, 4.3)
    text(slide, "Смог  /  Погода  /  Новый год", 5.5, 5.57, 6.3, 0.35, 17, INK, True)

    slide = base(prs, "Архитектура и стек", 4)
    heading(slide, "Лёгкий стек для проверяемого MVP",
            "Минимум инфраструктуры: Flask обслуживает страницы и API наблюдений.")
    shape(slide, 0.83, 2.45, 3.15, 2.55, WHITE)
    label(slide, "Пользователь", 1.1, 2.7, 1.7)
    text(slide, "HTML · CSS · JS", 1.1, 3.3, 2.5, 0.38, 18, INK, True)
    text(slide, "Leaflet + OpenStreetMap", 1.1, 3.88, 2.55, 0.45, 12, MUTED)
    line(slide, 4.15, 3.72, 5.0, 3.72, GREEN, 2)
    shape(slide, 5.15, 2.45, 3.15, 2.55, PALE_GREEN)
    label(slide, "Сервер", 5.42, 2.7, 1.15)
    text(slide, "Flask · Python", 5.42, 3.3, 2.55, 0.38, 18, INK, True)
    text(slide, "HTML-маршруты + JSON API", 5.42, 3.88, 2.55, 0.45, 12, MUTED)
    line(slide, 8.45, 3.72, 9.25, 3.72, GREEN, 2)
    shape(slide, 9.4, 2.45, 2.9, 2.55, WHITE)
    label(slide, "Хранение", 9.68, 2.7, 1.35)
    text(slide, "SQLite", 9.68, 3.3, 2.1, 0.38, 18, INK, True)
    text(slide, "Наблюдения жителей;\nавтоудаление через 3 часа", 9.68, 3.88, 2.3, 0.65, 12, MUTED)
    shape(slide, 1.15, 5.45, 4.95, 0.78, PALE_RED)
    text(slide, "Open-Meteo  →  погода и модельный PM2.5",
         1.42, 5.68, 4.4, 0.3, 13, INK, True)
    shape(slide, 6.45, 5.45, 5.75, 0.78, PALE_GREEN)
    text(slide, "Без аккаунтов · ID браузера нужен для удаления своей записи",
         6.72, 5.68, 5.1, 0.3, 12, INK, True)

    slide = base(prs, "Приоритизация", 5)
    heading(slide, "Объём MVP — по MoSCoW",
            "Сначала полезный сценарий целиком; расширения не выдаём за готовые функции.")
    columns = [
        ("MUST", "Входит в MVP", "PM2.5 и погода\nНаблюдения: создать / увидеть / удалить\nТри отдельные страницы", GREEN, PALE_GREEN),
        ("SHOULD", "Сделано поверх основы", "Графики и 7-дневный прогноз\nСигаретный эквивалент\nВетер, обратный отсчёт и снег", RED, PALE_RED),
        ("COULD", "Следующая итерация", "Сравнение районов\nУведомления об изменениях\nУлучшенная история", GOLD, "F5EFD9"),
        ("WON'T NOW", "Осознанно вне MVP", "Официальные датчики\nУчётные записи\nМедицинские рекомендации", MUTED, "E8ECE8"),
    ]
    for i, (title, subtitle, body, accent, fill) in enumerate(columns):
        x = 0.75 + i * 3.15
        shape(slide, x, 2.5, 2.82, 3.35, WHITE)
        label(slide, title, x + 0.2, 2.72, 1.32, fill, accent)
        text(slide, subtitle, x + 0.2, 3.25, 2.35, 0.5, 15, INK, True)
        text(slide, body, x + 0.2, 4.05, 2.35, 1.25, 12, MUTED)

    slide = base(prs, "Экраны", 6)
    heading(slide, "Три страницы — три понятных сценария",
            "Снимки сделаны в работающем приложении; динамические значения меняются.")
    captions = [
        ("01  СМОГ", "PM2.5 · тренд · наблюдения"),
        ("02  ПОГОДА", "Сейчас · часы · 7 дней"),
        ("03  НОВЫЙ ГОД", "Обратный отсчёт · снег"),
    ]
    with TemporaryDirectory() as temp_dir:
        crops = []
        for name in ("smog", "weather", "new-year"):
            source = ROOT / f"{name}.png"
            cropped = Path(temp_dir) / f"{name}.png"
            with Image.open(source) as image:
                image.crop((0, 0, min(610, image.width), min(410, image.height))).save(cropped)
            crops.append(cropped)
        for i, image_path in enumerate(crops):
            x = 0.85 + i * 4.12
            shape(slide, x, 2.22, 3.72, 3.7, WHITE)
            slide.shapes.add_picture(str(image_path), Inches(x + 0.12), Inches(2.34),
                                     width=Inches(3.48), height=Inches(2.75))
            text(slide, captions[i][0], x + 0.2, 5.25, 3.3, 0.24, 11, GREEN, True)
            text(slide, captions[i][1], x + 0.2, 5.57, 3.3, 0.25, 10, MUTED)

    slide = base(prs, "Живое демо", 7)
    heading(slide, "Покажу один полный пользовательский путь",
            "Ориентир на демо — 60 секунд. Использовать текущие данные, не подменять значения.")
    demo = [
        ("00–15 с", "Смог", "Проверить PM2.5 и тренд за сутки."),
        ("15–30 с", "Погода", "Показать условия сейчас и недельный прогноз."),
        ("30–42 с", "Новый год", "Открыть прогноз на 1 января и пояснить ограничение модели."),
        ("42–60 с", "Наблюдение", "Добавить тестовую запись и удалить её перед завершением."),
    ]
    for i, (time, title, detail) in enumerate(demo):
        y = 2.3 + i * 0.88
        shape(slide, 0.9, y, 11.55, 0.68, WHITE)
        text(slide, time, 1.15, y + 0.19, 1.2, 0.25, 12, RED, True)
        text(slide, title, 2.7, y + 0.16, 2.0, 0.3, 15, INK, True)
        text(slide, detail, 4.85, y + 0.18, 7.1, 0.3, 12, MUTED)
    text(slide, "Если сеть недоступна — открыть резервное видео; не называть его живым демо.",
         1.0, 6.15, 11.3, 0.33, 12, MUTED, True)

    slide = base(prs, "Работа с AI", 8)
    heading(slide, "AI ускорял итерации — решения проверялись в проекте",
            "Три реальных шага из истории разработки: запрос → результат → улучшение.")
    iterations = [
        ("01  MVP", "Запрос: смог и погода Алматы.",
         "Результат: Flask-дашборд с PM2.5 и погодными данными.",
         "Улучшение: добавили объяснения, калькулятор и карту жителей.", GREEN),
        ("02  Структура", "Запрос: отдельные страницы и фиксированная шапка.",
         "Результат: Смог / Погода / Новый год.",
         "Улучшение: специализированные графики и новогодний прогноз.", RED),
        ("03  Читаемость", "Запрос: увеличить сайт — мелко читать.",
         "Результат: крупнее шрифты и элементы интерфейса.",
         "Улучшение: проверили страницы и мобильную компоновку.", GOLD),
    ]
    for i, (title, prompt, result, improve, accent) in enumerate(iterations):
        x = 0.82 + i * 4.14
        shape(slide, x, 2.4, 3.72, 3.65, WHITE)
        label(slide, title, x + 0.22, 2.64, 1.5, PALE_GREEN if i == 0 else PALE_RED, accent)
        text(slide, "ЗАПРОС", x + 0.23, 3.2, 1.0, 0.2, 9, MUTED, True)
        text(slide, prompt, x + 0.23, 3.46, 3.22, 0.53, 12, INK)
        text(slide, "РЕЗУЛЬТАТ", x + 0.23, 4.13, 1.2, 0.2, 9, MUTED, True)
        text(slide, result, x + 0.23, 4.4, 3.22, 0.5, 12, INK)
        text(slide, "УЛУЧШЕНИЕ", x + 0.23, 5.0, 1.4, 0.2, 9, accent, True)
        text(slide, improve, x + 0.23, 5.27, 3.22, 0.53, 11, MUTED)
    text(slide, "AI помогал писать и уточнять код; данные и ограничения проверены отдельно.",
         1.0, 6.34, 11.2, 0.3, 12, INK, True)

    slide = base(prs, "Тестирование", 9)
    heading(slide, "Проверено: установка, ключевые сценарии, ограничения",
            "В чистом виртуальном окружении: установка по README и полный набор тестов.")
    shape(slide, 0.85, 2.45, 3.2, 2.75, PALE_GREEN)
    text(slide, "5 / 5", 1.2, 2.83, 2.5, 0.75, 38, GREEN, True)
    text(slide, "автоматических тестов\nпрошли", 1.23, 3.78, 2.4, 0.72, 17, INK, True)
    test_items = [
        "Страницы и основные разделы",
        "Раздельная навигация страниц",
        "Создание и удаление своих записей",
        "Валидация некорректных данных",
        "Фильтр и автоочистка через 3 часа",
    ]
    for i, item in enumerate(test_items):
        y = 2.52 + i * 0.58
        shape(slide, 4.55, y, 7.75, 0.44, WHITE)
        text(slide, "✓", 4.8, y + 0.08, 0.3, 0.22, 12, GREEN, True)
        text(slide, item, 5.22, y + 0.08, 6.75, 0.24, 12, INK)
    shape(slide, 0.85, 5.55, 11.45, 0.75, PALE_RED)
    text(slide, "Честные ограничения", 1.1, 5.79, 1.9, 0.25, 12, RED, True)
    text(slide, "PM2.5 — модель Open-Meteo, не датчик; вероятность — осадков, не снега.",
         3.15, 5.77, 8.7, 0.27, 13, INK)

    slide = base(prs, "Итоги", 10)
    heading(slide, "Рабочий MVP, который можно развивать",
            "Полный цикл проверен локально; репозиторий и инструкции доступны публично.")
    bullet_card(slide, 0.85, 2.35, 5.25, 1.25, "Что готово",
                "Три страницы, данные Open-Meteo, карта и API наблюдений.", GREEN)
    bullet_card(slide, 0.85, 3.88, 5.25, 1.25, "Что дальше",
                "Сравнение районов, уведомления и подключение официальных источников.", RED)
    shape(slide, 6.65, 2.35, 5.7, 2.78, WHITE)
    label(slide, "Публичный репозиторий", 6.95, 2.67, 2.5)
    text(slide, "github.com/\nanchosus8-jpg/air-check", 6.98, 3.35, 4.7, 0.9, 19, INK, True)
    text(slide, "README содержит запуск и описание ограничений.",
         6.98, 4.52, 4.8, 0.3, 12, MUTED)
    shape(slide, 0.85, 5.58, 11.5, 0.74, PALE_GREEN)
    text(slide, "Тайминг: цель — 6 минут выступления; лимит — 8 минут, оставляем 2 минуты на вопросы.",
         1.12, 5.8, 10.95, 0.3, 13, INK, True)
    text(slide, "Спасибо!  Вопросы?", 8.0, 6.47, 4.1, 0.35, 20, GREEN, True,
         PP_ALIGN.RIGHT)

    prs.core_properties.title = "Air Check — защита AI CORE"
    prs.core_properties.subject = "MVP погоды и качества воздуха в Алматы"
    prs.core_properties.author = "Air Check"
    prs.save(OUT)
    print(OUT)


if __name__ == "__main__":
    build()
