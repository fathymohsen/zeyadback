require('dotenv').config(); 
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg'); 

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false } 
});

// ==========================================
// 1. إدارة المستخدمين (Users)
// ==========================================
app.post('/api/users/register', async (req, res) => {
    const { firebaseUid, name, email, photoURL } = req.body;
    try {
        const query = `
            INSERT INTO users (firebase_uid, name, email, photo_url)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (firebase_uid) DO UPDATE 
            SET name = $2, photo_url = $4
            RETURNING *;
        `;
        const values = [firebaseUid, name, email, photoURL];
        const result = await pool.query(query, values);
        
        // التعديل هنا: رجعنا طباعة كل تفاصيل اليوزر زي ما كانت بالظبط
        console.log("👤 تم حفظ/تسجيل دخول اليوزر، بياناته:", result.rows[0]); 
        
        res.json({ success: true, user: result.rows[0] });
    } catch (err) {
        console.error("❌ خطأ في تسجيل المستخدم:", err.message);
        res.status(500).json({ error: "فشل حفظ البيانات" });
    }
});

app.post('/api/users/upgrade', async (req, res) => {
    const { firebaseUid } = req.body; 
    try {
        const query = `UPDATE users SET is_gold = true WHERE firebase_uid = $1 RETURNING *;`;
        const result = await pool.query(query, [firebaseUid]);
        
        // التعديل هنا: طباعة تفاصيل الحساب بعد الترقية
        console.log("👑 تمت الترقية للعضوية الذهبية، بيانات الحساب:", result.rows[0]); 
        
        res.json({ success: true, message: "تم تفعيل العضوية الذهبية!" });
    } catch (err) {
        console.error("❌ خطأ في الترقية:", err.message);
        res.status(500).json({ error: "حدث خطأ أثناء الترقية" });
    }
});

// ==========================================
// 2. إدارة المنتجات (Products)
// ==========================================
app.post('/api/products/add', async (req, res) => {
    const { ownerUid, title, cat, price, location, desc, img, images } = req.body;
    try {
        const extraImagesStr = JSON.stringify(images || []);
        const query = `
            INSERT INTO products (owner_uid, title_ar, category, price, location_ar, description_ar, main_image, extra_images)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING *;
        `;
        const values = [ownerUid, title, cat, price, location, desc, img, extraImagesStr];
        const result = await pool.query(query, values);
        
        console.log("📦 تم إضافة منتج جديد، بياناته:", result.rows[0]); 
        
        res.json({ success: true, product: result.rows[0] });
    } catch (err) {
        console.error("❌ خطأ في إضافة المنتج:", err.message);
        res.status(500).json({ error: "فشل حفظ المنتج", details: err.message });
    }
});

app.post('/api/products/edit', async (req, res) => {
    const { id, title, cat, price, location, desc, img, images } = req.body;
    try {
        const extraImagesStr = JSON.stringify(images || []);
        const query = `
            UPDATE products 
            SET title_ar = $1, category = $2, price = $3, location_ar = $4, description_ar = $5, main_image = $6, extra_images = $7
            WHERE id = $8 RETURNING *;
        `;
        const values = [title, cat, price, location, desc, img, extraImagesStr, id];
        const result = await pool.query(query, values);
        if (result.rowCount > 0) {
            console.log("✏️ تم تعديل المنتج، البيانات الجديدة:", result.rows[0]); 
            res.json({ success: true, product: result.rows[0] });
        } else {
            res.json({ success: false, error: "المنتج غير موجود" });
        }
    } catch (err) {
        console.error("❌ خطأ في تعديل المنتج:", err.message);
        res.status(500).json({ error: "فشل تعديل المنتج", details: err.message });
    }
});

app.post('/api/products/sell', async (req, res) => {
    const { id } = req.body;
    try {
        const query = `UPDATE products SET is_sold = true WHERE id = $1 RETURNING *;`;
        const result = await pool.query(query, [id]);
        if (result.rowCount > 0) {
            await pool.query(`DELETE FROM cart WHERE product_id = $1`, [id]);
            console.log("💰 تمت عملية شراء للمنتج، التفاصيل:", result.rows[0]); 
            res.json({ success: true });
        } else {
            res.json({ success: false, error: "المنتج غير موجود" });
        }
    } catch (err) {
        console.error("❌ خطأ في إتمام الشراء:", err.message);
        res.status(500).json({ error: "فشل تحديث حالة المنتج" });
    }
});

