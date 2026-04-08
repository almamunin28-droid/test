import hashlib
import json
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from flask import Flask, jsonify, request, send_from_directory
from werkzeug.exceptions import BadRequest


BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "fatfood.db"
STATIC_FILES = {
    "index.html",
    "admin.html",
    "style.css",
    "admin.css",
    "script.js",
    "admin.js",
    "site-config.js",
}

DEFAULT_MENU = [
    {
        "name": "Classic Cheeseburger",
        "price": 8.99,
        "description": "Juicy beef patty with melted cheese, lettuce, and tomato.",
        "category": "Burgers",
        "image": "images/burger.png",
        "status": "In Stock",
        "prep_time": 15,
        "is_featured": 1,
        "tags": ["Beef", "Popular"],
    },
    {
        "name": "Pepperoni Pizza",
        "price": 12.99,
        "description": "Freshly baked pizza with loaded pepperoni and mozzarella cheese.",
        "category": "Pizza",
        "image": "images/pizza.png",
        "status": "In Stock",
        "prep_time": 20,
        "is_featured": 1,
        "tags": ["Cheesy", "Best Seller"],
    },
    {
        "name": "Spaghetti Carbonara",
        "price": 14.50,
        "description": "Authentic Italian pasta with creamy sauce, bacon, and parmesan.",
        "category": "Pasta",
        "image": "images/pasta.png",
        "status": "In Stock",
        "prep_time": 18,
        "is_featured": 0,
        "tags": ["Italian", "Creamy"],
    },
    {
        "name": "Refreshing Lemonade",
        "price": 3.99,
        "description": "Ice-cold sparkling lemonade with fresh lemon slices.",
        "category": "Drinks",
        "image": "images/drink.png",
        "status": "In Stock",
        "prep_time": 5,
        "is_featured": 0,
        "tags": ["Cold", "Fresh"],
    },
]

TRACKING_STEPS = ["pending", "approved", "preparing", "ready", "completed", "rejected"]

app = Flask(__name__)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def make_password_hash(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def get_db() -> sqlite3.Connection:
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def init_db() -> None:
    with get_db() as db:
        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS admins (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                auth_token TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS menu_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                price REAL NOT NULL,
                description TEXT NOT NULL,
                category TEXT NOT NULL,
                image TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'In Stock',
                prep_time INTEGER NOT NULL DEFAULT 15,
                is_featured INTEGER NOT NULL DEFAULT 0,
                tags TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_code TEXT NOT NULL UNIQUE,
                tracking_code TEXT NOT NULL UNIQUE,
                customer_name TEXT NOT NULL,
                table_number TEXT NOT NULL,
                notes TEXT,
                total REAL NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                review_submitted INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS order_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL,
                menu_item_id INTEGER,
                item_name TEXT NOT NULL,
                quantity INTEGER NOT NULL,
                unit_price REAL NOT NULL,
                FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS reviews (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL,
                rating INTEGER NOT NULL,
                comment TEXT,
                customer_name TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
            );
            """
        )

        admin = db.execute("SELECT id FROM admins WHERE username = ?", ("admin",)).fetchone()
        if not admin:
            db.execute(
                """
                INSERT INTO admins (username, password_hash, auth_token, created_at)
                VALUES (?, ?, NULL, ?)
                """,
                ("admin", make_password_hash("admin123"), utc_now_iso()),
            )

        menu_count = db.execute("SELECT COUNT(*) AS count FROM menu_items").fetchone()["count"]
        if menu_count == 0:
            now = utc_now_iso()
            db.executemany(
                """
                INSERT INTO menu_items
                    (name, price, description, category, image, status, prep_time, is_featured, tags, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        item["name"],
                        item["price"],
                        item["description"],
                        item["category"],
                        item["image"],
                        item["status"],
                        item["prep_time"],
                        item["is_featured"],
                        json.dumps(item["tags"]),
                        now,
                        now,
                    )
                    for item in DEFAULT_MENU
                ],
            )


