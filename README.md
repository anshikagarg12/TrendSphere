# 🌐 TrendSphere
**Real-Time Multilingual Social Sentiment Engine**

![Status: Under Active Development](https://img.shields.io/badge/Status-Active_Development_(Launching_Soon)-blue?style=for-the-badge)
![Architecture: Microservices](https://img.shields.io/badge/Architecture-Microservices-purple?style=for-the-badge)
![AI Model: XLM-RoBERTa](https://img.shields.io/badge/AI_Model-XLM--RoBERTa-orange?style=for-the-badge)

> **⚠️ Notice:** TrendSphere is currently under heavy active development. We are fine-tuning the deployment architecture and running stress tests. The live public launch is coming soon!

## 📖 Overview
TrendSphere is a distributed, AI-powered microservice platform designed to capture the global emotional pulse of any topic in real-time. Instead of relying on static, pre-collected datasets, TrendSphere actively scours the deep web (News, Forums, and Decentralized Social Media), processes the raw text through a 100+ language NLP pipeline, and visualizes the public consensus on a dynamic dashboard.

Whether you are analyzing a corporate merger, tracking a global event, or monitoring product feedback, TrendSphere translates chaotic social discourse into actionable strategic intelligence.

## ✨ Key Features
* 🌍 **True Multilingual AI:** Powered by `XLM-RoBERTa`, the inference engine natively understands and scores text across 100+ languages without relying on translation APIs.
* 🕸️ **Deep Web Harvester:** Utilizes Hybrid NLP (`spaCy` + `KeyBERT`) to intelligently deconstruct complex user queries and scrape Google News, DuckDuckGo, and Mastodon Social.
* 🔄 **Continuous Accumulator:** The dashboard never sleeps. Background polling continuously merges fresh deep-web scrapes into a PostgreSQL database, dynamically growing your dataset while you watch.
* 🧠 **Strategic AI Insights:** Auto-generates contextual recommendations based on the statistical distribution of positive, negative, and neutral sentiments.
* 🎙️ **Voice-Enabled:** Integrated with the native Web Speech API for seamless, hands-free query input.
* ⚡ **Debounced Job Queue:** A highly optimized Redis architecture prevents infinite polling loops, handles API rate limits, and orchestrates asynchronous background syncing.

---

## 🏗️ System Architecture & Tech Stack

TrendSphere is built on a scalable, 4-tier microservice architecture:

### 1. The Perception Layer (Frontend)
* **Framework:** React.js + Vite
* **Styling:** Tailwind CSS
* **Data Visualization:** Recharts (Dynamic Pie Charts & Metrics)
* **Features:** Voice Recognition, Silent Background Polling, Real-Time Filtering.

### 2. The Orchestration Layer (API Gateway)
* **Runtime:** Node.js + Express.js
* **Role:** Acts as the traffic controller. It intercepts React's requests, checks the PostgreSQL cache, and manages the Redis Job Queue with intelligent cooldown locks to prevent API flooding.

### 3. The Collection Layer (Harvester)
* **Runtime:** Python 3.12
* **NLP Extractors:** `spaCy` (Multilingual NER) & `KeyBERT` (Sentence-Transformers)
* **Scraping Sources:** DuckDuckGo News, Google News RSS, Mastodon API.
* **Role:** Listens to the Redis queue, deconstructs queries into semantic keywords, implements deep-scrape time-shifted variations, and deduplicates incoming data.

### 4. The Intelligence Layer (ML-Engine)
* **Runtime:** Python (FastAPI + Uvicorn)
* **AI Model:** Hugging Face `twitter-xlm-roberta-base-sentiment`
* **Role:** An isolated, batched inference server that utilizes PyTorch to score large arrays of raw text for emotional sentiment.

### 🗄️ Infrastructure
* **Message Broker:** Redis
* **Database:** PostgreSQL
* **Environment:** Docker / Codespaces

---

## 🚀 Local Development Setup

*(Note: Detailed deployment instructions will be added upon the v1.0 Launch)*

**Prerequisites:** Node.js (v18+), Python (3.12+), Docker (for Redis/Postgres).

1. **Start the Infrastructure:**
   Ensure you have a local Redis server running on port `6379` and a PostgreSQL database named `sentiment_db` running on port `5432`.

2. **Boot the ML-Engine (Terminal 1):**
   ```bash
   cd ml-engine
   python -m venv venv
   source venv/bin/activate
   pip install fastapi uvicorn transformers torch sentencepiece tiktoken protobuf
   uvicorn main:app --host 0.0.0.0 --port 8000

3. **Boot the Harvester (Terminal 2):**
   ```bash
   cd harvester
   python -m venv venv
   source venv/bin/activate
   pip install requests feedparser psycopg2-binary redis duckduckgo_search spacy keybert sentence-transformers
   python -m spacy download xx_ent_wiki_sm
   python worker.py

4. **Boot the API Gateway (Terminal 3):**
   ```bash
   cd backend
   npm install express cors redis pg dotenv
   node server.js

5. **Boot the React UI (Terminal 4):**
   ```bash
   cd frontend
   npm install
   npm run dev

## 🚀 Roadmap / Up Next

- [ ] **Dockerization:** Containerizing all 4 microservices into a single `docker-compose.yml` for 1-click deployments.
- [ ] **Cloud Deployment:** Migrating the `PostgreSQL` database to AWS RDS and the ML-Engine to a GPU-backed cloud instance.
- [ ] **Stress Testing:** Benchmarking the `Redis` queue with 1,000+ concurrent users.
