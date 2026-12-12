"""MySQL / MariaDB data layer for the store.

Every kind of record has its own table with real columns (see SCHEMA). Fields that are lists or
objects are stored as JSON text columns; any field without a column lands in the `extra` JSON column.
The small query API (find / find_one / insert_one / update_one / find_one_and_update / count_documents)
is what server.py talks to. Updates run inside a transaction on locked rows, so counters and stock stay atomic.
"""
import asyncio
import copy
import json
import os
import re
import ssl
import time
import warnings

import aiomysql

warnings.filterwarnings("ignore", category=aiomysql.Warning)

S, T, I, F, B, J = "s", "t", "i", "f", "b", "j"
SQL_TYPES = {S: "VARCHAR(191)", T: "TEXT", I: "BIGINT", F: "DOUBLE", B: "TINYINT(1)", J: "LONGTEXT"}
MISSING = object()
# Small, read-mostly tables are kept in memory for a few seconds; any write through the app refreshes them at once.
CACHED_TABLES = {"products", "settings", "offers", "banners", "coupons"}
CACHE_SECONDS = 15


class DuplicateKeyError(Exception):
    pass


class ReturnDocument:
    BEFORE = False
    AFTER = True


SCHEMA: dict = {
    "products": {"cols": {"id": S, "slug": S, "name": S, "category": S, "family": S, "description": T, "notes": J, "images": J,
                          "sizes": J, "featured": B, "hidden": B, "bestseller_pick": B, "discount_percent": I, "sale_start": S,
                          "sale_end": S, "sold": I, "sample": B, "rating_avg": F, "rating_count": I, "created_at": S},
                 "unique": [["id"], ["slug"]], "index": [["created_at"]]},
    "orders": {"cols": {"id": S, "order_number": S, "user_id": S, "email": S, "items": J, "subtotal": I, "original_subtotal": I,
                        "sale_savings": I, "coupon_code": S, "coupon_discount": I, "shipping": I, "total": I, "address": J,
                        "status": S, "payment_status": S, "payment": J, "razorpay_order_id": S, "site_url": T, "emails": J,
                        "delivered_at": S, "created_at": S, "updated_at": S, "env": S},
               "unique": [["id"]], "index": [["user_id", "created_at"], ["created_at"], ["status"]]},
    "transactions": {"cols": {"id": S, "order_id": S, "order_number": S, "user_id": S, "email": S, "name": S, "amount": F,
                              "currency": S, "razorpay_order_id": S, "razorpay_payment_id": S, "method": S, "method_detail": S,
                              "status": S, "failure_reason": T, "created_at": S, "updated_at": S},
                     "unique": [["id"]], "index": [["razorpay_order_id"], ["order_id"], ["created_at"]]},
    "coupons": {"cols": {"id": S, "code": S, "type": S, "value": I, "min_order": I, "expires_at": S, "usage_limit": I,
                         "once_per_user": B, "exclude_sale": B, "active": B, "used_count": I, "created_at": S},
                "unique": [["code"]], "index": [["id"]]},
    "offers": {"cols": {"id": S, "title": S, "text": T, "image": T, "link_type": S, "link_value": S, "end_date": S,
                        "show_home": B, "active": B, "deleted": B, "sort": I, "created_at": S},
               "unique": [["id"]], "index": []},
    "banners": {"cols": {"id": S, "image": T, "mobile_image": T, "alt": S, "link_type": S, "link_value": S, "start_date": S,
                         "end_date": S, "active": B, "deleted": B, "sort": I, "created_at": S},
                "unique": [["id"]], "index": []},
    "users": {"cols": {"user_id": S, "email": S, "name": S, "role": S, "env": S, "cart": J, "wishlist": J, "cart_site_url": T,
                       "cart_updated_at": S, "cart_reminded_for": S, "created_at": S},
              "unique": [["user_id"]], "index": [["cart_updated_at"]]},
    "reviews": {"cols": {"id": S, "product_id": S, "user_id": S, "product_name": S, "rating": I, "text": T, "name": S,
                         "hidden": B, "created_at": S, "updated_at": S},
                "unique": [["id"], ["product_id", "user_id"]], "index": []},
    "files": {"cols": {"id": S, "owner_id": S, "storage_path": S, "original_filename": T, "content_type": S, "size": I,
                       "is_deleted": B, "created_at": S},
              "unique": [], "index": [["storage_path"]]},
    "stock_alerts": {"cols": {"id": S, "user_id": S, "product_id": S, "ml": I, "status": S, "email": S, "attempts": I,
                              "round": I, "site_url": T, "sent_at": S, "created_at": S},
                     "unique": [["user_id", "product_id", "ml"]], "index": [["status", "created_at"], ["id"]]},
    "cron_runs": {"cols": {"run_id": S, "status": S, "created_at": S, "finished_at": S, "bags_sent": I, "reviews_sent": I,
                           "stock_sent": I},
                  "unique": [["run_id"]], "index": []},
    "settings": {"cols": {"id": S, "announcement": T, "announcement_end": S, "announcements": J, "shipping_fee": I,
                          "free_shipping_threshold": I, "category_discounts": J},
                 "unique": [["id"]], "index": []},
    "counters": {"cols": {"id": S, "seq": I}, "unique": [["id"]], "index": []},
}