def row_to_menu_item(row: sqlite3.Row, rating_summary: dict[int, dict[str, Any]] | None = None) -> dict[str, Any]:
    summary = rating_summary.get(row["id"], {"average": 0, "count": 0}) if rating_summary else {"average": 0, "count": 0}
    return {
        "id": row["id"],
        "name": row["name"],
        "price": row["price"],
        "description": row["description"],
        "category": row["category"],
        "image": row["image"],
        "status": row["status"],
        "prepTime": row["prep_time"],
        "isFeatured": bool(row["is_featured"]),
        "tags": json.loads(row["tags"] or "[]"),
        "ratingAverage": round(summary["average"], 1) if summary["count"] else 0,
        "ratingCount": summary["count"],
    }


def serialize_order(db: sqlite3.Connection, order_row: sqlite3.Row) -> dict[str, Any]:
    items = db.execute(
        """
        SELECT menu_item_id, item_name, quantity, unit_price
        FROM order_items
        WHERE order_id = ?
        ORDER BY id ASC
        """,
        (order_row["id"],),
    ).fetchall()
    return {
        "id": order_row["id"],
        "orderCode": order_row["order_code"],
        "trackingCode": order_row["tracking_code"],
        "customerName": order_row["customer_name"],
        "tableNumber": order_row["table_number"],
        "notes": order_row["notes"] or "",
        "total": order_row["total"],
        "status": order_row["status"],
        "reviewSubmitted": bool(order_row["review_submitted"]),
        "createdAt": order_row["created_at"],
        "updatedAt": order_row["updated_at"],
        "items": [
            {
                "menuItemId": item["menu_item_id"],
                "name": item["item_name"],
                "quantity": item["quantity"],
                "price": item["unit_price"],
            }
            for item in items
        ],
    }


def get_rating_summary(db: sqlite3.Connection) -> dict[int, dict[str, Any]]:
    rows = db.execute(
        """
        SELECT oi.menu_item_id AS menu_item_id, AVG(r.rating) AS average_rating, COUNT(r.id) AS review_count
        FROM reviews r
        JOIN order_items oi ON oi.order_id = r.order_id
        WHERE oi.menu_item_id IS NOT NULL
        GROUP BY oi.menu_item_id
        """
    ).fetchall()
    return {
        row["menu_item_id"]: {"average": row["average_rating"] or 0, "count": row["review_count"]}
        for row in rows
    }


def require_admin(db: sqlite3.Connection) -> sqlite3.Row:
    auth_header = request.headers.get("Authorization", "")
    token = auth_header.replace("Bearer ", "").strip()
    if not token:
        raise BadRequest("Missing admin token")

    admin = db.execute("SELECT * FROM admins WHERE auth_token = ?", (token,)).fetchone()
    if not admin:
        return jsonify({"error": "Unauthorized"}), 401
    return admin


def ensure_admin(db: sqlite3.Connection):
    auth_header = request.headers.get("Authorization", "")
    token = auth_header.replace("Bearer ", "").strip()
    if not token:
        return None, (jsonify({"error": "Unauthorized"}), 401)
    admin = db.execute("SELECT * FROM admins WHERE auth_token = ?", (token,)).fetchone()
    if not admin:
        return None, (jsonify({"error": "Unauthorized"}), 401)
    return admin, None


@app.get("/")
def home():
    return send_from_directory(BASE_DIR, "index.html")


@app.get("/admin")
def admin_page():
    return send_from_directory(BASE_DIR, "admin.html")


@app.get("/images/<path:filename>")
def images(filename: str):
    return send_from_directory(BASE_DIR / "images", filename)


@app.get("/<path:filename>")
def static_files(filename: str):
    if filename in STATIC_FILES:
        return send_from_directory(BASE_DIR, filename)
    return jsonify({"error": "Not found"}), 404


