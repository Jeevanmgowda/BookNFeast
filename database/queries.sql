-- Reporting queries for the BookNFeast Postgres database.
-- Each table stores one JSONB document per row in the column "doc".
-- Run against the live schema (swap in booknfeast_demo for the demo data):
SET search_path TO booknfeast_live;

-- ============================================================
-- Joins
-- ============================================================

-- 1. Booking details with guest and room information.
SELECT b.doc->>'id' AS booking_id,
       COALESCE(g.doc->>'name', b.doc->>'guestName') AS guest_name,
       g.doc->>'phone' AS guest_phone,
       COALESCE(r.doc->>'number', b.doc->>'roomNumber') AS room_number,
       r.doc->>'type' AS room_type,
       b.doc->>'checkIn' AS check_in,
       b.doc->>'checkOut' AS check_out,
       (b.doc->>'amount')::numeric AS amount,
       b.doc->>'status' AS status
FROM bookings b
LEFT JOIN guests g ON g.doc->>'id' = b.doc->>'guestId'
LEFT JOIN rooms r ON r.doc->>'id' = b.doc->>'roomId'
ORDER BY check_in DESC;

-- 2. Active restaurant orders with table details.
SELECT o.doc->>'id' AS order_id, t.doc->>'number' AS table_number, t.doc->>'section' AS section,
       (o.doc->>'total')::numeric AS total, o.doc->>'createdAt' AS created_at
FROM orders o
LEFT JOIN tables t ON t.doc->>'id' = o.doc->>'tableId'
WHERE o.doc->>'status' = 'active';

-- 3. Order lines with menu category and line total (items are embedded in each order).
SELECT o.doc->>'id' AS order_id, i->>'name' AS item, m.doc->>'category' AS category,
       (i->>'qty')::int AS qty, (i->>'price')::numeric AS price,
       (i->>'qty')::int * (i->>'price')::numeric AS line_total
FROM orders o
CROSS JOIN LATERAL jsonb_array_elements(o.doc->'items') AS i
LEFT JOIN "menuItems" m ON m.doc->>'id' = i->>'menuId';

-- 4. Guests and their booking history.
SELECT g.doc->>'name' AS guest, count(b._id) AS bookings,
       COALESCE(sum((b.doc->>'amount')::numeric), 0) AS total_spent
FROM guests g
LEFT JOIN bookings b ON b.doc->>'guestId' = g.doc->>'id'
GROUP BY guest
ORDER BY total_spent DESC;

-- 5. Rooms with the current checked-in booking, if any.
SELECT r.doc->>'number' AS room, r.doc->>'status' AS room_status, b.doc->>'guestName' AS guest
FROM rooms r
LEFT JOIN bookings b ON b.doc->>'roomId' = r.doc->>'id' AND b.doc->>'status' = 'checked-in'
ORDER BY room;

-- ============================================================
-- Aggregations
-- ============================================================

-- 1. Room count and average rate by room type.
SELECT doc->>'type' AS type, count(*) AS rooms, round(avg((doc->>'pricePerNight')::numeric)) AS avg_rate
FROM rooms GROUP BY type ORDER BY avg_rate;

-- 2. Booking count and revenue by status.
SELECT doc->>'status' AS status, count(*) AS bookings, sum((doc->>'amount')::numeric) AS revenue
FROM bookings GROUP BY status;

-- 3. Monthly hotel revenue from checked-out bookings.
SELECT left(doc->>'checkIn', 7) AS month, sum((doc->>'amount')::numeric) AS revenue
FROM bookings WHERE doc->>'status' = 'checked-out'
GROUP BY month ORDER BY month;

-- 4. Restaurant revenue and order count by status.
SELECT doc->>'status' AS status, count(*) AS orders, sum((doc->>'total')::numeric) AS revenue
FROM orders GROUP BY status;

-- 5. Top selling menu items by quantity and revenue.
SELECT i->>'name' AS item, sum((i->>'qty')::int) AS qty,
       sum((i->>'qty')::int * (i->>'price')::numeric) AS revenue
FROM orders CROSS JOIN LATERAL jsonb_array_elements(doc->'items') AS i
WHERE doc->>'status' = 'completed'
GROUP BY item ORDER BY qty DESC LIMIT 10;

-- 6. Staff count by department and role.
SELECT doc->>'department' AS department, doc->>'role' AS role, count(*) AS staff
FROM staff GROUP BY department, role ORDER BY department, role;

-- 7. Daily business summary combining hotel and restaurant revenue.
SELECT day, sum(hotel) AS hotel_revenue, sum(restaurant) AS restaurant_revenue,
       sum(hotel) + sum(restaurant) AS total
FROM (
  SELECT doc->>'checkIn' AS day, (doc->>'amount')::numeric AS hotel, 0 AS restaurant
  FROM bookings WHERE doc->>'status' = 'checked-out'
  UNION ALL
  SELECT left(doc->>'completedAt', 10), 0, (doc->>'total')::numeric
  FROM orders WHERE doc->>'status' = 'completed'
) d
GROUP BY day ORDER BY day DESC;
