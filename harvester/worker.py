import os
import requests
import feedparser
import psycopg2
import redis
import time
import json
import re
import random
import urllib.parse
from datetime import datetime, timedelta
from duckduckgo_search import DDGS
import spacy
from keybert import KeyBERT

# --- Boot up the MULTILINGUAL NLP Extractors ---
print("[*] Loading Global NLP Models (This takes a minute)...")
# 'xx' stands for multi-language in spaCy
nlp = spacy.load("xx_ent_wiki_sm") 
# A powerful multilingual transformer that understands 50+ languages natively
kw_model = KeyBERT(model='paraphrase-multilingual-MiniLM-L12-v2') 

# ... (Keep your DB_URL and ML_ENGINE_URL the same) ...

def optimize_query(text: str):
    if len(text.split()) <= 3:
        return text
    print(f"\n[*] NLP Active: Deconstructing global query: '{text}'")
    doc = nlp(text)
    target_labels = ['LOC', 'PER', 'ORG', 'MISC'] # Multilingual spaCy uses different labels
    entities = [ent.text for ent in doc.ents if ent.label_ in target_labels]
    
    # REMOVED stop_words='english' so it works in French, Hindi, Spanish, etc.
    semantic_keywords = kw_model.extract_keywords(text, keyphrase_ngram_range=(1, 1), top_n=2)
    keywords = [kw[0] for kw in semantic_keywords]
    combined_targets = list(set(entities + keywords))
    
    optimized = " ".join(combined_targets)
    print(f"[*] Global Extractor Result: '{optimized}'")
    return optimized


ML_ENGINE_URL = "http://localhost:8000/analyze-batch"
DB_URL = "postgresql://admin:secretpassword@localhost:5432/sentiment_db"

def optimize_query(text: str):
    try:
        # If it's short, just use it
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
        
        # SAFETY NET: If the AI failed to find anything, return the original text
        if not optimized:
            return text
            
        print(f"[*] Global Extractor Result: '{optimized}'")
        return optimized
        
    except Exception as e:
        print(f"[!] NLP Extractor failed ({e}). Defaulting to raw text.")
        return text

def fetch_google_news(query: str, limit=50):
    print(f"[*] Scraping Global Google News for: '{query}'...")
    try:
        # 1. Safely encode foreign characters (Hindi, Spanish, French accents, etc.)
        safe_query = urllib.parse.quote(query)
        
        # 2. Removed the hardcoded 'en-US' restrictions so Google searches globally
        rss_url = f"https://news.google.com/rss/search?q={safe_query}"
        
        feed = feedparser.parse(rss_url)
        return [entry.title for entry in feed.entries[:limit]]
    except Exception as e:
        print(f"[!] Google News Error: {e}")
        return []

# (Leave DuckDuckGo exactly as it is, its library handles foreign text automatically)

def fetch_mastodon_posts(query: str, limit=100):
    print(f"[*] Scraping Global Mastodon for: '{query}'...")
    try:
        # Safely encode foreign characters for the Mastodon API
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
        print(f"[!] Mastodon Error: {e}")
        return []

def fetch_ddg_news(query: str, limit=50):
    print(f"[*] Scraping DuckDuckGo News for: '{query}'...")
    try:
        with DDGS() as ddgs:
            results = list(ddgs.news(query, max_results=limit))
            return [res['title'] for res in results] if results else []
    except Exception as e:
        print(f"[!] DuckDuckGo Error: {e}")
        return []

def fetch_mastodon_posts(query: str, limit=100):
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
            if clean_text.strip(): clean_texts.append(clean_text.strip())
        return clean_texts
    except Exception as e:
        print(f"[!] Mastodon Error: {e}")
        return []

def fetch_global_data(query: str):
    print(f"[*] Executing DYNAMIC DEEP SCRAPE for: '{query}'")
    
    # 1. Base Search (Standard)
    base = fetch_google_news(query) + fetch_ddg_news(query) + fetch_mastodon_posts(query)
    
    # 2. Dynamic Time-Shifted Variations 
    # (This guarantees fresh data every time the background sync triggers)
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
    if not texts: return []
    print(f"[*] Sending {len(texts)} items to the ML Engine...")
    try:
        response = requests.post(ML_ENGINE_URL, json={"texts": texts})
        response.raise_for_status()
        ai_results = response.json()
        combined_data = []
        for i in range(len(texts)):
            combined_data.append({
                "content": texts[i],
                "sentiment": ai_results[i]['label'].capitalize() 
            })
        return combined_data
    except Exception as e:
        print(f"[!] ML Engine error: {e}")
        return []

def save_to_database(query: str, new_results: list):
    try:
        conn = psycopg2.connect(DB_URL)
        cur = conn.cursor()
        
        cur.execute("SELECT raw_posts FROM cached_sentiment_reports WHERE search_query = %s", (query,))
        row = cur.fetchone()
        
        existing_posts = []
        if row and row[0]:
            existing_posts = row[0] if isinstance(row[0], list) else json.loads(row[0])

        # THE FIX: If this is a brand new search and 0 news articles exist anywhere, save an empty state!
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
            print("[!] No new data found to append.")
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

redis_client = redis.Redis(host='localhost', port=6379, decode_responses=True)

if __name__ == "__main__":
    print("[*] Harvester Worker started. Listening for jobs on Redis queue...")
    while True:
        try:
            result = redis_client.blpop('job_queue', timeout=0)
            if result:
                queue_name, query = result
                print(f"\n[>>>] Received new job for: '{query}'")
                
                # Step 1: Try with the smart NLP keywords
                smart_query = optimize_query(query)
                scraped_texts = fetch_global_data(smart_query)
                
                # Step 2: AUTO-FALLBACK! 
                # If the NLP chopped up a foreign language too much and found nothing,
                # we immediately try again using the exact original sentence!
                if len(scraped_texts) == 0 and smart_query != query:
                    print(f"[!] NLP query yielded 0 results. Triggering RAW text fallback...")
                    scraped_texts = fetch_global_data(query)
                
                # Step 3: Analyze and Save
                sentiment_data = analyze_sentiment(scraped_texts)
                save_to_database(query, sentiment_data)
                
                print(f"[<<<] Finished processing '{query}'. Waiting for next job...")
        except Exception as e:
            print(f"[!] Worker Loop Error: {e}")
            time.sleep(5)