"""Expiring, encrypted handoffs. The family and territorial databases stay separate."""
import hashlib
import secrets
import sqlite3
import time
from contextlib import closing, contextmanager
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Header, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field

class Envelope(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ciphertext: str = Field(min_length=38, max_length=96000, pattern=r"^[A-Za-z0-9_-]+$")

class NewLink(Envelope):
    kind: Literal["visit", "invitation"]
    hours: Literal[1, 24, 72]
    synthetic: Literal[True]
    allowResponse: bool = False

class Reply(Envelope):
    decision: Literal["accepted", "declined"]

def exchange_router(directory: Path):
    router = APIRouter(prefix="/exchange", tags=["Encrypted handoffs"])
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / "envelopes.sqlite3"

    @contextmanager
    def transaction():
        db = sqlite3.connect(path, timeout=10)
        db.row_factory = sqlite3.Row
        try:
            with db:
                db.execute("DELETE FROM envelopes WHERE expires <= ?", (int(time.time()),))
            with db:
                db.execute("BEGIN IMMEDIATE")
                yield db
        finally:
            db.close()

    with closing(sqlite3.connect(path)) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS envelopes (
          id TEXT PRIMARY KEY, reader BLOB NOT NULL, manager BLOB NOT NULL,
          kind TEXT NOT NULL, expires INTEGER NOT NULL, ciphertext TEXT NOT NULL,
          decision TEXT, reply TEXT)""")
        db.execute("CREATE INDEX IF NOT EXISTS expires_idx ON envelopes(expires)")
        if "allow_response" not in {row[1] for row in db.execute("PRAGMA table_info(envelopes)")}:
            db.execute("ALTER TABLE envelopes ADD COLUMN allow_response INTEGER NOT NULL DEFAULT 0")
            db.execute("UPDATE envelopes SET allow_response=1 WHERE kind='invitation'")

    def digest(value):
        return hashlib.sha256(value.encode()).digest()

    def authorized(db, key, token, column):
        row = db.execute("SELECT * FROM envelopes WHERE id=?", (key,)).fetchone()
        secret = token[7:] if token and token.startswith("Bearer ") else ""
        if not row or not secrets.compare_digest(row[column], digest(secret)):
            raise HTTPException(404, "This link is unavailable or has expired.")
        return row

    @router.get("")
    def capabilities(response: Response):
        response.headers["Cache-Control"] = "no-store"
        return {"connectedLinks": True}

    @router.post("", status_code=201)
    def create(data: NewLink, response: Response):
        key, reader, manager = (secrets.token_urlsafe(24) for _ in range(3))
        expires = int(time.time()) + data.hours * 3600
        with transaction() as db:
            if db.execute("SELECT COUNT(*) FROM envelopes").fetchone()[0] >= 2000:
                raise HTTPException(429, "The demo handoff service is full.")
            db.execute("INSERT INTO envelopes(id,reader,manager,kind,expires,ciphertext,allow_response) "
                       "VALUES(?,?,?,?,?,?,?)",
                       (key, digest(reader), digest(manager), data.kind, expires, data.ciphertext,
                        data.kind == "invitation" or data.allowResponse))
        response.headers["Cache-Control"] = "no-store"
        return {"id":key, "reader":reader, "manager":manager, "expires":expires}

    @router.get("/{key}")
    def open_link(key: str, response: Response, authorization: str | None = Header(None)):
        with transaction() as db:
            row = authorized(db, key, authorization, "reader")
            if row["decision"] and row["kind"] == "invitation":
                raise HTTPException(410, "This invitation has already been answered.")
            response.headers["Cache-Control"] = "no-store"
            return {field:row[field] for field in ("kind", "expires", "ciphertext", "decision")}

    @router.put("/{key}/response")
    def respond(key: str, reply: Reply, authorization: str | None = Header(None)):
        with transaction() as db:
            row = authorized(db, key, authorization, "reader")
            if not row["allow_response"]:
                raise HTTPException(403, "This brief was shared for reading only.")
            if row["kind"] == "notice" or row["decision"]:
                raise HTTPException(409, "This link cannot accept another response.")
            db.execute("UPDATE envelopes SET decision=?,reply=? WHERE id=?",
                       (reply.decision, reply.ciphertext, key))
        return {"saved":True}

    @router.get("/{key}/status")
    def status(key: str, response: Response, authorization: str | None = Header(None)):
        with transaction() as db:
            row = authorized(db, key, authorization, "manager")
            response.headers["Cache-Control"] = "no-store"
            return {field:row[field] for field in ("decision", "reply", "expires")}

    @router.delete("/{key}", status_code=204)
    def revoke(key: str, authorization: str | None = Header(None)):
        with transaction() as db:
            authorized(db, key, authorization, "manager")
            db.execute("DELETE FROM envelopes WHERE id=?", (key,))
        return Response(status_code=204)

    return router