def q(name: str) -> str:
    return f"`{name}`"


# ---------------- document matching (in Python, always applied) ----------------
def _same(a, b) -> bool:
    return isinstance(a, bool) == isinstance(b, bool) and a == b


def _resolve(cur, parts) -> list:
    if not parts:
        return [cur]
    head, rest = parts[0], parts[1:]
    if isinstance(cur, dict):
        return _resolve(cur[head], rest) if head in cur else []
    if isinstance(cur, list):
        if head.isdigit():
            return _resolve(cur[int(head)], rest) if int(head) < len(cur) else []
        return [v for el in cur if isinstance(el, dict) for v in _resolve(el, parts)]
    return []


def _eq(vals: list, want) -> bool:
    if want is None:
        return not vals or any(v is None for v in vals)
    return any(_same(v, want) or (isinstance(v, list) and any(_same(x, want) for x in v)) for v in vals)


def _cmp(vals: list, want, op) -> bool:
    for v in vals:
        if v is None or isinstance(v, (bool, list, dict)):
            continue
        if isinstance(v, str) != isinstance(want, str):
            continue
        if (op == "$gt" and v > want) or (op == "$gte" and v >= want) or (op == "$lt" and v < want) or (op == "$lte" and v <= want):
            return True
    return False


def _cond(doc: dict, key: str, cond) -> bool:
    vals = _resolve(doc, key.split("."))
    if not (isinstance(cond, dict) and any(k.startswith("$") for k in cond)):
        return _eq(vals, cond)
    for op, want in cond.items():
        if op == "$options":
            continue
        if op == "$ne":
            ok = not _eq(vals, want)
        elif op == "$in":
            ok = any(_eq(vals, w) for w in want)
        elif op == "$nin":
            ok = not any(_eq(vals, w) for w in want)
        elif op == "$exists":
            ok = bool(vals) == bool(want)
        elif op in ("$gt", "$gte", "$lt", "$lte"):
            ok = _cmp(vals, want, op)
        elif op == "$regex":
            flags = re.I if "i" in cond.get("$options", "") else 0
            ok = any(isinstance(v, str) and re.search(want, v, flags) for v in vals)
        else:
            raise ValueError(f"Unsupported query operator {op}")
        if not ok:
            return False
    return True


def matches(doc: dict, flt: dict) -> bool:
    for key, cond in (flt or {}).items():
        if key == "$or":
            if not any(matches(doc, sub) for sub in cond):
                return False
        elif key == "$and":
            if not all(matches(doc, sub) for sub in cond):
                return False
        elif not _cond(doc, key, cond):
            return False
    return True


