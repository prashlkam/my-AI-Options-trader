
import React from 'react';
import { TradeLogEntry } from '../types';

interface TradeLogProps {
  logs: TradeLogEntry[];
}

const TradeLog: React.FC<TradeLogProps> = ({ logs }) => {
  return (
    <div className="bg-gray-800 rounded-xl border border-gray-700 h-full flex flex-col shadow-lg">
      <div className="px-4 py-3 border-b border-gray-700 flex justify-between items-center">
        <h3 className="font-semibold text-sm flex items-center gap-2">
          <i className="fas fa-history text-blue-400"></i> Trade Activity
        </h3>
        <span className="text-[10px] text-gray-500">{logs.length} entries</span>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
        {logs.length === 0 ? (
          <div className="h-full flex flex-center items-center justify-center text-gray-500 text-xs italic">
            No trades executed yet.
          </div>
        ) : (
          logs.slice().reverse().map((log) => (
            <div key={log.id} className="flex gap-3 text-[11px] items-start border-l-2 border-gray-700 pl-3 py-1">
              <div className="text-gray-500 font-mono w-16">
                {log.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </div>
              <div className="flex-1">
                <span className={`font-bold mr-2 ${
                  log.action === 'BUY' ? 'text-green-400' : 
                  log.action === 'SELL' ? 'text-red-400' : 
                  log.action === 'SL_HIT' ? 'text-orange-500' : 'text-blue-400'
                }`}>
                  {log.action}
                </span>
                <span className="text-gray-300">{log.symbol} @ {log.price.toFixed(2)}</span>
                <p className="text-gray-500 mt-0.5">{log.reason}</p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default TradeLog;
