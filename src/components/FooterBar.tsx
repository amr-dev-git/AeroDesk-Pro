import React from 'react';
import { Check, Github } from 'lucide-react';
import { AeroLogo } from './AeroLogo';

export const FooterBar: React.FC = () => {
  const features = [
    'WebRTC P2P',
    'Screen & Window Share',
    'Remote Control',
    'File Transfer',
    'Clipboard Sync',
    'Adaptive Quality',
  ];

  return (
    <footer className="border-t border-cyan-500/20 bg-[#060B1A]/95 backdrop-blur-xl px-4 lg:px-6 py-3">
      <div className="max-w-[1440px] mx-auto flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Left: Brand */}
        <div className="flex items-center gap-2 shrink-0">
          <AeroLogo className="w-6 h-6" />
          <span className="text-sm font-bold text-white tracking-tight">AeroDesk Pro</span>
        </div>

        {/* Center: Verified Feature Strip */}
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-slate-300">
          {features.map((feat) => (
            <div key={feat} className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-4 h-4 rounded bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-emerald-400">
                <Check className="w-2.5 h-2.5 stroke-[3]" />
              </span>
              <span>{feat}</span>
            </div>
          ))}
        </div>

        {/* Right: Open Source GitHub link */}
        <a
          href="https://github.com/amr-dev-git"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-[#0B142C] border border-cyan-500/35 hover:border-cyan-400 transition-colors shrink-0"
        >
          <Github className="w-4 h-4 text-white" />
          <div className="leading-tight text-left">
            <div className="text-xs font-semibold text-white">Deployed by Amir Hossain</div>
            <div className="text-[10px] font-mono text-emerald-400">amr-dev-git · Apache-2.0</div>
          </div>
        </a>
      </div>
    </footer>
  );
};
