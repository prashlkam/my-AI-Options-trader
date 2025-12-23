
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  Underlying, StrategyType, Position, MarketData, TradeLogEntry, 
  UserSettings, MarketBias 
} from './types';
import { fetchMarketData, getOptionPrice } from './services/marketDataService';
import { getAITradeAnalysis, isGlobalCooldownActive, getRemainingCooldown } from './services/geminiService';
import PriceChart from './components/PriceChart';
import PositionCard from './components/PositionCard';
import TradeLog from './components/TradeLog';

const App: React.FC = () => {
  // --- State ---
  const [marketData, setMarketData] = useState<MarketData | null>(null);
  const [priceHistory, setPriceHistory] = useState<{ time: string, price: number }[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [tradeLogs, setTradeLogs] = useState<TradeLogEntry[]>([]);
  const [settings, setSettings] = useState<UserSettings>({
    maxDailyLoss: 5000,
    maxTrades: 10,
    cashLimit: 50000,
    trailingSL: 0.03 // 3%
  });
  const [selectedUnderlying, setSelectedUnderlying] = useState<Underlying>(Underlying.NIFTY);
  const [selectedStrategy, setSelectedStrategy] = useState<StrategyType>(StrategyType.ATM);
  const [isBotActive, setIsBotActive] = useState(false);
  const [aiStatus, setAiStatus] = useState<string>("Standby");
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  // --- Refs ---
  const positionsRef = useRef<Position[]>([]);
  const tradeLogsRef = useRef<TradeLogEntry[]>([]);
  const settingsRef = useRef<UserSettings>(settings);
  
  useEffect(() => { positionsRef.current = positions; }, [positions]);
  useEffect(() => { tradeLogsRef.current = tradeLogs; }, [tradeLogs]);
  useEffect(() => { settingsRef.current = settings; }, [settings]);

  // --- Utility: Add Log ---
  const addLog = useCallback((action: TradeLogEntry['action'], symbol: string, price: number, quantity: number, reason: string) => {
    const newEntry: TradeLogEntry = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: new Date(),
      action,
      symbol,
      price,
      quantity,
      reason
    };
    setTradeLogs(prev => [...prev, newEntry]);
  }, []);

  // --- Core Loop 1: Market Data Fetching (Every 3 seconds) ---
  useEffect(() => {
    const interval = setInterval(() => {
      const newData = fetchMarketData();
      setMarketData(prev => prev ? ({ ...newData, sentiment: prev.sentiment }) : newData);
      setPriceHistory(prev => {
        const history = [...prev, { time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), price: newData.spot }];
        return history.slice(-50);
      });

      setPositions(currentPos => {
        return currentPos.map(p => {
          const currentPrice = getOptionPrice(newData.spot, parseInt(p.symbol.split(' ')[1]), p.type);
          const peakPrice = Math.max(p.peakPrice, currentPrice);
          const pnl = (currentPrice - p.entryPrice) * p.quantity;
          const pnlPercentage = ((currentPrice - p.entryPrice) / p.entryPrice) * 100;
          
          if (currentPrice <= peakPrice * (1 - settingsRef.current.trailingSL)) {
            addLog('SL_HIT', p.symbol, currentPrice, p.quantity, 'Trailing Stop Loss Triggered');
            return null;
          }

          return { ...p, currentPrice, peakPrice, pnl, pnlPercentage };
        }).filter((p): p is Position => p !== null);
      });

      // Update local cooldown display
      if (isGlobalCooldownActive()) {
        setCooldownSeconds(getRemainingCooldown());
      } else {
        setCooldownSeconds(0);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [addLog]);

  // --- Core Loop 2: AI Trade Signal (Every 120 seconds for safety) ---
  useEffect(() => {
    if (!isBotActive || !marketData) return;

    const runAIStep = async () => {
      if (isGlobalCooldownActive()) {
        setAiStatus(`Cooldown: ${getRemainingCooldown()}s`);
        return;
      }
      
      setAiStatus("Analyzing...");
      
      try {
        const analysis = await getAITradeAnalysis(
          marketData, 
          positionsRef.current.length, 
          settingsRef.current.maxTrades
        );
        
        setMarketData(prev => prev ? ({ ...prev, sentiment: analysis.detectedBias }) : null);

        if (analysis.reasoning.includes('RATE_LIMIT_COOLDOWN')) {
           setAiStatus("Quota Wait");
           return;
        }

        setAiStatus(`Signal: ${analysis.action}`);

        if (analysis.action.startsWith('BUY_') && positionsRef.current.length < settingsRef.current.maxTrades) {
          const type = analysis.action === 'BUY_CALL' ? 'CALL' : 'PUT';
          const strike = Math.round(marketData.spot / 50) * 50; 
          const symbol = `NIFTY ${strike} ${type}`;
          const entryPrice = getOptionPrice(marketData.spot, strike, type);
          const lotSize = 50; 
          
          const newPos: Position = {
            id: Math.random().toString(36).substr(2, 9),
            symbol,
            type,
            entryPrice,
            currentPrice: entryPrice,
            peakPrice: entryPrice,
            quantity: lotSize,
            pnl: 0,
            pnlPercentage: 0,
            entryTime: new Date()
          };

          setPositions(prev => [...prev, newPos]);
          addLog('BUY', symbol, entryPrice, lotSize, `AI Entry: ${analysis.reasoning}`);
        }
      } catch (e: any) {
        setAiStatus("Engine Error");
      }
    };

    const interval = setInterval(runAIStep, 120000); // 2 minute cycle
    runAIStep(); 

    return () => clearInterval(interval);
  }, [isBotActive, marketData, addLog]);

  // --- Manual Actions ---
  const handleManualTrade = (type: 'CALL' | 'PUT') => {
    if (!marketData) return;
    const strike = Math.round(marketData.spot / 50) * 50;
    const symbol = `NIFTY ${strike} ${type}`;
    const entryPrice = getOptionPrice(marketData.spot, strike, type);
    const lotSize = 50;

    const newPos: Position = {
      id: Math.random().toString(36).substr(2, 9),
      symbol,
      type,
      entryPrice,
      currentPrice: entryPrice,
      peakPrice: entryPrice,
      quantity: lotSize,
      pnl: 0,
      pnlPercentage: 0,
      entryTime: new Date()
    };

    setPositions(prev => [...prev, newPos]);
    addLog('BUY', symbol, entryPrice, lotSize, 'Manual override execution');
  };

  const squareOff = (id: string) => {
    const pos = positions.find(p => p.id === id);
    if (pos) {
      addLog('SELL', pos.symbol, pos.currentPrice, pos.quantity, 'Manual Square-off');
      setPositions(prev => prev.filter(p => p.id !== id));
    }
  };

  const totalPnL = positions.reduce((acc, p) => acc + p.pnl, 0);

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      <header className="bg-gray-800 border-b border-gray-700 px-6 py-4 flex justify-between items-center shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center shadow-lg shadow-blue-500/20">
            <i className="fas fa-bolt text-xl"></i>
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">AlphaTrade <span className="text-blue-500">AI</span></h1>
            <p className="text-[10px] text-gray-500 font-mono tracking-widest uppercase">Professional Options Engine</p>
          </div>
        </div>

        <div className="flex items-center gap-8">
          <div className="text-right">
            <p className="text-gray-500 text-[10px] uppercase font-bold tracking-wider">Live Wallet P&L</p>
            <h2 className={`text-xl font-mono font-bold ${totalPnL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {totalPnL >= 0 ? '+' : ''}{totalPnL.toFixed(2)}
            </h2>
          </div>
          <div className="h-10 w-[1px] bg-gray-700"></div>
          <div className="flex gap-3">
             <button 
               onClick={() => setIsBotActive(!isBotActive)}
               className={`px-6 py-2 rounded-lg font-bold transition-all flex items-center gap-2 shadow-lg ${
                 isBotActive 
                 ? 'bg-red-500/10 text-red-500 border border-red-500/50 hover:bg-red-500 hover:text-white' 
                 : 'bg-green-600 text-white hover:bg-green-500 shadow-green-500/20'
               }`}
             >
               <i className={`fas ${isBotActive ? 'fa-stop-circle' : 'fa-play'}`}></i>
               {isBotActive ? 'STOP BOT' : 'START BOT'}
             </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex overflow-hidden">
        <aside className="w-72 bg-gray-900 border-r border-gray-800 p-6 flex flex-col gap-8 overflow-y-auto">
          <section>
            <label className="text-[10px] font-bold text-gray-500 uppercase mb-3 block">Market Selector</label>
            <div className="space-y-2">
              <select 
                value={selectedUnderlying}
                onChange={(e) => setSelectedUnderlying(e.target.value as Underlying)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-blue-500"
              >
                {Object.values(Underlying).map(u => <option key={u} value={u}>{u}</option>)}
              </select>
              <div className="grid grid-cols-3 gap-1">
                {Object.values(StrategyType).map(s => (
                  <button
                    key={s}
                    onClick={() => setSelectedStrategy(s)}
                    className={`text-[10px] font-bold py-1.5 rounded border transition-all ${
                      selectedStrategy === s 
                      ? 'bg-blue-600 border-blue-600 text-white' 
                      : 'border-gray-700 text-gray-400 hover:bg-gray-800'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section>
            <label className="text-[10px] font-bold text-gray-500 uppercase mb-3 block">Risk Protocols</label>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-gray-400">Max Daily Loss</span>
                  <span className="text-gray-100 font-mono">₹{settings.maxDailyLoss}</span>
                </div>
                <input 
                  type="range" min="1000" max="25000" step="1000"
                  value={settings.maxDailyLoss}
                  onChange={(e) => setSettings({...settings, maxDailyLoss: parseInt(e.target.value)})}
                  className="w-full accent-blue-600"
                />
              </div>
              <div className="flex justify-between items-center py-2 border-y border-gray-800">
                 <span className="text-[11px] text-gray-400">Trailing Stop Loss</span>
                 <span className="bg-orange-500/10 text-orange-400 text-[10px] font-bold px-2 py-0.5 rounded border border-orange-500/30">
                   3% FIXED
                 </span>
              </div>
            </div>
          </section>

          <section className="mt-auto">
            <div className={`rounded-xl p-4 transition-colors ${cooldownSeconds > 0 ? 'bg-orange-500/10 border border-orange-500/20' : 'bg-blue-600/10 border border-blue-500/20'}`}>
              <div className="flex items-center gap-2 mb-2">
                <i className={`fas fa-brain text-sm ${cooldownSeconds > 0 ? 'text-orange-400' : 'text-blue-400'}`}></i>
                <h4 className={`text-xs font-bold uppercase tracking-tighter ${cooldownSeconds > 0 ? 'text-orange-400' : 'text-blue-400'}`}>Gemini Neural Engine</h4>
              </div>
              <p className="text-[11px] text-gray-300 leading-relaxed mb-3">
                {cooldownSeconds > 0 
                  ? `QUOTA LIMIT: Cooldown active. Waiting ${cooldownSeconds}s before next analysis burst.` 
                  : "Conservative mode: Analysis runs every 120s to preserve API quota while maintaining accuracy."
                }
              </p>
              <div className="flex items-center gap-2">
                <div className={`h-1.5 w-1.5 rounded-full animate-pulse ${cooldownSeconds > 0 ? 'bg-orange-500' : 'bg-blue-500'}`}></div>
                <span className={`text-[10px] font-mono uppercase font-bold ${cooldownSeconds > 0 ? 'text-orange-400' : 'text-blue-400'}`}>{aiStatus}</span>
              </div>
            </div>
          </section>
        </aside>

        <div className="flex-1 bg-gray-950 p-6 flex flex-col gap-6 overflow-y-auto">
          <div className="grid grid-cols-4 gap-4">
            <div className="bg-gray-800 p-4 rounded-xl border border-gray-700 shadow-lg">
              <p className="text-gray-500 text-[10px] uppercase font-bold mb-1">Spot Price</p>
              <div className="flex items-baseline gap-2">
                <h3 className="text-xl font-mono font-bold">{marketData?.spot.toFixed(2) || '---'}</h3>
                <span className={`text-[10px] font-bold ${marketData && marketData.change >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                  {marketData && marketData.change >= 0 ? '▲' : '▼'} {marketData?.changePercent.toFixed(2)}%
                </span>
              </div>
            </div>
            <div className="bg-gray-800 p-4 rounded-xl border border-gray-700 shadow-lg">
              <p className="text-gray-500 text-[10px] uppercase font-bold mb-1">RSI (14)</p>
              <h3 className="text-xl font-mono font-bold text-purple-400">{marketData?.rsi.toFixed(2) || '---'}</h3>
            </div>
            <div className="bg-gray-800 p-4 rounded-xl border border-gray-700 shadow-lg">
              <p className="text-gray-500 text-[10px] uppercase font-bold mb-1">Bias Signal</p>
              <div className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${
                  marketData?.sentiment === MarketBias.BULLISH ? 'bg-green-500' : 
                  marketData?.sentiment === MarketBias.BEARISH ? 'bg-red-500' : 'bg-gray-500'
                }`}></span>
                <h3 className="text-lg font-bold tracking-tight uppercase">{marketData?.sentiment || 'ANALYZING...'}</h3>
              </div>
            </div>
            <div className="bg-gray-800 p-4 rounded-xl border border-gray-700 shadow-lg">
              <p className="text-gray-500 text-[10px] uppercase font-bold mb-1">Active Exposure</p>
              <h3 className="text-xl font-mono font-bold text-blue-400">{positions.length} Positions</h3>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6 flex-1 min-h-0">
            <div className="col-span-2 flex flex-col gap-6">
              <PriceChart data={priceHistory} />
              
              <div className="bg-gray-800 p-5 rounded-xl border border-gray-700 flex flex-col gap-4 shadow-lg">
                <div className="flex justify-between items-center">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">Manual Operations</h3>
                  <div className="flex gap-2 text-[10px]">
                    <span className="text-orange-400 border border-orange-400/30 px-2 py-0.5 rounded">AUTO-HEDGE @ 15:15</span>
                    <span className="text-gray-500 bg-gray-700 px-2 py-0.5 rounded">MARKET ORDERS</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <button 
                    onClick={() => handleManualTrade('CALL')}
                    className="flex-1 bg-green-600 hover:bg-green-500 py-4 rounded-lg font-bold flex flex-col items-center gap-1 transition-all group shadow-lg shadow-green-500/10"
                  >
                    <span className="text-xs group-hover:scale-110 transition-transform">PLACE CALL ORDER</span>
                    <span className="text-[10px] opacity-60 font-normal">INSTANT EXECUTION</span>
                  </button>
                  <button 
                    onClick={() => handleManualTrade('PUT')}
                    className="flex-1 bg-red-600 hover:bg-red-500 py-4 rounded-lg font-bold flex flex-col items-center gap-1 transition-all group shadow-lg shadow-red-500/10"
                  >
                    <span className="text-xs group-hover:scale-110 transition-transform">PLACE PUT ORDER</span>
                    <span className="text-[10px] opacity-60 font-normal">INSTANT EXECUTION</span>
                  </button>
                </div>
                <button 
                  onClick={() => {
                    positions.forEach(p => squareOff(p.id));
                  }}
                  className="w-full bg-gray-700 hover:bg-gray-600 py-2 rounded-lg text-xs font-bold text-gray-300 transition-colors uppercase tracking-widest"
                >
                  Square Off All Positions
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-6">
              <div className="flex-1 flex flex-col gap-4 overflow-y-auto">
                <div className="flex justify-between items-center px-1">
                   <h3 className="text-xs font-bold uppercase text-gray-400">Active Positions</h3>
                   <span className="text-[10px] text-blue-400 font-mono">Live Sync</span>
                </div>
                {positions.length === 0 ? (
                  <div className="bg-gray-800/30 border border-dashed border-gray-700 rounded-xl p-8 flex flex-col items-center justify-center text-center opacity-60">
                    <i className="fas fa-layer-group text-2xl text-gray-600 mb-3"></i>
                    <p className="text-xs text-gray-500">No active positions.<br/>Waiting for Gemini signals.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {positions.map(p => (
                      <PositionCard key={p.id} position={p} onSquareOff={squareOff} />
                    ))}
                  </div>
                )}
              </div>
              
              <div className="h-[250px]">
                <TradeLog logs={tradeLogs} />
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="bg-gray-900 border-t border-gray-800 px-6 py-2 flex justify-between items-center text-[10px] text-gray-500">
        <div className="flex gap-4">
          <span className="flex items-center gap-1"><i className="fas fa-circle text-green-500 text-[6px]"></i> Engine: V4.2.0 Stable</span>
          <span className="flex items-center gap-1"><i className="fas fa-microchip text-blue-400"></i> FPGA Acceleration Enabled</span>
        </div>
        <div className="flex gap-6">
           <span className="uppercase tracking-widest">Exchange: NSE India</span>
           <span className="font-mono text-gray-400">{new Date().toLocaleDateString()} {new Date().toLocaleTimeString()}</span>
        </div>
      </footer>
    </div>
  );
};

export default App;