@app.post("/api/admin/login")
def admin_login():
    payload = request.get_json(force=True)
    username = (payload.get("username") or "").strip()
    password = payload.get("password") or ""

    with get_db() as db:
        admin = db.execute("SELECT * FROM admins WHERE username = ?", (username,)).fetchone()
        if not admin or admin["password_hash"] != make_password_hash(password):
            return jsonify({"error": "Invalid credentials"}), 401

        token = secrets.token_hex(24)
        db.execute("UPDATE admins SET auth_token = ? WHERE id = ?", (token, admin["id"]))
        return jsonify({"token": token, "username": username})


@app.post("/api/admin/logout")
def admin_logout():
    with get_db() as db:
        admin, error = ensure_admin(db)
        if error:
            return error
        db.execute("UPDATE admins SET auth_token = NULL WHERE id = ?", (admin["id"],))
        return jsonify({"ok": True})


@app.get("/api/menu")
def get_menu():
    category = (request.args.get("category") or "").strip()
    query = (request.args.get("query") or "").strip().lower()
    featured_only = request.args.get("featured") == "1"

    with get_db() as db:
        rating_summary = get_rating_summary(db)
        rows = db.execute("SELECT * FROM menu_items ORDER BY is_featured DESC, category ASC, id DESC").fetchall()
        items = [row_to_menu_item(row, rating_summary) for row in rows]

    if category and category.lower() != "all":
        items = [item for item in items if item["category"].lower() == category.lower()]
    if query:
        items = [
            item
            for item in items
            if query in item["name"].lower()
            or query in item["description"].lower()
            or any(query in tag.lower() for tag in item["tags"])
        ]
    if featured_only:
        items = [item for item in items if item["isFeatured"]]

    categories = sorted({item["category"] for item in items})
    return jsonify({"items": items, "categories": categories})


@app.post("/api/orders")
def create_order():
    payload = request.get_json(force=True)
    customer_name = (payload.get("customerName") or "").strip()
    table_number = str(payload.get("tableNumber") or "").strip()
    notes = (payload.get("notes") or "").strip()
    items = payload.get("items") or []

    if not customer_name or not table_number or not items:
        return jsonify({"error": "Customer name, table number, and items are required"}), 400

    with get_db() as db:
        menu_rows = db.execute("SELECT * FROM menu_items").fetchall()
        menu_map = {row["id"]: row for row in menu_rows}

        order_items = []
        total = 0.0
        for incoming in items:
            menu_id = incoming.get("id")
            quantity = int(incoming.get("quantity", 0))
            if menu_id not in menu_map or quantity <= 0:
                return jsonify({"error": "Invalid cart items"}), 400
            menu_item = menu_map[menu_id]
            if menu_item["status"] != "In Stock":
                return jsonify({"error": f"{menu_item['name']} is not available right now"}), 400

            total += menu_item["price"] * quantity
            order_items.append((menu_id, menu_item["name"], quantity, menu_item["price"]))

        order_code = f"ORD-{secrets.randbelow(900000) + 100000}"
        tracking_code = f"TRK-{secrets.token_hex(3).upper()}"
        now = utc_now_iso()

        cursor = db.execute(
            """
            INSERT INTO orders (order_code, tracking_code, customer_name, table_number, notes, total, status, review_submitted, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)
            """,
            (order_code, tracking_code, customer_name, table_number, notes, total, now, now),
        )
        order_id = cursor.lastrowid
        db.executemany(
            """
            INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, unit_price)
            VALUES (?, ?, ?, ?, ?)
            """,
            [(order_id, menu_id, name, quantity, price) for menu_id, name, quantity, price in order_items],
        )
        order = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
        return jsonify({"order": serialize_order(db, order)}), 201


@app.get("/api/orders/<tracking_code>")
def get_order(tracking_code: str):
    with get_db() as db:
        order = db.execute("SELECT * FROM orders WHERE tracking_code = ?", (tracking_code,)).fetchone()
        if not order:
            return jsonify({"error": "Order not found"}), 404
        return jsonify({"order": serialize_order(db, order), "trackingSteps": TRACKING_STEPS})


