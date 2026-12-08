"""SQLite depolama: adaylar, olaylar, ayarlar."""
from __future__ import annotations

import json
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any, Iterable

from .scoring import value_score
from .usernames import is_valid, normalize

SCHEMA = """
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS names (
    username     TEXT PRIMARY KEY,
    word         TEXT,
    langs        TEXT NOT NULL DEFAULT '',
    meaning      TEXT,
    zipf         REAL NOT NULL DEFAULT 0,
    score        INTEGER NOT NULL DEFAULT 0,
    status       TEXT NOT NULL DEFAULT 'unknown',
    watch        INTEGER NOT NULL DEFAULT 0,
    last_checked REAL,
    next_check   REAL NOT NULL DEFAULT 0,
    checks       INTEGER NOT NULL DEFAULT 0,
    status_since REAL,
    ever_taken   INTEGER NOT NULL DEFAULT 0,
    detail       TEXT
);
CREATE INDEX IF NOT EXISTS ix_names_due ON names(next_check);
CREATE INDEX IF NOT EXISTS ix_names_status ON names(status);
CREATE TABLE IF NOT EXISTS events (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    ts         REAL NOT NULL,
    username   TEXT NOT NULL,
    kind       TEXT NOT NULL,
    old_status TEXT,
    new_status TEXT,
    detail     TEXT
);
CREATE INDEX IF NOT EXISTS ix_events_ts ON events(ts);
CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"""

# Bulunanlar listesinde gösterilecek durumlar
FOUND_STATUSES = ("available",)


