# Owner: Anjali (P1 / RPC and RLS tests); Vinayak (P4 / ledger concurrency invariants)
"""Run against a freshly seeded local Supabase database, never production."""
import json
import os
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import psycopg
import pytest

URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not URL, reason="TEST_DATABASE_URL required for database integration tests")
MID = "10000000-0000-4000-8000-000000000001"
SID = "20000000-0000-4000-8000-000000000001"


def connection():
    return psycopg.connect(URL)


def admin(db):
    db.execute("set local role authenticated")
    db.execute("select set_config('request.jwt.claims',%s,true)",
               (json.dumps({"sub": str(uuid4()), "app_metadata": {"role": "admin"}}),))


def test_public_rpcs_and_no_private_columns():
    with connection() as db:
        db.execute("set local role anon")
        assert db.execute("select count(*) from public.search_medicines('',26.85,80.95,10,100)").fetchone()[0] == 3
        for sql in [
            "select * from public.medicine_store_prices(%s,26.85,80.95,10)",
            "select * from public.generic_alternatives(%s,26.85,80.95,10)",
        ]:
            cursor = db.execute(sql, (MID,))
            assert cursor.fetchall()
            names = {col.name for col in cursor.description}
            assert not names & {"qty", "licence_no", "gstin", "owner_id"}
        assert db.execute("select count(*) from public.nearby_stores(26.85,80.95,10) "
                          "where store_id::text like '20000000-%%'").fetchone()[0] == 2
        assert db.execute("select public.store_detail(%s)", (SID,)).fetchone()[0]["source"] == "demo"
        assert db.execute("select count(*) from public.categories()").fetchone()[0] == 2
        db.execute("select * from public.deals_near(26.85,80.95,10)").fetchall()
        assert db.execute("select count(*) from public.basket_candidates(%s,26.85,80.95,10) "
                          "where store_id::text like '20000000-%%'", ([MID],)).fetchone()[0] == 2


def test_anon_cannot_read_stock_or_reserve():
    for sql in ["select * from public.store_stock", "select * from public.store_private",
                f"select public.reserve_item('{SID}','{MID}',1,'9999999999')"]:
        with connection() as db:
            db.execute("set local role anon")
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                db.execute(sql)


def test_unrelated_shop_cannot_write():
    with connection() as db:
        db.execute("set local role authenticated")
        db.execute("select set_config('request.jwt.claims',%s,true)", (json.dumps({"sub": str(uuid4())}),))
        assert db.execute("select count(*) from public.batches").fetchone()[0] == 0
        with pytest.raises(psycopg.errors.RaiseException):
            db.execute("select public.add_stock(%s,%s,'BAD',current_date+10,1,1,2,3)", (SID, MID))


def test_concurrent_last_unit_and_ledger_invariant():
    sid = str(uuid4())
    with connection() as db:
        db.execute("insert into public.stores(id,name,address,pincode,phone,geog,source) "
                   "values(%s,'Concurrency demo','Lucknow','226001','',"
                   "extensions.st_setsrid(extensions.st_makepoint(80.95,26.85),4326),'demo')", (sid,))
        admin(db)
        db.execute("select public.add_stock(%s,%s,'LAST',current_date+10,1,1,2,3)", (sid, MID))

    def sell():
        try:
            with connection() as db:
                admin(db)
                db.execute("select public.create_invoice(%s,%s::jsonb,'cash')",
                           (sid, json.dumps([{"medicine_id": MID, "qty": 1}])))
            return True
        except psycopg.errors.RaiseException:
            return False

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(lambda _: sell(), range(2))) == [False, True]
    with connection() as db:
        assert db.execute("select qty from public.store_stock where store_id=%s", (sid,)).fetchone()[0] == 0
        assert db.execute("select sum(qty) from public.stock_movements where store_id=%s", (sid,)).fetchone()[0] == 0
        assert db.execute("select min(public.batch_qty(id)) from public.batches").fetchone()[0] >= 0
        assert db.execute("select count(*) from public.invoices where store_id=%s", (sid,)).fetchone()[0] == 1
        # Cleanup is unnecessary: this suite targets a disposable database.


def test_expired_batches_excluded_from_public_prices():
    with connection() as db:
        db.execute("update public.batches set expiry_date=current_date-1 where store_id=%s", (SID,))
        assert db.execute("select count(*) from public.medicine_store_prices(%s,26.85,80.95,10) where store_id=%s",
                          (MID, SID)).fetchone()[0] == 0
        db.rollback()


def test_sale_rolls_back_all_items_on_shortage():
    with connection() as db:
        before = db.execute("select sum(qty) from public.stock_movements where store_id=%s", (SID,)).fetchone()[0]
        admin(db)
        with pytest.raises(psycopg.errors.RaiseException):
            db.execute("select public.create_invoice(%s,%s::jsonb,'cash')",
                       (SID, json.dumps([{"medicine_id": MID, "qty": 1}, {"medicine_id": MID, "qty": 999999}])))
        db.rollback()
        after = db.execute("select sum(qty) from public.stock_movements where store_id=%s", (SID,)).fetchone()[0]
        assert before == after


def test_reservation_expiry_releases_once():
    with connection() as db:
        before = db.execute("select qty from public.store_stock where store_id=%s and medicine_id=%s",
                            (SID, MID)).fetchone()[0]
        db.execute("set local role sasta_intel")
        reservation = db.execute("select id from public.reserve_item(%s,%s,1,'demo-contact')",
                                 (SID, MID)).fetchone()[0]
        db.execute("reset role")
        assert db.execute("select qty from public.store_stock where store_id=%s and medicine_id=%s",
                          (SID, MID)).fetchone()[0] == before-1
        db.execute("update public.reservations set expires_at=now()-interval '1 minute' where id=%s", (reservation,))
        db.execute("set local role sasta_intel")
        db.execute("select public.expire_reservations()")
        db.execute("select public.expire_reservations()")
        db.execute("reset role")
        assert db.execute("select qty from public.store_stock where store_id=%s and medicine_id=%s",
                          (SID, MID)).fetchone()[0] == before
        db.rollback()


def test_rx_invoice_requires_pharmacist_reference():
    with connection() as db:
        admin(db)
        with pytest.raises(psycopg.errors.RaiseException, match="prescription"):
            db.execute("select public.create_invoice(%s,%s::jsonb,'cash')",
                       (SID, json.dumps([{"medicine_id": "10000000-0000-4000-8000-000000000003", "qty": 1}])))
