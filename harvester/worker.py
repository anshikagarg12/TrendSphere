import os
import requests
import feedparser
import psycopg2
import redis
import time
import json
import re
from datetime import datetime, timedelta
from duckduckgo_search import DDGS

# --- Configuration ---
ML_ENGINE_URL = "http://localhost:8000/analyze-batch"
DB_URL = "postgresql://admin:secretpassword@localhost:5432/sentiment_db"

def fetch_google_news(query: str, limit=30):
    print(f"[*] Scraping Google News for: '{query}'...")
    try:
        safe_query = query.replace(" ", "+")
        rss_url = f"https://news.google.com/rss/search?q={safe_query}&hl=en-US&gl=US&ceid=US:en"
        feed = feedparser.parse(rss_url)
        return [entry.title for entry in feed.entries[:limit]]
    except Exception as e:
        print(f"[!] Google News Error: {e}")
        return []

def fetch_ddg_news(query: str, limit=30):
    print(f"[*] Scraping DuckDuckGo News for: '{query}'...")
    try:
        with DDGS() as ddgs:
            results = list(ddgs.news(query, max_results=limit))
            if not results:
                return []
            return [res['title'] for res in results]
    except Exception as e:
        print(f"[!] DuckDuckGo Error: {e}")
        return []

def fetch_mastodon_posts(query: str, limit=40):
    print(f"[*] Scraping Mastodon Social for: '{query}'...")
    url = f"https://mastodon.social/api/v2/search?q={query}&type=statuses&limit={limit}"
    try:
        response = requests.get(url, timeout=10)
        response.raise_for_status()
        data = response.json()
        
        statuses = data.get('statuses', [])
        clean_texts = []
        for status in statuses:
            clean_text = re.sub('<[^<]+>', '', status['content'])
            if clean_text.strip():
                clean_texts.append(clean_text.strip())
        return clean_texts
    except Exception as e:
        print(f"[!] Mastodon Error: {e}")
        return []

def fetch_global_data(query: str):
    # Fire all THREE scrapers!
    google_news = fetch_google_news(query)
    ddg_news = fetch_ddg_news(query)
    social = fetch_mastodon_posts(query)
    
    combined = google_news + ddg_news + social
    # Remove duplicates in case Google and DDG find the same articles
    unique_combined = list(dict.fromkeys(combined))
    
    print(f"[*] Total Scraped: {len(unique_combined)} unique posts.")
    return unique_combined

def analyze_sentiment(texts: list):
    if not texts:
        return []
    print(f"[*] Sending {len(texts)} items to the ML Engine...")
    try:
        response = requests.post(ML_ENGINE_URL, json={"texts": texts})
        response.raise_for_status()
        
        ai_results = response.json()
        combined_data = []
        for i in range(len(texts)):
            combined_data.append({
                "content": texts[i],
                "sentiment": ai_results[i]['label']
            })
        return combined_data
    except requests.exceptions.RequestException as e:
        print(f"[!] ML Engine error: {e}")
        return []

def save_to_database(query: str, results: list):
    if not results:
        print("[!] No data found. Saving empty state...")
        total, pos_pct, neu_pct, neg_pct = 0, 0.0, 0.0, 0.0
        top_posts_json = json.dumps([])
    else:
        total = len(results)
        pos = sum(1 for r in results if r['sentiment'] == 'Positive')
        neu = sum(1 for r in results if r['sentiment'] == 'Neutral')
        neg = sum(1 for r in results if r['sentiment'] == 'Negative')

        pos_pct = (pos / total) * 100
        neu_pct = (neu / total) * 100
        neg_pct = (neg / total) * 100
        
        # INCREASED: Save up to 30 posts for the frontend to page through
        top_posts_json = json.dumps(results[:30])

    print(f"[*] Aggregated Sentiment: {pos_pct:.1f}% Pos | {neu_pct:.1f}% Neu | {neg_pct:.1f}% Neg")

    try:
        conn = psycopg2.connect(DB_URL)
        cur = conn.cursor()
        
        expires = datetime.now() + timedelta(hours=6)
        
        cur.execute("""
            INSERT INTO cached_sentiment_reports 
            (search_query, total_analyzed_posts, positive_pct, neutral_pct, negative_pct, expires_at, raw_posts)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (search_query) 
            DO UPDATE SET 
                total_analyzed_posts = EXCLUDED.total_analyzed_posts,
                positive_pct = EXCLUDED.positive_pct,
                neutral_pct = EXCLUDED.neutral_pct,
                negative_pct = EXCLUDED.negative_pct,
                expires_at = EXCLUDED.expires_at,
                raw_posts = EXCLUDED.raw_posts,
                created_at = CURRENT_TIMESTAMP;
        """, (query, total, pos_pct, neu_pct, neg_pct, expires, top_posts_json))
        
        conn.commit()
        cur.close()
        conn.close()
        print("[*] Saved report and raw text to PostgreSQL Cache!")
    except Exception as e:
        print(f"[!] Database error: {e}")

redis_client = redis.Redis(host='localhost', port=6379, decode_responses=True)

if __name__ == "__main__":
    print("[*] Harvester Worker started. Listening for jobs on Redis queue...")
    while True:
        try:
            result = redis_client.blpop('job_queue', timeout=0)
            if result:
                queue_name, query = result
                print(f"\n[>>>] Received new job for: '{query}'")
                
                scraped_texts = fetch_global_data(query)
                sentiment_data = analyze_sentiment(scraped_texts)
                save_to_database(query, sentiment_data)
                
                print(f"[<<<] Finished processing '{query}'. Waiting for next job...")
        except Exception as e:
            print(f"[!] Worker Loop Error: {e}")
            time.sleep(5)