class DB:
    def __init__(self, path: str | Path):
        self.path = str(path)
        self._lock = threading.RLock()
        self.conn = sqlite3.connect(self.path, check_same_thread=False, timeout=30)
        self.conn.row_factory = sqlite3.Row
        with self._lock:
            self.conn.executescript(SCHEMA)
            self.conn.commit()

    # ---------- yardımcılar ----------
    def _q(self, sql: str, args: Iterable[Any] = ()) -> list[sqlite3.Row]:
        with self._lock:
            return self.conn.execute(sql, tuple(args)).fetchall()

    def _x(self, sql: str, args: Iterable[Any] = ()) -> int:
        with self._lock:
            cur = self.conn.execute(sql, tuple(args))
            self.conn.commit()
            return cur.rowcount

    # ---------- ayarlar ----------
    def get_setting(self, key: str, default: Any = None) -> Any:
        rows = self._q("SELECT value FROM settings WHERE key=?", (key,))
        return json.loads(rows[0]["value"]) if rows else default

    def set_setting(self, key: str, value: Any) -> None:
        self._x(
            "INSERT INTO settings(key,value) VALUES(?,?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (key, json.dumps(value, ensure_ascii=False)),
        )

    # ---------- adaylar ----------
    def import_words(self, lang: str, items: list[dict]) -> int:
        """Kelimeleri ekler; aynı ad başka dilde varsa dil listesine eklenir, puan güncellenir."""
        added = 0
        with self._lock:
            cur = self.conn.cursor()
            for it in items:
                u = it["u"]
                if not is_valid(u):
                    continue
                row = cur.execute(
                    "SELECT langs, zipf FROM names WHERE username=?", (u,)
                ).fetchone()
                if row is None:
                    zipf = float(it.get("z", 4.0))
                    cur.execute(
                        "INSERT INTO names(username, word, langs, meaning, zipf, score) "
                        "VALUES(?,?,?,?,?,?)",
                        (u, it.get("w"), lang, it.get("m"), zipf, value_score(u, zipf, 1)),
                    )
                    added += 1
                else:
                    langs = [x for x in row["langs"].split(",") if x]
                    if lang in langs:
                        continue
                    langs.append(lang)
                    zipf = max(float(row["zipf"]), float(it.get("z", 4.0)))
                    cur.execute(
                        "UPDATE names SET langs=?, zipf=?, score=?, "
                        "meaning=COALESCE(meaning, ?) WHERE username=?",
                        (",".join(langs), zipf, value_score(u, zipf, len(langs)), it.get("m"), u),
                    )
            self.conn.commit()
        return added

    def add_custom(self, raw: str, watch: bool = True) -> str | None:
        u = normalize(raw)
        if not is_valid(u):
            return None
        with self._lock:
            row = self.conn.execute("SELECT username FROM names WHERE username=?", (u,)).fetchone()
            if row is None:
                self.conn.execute(
                    "INSERT INTO names(username, word, langs, zipf, score, watch, next_check) "
                    "VALUES(?,?,?,?,?,?,0)",
                    (u, raw.strip(), "custom", 4.0, value_score(u, 4.0), int(watch)),
                )
            else:
                self.conn.execute(
                    "UPDATE names SET watch=?, next_check=0 WHERE username=?", (int(watch), u)
                )
            self.conn.commit()
        return u

    def set_watch(self, username: str, watch: bool) -> bool:
        return self._x(
            "UPDATE names SET watch=?, next_check=CASE WHEN ? THEN 0 ELSE next_check END "
            "WHERE username=?",
            (int(watch), int(watch), username),
        ) > 0

    def get(self, username: str) -> dict | None:
        rows = self._q("SELECT * FROM names WHERE username=?", (username,))
        return dict(rows[0]) if rows else None

    def next_due(self, now: float, langs: list[str] | None, limit: int = 1) -> list[dict]:
        """Sırası gelmiş adaylar. Öncelik: izleme listesi > zaman kritik (2. doğrulama, boş adın
        yeniden kontrolü) > vadesi gelmiş yeniden kontroller (düşüş yakalama) > yeni adaylar;
        her grup içinde değer puanı."""
        params: list[Any] = [now]
        lang_sql = ""
        if langs:
            ors = " OR ".join("(',' || langs || ',') LIKE ?" for _ in langs)
            lang_sql = f" AND (watch=1 OR {ors})"
            params += [f"%,{lg},%" for lg in langs]
        params.append(limit)
        rows = self._q(
            "SELECT * FROM names WHERE next_check<=? AND status!='invalid'"
            + lang_sql
            + " ORDER BY watch DESC, (status IN ('confirming','available')) DESC, "
            "(status!='unknown') DESC, score DESC, next_check ASC LIMIT ?",
            params,
        )
        return [dict(r) for r in rows]

    def record_check(
        self, username: str, status: str, next_check: float, now: float, detail: str | None
    ) -> str | None:
        """Sonucu kaydeder; önceki durumu döner."""
        with self._lock:
            row = self.conn.execute(
                "SELECT status FROM names WHERE username=?", (username,)
            ).fetchone()
            old = row["status"] if row else None
            self.conn.execute(
                "UPDATE names SET status=?, last_checked=?, next_check=?, checks=checks+1, "
                "detail=?, status_since=CASE WHEN status!=? THEN ? ELSE status_since END, "
                "ever_taken=CASE WHEN ? IN ('taken','held') THEN 1 ELSE ever_taken END "
                "WHERE username=?",
                (status, now, next_check, detail, status, now, status, username),
            )
            self.conn.commit()
        return old

    def postpone(self, username: str, next_check: float, detail: str | None = None,
                 now: float | None = None) -> None:
        self._x("UPDATE names SET next_check=?, detail=COALESCE(?, detail), "
                "last_checked=COALESCE(?, last_checked) WHERE username=?",
                (next_check, detail, now, username))

    # ---------- olaylar ----------
    def add_event(
        self, username: str, kind: str, old: str | None, new: str | None, detail: str | None = None,
        ts: float | None = None,
    ) -> dict:
        ts = ts or time.time()
        with self._lock:
            cur = self.conn.execute(
                "INSERT INTO events(ts, username, kind, old_status, new_status, detail) "
                "VALUES(?,?,?,?,?,?)",
                (ts, username, kind, old, new, detail),
            )
            self.conn.commit()
            eid = cur.lastrowid
        return {"id": eid, "ts": ts, "username": username, "kind": kind,
                "old_status": old, "new_status": new, "detail": detail}

    def events(self, limit: int = 100, kinds: list[str] | None = None) -> list[dict]:
        if kinds:
            marks = ",".join("?" for _ in kinds)
            rows = self._q(
                f"SELECT * FROM events WHERE kind IN ({marks}) ORDER BY id DESC LIMIT ?",
                [*kinds, limit],
            )
        else:
            rows = self._q("SELECT * FROM events ORDER BY id DESC LIMIT ?", (limit,))
        return [dict(r) for r in rows]

    # ---------- listeler / istatistik ----------
    def found(self, limit: int = 200) -> list[dict]:
        rows = self._q(
            "SELECT * FROM names WHERE status='available' "
            "ORDER BY status_since DESC LIMIT ?",
            (limit,),
        )
        return [dict(r) for r in rows]

    def watched(self, limit: int = 500) -> list[dict]:
        rows = self._q(
            "SELECT * FROM names WHERE watch=1 ORDER BY score DESC LIMIT ?", (limit,)
        )
        return [dict(r) for r in rows]

    def search(self, q: str, limit: int = 50) -> list[dict]:
        q = normalize(q)
        rows = self._q(
            "SELECT * FROM names WHERE username LIKE ? ORDER BY score DESC LIMIT ?",
            (f"{q}%", limit),
        )
        return [dict(r) for r in rows]

    def stats(self) -> dict:
        by_status = {r["status"]: r["n"] for r in self._q(
            "SELECT status, COUNT(*) n FROM names GROUP BY status")}
        total = sum(by_status.values())
        day_ago = time.time() - 86400
        checks_24h = self._q(
            "SELECT COUNT(*) n FROM names WHERE last_checked>=?", (day_ago,))[0]["n"]
        return {"total": total, "by_status": by_status, "checked_24h": checks_24h}

    def per_lang(self) -> dict[str, int]:
        per: dict[str, int] = {}
        for r in self._q("SELECT langs FROM names"):
            for lg in r["langs"].split(","):
                if lg:
                    per[lg] = per.get(lg, 0) + 1
        return per

    def close(self) -> None:
        with self._lock:
            self.conn.close()
