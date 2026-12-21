import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ChevronRight } from 'lucide-react';


const BottomCTA = () => {
  const sectionRef = useRef(null);
  const bgRef = useRef(null);
  const dashboardRef = useRef(null);

  useGSAP(() => {
    gsap.fromTo(bgRef.current,
      { yPercent: -20 },
      {
        yPercent: 20,
        ease: "none",
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top bottom",
          end: "bottom top",
          scrub: 1.5,
        }
      }
    );

    gsap.fromTo(dashboardRef.current,
      { rotateX: -25, y: 150, opacity: 0.5 },
      {
        rotateX: 0,
        y: 0,
        opacity: 1,
        ease: "none",
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top 80%",
          end: "bottom bottom",
          scrub: 1.5,
        }
      }
    );
  }, { scope: sectionRef, dependencies: [] });

  return (
    <section ref={ sectionRef } className="relative pt-32 pb-0 overflow-hidden bg-slate-900 rounded-t-[3rem] mt-12 sm:min-h-screen flex flex-col justify-end perspective-[1200px]">

      {/* Cloud/Sky Abstract Background Parallax */ }
      <div
        ref={ bgRef }
        className="absolute inset-0 z-0 opacity-40 mix-blend-screen pointer-events-none"
        style={ {
          backgroundImage: 'radial-gradient(circle at 50% 120%, rgba(99, 102, 241, 0.4) 0%, rgba(15, 23, 42, 0) 60%)',
          backgroundSize: '100% 100%'
        } }
      ></div>

      <div className="relative z-10 max-w-5xl mx-auto px-6 text-center mb-24">
        <h2 className="text-4xl md:text-5xl font-black tracking-tighter text-white mb-8 leading-normal max-w-3xl mx-auto">
          Get Started with<br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-400 to-sky-400">
            India's Leading AI Clinic Management Software
          </span>
        </h2>
        <p className="text-xl text-slate-300 mb-12 max-w-2xl mx-auto font-medium">
          Join thousands of modern healthcare providers transforming their patient experience. Setup takes less than a day.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          {/* Internal link to clinic signup */ }
          <Link
            to="/clinic-signup"
            onClick={ () => window.scrollTo(0, 0) }
            className="flex items-center justify-center space-x-2 px-10 py-5 w-full sm:w-auto text-lg font-bold text-brand-950 bg-white rounded-full hover:bg-brand-50 transition-all shadow-xl shadow-white/10 hover:shadow-white/20 hover:-translate-y-1"
          >
            <span>Start your 14-day trial</span>
            <ChevronRight className="w-6 h-6" />
          </Link>
          <Link
            to="/book-demo"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center px-10 py-5 w-full sm:w-auto text-lg font-bold text-white border border-white/20 rounded-full hover:bg-white/10 transition-all"
          >
            Book a Demo
          </Link>
        </div>
      </div>

      {/* Decorative Bottom Dashboard cutting through */ }
      <div className="relative z-20 w-full flex justify-center mt-auto" style={ { perspective: '1200px' } }>
        <div
          ref={ dashboardRef }
          className="premium-card w-[120%] md:w-[80%] max-w-6xl aspect-[21/9] rounded-t-[2.5rem] border-t border-x border-slate-200/50 overflow-hidden flex flex-col"
          style={ { transformOrigin: "bottom center" } }
        >
          <img src="/newdashboardimg.png" alt="Dashboard Preview Bottom" className="w-full h-auto object-cover object-top block" />
        </div>
      </div>

    </section>
  );
};

export default BottomCTA;