def project(doc: dict, projection) -> dict:
    spec = {k: v for k, v in (projection or {}).items() if k != "_id"}
    if not spec:
        return doc
    if any(spec.values()):
        return {k: doc[k] for k in spec if k in doc}
    return {k: v for k, v in doc.items() if k not in spec}


# ---------------- update operators ----------------
def _walk(cur, parts, fn, filters):
    head, rest = parts[0], parts[1:]
    m = re.fullmatch(r"\$\[(\w+)\]", head)
    if m:
        want = {k.split(".", 1)[1]: v for f in filters or [] for k, v in f.items() if k.split(".", 1)[0] == m.group(1)}
        for i, el in enumerate(cur if isinstance(cur, list) else []):
            if matches(el, want):
                if rest:
                    _walk(el, rest, fn, filters)
                else:
                    cur[i] = fn(el)
        return
    if isinstance(cur, list) and head.isdigit():
        head = int(head)
    if not rest:
        new = fn(cur.get(head, MISSING) if isinstance(cur, dict) else cur[head])
        if new is MISSING:
            cur.pop(head, None)
        else:
            cur[head] = new
        return
    if isinstance(cur, dict) and not isinstance(cur.get(head), (dict, list)):
        cur[head] = {}
    _walk(cur[head], rest, fn, filters)


def _add_to_set(old, v):
    out = list(old) if isinstance(old, list) else []
    return out if any(_same(x, v) for x in out) else out + [v]


def apply_update(doc: dict, update: dict, filters=None, inserting: bool = False) -> dict:
    out = copy.deepcopy(doc)
    for op, fields in update.items():
        for path, val in fields.items():
            parts = path.split(".")
            if op == "$set" or (op == "$setOnInsert" and inserting):
                _walk(out, parts, lambda _old, v=val: copy.deepcopy(v), filters)
            elif op == "$setOnInsert":
                continue
            elif op == "$inc":
                _walk(out, parts, lambda old, v=val: (0 if old in (MISSING, None) else old) + v, filters)
            elif op == "$unset":
                _walk(out, parts, lambda _old: MISSING, filters)
            elif op == "$addToSet":
                _walk(out, parts, lambda old, v=val: _add_to_set(old, v), filters)
            elif op == "$pull":
                _walk(out, parts, lambda old, v=val: [x for x in (old if isinstance(old, list) else []) if not _same(x, v)], filters)
            else:
                raise ValueError(f"Unsupported update operator {op}")
    return out


# ---------------- rows <-> documents ----------------
def _fits(kind: str, v) -> bool:
    if kind == B:
        return isinstance(v, bool)
    if kind == I:
        return isinstance(v, int) and not isinstance(v, bool)
    if kind == F:
        return isinstance(v, (int, float)) and not isinstance(v, bool)
    if kind == S:
        return isinstance(v, str) and len(v) <= 191
    if kind == T:
        return isinstance(v, str)
    return isinstance(v, (list, dict))


def to_row(cols: dict, doc: dict) -> dict:
    row, extra = {c: None for c in cols}, {}
    for k, v in doc.items():
        if k == "_id":
            continue
        kind = cols.get(k)
        if kind and _fits(kind, v):
            row[k] = json.dumps(v, ensure_ascii=False) if kind == J else int(v) if kind == B else v
        else:
            extra[k] = v
    row["extra"] = json.dumps(extra, ensure_ascii=False) if extra else None
    return row


def to_doc(cols: dict, row: dict) -> dict:
    doc = {}
    for c, kind in cols.items():
        v = row.get(c)
        if v is None:
            continue
        if kind == B:
            v = bool(v)
        elif kind == J:
            v = json.loads(v)
        elif kind == F and float(v).is_integer():
            v = int(v)
        doc[c] = v
    if row.get("extra"):
        doc.update(json.loads(row["extra"]))
    return doc


