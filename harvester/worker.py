import os
import requests
import feedparser
import psycopg2
from datetime import datetime, timedelta

# --- Configuration ---
# Pointing to your local FastAPI server and PostgreSQL container
ML_ENGINE_URL = "http://localhost:8000/analyze-batch"
DB_URL = "postgresql://admin:secretpassword@localhost:5432/sentiment_db"

def fetch_news_data(query: str):
    print(f"[*] Scraping recent news for: '{query}'...")
    # Using Google News RSS for free, unrestricted text data
    safe_query = query.replace(" ", "+")
    rss_url = f"https://news.google.com/rss/search?q={safe_query}&hl=en-US&gl=US&ceid=US:en"
    feed = feedparser.parse(rss_url)
    
    # Extract the titles (headlines) of the top 50 articles
    texts = [entry.title for entry in feed.entries[:50]]
    return texts

def analyze_sentiment(texts: list):
    print(f"[*] Sending {len(texts)} items to the ML Engine...")
    try:
        response = requests.post(ML_ENGINE_URL, json={"texts": texts})
        response.raise_for_status()
        return response.json()
    except requests.exceptions.RequestException as e:
        print(f"[!] ML Engine error: {e}")
        return []

def save_to_database(query: str, results: list):
    if not results:
        print("[!] No results to save.")
        return

    # Tally up the sentiments
    total = len(results)
    pos = sum(1 for r in results if r['label'] == 'Positive')
    neu = sum(1 for r in results if r['label'] == 'Neutral')
    neg = sum(1 for r in results if r['label'] == 'Negative')

    # Calculate percentages
    pos_pct = (pos / total) * 100
    neu_pct = (neu / total) * 100
    neg_pct = (neg / total) * 100

    print(f"[*] Aggregated Sentiment: {pos_pct:.1f}% Pos | {neu_pct:.1f}% Neu | {neg_pct:.1f}% Neg")

    # Save to PostgreSQL Cache
    try:
        conn = psycopg2.connect(DB_URL)
        cur = conn.cursor()
        
        expires = datetime.now() + timedelta(hours=6) # Cache lives for 6 hours
        
        cur.execute("""
            INSERT INTO cached_sentiment_reports 
            (search_query, total_analyzed_posts, positive_pct, neutral_pct, negative_pct, expires_at)
            VALUES (%s, %s, %s, %s, %s, %s)
            ON CONFLICT (search_query) 
            DO UPDATE SET 
                total_analyzed_posts = EXCLUDED.total_analyzed_posts,
                positive_pct = EXCLUDED.positive_pct,
                neutral_pct = EXCLUDED.neutral_pct,
                negative_pct = EXCLUDED.negative_pct,
                expires_at = EXCLUDED.expires_at,
                created_at = CURRENT_TIMESTAMP;
        """, (query, total, pos_pct, neu_pct, neg_pct, expires))
        
        conn.commit()
        cur.close()
        conn.close()
        print("[*] Successfully saved report to PostgreSQL Cache!")
    except Exception as e:
        print(f"[!] Database error: {e}")

# --- Test the Data Pipeline ---
if __name__ == "__main__":
    # Feel free to change this test query to anything you want!
    test_query = "Artificial Intelligence" 
    
    # Step A: Scrape
    scraped_texts = fetch_news_data(test_query)
    
    # Step B: Infer (Call FastAPI)
    sentiment_data = analyze_sentiment(scraped_texts)
    
    # Step C: Save
    save_to_database(test_query, sentiment_data)