@app.post("/api/orders/<tracking_code>/review")
def submit_review(tracking_code: str):
    payload = request.get_json(force=True)
    rating = int(payload.get("rating", 0))
    comment = (payload.get("comment") or "").strip()

    if rating < 1 or rating > 5:
        return jsonify({"error": "Rating must be between 1 and 5"}), 400

    with get_db() as db:
        order = db.execute("SELECT * FROM orders WHERE tracking_code = ?", (tracking_code,)).fetchone()
        if not order:
            return jsonify({"error": "Order not found"}), 404
        if order["status"] != "completed":
            return jsonify({"error": "Reviews are available after the order is completed"}), 400
        if order["review_submitted"]:
            return jsonify({"error": "Review already submitted"}), 400

        db.execute(
            """
            INSERT INTO reviews (order_id, rating, comment, customer_name, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (order["id"], rating, comment, order["customer_name"], utc_now_iso()),
        )
        db.execute("UPDATE orders SET review_submitted = 1, updated_at = ? WHERE id = ?", (utc_now_iso(), order["id"]))
        return jsonify({"ok": True})


@app.get("/api/reviews")
def get_reviews():
    with get_db() as db:
        rows = db.execute(
            """
            SELECT r.rating, r.comment, r.customer_name, r.created_at
            FROM reviews r
            ORDER BY r.created_at DESC
            LIMIT 8
            """
        ).fetchall()
        reviews = [
            {
                "rating": row["rating"],
                "comment": row["comment"] or "",
                "customerName": row["customer_name"],
                "createdAt": row["created_at"],
            }
            for row in rows
        ]
        return jsonify({"reviews": reviews})


@app.get("/api/admin/dashboard")
def admin_dashboard():
    with get_db() as db:
        _, error = ensure_admin(db)
        if error:
            return error

        order_rows = db.execute("SELECT * FROM orders ORDER BY created_at DESC").fetchall()
        menu_rows = db.execute("SELECT * FROM menu_items ORDER BY updated_at DESC").fetchall()
        reviews_count = db.execute("SELECT COUNT(*) AS count FROM reviews").fetchone()["count"]
        revenue = db.execute(
            "SELECT COALESCE(SUM(total), 0) AS value FROM orders WHERE status != 'rejected'"
        ).fetchone()["value"]

        dashboard_orders = [serialize_order(db, row) for row in order_rows]
        rating_summary = get_rating_summary(db)
        dashboard_menu = [row_to_menu_item(row, rating_summary) for row in menu_rows]

        stats = {
            "totalOrders": len(order_rows),
            "pendingOrders": sum(1 for row in order_rows if row["status"] in {"pending", "approved", "preparing", "ready"}),
            "completedOrders": sum(1 for row in order_rows if row["status"] == "completed"),
            "revenue": round(revenue, 2),
            "menuItems": len(menu_rows),
            "reviews": reviews_count,
        }
        return jsonify({"orders": dashboard_orders, "menuItems": dashboard_menu, "stats": stats})


@app.patch("/api/admin/orders/<int:order_id>")
def update_order_status(order_id: int):
    payload = request.get_json(force=True)
    new_status = (payload.get("status") or "").strip().lower()
    if new_status not in TRACKING_STEPS:
        return jsonify({"error": "Invalid status"}), 400

    with get_db() as db:
        _, error = ensure_admin(db)
        if error:
            return error

        order = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
        if not order:
            return jsonify({"error": "Order not found"}), 404

        db.execute("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?", (new_status, utc_now_iso(), order_id))
        updated = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
        return jsonify({"order": serialize_order(db, updated)})


def validate_menu_payload(payload: dict[str, Any]) -> tuple[dict[str, Any] | None, tuple[Any, int] | None]:
    name = (payload.get("name") or "").strip()
    description = (payload.get("description") or "").strip()
    category = (payload.get("category") or "").strip()
    image = (payload.get("image") or "").strip()
    status = (payload.get("status") or "In Stock").strip()
    tags = payload.get("tags") or []

    try:
        price = float(payload.get("price"))
        prep_time = int(payload.get("prepTime", 15))
    except (TypeError, ValueError):
        return None, (jsonify({"error": "Price and prep time must be numeric"}), 400)

    if not name or not description or not category or not image:
        return None, (jsonify({"error": "Name, description, category, and image are required"}), 400)
    if status not in {"In Stock", "Out of Stock", "Not Available", "Coming Soon"}:
        return None, (jsonify({"error": "Invalid status"}), 400)
    if prep_time < 1:
        return None, (jsonify({"error": "Prep time must be at least 1 minute"}), 400)
    if isinstance(tags, str):
        tags = [tag.strip() for tag in tags.split(",") if tag.strip()]

    return (
        {
            "name": name,
            "description": description,
            "category": category,
            "image": image,
            "status": status,
            "price": price,
            "prep_time": prep_time,
            "is_featured": 1 if payload.get("isFeatured") else 0,
            "tags": json.dumps(tags),
        },
        None,
    )


@app.post("/api/admin/menu")
def create_menu_item():
    payload = request.get_json(force=True)
    validated, error = validate_menu_payload(payload)
    if error:
        return error

    with get_db() as db:
        _, auth_error = ensure_admin(db)
        if auth_error:
            return auth_error
        now = utc_now_iso()
        cursor = db.execute(
            """
            INSERT INTO menu_items (name, price, description, category, image, status, prep_time, is_featured, tags, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                validated["name"],
                validated["price"],
                validated["description"],
                validated["category"],
                validated["image"],
                validated["status"],
                validated["prep_time"],
                validated["is_featured"],
                validated["tags"],
                now,
                now,
            ),
        )
        item = db.execute("SELECT * FROM menu_items WHERE id = ?", (cursor.lastrowid,)).fetchone()
        return jsonify({"item": row_to_menu_item(item)}), 201


