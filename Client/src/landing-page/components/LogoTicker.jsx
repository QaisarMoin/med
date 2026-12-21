import React, { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

const logosData = [
  { color: 'bg-rose-500', name: 'A' },
  { color: 'bg-brand-500', name: 'B' },
  { color: 'bg-brand-500', name: 'C' },
  { color: 'bg-amber-500', name: 'D' },
  { color: 'bg-brand-500', name: 'E' },
  { color: 'bg-sky-500', name: 'F' },
  { color: 'bg-orange-500', name: 'G' },
  { color: 'bg-brand-500', name: 'H' },
];

const LogoTicker = () => {
  const sectionRef = useRef(null);

  useGSAP(() => {
    const logos = gsap.utils.toArray('.app-logo');

    gsap.fromTo(logos,
      { scale: 0, opacity: 0 },
      {
        scale: 1,
        opacity: 1,
        stagger: { amount: 1, from: "random" },
        ease: "back.out(1.5)",
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top 80%",
        }
      }
    );

    logos.forEach((logo) => {
      gsap.to(logo, {
        y: "random(-15, 15)",
        x: "random(-10, 10)",
        duration: "random(2, 4)",
        yoyo: true,
        repeat: -1,
        ease: "sine.inOut"
      });
    });

  }, { scope: sectionRef, dependencies: [] });

  return (
    <section ref={sectionRef} className="py-24 bg-slate-50 overflow-hidden relative border-y border-slate-200/50">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">

        {/* <p className="text-sm font-bold tracking-widest text-slate-500 uppercase mb-12">
          Trusted by 25+ forward-thinking clinics
        </p> */}

        <div className="relative h-48 w-full max-w-4xl mx-auto flex items-center justify-center">
          {/* Scattered logos */}
          <div className="absolute w-full h-full">
            {logosData.map((logo, idx) => {
              const leftPos = `${(idx / logosData.length) * 80 + 10}%`;
              const topPos = `${idx % 2 === 0 ? 20 : 60}%`;

              return (
                <div
                  key={idx}
                  className="app-logo absolute w-16 h-16 md:w-20 md:h-20 bg-white rounded-2xl shadow-lg border border-slate-100 flex items-center justify-center"
                  style={{ left: leftPos, top: topPos, transform: 'translate(-50%, -50%)' }}
                >
                  <div className={`w-8 h-8 rounded-lg ${logo.color} opacity-80`}></div>
                </div>
              );
            })}
          </div>

          <div className="absolute inset-0 bg-gradient-to-r from-slate-50 via-transparent to-slate-50 pointer-events-none"></div>
        </div>

      </div>
    </section>
  );
};

export default LogoTicker;
