import React, { useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';

// --- Mock Data for the Social Feed ---
// (In a real production app, the Python backend would send these over with the API response!)
const MOCK_POSTS = [
  { id: 1, name: 'Alex Mercer', handle: '@amercer_tech', time: '2m ago', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Alex', content: "The UI on the new update is lightyears ahead of anything I've tried. Genuinely feels like the future is here today.", sentiment: 'Positive', likes: '1.2k', comments: '84' },
  { id: 2, name: 'Sarah Chen', handle: '@sarah_designs', time: '15m ago', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah', content: "Is it just me or is the battery life absolutely abysmal now? My device barely lasts 4 hours. #TechUpdate #Fail", sentiment: 'Negative', likes: '432', comments: '156' },
  { id: 3, name: 'Jordan King', handle: '@j_king_data', time: '1h ago', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Jordan', content: "The news is interesting. Markets haven't really reacted yet, but looking at the fundamentals it could go either way.", sentiment: 'Neutral', likes: '89', comments: '12' },
];

export default function App() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle', 'loading', 'success', 'error'
  const [data, setData] = useState(null);
  const [source, setSource] = useState('');
  const [visibleCount, setVisibleCount] = useState(6);

  const fetchSentiment = async (searchQuery) => {
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery })
      });
      
      const result = await response.json();

      if (response.status === 200) {
        setData(result.data);
        setSource(result.source === 'cache' ? 'Database Cache' : 'Live Web Scrape');
        setStatus('success');
      } else if (response.status === 202) {
        setTimeout(() => fetchSentiment(searchQuery), 5000);
      } else {
        setStatus('error');
      }
    } catch (error) {
      console.error("API Error:", error);
      setStatus('error');
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    
    setStatus('loading');
    setData(null);
    setVisibleCount(6);
    fetchSentiment(query);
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
              <span className="material-symbols-outlined ml-4 text-on-surface-variant">search</span>
              <input 
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full bg-transparent border-none focus:outline-none text-on-surface placeholder:text-on-surface-variant/50 px-4 text-lg py-3" 
                placeholder="e.g., Apple Vision Pro, TechCorp Merger..." 
                type="text"
                disabled={status === 'loading'}
              />
              <button 
                type="submit"
                disabled={status === 'loading'}
                className="bg-gradient-to-br from-primary to-primary-container text-on-primary px-8 py-3 rounded-full font-bold hover:shadow-[0_0_20px_rgba(59,130,246,0.4)] disabled:opacity-50 transition-all duration-300"
              >
                {status === 'loading' ? 'Analyzing...' : 'Analyze'}
              </button>
            </div>
          </form>

          {/* Loading State */}
          {status === 'loading' && (
             <div className="flex items-center justify-center gap-4 animate-pulse">
                <span className="text-sm font-medium text-primary bg-primary/10 px-4 py-2 rounded-full">
                  Scraping web & running AI inference...
                </span>
             </div>
          )}

          {/* Error State */}
          {status === 'error' && (
             <div className="flex items-center justify-center gap-4">
                <span className="text-sm font-medium text-[#ffb2b7] bg-[#ffb2b7]/10 px-4 py-2 rounded-full border border-[#ffb2b7]/20">
                  ⚠️ Connection Error: Is your Node.js backend running? Check the terminal!
                </span>
             </div>
          )}
        </section>

        {/* Dashboard & Feed - Shows on Success */}
        {status === 'success' && data && (
          <div className="space-y-12 animate-in fade-in zoom-in duration-500">
            
            {/* Top Row: Metrics and Chart */}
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
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                      </span>
                      Source: {source} (Analyzed {data.total_analyzed_posts} posts)
                    </p>
                  </div>
                </div>
                
                <div className="flex-grow w-full h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={chartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={80}
                        outerRadius={120}
                        paddingAngle={5}
                        dataKey="value"
                        stroke="none"
                      >
                        {chartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', color: '#fff' }}
                        itemStyle={{ color: '#fff' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>

            {/* Bottom Row: REAL Live Social Feed */}
            <section className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-on-surface flex items-center gap-3">
                  Live Scraped Headlines
                  <span className="bg-primary/10 text-primary text-[10px] px-2 py-0.5 rounded-full">Real-Time Data</span>
                </h2>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Use .slice() to only show the visibleCount number of posts */}
                {data.raw_posts && data.raw_posts.slice(0, visibleCount).map((post, index) => (
                  <div key={index} className="bg-surface-container-low hover:bg-surface-container-high transition-colors p-6 rounded-xl flex gap-4 border border-transparent hover:border-primary/10">
                    <img alt="News Source" className="w-12 h-12 rounded-full ring-2 ring-surface-container-highest" src={`https://api.dicebear.com/7.x/identicon/svg?seed=${post.content.length}`} />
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

              {/* View More Button - Only shows if there are more posts to load */}
              {data.raw_posts && visibleCount < data.raw_posts.length && (
                <div className="flex justify-center pt-4">
                  <button 
                    onClick={() => setVisibleCount(prev => prev + 6)}
                    className="bg-surface-container-high hover:bg-surface-container-highest text-primary font-bold py-2 px-8 rounded-full border border-primary/20 transition-all active:scale-95"
                  >
                    Load More Posts
                  </button>
                </div>
              )}
            </section>

          </div>
        )}
      </main>
    </div>
  );
}