
import { GoogleGenAI, Type, GenerateContentResponse } from "@google/genai";
import { MarketData, MarketBias } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export interface TradeSignal {
  action: 'BUY_CALL' | 'BUY_PUT' | 'HOLD' | 'WAIT';
  confidence: number;
  reasoning: string;
  detectedBias: MarketBias;
}

// Global state for rate limiting
let globalCooldownUntil = 0;
let lastRequestTimestamp = 0;
const MINIMUM_REQUEST_INTERVAL = 45000; // 45 seconds base interval

/**
 * Checks if we are currently in a global cooldown period.
 */
export const isGlobalCooldownActive = () => Date.now() < globalCooldownUntil;
export const getRemainingCooldown = () => Math.max(0, Math.ceil((globalCooldownUntil - Date.now()) / 1000));

/**
 * Generic retry wrapper with conservative exponential backoff.
 */
async function withRetry<T>(fn: () => Promise<T>, retries = 1, delay = 10000): Promise<T> {
  const now = Date.now();
  
  // 1. Check Global Cooldown
  if (now < globalCooldownUntil) {
    throw new Error(`QUOTA_EXHAUSTED: Global cooldown active for ${getRemainingCooldown()}s`);
  }

  // 2. enforce minimum interval between any successful calls
  if (now - lastRequestTimestamp < MINIMUM_REQUEST_INTERVAL) {
    const waitTime = MINIMUM_REQUEST_INTERVAL - (now - lastRequestTimestamp);
    await new Promise(resolve => setTimeout(resolve, waitTime));
  }

  try {
    const result = await fn();
    lastRequestTimestamp = Date.now();
    return result;
  } catch (error: any) {
    const errorMsg = error?.message || "";
    const isRateLimit = errorMsg.includes('429') || 
                        error?.status === 429 || 
                        error?.code === 429 || 
                        errorMsg.toLowerCase().includes('quota') ||
                        errorMsg.includes('RESOURCE_EXHAUSTED');
    
    if (isRateLimit) {
      // Set a significant global cooldown on first 429
      globalCooldownUntil = Date.now() + 120000; // 2 minute mandatory pause
      console.warn(`Rate limit hit (429/Quota). Global cooldown set for 120s.`);
      
      if (retries > 0) {
        await new Promise(resolve => setTimeout(resolve, delay));
        return withRetry(fn, retries - 1, delay * 2);
      }
    }
    throw error;
  }
}

/**
 * Merged function to get both Market Bias and Trade Signal.
 */
export const getAITradeAnalysis = async (
  marketData: MarketData, 
  openPositions: number,
  maxTrades: number
): Promise<TradeSignal> => {
  const prompt = `
    Analyze Indian Market (NIFTY 50).
    Spot: ${marketData.spot}, RSI: ${marketData.rsi}, EMA20: ${marketData.ema20}, VWAP: ${marketData.vwap}.
    Open Trades: ${openPositions}/${maxTrades}.
    Headlines: ${marketData.news.join(' | ')}
    
    Tasks: 
    1. Bias (BULLISH, BEARISH, NEUTRAL). 
    2. Action (BUY_CALL, BUY_PUT, HOLD, WAIT). 
    3. Reasoning.
    
    Respond strictly in JSON.
  `;

  try {
    const response: GenerateContentResponse = await withRetry(() => ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedBias: { type: Type.STRING, enum: ['BULLISH', 'BEARISH', 'NEUTRAL'] },
            action: { type: Type.STRING, enum: ['BUY_CALL', 'BUY_PUT', 'HOLD', 'WAIT'] },
            confidence: { type: Type.NUMBER },
            reasoning: { type: Type.STRING }
          },
          required: ["detectedBias", "action", "confidence", "reasoning"]
        }
      }
    }));

    const text = response.text || '';
    return JSON.parse(text);
  } catch (error: any) {
    console.error("Gemini Analysis Error:", error);
    const errorMsg = error?.message || "";
    if (errorMsg.includes('QUOTA_EXHAUSTED') || errorMsg.includes('429')) {
      return { 
        action: 'WAIT', 
        confidence: 0, 
        reasoning: `RATE_LIMIT_COOLDOWN: ${getRemainingCooldown()}s remaining.`,
        detectedBias: MarketBias.NEUTRAL
      };
    }
    return { 
      action: 'WAIT', 
      confidence: 0, 
      reasoning: 'API Communication Error',
      detectedBias: MarketBias.NEUTRAL
    };
  }
};

export const getMarketBias = async (news: string[]): Promise<MarketBias> => MarketBias.NEUTRAL;
export const getAITradeSignal = getAITradeAnalysis;
