import React from 'react';
import { SalonView } from './components/SalonView';

const App: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-100 selection:bg-pink-200">
      {/* Background decoration */}
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-purple-300/30 rounded-full blur-3xl"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-pink-300/30 rounded-full blur-3xl"></div>
      </div>

      <div className="relative z-10">
        <SalonView />
      </div>
    </div>
  );
};

export default App;