def where_sql(cols: dict, flt: dict):
    """SQL for the parts of a filter that map onto plain columns. Returns (sql, params, exact)."""
    sql, params, exact = [], [], True
    for key, cond in (flt or {}).items():
        kind = cols.get(key)
        if kind not in (S, I, B):
            exact = False
            continue
        ops = cond if isinstance(cond, dict) and any(k.startswith("$") for k in cond) else {"$eq": cond}
        for op, want in ops.items():
            col = q(key)
            if op == "$eq" and want is None:
                sql.append(f"{col} IS NULL")
            elif op in ("$eq", "$ne", "$gt", "$gte", "$lt", "$lte") and _fits(kind, want):
                sign = {"$eq": "=", "$ne": "<>", "$gt": ">", "$gte": ">=", "$lt": "<", "$lte": "<="}[op]
                sql.append(f"({col} IS NULL OR {col} <> %s)" if op == "$ne" else f"{col} {sign} %s")
                params.append(int(want) if kind == B else want)
            elif op == "$in" and want and all(_fits(kind, w) for w in want):
                sql.append(f"{col} IN ({','.join(['%s'] * len(want))})")
                params.extend(int(w) if kind == B else w for w in want)
            else:
                exact = False
    return (" WHERE " + " AND ".join(sql)) if sql else "", params, exact


def sort_docs(docs: list, spec: list) -> list:
    for key, direction in reversed(spec):
        docs.sort(key=lambda d: (d.get(key) is not None, d.get(key) if d.get(key) is not None else 0), reverse=direction < 0)
    return docs


# ---------------- store ----------------
class UpdateResult:
    def __init__(self, matched: int, modified: int, upserted: bool = False):
        self.matched_count, self.modified_count, self.upserted = matched, modified, upserted


class Cursor:
    def __init__(self, table, flt, projection):
        self.table, self.flt, self.projection, self.spec = table, flt or {}, projection, []

    def sort(self, key, direction=1):
        self.spec = [(key, direction)] if isinstance(key, str) else list(key)
        return self

    async def to_list(self, length=None):
        return [project(d, self.projection) for d in await self.table._load(self.flt, self.spec, length)]

    def __aiter__(self):
        async def gen():
            for d in await self.to_list(None):
                yield d
        return gen()


