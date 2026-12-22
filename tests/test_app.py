import os
import tempfile
import unittest
from datetime import datetime, timedelta, timezone

import app as aircheck


class ReportApiTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        aircheck.DATABASE = os.path.join(self.temp_dir.name, "test.sqlite3")
        aircheck.init_db()
        self.client = aircheck.app.test_client()
        self.owner = "device-id-123456"

    def tearDown(self):
        self.temp_dir.cleanup()

    def create_report(self, headers=None, **overrides):
        payload = {
            "district": "Медеуский",
            "kind": "smoke",
            "note": "Пахнет у проспекта",
        }
        payload.update(overrides)
        return self.client.post(
            "/api/reports",
            json=payload,
            headers=headers or {"X-Device-ID": self.owner},
        )

    def test_dashboard_renders_main_mvp_sections(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("Смог-патруль".encode(), response.data)
        self.assertIn("Если бы воздух был сигаретами".encode(), response.data)
        self.assertIn('data-page="smog"'.encode(), response.data)
        self.assertIn('href="/weather"'.encode(), response.data)
        self.assertIn('href="/new-year"'.encode(), response.data)
        self.assertIn('href="/terms"'.encode(), response.data)

    def test_weather_and_new_year_are_separate_pages(self):
        weather = self.client.get("/weather")
        self.assertEqual(weather.status_code, 200)
        self.assertIn('data-page="weather"'.encode(), weather.data)
        self.assertIn('id="hourlyChart"'.encode(), weather.data)
        self.assertIn('id="dailyForecast"'.encode(), weather.data)
        self.assertNotIn("Смог-патруль".encode(), weather.data)

        new_year = self.client.get("/new-year")
        self.assertEqual(new_year.status_code, 200)
        self.assertIn('data-page="new-year"'.encode(), new_year.data)
        self.assertIn('id="countdownDays"'.encode(), new_year.data)
        self.assertIn('id="snowProbability"'.encode(), new_year.data)

    def test_terms_page_explains_weather_and_air_values(self):
        response = self.client.get("/terms")
        self.assertEqual(response.status_code, 200)
        self.assertIn('data-page="terms"'.encode(), response.data)
        self.assertIn("PM2.5".encode(), response.data)
        self.assertIn("Вероятность осадков".encode(), response.data)
        self.assertIn("Цветной круг на карте".encode(), response.data)
        self.assertIn('aria-current="page"'.encode(), response.data)

    def test_create_and_delete_only_on_same_device(self):
        created = self.create_report()
        self.assertEqual(created.status_code, 201)
        report_id = created.json["id"]
        self.assertTrue(created.json["is_owner"])

        other_device = self.client.get(
            "/api/reports", headers={"X-Device-ID": "another-device-98765"}
        )
        self.assertFalse(other_device.json[0]["is_owner"])
        self.assertNotIn("owner_id", other_device.json[0])

        denied = self.client.delete(
            f"/api/reports/{report_id}",
            headers={"X-Device-ID": "another-device-98765"},
        )
        self.assertEqual(denied.status_code, 404)
        deleted = self.client.delete(
            f"/api/reports/{report_id}", headers={"X-Device-ID": self.owner}
        )
        self.assertEqual(deleted.status_code, 204)

    def test_rejects_unknown_district_or_report_kind(self):
        self.assertEqual(self.create_report(district="Неизвестный").status_code, 400)
        self.assertEqual(self.create_report(kind=[]).status_code, 400)

    def test_old_reports_are_purged_and_filter_is_applied(self):
        self.create_report()
        with aircheck.get_db() as connection:
            expired_at = (datetime.now(timezone.utc) - timedelta(hours=4)).isoformat()
            connection.execute(
                "INSERT INTO reports (district, kind, note, owner_id, created_at) "
                "VALUES (?, ?, ?, ?, ?)",
                ("Алмалинский", "clean", "", self.owner, expired_at),
            )

        reports = self.client.get("/api/reports?district=Медеуский").json
        self.assertEqual(len(reports), 1)
        with aircheck.get_db() as connection:
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM reports").fetchone()[0], 1)


if __name__ == "__main__":
    unittest.main()
