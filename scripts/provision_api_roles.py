# Owner: Anjali (P1 / least-privilege API login provisioning)
"""Create separate login roles. Supply DATABASE_ADMIN_URL only to this operator script."""
import getpass
import os
import psycopg
from psycopg import sql

with psycopg.connect(os.environ["DATABASE_ADMIN_URL"]) as db:
    for login, role in (("sasta_api_reader", "sasta_reader"), ("sasta_api_writer", "sasta_intel")):
        secret = getpass.getpass(f"Password for {login} (at least 24 characters): ")
        if len(secret) < 24:
            raise SystemExit("Password too short; transaction rolled back")
        exists = db.execute("select 1 from pg_roles where rolname=%s", (login,)).fetchone()
        if not exists:
            db.execute(sql.SQL("create role {} login").format(sql.Identifier(login)))
        db.execute(sql.SQL("alter role {} password {}").format(sql.Identifier(login), sql.Literal(secret)))
        db.execute(sql.SQL("grant {} to {}").format(sql.Identifier(role), sql.Identifier(login)))
print("Roles provisioned. Use reader and writer credentials in their respective API database URLs.")
