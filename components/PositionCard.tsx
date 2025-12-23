
import React from 'react';
import { Position } from '../types';

interface PositionCardProps {
  position: Position;
  onSquareOff: (id: string) => void;
}

const PositionCard: React.FC<PositionCardProps> = ({ position, onSquareOff }) => {
  const isPositive = position.pnl >= 0;

  return (
    <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden shadow-xl transition-all hover:border-blue-500/50">
      <div className="px-4 py-3 bg-gray-700/50 flex justify-between items-center border-b border-gray-700">
        <div className="flex items-center gap-2">
          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${position.type === 'CALL' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
            {position.type}
          </span>
          <span className="font-mono text-sm font-semibold">{position.symbol}</span>
        </div>
        <button 
          onClick={() => onSquareOff(position.id)}
          className="text-gray-400 hover:text-white transition-colors"
        >
          <i className="fas fa-times-circle"></i>
        </button>
      </div>
      
      <div className="p-4 space-y-3">
        <div className="flex justify-between items-end">
          <div>
            <p className="text-gray-500 text-xs mb-1 uppercase tracking-tighter">Current P&L</p>
            <h3 className={`text-2xl font-bold font-mono ${isPositive ? 'text-green-400' : 'text-red-400'}`}>
              {isPositive ? '+' : ''}{position.pnl.toFixed(2)}
            </h3>
          </div>
          <div className="text-right">
            <span className={`text-sm font-semibold ${isPositive ? 'text-green-500' : 'text-red-500'}`}>
              {position.pnlPercentage.toFixed(2)}%
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 pt-2 border-t border-gray-700/50">
          <div>
            <p className="text-gray-500 text-[10px] uppercase">Entry Price</p>
            <p className="text-sm font-mono">{position.entryPrice.toFixed(2)}</p>
          </div>
          <div>
            <p className="text-gray-500 text-[10px] uppercase text-right">Trailing SL (3%)</p>
            <p className="text-sm font-mono text-right text-orange-400">
              {(position.peakPrice * 0.97).toFixed(2)}
            </p>
          </div>
        </div>

        <div className="w-full bg-gray-900 h-1.5 rounded-full mt-2 overflow-hidden">
            <div 
              className={`h-full transition-all duration-500 ${isPositive ? 'bg-green-500' : 'bg-red-500'}`}
              style={{ width: `${Math.min(Math.max(50 + (position.pnlPercentage * 2), 0), 100)}%` }}
            />
        </div>
      </div>
    </div>
  );
};

export default PositionCard;
