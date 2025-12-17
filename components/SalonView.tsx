import React, { useEffect, useState } from 'react';
import { useLiveStylist } from '../hooks/useLiveStylist';
import { StylistState } from '../types';
import { HairMeter } from './HairMeter';
import { Play, Square, Mic, MicOff, Camera, Crosshair } from 'lucide-react';

export const SalonView: React.FC = () => {
  const { 
    connect, 
    disconnect, 
    status, 
    hairStats, 
    isTalking, 
    videoRef, 
    canvasRef,
    logs,
    triggerFocusPoint
  } = useLiveStylist();

  const [clickMarker, setClickMarker] = useState<{x: number, y: number} | null>(null);

  // Auto-scroll logs
  const logsContainerRef = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (logsContainerRef.current) {
      logsContainerRef.current.scrollTop = logsContainerRef.current.scrollHeight;
    }
  }, [logs]);

  const handleVideoClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (status !== StylistState.CONNECTED) return;
    
    const rect = e.currentTarget.getBoundingClientRect();
    const visualX = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    
    // IMPORTANT: The video is visually mirrored (scale-x-[-1]), so we must flip the X coordinate
    // to match the raw camera frame that the model sees.
    const frameX = 1 - visualX;

    // Trigger logic
    triggerFocusPoint(frameX, y);
    
    // Show visual marker at the CLICKED location (visualX), not the frame location
    setClickMarker({ x: visualX, y });
    
    // Hide marker after animation
    setTimeout(() => {
      setClickMarker(null);
    }, 4000);
  };

  return (
    <div className="max-w-6xl mx-auto p-4 h-screen flex flex-col md:flex-row gap-6">
      
      {/* Left Column: Visuals & Camera */}
      <div className="flex-1 flex flex-col gap-4">
        
        {/* Camera "Mirror" Frame */}
        <div 
            className={`relative bg-black rounded-3xl overflow-hidden shadow-2xl aspect-[4/3] border-8 border-pink-400 group ${status === StylistState.CONNECTED ? 'cursor-crosshair' : ''}`}
            onClick={handleVideoClick}
        >
          <video 
            ref={videoRef} 
            className={`w-full h-full object-cover transform scale-x-[-1] ${status === StylistState.CONNECTED ? 'opacity-100' : 'opacity-50'}`} 
            muted 
            playsInline 
          />
          {/* Hidden Canvas for processing */}
          <canvas ref={canvasRef} className="hidden" />
          
          {/* Overlay Status */}
          <div className="absolute top-4 left-4 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 pointer-events-none">
            <div className={`w-2 h-2 rounded-full ${status === StylistState.CONNECTED ? 'bg-green-400 animate-pulse' : 'bg-red-400'}`}></div>
            {status}
          </div>

          {/* Fabio Avatar Overlay (When Talking) */}
          {isTalking && (
             <div className="absolute bottom-4 right-4 bg-purple-600 text-white px-4 py-2 rounded-full rounded-br-none shadow-lg animate-bounce pointer-events-none">
                Fabio is speaking... 🗣️
             </div>
          )}
          
          {/* Click Marker (The Visual Feedback for User) */}
          {clickMarker && (
            <>
               <div 
                  className="absolute w-16 h-16 border-4 border-cyan-400 rounded-full animate-ping pointer-events-none transform -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${clickMarker.x * 100}%`, top: `${clickMarker.y * 100}%` }}
               />
               <div 
                  className="absolute w-12 h-12 border-2 border-cyan-200 rounded-full pointer-events-none transform -translate-x-1/2 -translate-y-1/2 flex items-center justify-center bg-cyan-400/20 backdrop-blur-sm"
                  style={{ left: `${clickMarker.x * 100}%`, top: `${clickMarker.y * 100}%` }}
               >
                  <div className="w-1 h-1 bg-cyan-400 rounded-full shadow-[0_0_10px_cyan]" />
                  <div className="absolute -top-8 bg-cyan-500 text-white text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider shadow-lg">
                    Scanning Area
                  </div>
               </div>
            </>
          )}

          {status === StylistState.IDLE && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <button 
                onClick={(e) => { e.stopPropagation(); connect(); }}
                className="bg-pink-500 hover:bg-pink-600 text-white font-bold py-4 px-8 rounded-full shadow-xl transform transition hover:scale-105 flex items-center gap-3 text-xl pointer-events-auto"
              >
                <Play size={24} fill="currentColor" />
                Start Salon Session
              </button>
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="flex gap-4 justify-center">
            {status === StylistState.CONNECTED && (
                <button 
                    onClick={disconnect}
                    className="bg-red-500 hover:bg-red-600 text-white font-bold py-3 px-6 rounded-full shadow-lg flex items-center gap-2"
                >
                    <Square size={20} fill="currentColor" />
                    End Session
                </button>
            )}
        </div>

        {/* Log Stream */}
        <div 
          ref={logsContainerRef}
          className="flex-1 bg-white/80 backdrop-blur rounded-2xl p-4 overflow-y-auto max-h-[200px] border-2 border-pink-200 shadow-inner font-mono text-xs md:text-sm"
        >
          {logs.length === 0 && <div className="text-gray-400 text-center italic mt-4">System logs will appear here...</div>}
          {logs.map((log, i) => (
            <div key={i} className={`mb-2 ${log.role === 'user' ? 'text-blue-600' : log.role === 'model' ? 'text-purple-600' : 'text-gray-500'}`}>
              <span className="font-bold uppercase opacity-50 text-[10px] mr-2">{log.role}</span>
              <span>{log.text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Right Column: Rating & Vibe */}
      <div className="w-full md:w-96 flex flex-col gap-6">
        
        {/* Header Title for Mobile */}
        <div className="bg-gradient-to-r from-purple-600 to-pink-500 p-6 rounded-2xl shadow-lg text-white text-center">
            <h1 className="text-3xl font-extrabold italic">HairCritic AI</h1>
            <p className="text-pink-100 opacity-90 text-sm mt-1">Get roasted by Fabio</p>
        </div>

        {/* The Meter */}
        <HairMeter stats={hairStats} />

        {/* Instructions */}
        <div className="bg-yellow-50 p-6 rounded-2xl border-2 border-yellow-200 text-yellow-800 text-sm">
            <h4 className="font-bold mb-2 flex items-center gap-2">
                <span className="text-xl">💡</span> How to use:
            </h4>
            <ul className="list-disc pl-5 space-y-1">
                <li>Make sure your camera is on and your face is visible.</li>
                <li>Speak to Fabio! Ask "How do I look?" or "Any advice?"</li>
                <li><strong>Click on the video</strong> to point out specific problem areas!</li>
                <li>Fabio will watch you in real-time.</li>
            </ul>
        </div>
      </div>

    </div>
  );
};
