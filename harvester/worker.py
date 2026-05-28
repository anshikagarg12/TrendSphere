import time
import json
import redis
import requests
import feedparser
import psycopg2
import re
import urllib.parse
import random
from datetime import datetime, timedelta
import spacy
from keybert import KeyBERT

print("[*] Loading Global NLP Models (This takes a minute)...")
nlp = spacy.load("xx_ent_wiki_sm")
kw_model = KeyBERT(model='paraphrase-multilingual-MiniLM-L12-v2')

redis_client = redis.Redis(host='localhost', port=6379, db=0)
DB_URL = "postgresql://admin:secretpassword@localhost:5432/sentiment_db"
AI_ENGINE_URL = "http://localhost:8000/predict"

def optimize_query(text: str):
    try:
        if len(text.split()) <= 3:
            return text
            
        print(f"\n[*] NLP Active: Deconstructing global query: '{text}'")
        doc = nlp(text)
        target_labels = ['LOC', 'PER', 'ORG', 'MISC']
        entities = [ent.text for ent in doc.ents if ent.label_ in target_labels]
        
        semantic_keywords = kw_model.extract_keywords(text, keyphrase_ngram_range=(1, 1), top_n=2)
        keywords = [kw[0] for kw in semantic_keywords]
        
        combined_targets = list(set(entities + keywords))
        optimized = " ".join(combined_targets).strip()
        
        if not optimized:
            return text
            
        print(f"[*] Global Extractor Result: '{optimized}'")
        return optimized
        
    except Exception as e:
        print(f"[!] NLP Extractor failed ({e}). Defaulting to raw text.")
        return text

def fetch_google_news(query: str, limit=50):
    try:
        safe_query = urllib.parse.quote(query)
        rss_url = f"https://news.google.com/rss/search?q={safe_query}"
        feed = feedparser.parse(rss_url)
        return [entry.title for entry in feed.entries[:limit]]
    except Exception as e:
        return []

def fetch_ddg_news(query: str, limit=50):
    from duckduckgo_search import DDGS
    try:
        with DDGS() as ddgs:
            results = ddgs.text(query, max_results=limit)
            return [r['body'] for r in results]
    except Exception as e:
        return []

def fetch_mastodon_posts(query: str, limit=100):
    try:
        safe_query = urllib.parse.quote(query)
        url = f"https://mastodon.social/api/v2/search?q={safe_query}&type=statuses&limit={limit}"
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
        return []

def fetch_global_data(query: str):
    print(f"[*] Executing DYNAMIC DEEP SCRAPE for: '{query}'")
    base = fetch_google_news(query) + fetch_ddg_news(query) + fetch_mastodon_posts(query)
    
    time_modifiers = ['latest', 'live', 'update', 'breaking', 'recent', 'now', 'today']
    mod1 = random.choice(time_modifiers)
    mod2 = random.choice(time_modifiers)
    
    var_a = fetch_google_news(f"{query} {mod1}") + fetch_ddg_news(f"{query} {mod1}")
    var_b = fetch_ddg_news(f"{query} {mod2}") + fetch_mastodon_posts(f"{query} {mod2}")
    
    combined = base + var_a + var_b
    unique_combined = list(dict.fromkeys(combined))
    
    print(f"[*] Deep Scrape Complete: {len(unique_combined)} raw unique posts found.")
    return unique_combined

def analyze_sentiment(texts: list):
    if not texts:
        return []
    print(f"[*] Sending {len(texts)} posts to ML Engine for inference...")
    try:
        response = requests.post(AI_ENGINE_URL, json={"texts": texts})
        response.raise_for_status()
        data = response.json()
        results = [{"content": text, "sentiment": sentiment} for text, sentiment in zip(texts, data['sentiments'])]
        return results
    except Exception as e:
        print(f"[!] ML Engine connection failed: {e}")
        return [{"content": t, "sentiment": "Neutral"} for t in texts]

def save_to_database(query: str, new_results: list):
    try:
        conn = psycopg2.connect(DB_URL)
        cur = conn.cursor()
        
        cur.execute("SELECT raw_posts FROM cached_sentiment_reports WHERE search_query = %s", (query,))
        row = cur.fetchone()
        
        existing_posts = []
        if row and row[0]:
            existing_posts = row[0] if isinstance(row[0], list) else json.loads(row[0])

        if not existing_posts and not new_results:
            print("[!] No data found anywhere. Saving empty state to release React UI lock...")
            expires = datetime.now() + timedelta(hours=6)
            cur.execute("""
                INSERT INTO cached_sentiment_reports 
                (search_query, total_analyzed_posts, positive_pct, neutral_pct, negative_pct, expires_at, raw_posts)
                VALUES (%s, 0, 0, 0, 0, %s, '[]')
                ON CONFLICT (search_query) DO NOTHING;
            """, (query, expires))
            conn.commit()
            cur.close()
            conn.close()
            return

        if not new_results:
            return

        all_posts = existing_posts + new_results
        seen = set()
        unique_posts = []
        for p in all_posts:
            if p['content'] not in seen:
                seen.add(p['content'])
                unique_posts.append(p)
                
        total = len(unique_posts)
        pos = sum(1 for r in unique_posts if r['sentiment'] == 'Positive')
        neu = sum(1 for r in unique_posts if r['sentiment'] == 'Neutral')
        neg = sum(1 for r in unique_posts if r['sentiment'] == 'Negative')

        pos_pct = (pos / total) * 100 if total > 0 else 0.0
        neu_pct = (neu / total) * 100 if total > 0 else 0.0
        neg_pct = (neg / total) * 100 if total > 0 else 0.0
        
        top_posts_json = json.dumps(unique_posts[:1000])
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
        print(f"[*] Successfully merged! Database now has {total} total posts for this query.")
    except Exception as e:
        print(f"[!] Database error: {e}")

if __name__ == "__main__":
    print("[*] Harvester Worker started. Listening for jobs on Redis queue...")
    while True:
        try:
            result = redis_client.blpop('job_queue', timeout=0)
            if result:
                queue_name, query = result
                query = query.decode('utf-8') if isinstance(query, bytes) else query
                print(f"\n[>>>] Received new job for: '{query}'")
                
                smart_query = optimize_query(query)
                scraped_texts = fetch_global_data(smart_query)
                
                if len(scraped_texts) == 0 and smart_query != query:
                    print(f"[!] NLP query yielded 0 results. Triggering RAW text fallback...")
                    scraped_texts = fetch_global_data(query)
                
                sentiment_data = analyze_sentiment(scraped_texts)
                save_to_database(query, sentiment_data)
                
                print(f"[<<<] Finished processing '{query}'. Waiting for next job...")
        except Exception as e:
            print(f"[!] Worker Loop Error: {e}")
            time.sleep(5)