app.post('/api/products/delete', async (req, res) => {
    const { id } = req.body;
    try {
        const query = `DELETE FROM products WHERE id = $1 RETURNING *;`;
        const result = await pool.query(query, [id]);
        if (result.rowCount > 0) {
            await pool.query(`DELETE FROM cart WHERE product_id = $1`, [id]);
            await pool.query(`DELETE FROM favorites WHERE product_id = $1`, [id]);
            console.log("🗑️ تم مسح المنتج رقم:", id); 
            res.json({ success: true });
        } else {
            res.json({ success: false, error: "المنتج غير موجود" });
        }
    } catch (err) {
        console.error("❌ خطأ في مسح المنتج:", err.message);
        res.status(500).json({ error: "فشل مسح المنتج" });
    }
});

app.get('/api/products', async (req, res) => {
    try {
        const query = `SELECT * FROM products ORDER BY created_at DESC`;
        const result = await pool.query(query);
        console.log(`🔄 تم جلب ${result.rowCount} منتج للموقع`); 
        res.json(result.rows);
    } catch (err) {
        console.error("❌ خطأ في جلب المنتجات:", err.message);
        res.status(500).json({ error: "فشل جلب المنتجات" });
    }
});

// ==========================================
// 3. إدارة السلة والمفضلات (Cart & Favorites)
// ==========================================
app.post('/api/favorites/toggle', async (req, res) => {
    const { uid, productId } = req.body;
    try {
        const check = await pool.query('SELECT * FROM favorites WHERE firebase_uid = $1 AND product_id = $2', [uid, productId]);
        if (check.rowCount > 0) {
            await pool.query('DELETE FROM favorites WHERE firebase_uid = $1 AND product_id = $2', [uid, productId]);
            console.log(`💔 تم إزالة منتج ${productId} من مفضلة اليوزر ${uid}`);
            res.json({ success: true, action: 'removed' });
        } else {
            await pool.query('INSERT INTO favorites (firebase_uid, product_id) VALUES ($1, $2)', [uid, productId]);
            console.log(`❤️ تم إضافة منتج ${productId} لمفضلة اليوزر ${uid}`);
            res.json({ success: true, action: 'added' });
        }
    } catch (err) { 
        console.error("❌ خطأ في المفضلات:", err.message);
        res.status(500).json({ error: err.message }); 
    }
});

app.get('/api/favorites/:uid', async (req, res) => {
    try {
        const result = await pool.query('SELECT product_id FROM favorites WHERE firebase_uid = $1', [req.params.uid]);
        res.json(result.rows.map(r => String(r.product_id)));
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/cart/toggle', async (req, res) => {
    const { uid, productId } = req.body;
    try {
        const check = await pool.query('SELECT * FROM cart WHERE firebase_uid = $1 AND product_id = $2', [uid, productId]);
        if (check.rowCount > 0) {
            await pool.query('DELETE FROM cart WHERE firebase_uid = $1 AND product_id = $2', [uid, productId]);
            console.log(`➖ تم إزالة منتج ${productId} من سلة اليوزر ${uid}`);
            res.json({ success: true, action: 'removed' });
        } else {
            await pool.query('INSERT INTO cart (firebase_uid, product_id) VALUES ($1, $2)', [uid, productId]);
            console.log(`🛒 تم إضافة منتج ${productId} لسلة اليوزر ${uid}`);
            res.json({ success: true, action: 'added' });
        }
    } catch (err) { 
        console.error("❌ خطأ في السلة:", err.message);
        res.status(500).json({ error: err.message }); 
    }
});

app.get('/api/cart/:uid', async (req, res) => {
    try {
        const result = await pool.query('SELECT product_id FROM cart WHERE firebase_uid = $1', [req.params.uid]);
        res.json(result.rows.map(r => String(r.product_id)));
    } catch (err) { res.status(500).json({ error: err.message }); }
});

const PORT = 5000;
app.listen(PORT, () => {
    console.log(`\n================================`);
    console.log(`🚀 سيرفر ReBuild شغال على بورت ${PORT}`);
    console.log(`================================\n`);
});
