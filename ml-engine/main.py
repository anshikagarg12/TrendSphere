import torch
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List
from transformers import pipeline

app = FastAPI(title="Sentiment Inference Engine")

# Codespaces run on standard cloud CPUs. 
# If you eventually deploy this to a cloud instance with a GPU, it will automatically detect and use CUDA.
device = 0 if torch.cuda.is_available() else -1

print("Loading XLM-RoBERTa Multilingual model... (This will take a minute on the first run to download the weights)")

# 1. Load the MULTILINGUAL model into global memory
sentiment_pipeline = pipeline(
    "sentiment-analysis", 
    model="cardiffnlp/twitter-xlm-roberta-base-sentiment",
    tokenizer="cardiffnlp/twitter-xlm-roberta-base-sentiment",
    device=device,
    truncation=True,
    max_length=512 # Prevents crashes if a social media post exceeds the context window
)

# 2. Define strict API contracts
class TextBatch(BaseModel):
    texts: List[str]

class SentimentResult(BaseModel):
    label: str
    score: float

# 3. The Inference Endpoint
@app.post("/analyze-batch", response_model=List[SentimentResult])
async def analyze_batch(batch: TextBatch):
    if not batch.texts:
        raise HTTPException(status_code=400, detail="Empty text batch provided.")
    
    try:
        # THE SPEED HACK: Process 16 texts at the same time to drastically cut down wait time
        results = sentiment_pipeline(batch.texts, batch_size=16)
        
        # Standardize the output (XLM outputs lowercase 'positive', so we capitalize it)
        formatted_results = [
            SentimentResult(
                label=res['label'].capitalize(),
                score=round(res['score'], 4)
            ) for res in results
        ]
        
        return formatted_results

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Inference failed: {str(e)}")

# Health check endpoint for Docker/Kubernetes orchestration later
@app.get("/health")
async def health_check():
    return {"status": "healthy", "model": "loaded"}