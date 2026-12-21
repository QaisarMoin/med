import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ChevronRight } from 'lucide-react';


const HeroSection = () => {
  const containerRef = useRef(null);
  const textRef = useRef(null);
  const mockupRef = useRef(null);

  useGSAP(() => {
    const textElements = gsap.utils.toArray('.hero-text');

    const tl = gsap.timeline({ delay: 0.8 });

    tl.fromTo(textElements,
      { y: 40, opacity: 0 },
      { y: 0, opacity: 1, stagger: 0.15, duration: 1, ease: 'back.out(1.2)' }
    );

    tl.fromTo(mockupRef.current,
      { rotateX: 25, scale: 0.85, y: 120, opacity: 0, transformOrigin: 'top center' },
      { rotateX: 0, scale: 1, y: 0, opacity: 1, duration: 1.5, ease: 'power3.out' },
      "-=0.5"
    );

    gsap.fromTo(mockupRef.current,
      { rotateX: -65, y: 180, opacity: 0.5 },
      {
        rotateX: 0,
        y: 0,
        opacity: 1,
        ease: "none",
        scrollTrigger: {
          trigger: containerRef.current,
          start: "top 110%",
          end: "bottom 110%",
          scrub: 1,
        }
      }
    );

  }, { scope: containerRef, dependencies: [] });

  return (
    <section ref={containerRef} className="relative pt-32 pb-20 lg:pt-32 lg:pb-32 overflow-hidden bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-brand-50 via-white to-white">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 relative z-10 text-center">

        <div ref={textRef} className="max-w-4xl mx-auto">
          <div className="hero-text inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-brand-50 text-brand-700 text-sm font-semibold mb-8 border border-brand-100 shadow-sm">
            <span className="flex h-2 w-2 rounded-full bg-brand-500"></span>
            <span>v2.0 is now live</span>
          </div>

          <h1 className="hero-text text-5xl md:text-7xl font-black tracking-tighter text-brand-950 mb-6 leading-[1.1]">
            AI Clinic Management Software <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-500 to-brand-500">Your Clinic Runs Itself</span>
          </h1>

          <p className="hero-text text-lg md:text-xl text-brand-800 mb-10 max-w-2xl mx-auto leading-relaxed">
            MedBrainix is the leading AI clinic management software in India. We provide a voice-powered AI medical assistant for clinics that handle patients, prescriptions, and follow-ups so you can focus on medicine.
          </p>

          <div className="hero-text flex flex-col sm:flex-row items-center justify-center gap-4">
            {/* Internal link to clinic signup */}
            <Link
              to="/clinic-signup"
              onClick={() => window.scrollTo(0, 0)}
              className="flex items-center justify-center space-x-2 px-8 py-4 w-full sm:w-auto text-base font-bold text-white bg-brand-500 rounded-full hover:bg-brand-700 transition-all shadow-xl shadow-[#41b6b0]/40 hover:shadow-[#41b6b0]/60 hover:-translate-y-0.5"
            >
              <span>Get your free trial today</span>
              <ChevronRight className="w-5 h-5" />
            </Link>
            <Link 
              to="/book-demo" 
              target="_blank"
              rel="noopener noreferrer"
              className="px-8 py-4 w-full sm:w-auto text-base font-bold text-brand-500 bg-white border-2 border-brand-500/20 rounded-full hover:border-brand-500 hover:bg-brand-50 transition-all shadow-sm hover:shadow-[#41b6b0]/30"
            >
              Book a Demo
            </Link>
          </div>

          <div className="hero-text flex flex-col md:flex-row justify-center items-center gap-12 mt-16 pt-12 border-t border-brand-100/60 max-w-4xl mx-auto text-center">
            <div className="flex-1 flex flex-col items-center">
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-500 to-brand-500 px-2 text-4xl md:text-[2.75rem] font-black tracking-tighter mb-2">3+ hrs</span>
              <span className="text-base text-brand-800 font-medium leading-relaxed md:max-w-[200px]">Saved daily across <span className='text-md font-bold'>Doctor</span>, <span className='text-md font-bold'>Receptionist</span> and <span className='text-md font-bold'>Admin</span></span>
            </div>
            <div className="flex-1 flex flex-col items-center border-l-0 md:border-l border-brand-100/60 md:pl-12">
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-500 to-brand-500 px-2 text-4xl md:text-[2.75rem] font-black tracking-tighter mb-2">40%</span>
              <span className="text-base text-brand-800 font-medium leading-relaxed">Reduce missed appointments by 40%</span>
            </div>
            <div className="flex-1 flex flex-col items-center border-l-0 md:border-l border-brand-100/60 md:pl-12">
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-500 to-brand-500 px-2 text-4xl md:text-[2.75rem] font-black tracking-tighter mb-2">5 min</span>
              <span className="text-base text-brand-800 font-medium leading-relaxed">Account live instantly</span>
            </div>
          </div>
        </div>

        {/* 3D Dashboard Mockup Container */}
        <div className="mt-20 sm:mt-24" style={{ perspective: '1200px' }}>
          <div
            ref={mockupRef}
            className="relative mx-auto w-full max-w-[1000px] rounded-2xl border border-slate-200/50 shadow-[0_20px_60px_rgba(65,182,176,0.35)] overflow-hidden ring-1 ring-[#41b6b0]/20 md:mt-[200px]"
          >
            <img src="/newdashboardimg.png" alt="Clinic Dashboard Preview" className="w-full h-auto block" />
          </div>
        </div>

      </div>
    </section>
  );
};

export default HeroSection;
