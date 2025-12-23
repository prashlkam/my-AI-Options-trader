
export enum StrategyType {
  ATM = 'ATM',
  ITM = 'ITM',
  OTM = 'OTM'
}

export enum Underlying {
  NIFTY = 'NIFTY 50',
  BANKNIFTY = 'BANK NIFTY'
}

export enum MarketBias {
  BULLISH = 'BULLISH',
  BEARISH = 'BEARISH',
  NEUTRAL = 'NEUTRAL'
}

export interface Position {
  id: string;
  symbol: string;
  type: 'CALL' | 'PUT';
  entryPrice: number;
  currentPrice: number;
  peakPrice: number;
  quantity: number;
  pnl: number;
  pnlPercentage: number;
  entryTime: Date;
  isHedged?: boolean;
}

export interface MarketData {
  spot: number;
  change: number;
  changePercent: number;
  rsi: number;
  ema20: number;
  vwap: number;
  sentiment: MarketBias;
  news: string[];
}

export interface TradeLogEntry {
  id: string;
  timestamp: Date;
  action: 'BUY' | 'SELL' | 'HEDGE' | 'SL_HIT';
  symbol: string;
  price: number;
  quantity: number;
  reason: string;
}

export interface UserSettings {
  maxDailyLoss: number;
  maxTrades: number;
  cashLimit: number;
  trailingSL: number;
}
