import React, { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

const features = [
  {
    title: "Comprehensive Patient Overview Dashboard ",
    description: "Get a bird's-eye view of every patient's journey from their first visit to their most recent lab results.",
    image: "/patientinfo.png",
    imageAlt: "Dashboard showing patient overview",
    isReversed: false,
  },
  {
    title: "Access past records instantly",
    description: "Never dig through paper files again. Powerful search lets you find past notes, allergies, and prescriptions in seconds.",
    image: "/patientRec.png", // add your second image here
    imageAlt: "Interface for past records",
    isReversed: true,
  }
];

const Row = ({ feature, index }) => {
  const rowRef = useRef(null);
  const leftRef = useRef(null);
  const rightRef = useRef(null);
  const imgRef = useRef(null);

  useGSAP(() => {
    const leftTarget = feature.isReversed ? rightRef.current : leftRef.current;
    const rightTarget = feature.isReversed ? leftRef.current : rightRef.current;

    gsap.fromTo(leftTarget,
      { x: (feature.isReversed ? 60 : -60), opacity: 0 },
      {
        x: 0,
        opacity: 1,
        duration: 1,
        ease: "power3.out",
        scrollTrigger: {
          trigger: rowRef.current,
          start: "top 85%",
          toggleActions: "play none none reverse"
        }
      }
    );

    gsap.fromTo(rightTarget,
      { x: (feature.isReversed ? -60 : 60), opacity: 0 },
      {
        x: 0,
        opacity: 1,
        duration: 1,
        ease: "power3.out",
        scrollTrigger: {
          trigger: rowRef.current,
          start: "top 85%",
          toggleActions: "play none none reverse"
        }
      }
    );

    gsap.to(imgRef.current, {
      y: -20,
      rotationZ: 1,
      duration: 3 + Math.random(),
      yoyo: true,
      repeat: -1,
      ease: "sine.inOut",
      delay: index * 0.8,
    });

  }, { scope: rowRef, dependencies: [feature.isReversed, index] });

  return (
    <div ref={ rowRef } className={ `flex flex-col gap-12 lg:gap-24 items-center ${feature.isReversed ? 'lg:flex-row-reverse' : 'lg:flex-row'}` }>

      {/* Text Content */ }
      <div className="flex-1 w-full" ref={ feature.isReversed ? rightRef : leftRef }>
        <div className="max-w-xl">
          <div className="inline-block px-4 py-1.5 rounded-full bg-brand-50/50 text-brand-500 text-[10px] font-black uppercase tracking-[0.2em] mb-6 border border-brand-100 shadow-sm shadow-[#41b6b0]/50">
            Feature 0{ index + 1 }
          </div>

          <h3 className="text-3xl md:text-5xl font-black tracking-tighter text-brand-950 mb-6 leading-tight">
            { feature.title }
          </h3>

          <p className="text-xl text-brand-800 leading-relaxed mb-8">
            { feature.description }
          </p>

          <ul className="space-y-4">
            { ['Real-time updates', 'Secure encryption', 'Cloud synchronization'].map((point, i) => (
              <li key={ i } className="flex items-center text-slate-700 font-medium">
                <div className="w-6 h-6 rounded-full bg-brand-100 flex items-center justify-center mr-3">
                  <svg className="w-4 h-4 text-brand-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={ 3 } d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                { point }
              </li>
            )) }
          </ul>
        </div>
      </div>




      

      {/* Image / Mockup */ }
      <div className="flex-1 w-full flex justify-center" ref={ feature.isReversed ? leftRef : rightRef }>

        <div
          ref={ imgRef }
          className="premium-card relative w-full w-[620px] aspect-[4/3] rounded-[2.5rem] bg-gradient-to-tr from-brand-50 to-white p-4 md:p-6"
        >

          <div className="w-full h-full bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">

            <img
              src={ feature.image }
              alt={ feature.imageAlt }
              className="w-full h-full object-fit"
            />

          </div>

        </div>

      </div>
    </div>
  );
}

const FeatureShowcaseAlternating = () => {
  return (
    <section className="py-24 bg-white overflow-hidden">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 space-y-32">
        { features.map((feature, idx) => (
          <Row key={ idx } feature={ feature } index={ idx } />
        )) }
      </div>
    </section>
  );
};

export default FeatureShowcaseAlternating;