class Table:
    def __init__(self, store, name: str):
        self.store, self.name, self.cols = store, name, SCHEMA[name]["cols"]
        self._cache, self._cache_at = None, 0.0

    async def _snapshot(self) -> list:
        if self._cache is None or time.monotonic() - self._cache_at > CACHE_SECONDS:
            rows = await self.store.query(f"SELECT * FROM {q(self.name)} ORDER BY `_rid` ASC")
            self._cache, self._cache_at = [to_doc(self.cols, r) for r in rows], time.monotonic()
        return self._cache

    def _changed(self) -> None:
        self._cache = None

    async def _load(self, flt, spec=(), limit=None, conn=None, lock=False) -> list:
        if not lock and self.name in CACHED_TABLES:
            docs = copy.deepcopy([d for d in await self._snapshot() if matches(d, flt)])
            if spec:
                sort_docs(docs, list(spec))
            return docs[:limit] if limit else docs
        where, params, exact = where_sql(self.cols, flt)
        sql = f"SELECT * FROM {q(self.name)}{where}"
        in_sql = exact and all(self.cols.get(k) in (S, I, B) for k, _ in spec)
        if in_sql and spec:
            sql += " ORDER BY " + ", ".join(f"{q(k)} {'DESC' if d < 0 else 'ASC'}" for k, d in spec) + ", `_rid` ASC"
        elif not spec:
            sql += " ORDER BY `_rid` ASC"
        if in_sql and limit:
            sql += f" LIMIT {int(limit)}"
        if lock:
            sql += " FOR UPDATE"
        rows = await self.store.query(sql, params, conn)
        docs = [d for d in ({**to_doc(self.cols, r), "_rid": r["_rid"]} for r in rows) if matches(d, flt)]
        if spec and not in_sql:
            sort_docs(docs, list(spec))
        docs = docs[:limit] if limit else docs
        if not lock:
            for d in docs:
                d.pop("_rid")
        return docs

    def find(self, flt=None, projection=None) -> Cursor:
        return Cursor(self, flt, projection)

    async def find_one(self, flt=None, projection=None):
        docs = await self._load(flt or {}, (), 1)
        return project(docs[0], projection) if docs else None

    async def count_documents(self, flt=None) -> int:
        return len(await self._load(flt or {}))

    async def _insert(self, doc: dict, conn=None) -> None:
        row = to_row(self.cols, doc)
        sql = f"INSERT INTO {q(self.name)} ({', '.join(q(c) for c in row)}) VALUES ({', '.join(['%s'] * len(row))})"
        try:
            await self.store.query(sql, list(row.values()), conn)
            self._changed()
        except aiomysql.IntegrityError as e:
            if e.args and e.args[0] == 1062:
                raise DuplicateKeyError(str(e.args[1])) from None
            raise

    async def insert_one(self, doc: dict) -> None:
        await self._insert(doc)

    async def _update(self, flt, update, upsert, filters):
        """Returns (before, after, result) for the first matching record, inside one transaction."""
        for attempt in range(4):
            async with self.store.transaction() as conn:
                try:
                    docs = await self._load(flt, (), None, conn, lock=True)
                    if docs:
                        before = docs[0]
                        rid = before.pop("_rid")
                        after = apply_update(before, update, filters)
                        if after != before:
                            row = to_row(self.cols, after)
                            await self.store.query(f"UPDATE {q(self.name)} SET {', '.join(q(c) + ' = %s' for c in row)} WHERE `_rid` = %s",
                                                   list(row.values()) + [rid], conn)
                            self._changed()
                        return before, after, UpdateResult(1, int(after != before))
                    if not upsert:
                        return None, None, UpdateResult(0, 0)
                    base = {k: v for k, v in (flt or {}).items()
                            if not k.startswith("$") and "." not in k and not (isinstance(v, dict) and any(x.startswith("$") for x in v))}
                    after = apply_update(base, update, filters, inserting=True)
                    await self._insert(after, conn)
                    return None, after, UpdateResult(0, 0, True)
                except (DuplicateKeyError, aiomysql.OperationalError) as e:
                    retry = isinstance(e, DuplicateKeyError) and upsert or (e.args and e.args[0] in (1205, 1213))
                    if not retry or attempt == 3:
                        raise
                    await conn.rollback()
            await asyncio.sleep(0.05 * (attempt + 1))

    async def update_one(self, flt, update, upsert=False, array_filters=None) -> UpdateResult:
        return (await self._update(flt, update, upsert, array_filters))[2]

    async def find_one_and_update(self, flt, update, upsert=False, projection=None, return_document=ReturnDocument.BEFORE,
                                  array_filters=None):
        before, after, _ = await self._update(flt, update, upsert, array_filters)
        doc = after if return_document else before
        return project(doc, projection) if doc is not None else None

    async def delete_many(self, flt) -> int:
        async with self.store.transaction() as conn:
            docs = await self._load(flt or {}, (), None, conn, lock=True)
            for d in docs:
                await self.store.query(f"DELETE FROM {q(self.name)} WHERE `_rid` = %s", [d["_rid"]], conn)
                self._changed()
            return len(docs)


