require('dotenv').config({ path: '../.env' }); // Load the .env file from the root folder
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const redis = require('redis');

const app = express();
const port = process.env.PORT_NODE || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// 1. Connect to PostgreSQL
const pool = new Pool({
    connectionString: process.env.DATABASE_URL
});

// 2. Connect to Redis
const redisClient = redis.createClient({
    url: process.env.REDIS_URL
});

redisClient.on('error', (err) => console.log('Redis Client Error', err));

// 3. The Main Endpoint
app.post('/api/analyze', async (req, res) => {
    const { query } = req.body;

    if (!query) {
        return res.status(400).json({ error: 'Search query is required.' });
    }

    try {
        console.log(`[GET] Analysis requested for: "${query}"`);

        // STEP A: Check the Database Cache
        // We only want reports that haven't expired yet
        const dbResult = await pool.query(
            `SELECT * FROM cached_sentiment_reports 
             WHERE search_query = $1 AND expires_at > CURRENT_TIMESTAMP`,
            [query]
        );

        // STEP B: If found, return instantly (Zero cost, zero wait time)
        if (dbResult.rows.length > 0) {
            console.log(`[*] Cache hit! Returning saved data for "${query}".`);
            return res.status(200).json({
                status: 'completed',
                source: 'cache',
                data: dbResult.rows[0]
            });
        }

        // STEP C: If not found, push the job to Redis for the Python worker
        console.log(`[*] No cache found. Queuing job for "${query}"...`);
        
        // Push the query to a Redis list named 'job_queue'
        await redisClient.lPush('job_queue', query);

        // Tell the frontend that the job is processing
        return res.status(202).json({
            status: 'processing',
            message: 'Your analysis is being generated. Please check back in a few moments.'
        });

    } catch (error) {
        console.error('[!] Server Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Boot the server
async function startServer() {
    await redisClient.connect();
    console.log('[*] Connected to Redis.');
    
    app.listen(port, () => {
        console.log(`[*] API Gateway running on http://localhost:${port}`);
    });
}

startServer();