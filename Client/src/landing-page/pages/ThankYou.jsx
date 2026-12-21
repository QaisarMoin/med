import React, { useRef } from 'react';

import { CheckCircle2, Home, ArrowRight, Star } from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import Navbar from '../components/Navbar';

const ThankYou = () => {
  const containerRef = useRef(null);
  const cardRef = useRef(null);
  const iconRef = useRef(null);

  useGSAP(() => {
    const tl = gsap.timeline();

    // Fade in the background
    tl.fromTo(containerRef.current,
      { opacity: 0 },
      { opacity: 1, duration: 1, ease: 'power2.out' }
    );

    // Slide and fade in the card
    tl.fromTo(cardRef.current,
      { y: 50, opacity: 0, scale: 0.95 },
      { y: 0, opacity: 1, scale: 1, duration: 1, ease: 'back.out(1.7)' },
      "-=0.5"
    );

    // Pop the success icon
    tl.fromTo(iconRef.current,
      { scale: 0, rotation: -45 },
      { scale: 1, rotation: 0, duration: 0.8, ease: 'elastic.out(1, 0.5)' },
      "-=0.6"
    );

    // Pulse animation for the icon
    gsap.to(iconRef.current, {
      scale: 1.1,
      duration: 1.5,
      repeat: -1,
      yoyo: true,
      ease: 'power1.inOut'
    });
  }, { scope: containerRef });

  return (
    <div ref={containerRef} className="h-screen w-screen bg-[#0a1a14] font-sans selection:bg-brand-500/30 flex flex-col relative overflow-hidden">
      {/* Decorative Background Glows */}
      <div className="absolute top-[-10%] right-[-10%] w-[500px] h-[500px] bg-brand-500/20 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-[-10%] left-[-10%] w-[400px] h-[400px] bg-brand-500/10 rounded-full blur-[100px] pointer-events-none"></div>

      <main className="flex-1 flex flex-col items-center justify-center p-6 relative z-10">
        <div ref={cardRef} className="max-w-2xl w-full">
          <div className="bg-white/5 backdrop-blur-2xl border border-white/10 rounded-[3rem] p-10 lg:p-14 text-center shadow-[0_20px_60px_rgba(65,182,176,0.25)] relative overflow-hidden group">
            
            {/* Subtle inner glow */}
            <div className="absolute inset-0 bg-gradient-to-br from-brand-500/5 to-transparent pointer-events-none"></div>

            {/* Success Icon Section */}
            <div ref={iconRef} className="relative inline-block mb-8">
              <div className="absolute inset-0 bg-[#41b6b0]/20 rounded-full blur-2xl group-hover:bg-[#41b6b0]/30 transition-colors"></div>
              <div className="relative w-20 h-20 bg-gradient-to-tr from-[#41b6b0] to-brand-500 rounded-full flex items-center justify-center shadow-lg shadow-[#41b6b0]/40">
                <CheckCircle2 className="w-10 h-10 text-white" strokeWidth={2.5} />
              </div>
            </div>

            {/* Content Section */}
            <div className="relative z-10">
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-brand-500/10 border border-brand-500/20 text-brand-400 text-[10px] font-bold uppercase tracking-widest mb-6">
                <Star className="w-3 h-3 fill-current" />
                <span>Request Confirmed</span>
              </div>

              <h1 className="text-3xl lg:text-5xl font-black text-white tracking-tighter leading-tight mb-4">
                Thank You for <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-300 to-brand-300">
                  Choosing AI Doctor
                </span>
              </h1>

              <p className="text-slate-400 text-base lg:text-lg leading-relaxed mb-10 max-w-md mx-auto">
                Our representative will reach out to your team within <span className="text-white font-bold">2 business hours</span> to schedule your personalized demo session.
              </p>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <button
                  onClick={() => window.open('/', '_blank')}
                  className="w-full sm:w-auto flex items-center justify-center space-x-3 px-8 py-4 bg-white text-brand-950 font-bold rounded-2xl hover:bg-slate-100 transition-all hover:scale-105 active:scale-95"
                >
                  <Home className="w-5 h-5" />
                  <span>Back to Home</span>
                </button>
                
                <button
                  onClick={() => window.open('/book-demo', '_blank')}
                  className="w-full sm:w-auto flex items-center justify-center space-x-3 px-8 py-4 bg-transparent border border-white/20 text-white font-bold rounded-2xl hover:bg-white/5 transition-all group"
                >
                  <span>Submit Another</span>
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </div>

            {/* Bottom Accent */}
            <div className="mt-10 h-1 w-24 bg-gradient-to-r from-brand-500 to-brand-500 mx-auto rounded-full opacity-50"></div>
          </div>
        </div>

        {/* Footer Info integrated inside main */}
        <div className="mt-8 text-center relative z-10">
          <p className="text-slate-500 text-xs">
            Need immediate help? <a href="mailto:support@aidoctorassist.com" className="text-brand-400 hover:underline">Contact Support</a>
          </p>
        </div>
      </main>
    </div>
  );
};

export default ThankYou;