@app.put("/api/admin/menu/<int:item_id>")
def update_menu_item(item_id: int):
    payload = request.get_json(force=True)
    validated, error = validate_menu_payload(payload)
    if error:
        return error

    with get_db() as db:
        _, auth_error = ensure_admin(db)
        if auth_error:
            return auth_error

        existing = db.execute("SELECT * FROM menu_items WHERE id = ?", (item_id,)).fetchone()
        if not existing:
            return jsonify({"error": "Menu item not found"}), 404

        db.execute(
            """
            UPDATE menu_items
            SET name = ?, price = ?, description = ?, category = ?, image = ?, status = ?, prep_time = ?, is_featured = ?, tags = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                validated["name"],
                validated["price"],
                validated["description"],
                validated["category"],
                validated["image"],
                validated["status"],
                validated["prep_time"],
                validated["is_featured"],
                validated["tags"],
                utc_now_iso(),
                item_id,
            ),
        )
        item = db.execute("SELECT * FROM menu_items WHERE id = ?", (item_id,)).fetchone()
        return jsonify({"item": row_to_menu_item(item)})


@app.delete("/api/admin/menu/<int:item_id>")
def delete_menu_item(item_id: int):
    with get_db() as db:
        _, auth_error = ensure_admin(db)
        if auth_error:
            return auth_error

        db.execute("DELETE FROM menu_items WHERE id = ?", (item_id,))
        return jsonify({"ok": True})


@app.get("/api/admin/reviews")
def admin_reviews():
    with get_db() as db:
        _, auth_error = ensure_admin(db)
        if auth_error:
            return auth_error

        rows = db.execute(
            """
            SELECT r.id, r.rating, r.comment, r.customer_name, r.created_at, o.order_code
            FROM reviews r
            JOIN orders o ON o.id = r.order_id
            ORDER BY r.created_at DESC
            """
        ).fetchall()
        return jsonify(
            {
                "reviews": [
                    {
                        "id": row["id"],
                        "rating": row["rating"],
                        "comment": row["comment"] or "",
                        "customerName": row["customer_name"],
                        "orderCode": row["order_code"],
                        "createdAt": row["created_at"],
                    }
                    for row in rows
                ]
            }
        )


if __name__ == "__main__":
    init_db()
    app.run(host="127.0.0.1", port=5000, debug=True)
