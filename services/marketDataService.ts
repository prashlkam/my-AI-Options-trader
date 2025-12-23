
import { MarketData, MarketBias } from "../types";

let currentPrice = 22450.50;
let trend = 0.5; // Upward trend

const NEWS_POOL = [
  "US Fed signals potential rate cuts by year-end.",
  "India Manufacturing PMI hits 16-year high.",
  "Global tech stocks rally on AI earnings beat.",
  "Crude oil prices surge amid Middle East tensions.",
  "FII net selling observed in last 3 trading sessions.",
  "Reliance Q4 results beat street estimates.",
  "Nifty sustains support at 22,000 level."
];

export const fetchMarketData = (): MarketData => {
  // Simulate price volatility
  const volatility = (Math.random() - 0.5) * 15;
  currentPrice += volatility + trend;
  
  const rsi = 45 + (Math.random() * 25);
  const ema20 = currentPrice - (Math.random() * 50);
  const vwap = currentPrice - (Math.random() * 20);
  
  const news = [
    NEWS_POOL[Math.floor(Math.random() * NEWS_POOL.length)],
    NEWS_POOL[Math.floor(Math.random() * NEWS_POOL.length)]
  ];

  return {
    spot: parseFloat(currentPrice.toFixed(2)),
    change: parseFloat((volatility + trend).toFixed(2)),
    changePercent: parseFloat(((volatility + trend) / currentPrice * 100).toFixed(2)),
    rsi: parseFloat(rsi.toFixed(2)),
    ema20: parseFloat(ema20.toFixed(2)),
    vwap: parseFloat(vwap.toFixed(2)),
    sentiment: MarketBias.NEUTRAL, // Will be updated by AI
    news
  };
};

export const getOptionPrice = (spot: number, strike: number, type: 'CALL' | 'PUT'): number => {
  const intrinsic = type === 'CALL' ? Math.max(0, spot - strike) : Math.max(0, strike - spot);
  const extrinsic = 150 + (Math.random() * 20); // Time value simulation
  return parseFloat((intrinsic + extrinsic).toFixed(2));
};
