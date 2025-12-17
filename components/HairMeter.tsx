import React from 'react';
import { HairStats } from '../types';

interface HairMeterProps {
  stats: HairStats;
}

export const HairMeter: React.FC<HairMeterProps> = ({ stats }) => {
  // Calculate rotation for needle: 0 to 180 degrees
  // Rating 1 = 0deg, Rating 10 = 180deg
  const rotation = ((stats.rating - 1) / 9) * 180;

  // Color based on rating
  const getColor = (r: number) => {
    if (r < 4) return 'text-red-500';
    if (r < 8) return 'text-yellow-500';
    return 'text-green-500';
  };

  const getBgColor = (r: number) => {
      if (r < 4) return 'bg-red-100 border-red-400';
      if (r < 8) return 'bg-yellow-100 border-yellow-400';
      return 'bg-green-100 border-green-400';
  };

  return (
    <div className={`relative p-6 rounded-2xl border-4 ${getBgColor(stats.rating)} shadow-xl flex flex-col items-center transition-all duration-500`}>
      <h3 className="text-xl font-black uppercase tracking-widest text-gray-700 mb-2">Fab-o-Meter</h3>
      
      {/* Gauge Background */}
      <div className="relative w-48 h-24 overflow-hidden mb-4">
        <div className="absolute top-0 left-0 w-48 h-48 rounded-full border-[20px] border-gray-200 box-border"></div>
        <div className="absolute top-0 left-0 w-48 h-48 rounded-full border-[20px] border-transparent border-t-red-500 border-r-yellow-400 border-l-transparent transform -rotate-45" style={{clipPath: 'polygon(50% 50%, 0 0, 100% 0)'}}></div>
         {/* We can do a simpler CSS gauge with conic gradient but let's keep it simple SVG or CSS transforms */}
         <div className="absolute w-full h-full flex justify-center items-end">
            <div className="w-44 h-44 rounded-full border-[15px] border-gray-300 border-b-0 border-l-0 border-r-0 transform rotate-45 border-t-transparent"
                style={{
                    background: `conic-gradient(from 180deg at 50% 100%, #ef4444 0deg, #eab308 90deg, #22c55e 180deg)`
                }}
            ></div>
             {/* Mask to make it an arc */}
            <div className="absolute w-28 h-28 bg-white rounded-full bottom-0 translate-y-1/2"></div>
         </div>
         
         {/* Needle */}
         <div 
            className="absolute bottom-0 left-1/2 w-1 h-24 bg-gray-800 origin-bottom transition-transform duration-700 ease-out"
            style={{ transform: `translateX(-50%) rotate(${rotation - 90}deg)` }}
         >
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-4 h-4 bg-gray-800 rounded-full"></div>
         </div>
      </div>

      <div className={`text-5xl font-extrabold ${getColor(stats.rating)} mb-2`}>
        {stats.rating}/10
      </div>
      
      <div className="text-center">
        <div className="text-sm font-bold text-gray-500 uppercase">Current Vibe</div>
        <div className="text-xl font-bold text-purple-600">{stats.vibe}</div>
      </div>
      
      <div className="mt-4 p-3 bg-white/60 rounded-lg w-full text-center italic text-gray-700 border border-gray-200">
        "{stats.critique}"
      </div>
    </div>
  );
};
