import express from 'express';
import cors from 'cors';
import { createClient } from 'redis';
import pkg from 'pg';
const { Pool } = pkg;
import dotenv from 'dotenv';
dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const redisClient = createClient({ url: 'redis://localhost:6379' });
await redisClient.connect();

const pool = new Pool({ connectionString: 'postgresql://admin:secretpassword@localhost:5432/sentiment_db' });

app.post('/api/analyze', async (req, res) => {
    // We added backgroundSync to the incoming request
    const { query, forceRefresh, isPolling, backgroundSync } = req.body;
    if (!query) return res.status(400).json({ error: "Query required" });

    try {
        // 1. Handle Explicit Manual Refreshes
        if (forceRefresh) {
            await redisClient.rPush('job_queue', query);
            await redisClient.setEx(`cooldown:${query}`, 30, "true"); // Lock queue for 30s
        }

        const { rows } = await pool.query('SELECT * FROM cached_sentiment_reports WHERE search_query = $1', [query]);

        if (rows.length > 0) {
            // DATA EXISTS IN DB! 
            // 2. Handle Continuous Background Syncing
            if (backgroundSync) {
                const onCooldown = await redisClient.get(`cooldown:${query}`);
                if (!onCooldown) {
                    console.log(`[BACKGROUND SYNC] Quietly triggering deep scrape for: "${query}"`);
                    await redisClient.rPush('job_queue', query);
                    await redisClient.setEx(`cooldown:${query}`, 45, "true"); // Wait 45s before allowing another background scrape
                }
            }
            // Always return the DB data instantly so the UI never flickers
            return res.status(200).json({ data: rows[0], source: 'cache' });
        } else {
            // NO DATA EXISTS YET
            if (!isPolling && !forceRefresh) {
                console.log(`[QUEUE] Sending brand new job to Python: "${query}"`);
                await redisClient.rPush('job_queue', query);
                await redisClient.setEx(`cooldown:${query}`, 30, "true");
            }
            return res.status(202).json({ status: "processing", message: "Scrape in progress..." });
        }
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// NEW ENDPOINT: Fetch Recent Searches for the Landing Page
app.get('/api/recent', async (req, res) => {
    try {
        // Grab the 5 most recent unique searches from the database
        const { rows } = await pool.query(`
            SELECT search_query, positive_pct, negative_pct 
            FROM cached_sentiment_reports 
            ORDER BY created_at DESC 
            LIMIT 5
        `);
        return res.status(200).json(rows);
    } catch (err) {
        console.error("Recent searches error:", err);
        return res.status(500).json([]);
    }
});
app.listen(3000, () => console.log('API Gateway running on http://localhost:3000'));