class _Txn:
    def __init__(self, store):
        self.store = store

    async def __aenter__(self):
        for attempt in (0, 1):
            self.conn = await self.store.acquire()
            try:
                await self.conn.begin()
                return self.conn
            except (aiomysql.OperationalError, aiomysql.InterfaceError, ConnectionError):
                self.conn.close()
                self.store.pool.release(self.conn)
                if attempt:
                    raise

    async def __aexit__(self, exc_type, exc, tb):
        try:
            await (self.conn.rollback() if exc_type else self.conn.commit())
        finally:
            self.store.pool.release(self.conn)


class Store:
    def __init__(self):
        self.pool = None
        self._lock = asyncio.Lock()
        self.tables = {name: Table(self, name) for name in SCHEMA}

    def __getattr__(self, name):
        try:
            return self.__dict__["tables"][name]
        except KeyError:
            raise AttributeError(name) from None

    def __getitem__(self, name):
        return self.tables[name]

    async def acquire(self):
        if self.pool is None:
            async with self._lock:
                if self.pool is None:
                    self.pool = await aiomysql.create_pool(
                        host=os.environ["MYSQL_HOST"].strip(), port=int(os.environ["MYSQL_PORT"].strip()),
                        user=os.environ["MYSQL_USER"].strip(), password=os.environ["MYSQL_PASSWORD"],
                        db=os.environ["MYSQL_DATABASE"].strip(), charset="utf8mb4", autocommit=True,
                        ssl=None if os.environ.get("MYSQL_SSL") == "false" else ssl.create_default_context(),
			#ssl=ssl.create_default_context(), connect_timeout=10, minsize=1, maxsize=8, pool_recycle=1500,
                        cursorclass=aiomysql.DictCursor)
        return await self.pool.acquire()

    def transaction(self) -> _Txn:
        return _Txn(self)

    async def query(self, sql: str, params=(), conn=None) -> list:
        if conn is not None:
            async with conn.cursor() as cur:
                await cur.execute(sql, params)
                return list(await cur.fetchall()) if cur.description else []
        for attempt in (0, 1):
            conn = await self.acquire()
            try:
                async with conn.cursor() as cur:
                    await cur.execute(sql, params)
                    return list(await cur.fetchall()) if cur.description else []
            except (aiomysql.OperationalError, aiomysql.InterfaceError, ConnectionError) as e:
                # 2006: the server dropped an idle connection; discard it and try once on a fresh one
                if attempt or (isinstance(e, aiomysql.OperationalError) and e.args and e.args[0] != 2006):
                    raise
                conn.close()
            finally:
                self.pool.release(conn)

    async def ensure_schema(self) -> None:
        for name, spec in SCHEMA.items():
            parts = ["`_rid` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY"]
            parts += [f"{q(c)} {SQL_TYPES[k]} NULL" for c, k in spec["cols"].items()]
            parts.append("`extra` LONGTEXT NULL")
            parts += [f"UNIQUE KEY {q('uq_' + '_'.join(u))} ({', '.join(q(c) for c in u)})" for u in spec["unique"]]
            parts += [f"KEY {q('ix_' + '_'.join(u))} ({', '.join(q(c) for c in u)})" for u in spec["index"]]
            await self.query(f"CREATE TABLE IF NOT EXISTS {q(name)} ({', '.join(parts)}) "
                             "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin")

    async def close(self) -> None:
        if self.pool is not None:
            self.pool.close()
            await self.pool.wait_closed()
            self.pool = None


async def import_from_mongo(store: Store, mongo_url: str, db_name: str) -> dict:
    """One-time copy of the old database. Records that already exist in MySQL are left untouched."""
    from motor.motor_asyncio import AsyncIOMotorClient
    client = AsyncIOMotorClient(mongo_url, serverSelectionTimeoutMS=8000)
    copied = {}
    try:
        for name in SCHEMA:
            n = 0
            async for doc in client[db_name][name].find({}, {"_id": 0}):
                try:
                    await store[name].insert_one(doc)
                    n += 1
                except DuplicateKeyError:
                    pass
            copied[name] = n
    finally:
        client.close()
    return copied
