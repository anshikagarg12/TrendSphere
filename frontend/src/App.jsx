import React, { useState, useEffect } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';

export default function App() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('idle'); 
  const [data, setData] = useState(null);
  const [source, setSource] = useState('');
  const [visibleCount, setVisibleCount] = useState(6);
  const [filter, setFilter] = useState('All');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [recentSearches, setRecentSearches] = useState([]);

  // Fetch Recent Searches on Initial Load
  useEffect(() => {
    const fetchRecent = async () => {
      try {
        const res = await fetch('/api/recent');
        const json = await res.json();
        setRecentSearches(json);
      } catch (e) { console.error(e); }
    };
    fetchRecent();
  }, []);

  // Background Sync Poller
  // Background Sync Poller
  useEffect(() => {
    let interval;
    if (status === 'success' && query) {
      interval = setInterval(async () => {
        try {
          const response = await fetch('/api/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            // THE FIX: Tell Node this is an active user wanting more data!
            body: JSON.stringify({ query: query, backgroundSync: true }) 
          });
          const result = await response.json();
          if (response.status === 200 && result.data) setData(result.data);
        } catch (e) { console.error(e); }
      }, 15000); // UI checks every 15s (Node will only trigger Python every 45s due to cooldown)
    }
    return () => clearInterval(interval);
  }, [status, query]);

  // Pass an isPolling argument that defaults to false
  const fetchSentiment = async (searchQuery, isPolling = false) => {
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Send the isPolling flag to the backend
        body: JSON.stringify({ query: searchQuery, isPolling: isPolling })
      });
      const result = await response.json();

      if (response.status === 200) {
        setData(result.data);
        setSource(result.source === 'cache' ? 'Database Cache' : 'Live Web Scrape');
        setStatus('success');
      } else if (response.status === 202) {
        // THE FIX: Next time it checks, tell the backend it IS a poll so it doesn't duplicate the job!
        setTimeout(() => fetchSentiment(searchQuery, true), 5000);
      } else {
        setStatus('error');
      }
    } catch (error) { setStatus('error'); }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query, forceRefresh: true }) 
      });
      setTimeout(() => setIsRefreshing(false), 2000);
    } catch (e) { setIsRefreshing(false); }
  };

  const handleVoiceInput = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return alert("Voice input not supported in this browser.");
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US'; 
    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event) => {
      setQuery(event.results[0][0].transcript);
      setIsListening(false);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const handleSearch = (e, explicitQuery = null) => {
    if (e) e.preventDefault();
    const targetQuery = explicitQuery || query;
    if (!targetQuery.trim()) return;
    
    setQuery(targetQuery);
    setStatus('loading');
    setData(null);
    setVisibleCount(6);
    setFilter('All');
    fetchSentiment(targetQuery);
  };

  // AI Strategic Suggestion Generator
  const generateInsight = () => {
    if (!data) return "";
    const pos = parseFloat(data.positive_pct);
    const neg = parseFloat(data.negative_pct);
    const neu = parseFloat(data.neutral_pct);

    if (pos > 50) return "Strategic Overview: The global sentiment is highly favorable. If you are considering an investment, travel, or action related to this topic, the current public consensus is deeply supportive. Risks appear minimal in the short term.";
    if (neg > 50) return "Strategic Overview: Caution advised. The discourse is predominantly negative or critical. Expect potential disruptions, high public dissatisfaction, or volatile conditions regarding this topic. Review the negative posts closely before proceeding.";
    if (neu > 50) return "Strategic Overview: The environment is highly factual and stable. There are no extreme emotional reactions pushing the narrative in either direction. Proceed with standard operational logic.";
    return "Strategic Overview: Opinion is heavily polarized and mixed. The environment is unpredictable, with strong arguments on both sides. Expect controversy or rapid shifts in public opinion.";
  };

  const chartData = data ? [
    { name: 'Positive', value: parseFloat(data.positive_pct), color: '#3b82f6' },
    { name: 'Neutral', value: parseFloat(data.neutral_pct), color: '#94a3b8' },
    { name: 'Negative', value: parseFloat(data.negative_pct), color: '#ffb2b7' }
  ] : [];

  return (
    <div className="bg-background text-on-surface min-h-screen font-body selection:bg-primary/30">
      
      <nav className="fixed top-0 w-full z-50 bg-[#020617]/70 backdrop-blur-xl flex justify-between items-center px-8 h-20 shadow-[0_24px_24px_-12px_rgba(0,0,0,0.4)]">
        <div className="flex items-center gap-8">
          <span className="text-2xl font-black tracking-tighter bg-gradient-to-br from-[#60a5fa] to-[#2563eb] bg-clip-text text-transparent">
            SentimentPulse
          </span>
        </div>
        <div className="ml-2 ring-2 ring-primary/20 rounded-full p-0.5">
          <img alt="User profile" className="w-8 h-8 rounded-full object-cover" src="https://api.dicebear.com/7.x/avataaars/svg?seed=Felix" />
        </div>
      </nav>

      <main className="pt-32 pb-20 px-4 md:px-8 max-w-7xl mx-auto space-y-12">
        
        {/* Search Hero Section */}
        <section className="max-w-3xl mx-auto text-center space-y-8">
          <div className="space-y-2">
            <h1 className="text-4xl md:text-5xl font-black tracking-tighter text-on-surface">The Luminous Observer</h1>
            <p className="text-on-surface-variant text-lg">Real-time emotional intelligence for the digital age.</p>
          </div>
          
          <form onSubmit={handleSearch} className="relative group">
            <div className="absolute -inset-1 bg-gradient-to-r from-primary/20 to-primary-container/20 rounded-full blur opacity-25 group-focus-within:opacity-100 transition duration-1000"></div>
            <div className="relative flex items-center p-1.5 bg-surface-container-high rounded-full shadow-2xl">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6 ml-4 text-on-surface-variant">
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
              </svg>
              <input 
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full bg-transparent border-none focus:outline-none text-on-surface placeholder:text-on-surface-variant/50 px-4 text-lg py-3" 
                placeholder={isListening ? "Listening..." : "e.g., Apple Vision Pro, TechCorp Merger..."} 
                type="text"
                disabled={status === 'loading' || isListening}
              />
              <button
                type="button"
                onClick={handleVoiceInput}
                className={`mr-2 p-2 rounded-full transition-colors ${isListening ? 'bg-red-500/20 text-red-500 animate-pulse' : 'hover:bg-surface-container-highest text-on-surface-variant'}`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" /></svg>
              </button>
              <button 
                type="submit"
                disabled={status === 'loading'}
                className="bg-gradient-to-br from-primary to-primary-container text-on-primary px-8 py-3 rounded-full font-bold hover:shadow-[0_0_20px_rgba(59,130,246,0.4)] disabled:opacity-50 transition-all duration-300"
              >
                {status === 'loading' ? 'Analyzing...' : 'Analyze'}
              </button>
            </div>
          </form>

          {/* Landing Page: Recent Searches Panel */}
          {status === 'idle' && recentSearches.length > 0 && (
            <div className="pt-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
              <p className="text-sm font-bold text-on-surface-variant mb-4 uppercase tracking-widest">Global Pulse</p>
              <div className="flex flex-wrap justify-center gap-3">
                {recentSearches.map((search, idx) => (
                  <button 
                    key={idx} 
                    onClick={() => handleSearch(null, search.search_query)}
                    className="flex items-center gap-2 px-4 py-2 rounded-full bg-surface-container-low hover:bg-surface-container-high transition-colors border border-surface-container-highest text-sm text-on-surface"
                  >
                    <span className="material-symbols-outlined text-[14px] text-primary">trending_up</span>
                    {search.search_query}
                    <div className="flex gap-1 ml-2">
                      <span className="w-2 h-2 rounded-full bg-primary" title="Positive"></span>
                      <span className="w-2 h-2 rounded-full bg-tertiary" title="Negative"></span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {status === 'loading' && (
             <div className="flex items-center justify-center gap-4 animate-pulse pt-4">
                <span className="text-sm font-medium text-primary bg-primary/10 px-4 py-2 rounded-full">Scraping global web & running AI inference...</span>
             </div>
          )}
        </section>

        {status === 'success' && data && (
          <div className="space-y-8 animate-in fade-in zoom-in duration-500">
            
            {/* NEW: AI Contextual Suggestion Card */}
            <div className="bg-gradient-to-r from-surface-container-low to-surface-container-high border border-primary/20 p-6 rounded-2xl flex items-start gap-4">
               <div className="bg-primary/20 p-3 rounded-full text-primary">
                 <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M12 18v-5.25m0 0a6.01 6.01 0 0 0 1.5-.189m-1.5.189a6.01 6.01 0 0 1-1.5-.189m3.75 7.478a12.06 12.06 0 0 1-4.5 0m3.75 2.383a14.406 14.406 0 0 1-3 0M14.25 18v-.192c0-.983.658-1.82 1.508-2.316a7.5 7.5 0 1 0-7.517 0c.85.496 1.509 1.333 1.509 2.316V18" /></svg>
               </div>
               <div>
                  <h3 className="text-lg font-bold text-on-surface mb-1">AI Contextual Insight</h3>
                  <p className="text-on-surface-variant leading-relaxed">{generateInsight()}</p>
               </div>
            </div>

            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="space-y-6">
                <div className="bg-surface-container-high p-6 rounded-xl space-y-2 group hover:translate-y-[-2px] transition-transform duration-300">
                  <span className="text-xs font-bold uppercase tracking-widest text-primary">Positive</span>
                  <div className="text-4xl font-black text-on-surface">{parseFloat(data.positive_pct).toFixed(1)}%</div>
                  <div className="w-full bg-surface-container-lowest h-1.5 rounded-full overflow-hidden">
                    <div className="bg-primary h-full rounded-full" style={{ width: `${data.positive_pct}%` }}></div>
                  </div>
                </div>

                <div className="bg-surface-container-high p-6 rounded-xl space-y-2 group hover:translate-y-[-2px] transition-transform duration-300">
                  <span className="text-xs font-bold uppercase tracking-widest text-secondary">Neutral</span>
                  <div className="text-4xl font-black text-on-surface">{parseFloat(data.neutral_pct).toFixed(1)}%</div>
                  <div className="w-full bg-surface-container-lowest h-1.5 rounded-full overflow-hidden">
                    <div className="bg-secondary h-full rounded-full" style={{ width: `${data.neutral_pct}%` }}></div>
                  </div>
                </div>

                <div className="bg-surface-container-high p-6 rounded-xl space-y-2 group hover:translate-y-[-2px] transition-transform duration-300">
                  <span className="text-xs font-bold uppercase tracking-widest text-tertiary">Negative</span>
                  <div className="text-4xl font-black text-on-surface">{parseFloat(data.negative_pct).toFixed(1)}%</div>
                  <div className="w-full bg-surface-container-lowest h-1.5 rounded-full overflow-hidden">
                    <div className="bg-tertiary h-full rounded-full" style={{ width: `${data.negative_pct}%` }}></div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-2 bg-surface-container-high rounded-xl p-8 flex flex-col min-h-[400px]">
                <div className="flex justify-between items-center mb-8">
                  <div>
                    <h2 className="text-xl font-bold text-on-surface">Sentiment Breakdown</h2>
                    <p className="text-sm text-primary flex items-center gap-2 mt-1">
                      <span className="relative flex h-2 w-2"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span><span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span></span>
                      Source: {source} (Analyzed {data.total_analyzed_posts} posts)
                    </p>
                  </div>
                </div>
                <div className="flex-grow w-full h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={chartData} cx="50%" cy="50%" innerRadius={80} outerRadius={120} paddingAngle={5} dataKey="value" stroke="none">
                        {chartData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', color: '#fff' }} itemStyle={{ color: '#fff' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>

            <section className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <h2 className="text-2xl font-bold text-on-surface flex items-center gap-3">
                  Live Scraped Headlines
                  <span className="bg-primary/10 text-primary text-[10px] px-2 py-0.5 rounded-full">Background Sync Active</span>
                </h2>
                <button onClick={handleRefresh} className="flex items-center justify-center gap-2 text-sm bg-surface-container-high hover:bg-surface-container-highest px-4 py-2 rounded-full transition-all text-primary border border-primary/20">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`}><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" /></svg>
                  {isRefreshing ? 'Syncing Deep Web...' : 'Reload Analytics'}
                </button>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-hide">
                {['All', 'Positive', 'Neutral', 'Negative'].map(f => (
                  <button key={f} onClick={() => { setFilter(f); setVisibleCount(6); }} className={`px-4 py-1.5 rounded-full text-sm font-bold transition-all ${filter === f ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'}`}>{f}</button>
                ))}
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.raw_posts && data.raw_posts.filter(post => filter === 'All' || post.sentiment === filter).slice(0, visibleCount).map((post, index) => (
                  <div key={index} className="bg-surface-container-low hover:bg-surface-container-high transition-colors p-6 rounded-xl flex gap-4 border border-transparent hover:border-primary/10">
                    <img alt="News Source" className="w-12 h-12 rounded-full ring-2 ring-surface-container-highest" src={`https://api.dicebear.com/7.x/identicon/svg?seed=${post.content.length + index}`} />
                    <div className="flex-grow space-y-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-bold text-on-surface leading-none">Global Source</p>
                          <p className="text-xs text-on-surface-variant">Live Data Scrape</p>
                        </div>
                        {post.sentiment === 'Positive' && <span className="bg-primary-container/20 text-primary text-[10px] font-black uppercase tracking-tighter px-2 py-1 rounded-full">Positive</span>}
                        {post.sentiment === 'Negative' && <span className="bg-error-container/20 text-tertiary text-[10px] font-black uppercase tracking-tighter px-2 py-1 rounded-full">Negative</span>}
                        {post.sentiment === 'Neutral' && <span className="bg-secondary-container/20 text-on-secondary-container text-[10px] font-black uppercase tracking-tighter px-2 py-1 rounded-full">Neutral</span>}
                      </div>
                      <p className="text-on-surface-variant leading-relaxed text-sm">{post.content}</p>
                    </div>
                  </div>
                ))}
              </div>

              {data.raw_posts && visibleCount < data.raw_posts.filter(p => filter === 'All' || p.sentiment === filter).length && (
                <div className="flex justify-center pt-4">
                  <button onClick={() => setVisibleCount(prev => prev + 6)} className="bg-surface-container-high hover:bg-surface-container-highest text-primary font-bold py-2 px-8 rounded-full border border-primary/20 transition-all active:scale-95">Load More Posts</button>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}