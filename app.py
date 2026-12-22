import os
import sqlite3
import tempfile
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

from flask import Flask, jsonify, render_template, request


app = Flask(__name__)
app.config["JSON_AS_ASCII"] = False


def default_database_path():
    vercel_runtime = any(
        os.environ.get(key) for key in ("VERCEL", "VERCEL_ENV", "VERCEL_URL")
    )
    instance_parent = os.path.dirname(app.instance_path)
    database_dir = (
        tempfile.gettempdir()
        if vercel_runtime or not os.access(instance_parent, os.W_OK)
        else app.instance_path
    )
    return os.path.join(database_dir, "aircheck.sqlite3")


DATABASE = os.environ.get("AIR_CHECK_DATABASE", default_database_path())

DISTRICTS = {
    "Алмалинский": (43.257, 76.911),
    "Ауэзовский": (43.234, 76.817),
    "Алатауский": (43.285, 76.778),
    "Бостандыкский": (43.198, 76.916),
    "Жетысуский": (43.307, 76.925),
    "Медеуский": (43.230, 76.980),
    "Наурызбайский": (43.167, 76.783),
    "Турксибский": (43.323, 76.982),
}
REPORT_TYPES = {"clean", "smoke", "haze"}
REPORT_TITLES = {
    "clean": "Воздух чистый",
    "smoke": "Пахнет гарью",
    "haze": "Плохая видимость",
}


@contextmanager
def get_db():
    os.makedirs(os.path.dirname(DATABASE) or ".", exist_ok=True)
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def purge_old_reports(connection):
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=3)).isoformat()
    connection.execute("DELETE FROM reports WHERE created_at < ?", (cutoff,))


def init_db():
    with get_db() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                district TEXT NOT NULL,
                kind TEXT NOT NULL,
                note TEXT NOT NULL DEFAULT '',
                owner_id TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        purge_old_reports(connection)


def serialize_report(row):
    created = datetime.fromisoformat(row["created_at"])
    age_minutes = max(
        0, int((datetime.now(timezone.utc) - created).total_seconds() // 60)
    )
    return {
        "id": row["id"],
        "district": row["district"],
        "kind": row["kind"],
        "title": REPORT_TITLES[row["kind"]],
        "note": row["note"],
        "created_at": row["created_at"],
        "age_minutes": age_minutes,
        "latitude": DISTRICTS[row["district"]][0],
        "longitude": DISTRICTS[row["district"]][1],
    }


@app.get("/")
@app.get("/smog")
def index():
    return render_template("index.html", districts=list(DISTRICTS), page="smog")


@app.get("/weather")
def weather_page():
    return render_template("index.html", districts=list(DISTRICTS), page="weather")


@app.get("/new-year")
def new_year_page():
    return render_template("index.html", districts=list(DISTRICTS), page="new-year")


@app.get("/terms")
def terms_page():
    return render_template("index.html", districts=list(DISTRICTS), page="terms")


@app.get("/api/districts")
def districts():
    return jsonify(
        [
            {"name": name, "latitude": coordinates[0], "longitude": coordinates[1]}
            for name, coordinates in DISTRICTS.items()
        ]
    )


@app.route("/api/reports", methods=["GET", "POST"])
def reports():
    with get_db() as connection:
        purge_old_reports(connection)
        if request.method == "GET":
            district = request.args.get("district")
            if district and district not in DISTRICTS:
                return jsonify({"error": "Неизвестный район"}), 400
            query = "SELECT * FROM reports"
            params = []
            if district:
                query += " WHERE district = ?"
                params.append(district)
            query += " ORDER BY created_at DESC"
            rows = connection.execute(query, params).fetchall()
            owner_id = request.headers.get("X-Device-ID", "")
            return jsonify(
                [
                    {**serialize_report(row), "is_owner": row["owner_id"] == owner_id}
                    for row in rows
                ]
            )

        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Некорректный формат данных"}), 400
        district = payload.get("district")
        kind = payload.get("kind")
        note = payload.get("note", "")
        owner_id = request.headers.get("X-Device-ID", "")
        if not isinstance(district, str) or district not in DISTRICTS:
            return jsonify({"error": "Выберите район Алматы"}), 400
        if not isinstance(kind, str) or kind not in REPORT_TYPES:
            return jsonify({"error": "Выберите тип наблюдения"}), 400
        if not isinstance(note, str) or len(note) > 240:
            return jsonify({"error": "Комментарий должен быть не длиннее 240 символов"}), 400
        if not isinstance(owner_id, str) or not 8 <= len(owner_id) <= 80:
            return jsonify({"error": "Не удалось определить устройство"}), 400

        created_at = datetime.now(timezone.utc).isoformat()
        cursor = connection.execute(
            "INSERT INTO reports (district, kind, note, owner_id, created_at) "
            "VALUES (?, ?, ?, ?, ?)",
            (district, kind, note.strip(), owner_id, created_at),
        )
        row = connection.execute(
            "SELECT * FROM reports WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
        return jsonify({**serialize_report(row), "is_owner": True}), 201


@app.delete("/api/reports/<int:report_id>")
def delete_report(report_id):
    owner_id = request.headers.get("X-Device-ID", "")
    if not isinstance(owner_id, str) or not 8 <= len(owner_id) <= 80:
        return jsonify({"error": "Не удалось определить устройство"}), 400
    with get_db() as connection:
        cursor = connection.execute(
            "DELETE FROM reports WHERE id = ? AND owner_id = ?",
            (report_id, owner_id),
        )
        if cursor.rowcount == 0:
            return jsonify({"error": "Запись не найдена или создана на другом устройстве"}), 404
    return "", 204


init_db()


if __name__ == "__main__":
    app.run(debug=os.environ.get("FLASK_DEBUG") == "1")
