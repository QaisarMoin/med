import React, { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Activity, Database, Sparkles, ShieldCheck } from 'lucide-react';

const CARD_LAYERS = [
  {
    bg: 'rgba(147, 197, 253, 0.65)',
    border: 'rgba(96, 165, 250, 0.9)',
    shadow: 'rgba(65, 182, 176, 0.3)',
    icon: <Activity className="w-10 h-10 text-brand-500/70" />,
    label: 'Real-Time Data',
  },
  {
    bg: 'rgba(196, 181, 253, 0.65)',
    border: 'rgba(139, 92, 246, 0.9)',
    shadow: 'rgba(65, 182, 176, 0.3)',
    icon: <Sparkles className="w-10 h-10 text-violet-600/70" />,
    label: 'AI Insights',
  },
  {
    bg: 'rgba(252, 165, 165, 0.65)',
    border: 'rgba(248, 113, 113, 0.9)',
    shadow: 'rgba(65, 182, 176, 0.3)',
    icon: <ShieldCheck className="w-10 h-10 text-rose-600/70" />,
    label: 'Compliance',
  },
  {
    bg: 'rgba(253, 186, 116, 0.65)',
    border: 'rgba(251, 146, 60, 0.9)',
    shadow: 'rgba(65, 182, 176, 0.3)',
    icon: <Database className="w-10 h-10 text-orange-600/70" />,
    label: 'Storage',
  },
];

const Z_GAP = 100;

const features = [
  {
    title: 'Set up your clinic profile',
    description: 'Add your clinic details, doctors, and staff in under 30 minutes. Our onboarding team handles data migration from your old system if needed and gets you fully running within 48 hours.',
    icon: <Activity className="w-5 h-5 text-brand-500" />,
  },
  {
    title: 'Activate your AI voice assistant',
    description: 'Speak naturally in English. MedBrainix understands medical terminology across all specialities. Give it a voice command and it executes instantly, with no training period required.',
    icon: <Sparkles className="w-5 h-5 text-brand-500" />,
  },
  {
    title: 'Watch your clinic run itself',
    description: 'Appointments book automatically, WhatsApp reminders go out without anyone touching a keyboard, and prescriptions are ready before the patient stands up from the chair.',
    icon: <Database className="w-5 h-5 text-brand-500" />,
  },
  // {
  //   title: 'Actionable Alerts',
  //   description: 'Automated push notifications for care teams when custom thresholds are crossed.',
  //   icon: <ShieldCheck className="w-5 h-5 text-brand-500" />,
  // },
];

const HowItWorks = () => {
  const sectionRef = useRef(null);
  const rightColRef = useRef(null);

  useGSAP(() => {
    ScrollTrigger.create({
      trigger: sectionRef.current,
      pin: true,
      start: 'top top',
      end: '+=1200',
      scrub: 2,
    });

    const layers = gsap.utils.toArray('.iso-layer');
    const listItems = gsap.utils.toArray('.feature-list-item');
    const inners = gsap.utils.toArray('.how-it-works-inner');

    gsap.set([listItems, inners], { clearProps: "all" });
    gsap.set(layers, { z: 0 });

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: sectionRef.current,
        start: 'top top',
        end: '+=800',
        scrub: 2,
      },
    });

    tl.fromTo('.onboarding-container', 
      { y: 60, opacity: 0, scale: 0.95 },
      { y: 0, opacity: 1, scale: 1, ease: 'power2.out' }
    );

    tl.to(layers, {
      z: (i) => (CARD_LAYERS.length - 1 - i) * Z_GAP,
      stagger: 0.04,
      ease: 'power2.inOut',
    }, "-=0.5");

    gsap.fromTo(
      listItems,
      { opacity: 0, x: 50 },
      {
        opacity: 1,
        x: 0,
        stagger: 0.15,
        duration: 0.8,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: sectionRef.current,
          start: 'top 75%',
          toggleActions: 'play none none reverse',
        },
      }
    );

    inners.forEach((inner, i) => {
      gsap.to(inner, {
        y: -10,
        duration: 3 + Math.random(),
        yoyo: true,
        repeat: -1,
        ease: "sine.inOut",
        delay: i * 0.5
      });
    });

  }, { scope: sectionRef });

  return (
    <section
      ref={sectionRef}
      id="how-it-works"
      className="relative flex items-center min-h-screen bg-slate-50 overflow-hidden py-24"
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-8 w-full">
        {/* Centered Onboarding Info */}
       {/* <HowItWorks/> */}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
          
          <div
            className="relative h-[500px] w-full flex justify-center "
            style={{ perspective: '700px' }}
          >
            <div
              className="relative w-56 h-56 mt-[250px]"
              style={{
                transformStyle: 'preserve-3d',
                transform: 'rotateX(52deg)',
              }}
            >
              {CARD_LAYERS.map((card, i) => (
                <div
                  key={i}
                  className="iso-layer absolute inset-0 rounded-3xl flex flex-col items-center justify-center gap-2"
                  style={{
                    background: card.bg,
                    border: `2.5px solid ${card.border}`,
                    boxShadow: `0 24px 48px ${card.shadow}`,
                    backdropFilter: 'blur(10px)',
                    WebkitBackdropFilter: 'blur(10px)',
                    transformStyle: 'preserve-3d',
                  }}
                >
                  <div className="flex flex-col items-center justify-center">
                    {card.icon}
                    <span
                      className="text-[10px] font-bold tracking-widest uppercase mt-2"
                      style={{ color: card.border }}
                    >
                      {card.label}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column – Content */}
          <div ref={rightColRef} className="flex flex-col justify-center">
            
            <h2 className="text-3xl md:text-4xl font-black tracking-tighter text-brand-950 mb-8 leading-normal">
              How <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-500 to-brand-500">MedBrainix</span> AI Clinic Management Software Works
            </h2>
            <div className="space-y-6">
              {features.map((feature, idx) => (
                <div
                  key={idx}
                  className="feature-list-item premium-card bg-white p-6 rounded-2xl flex gap-5 items-start relative group"
                >
                  <div className="how-it-works-inner flex gap-5 items-start w-full relative z-10">
                    <div className="flex-shrink-0">
                      <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-brand-50 group-hover:bg-white transition-colors duration-300">
                        {feature.icon}
                      </div>
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-brand-950 mb-2 group-hover:text-brand-500 transition-colors duration-300">
                        {feature.title}
                      </h3>
                      <p className="text-brand-800 leading-relaxed">
                        {feature.description}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>
    </section>
  );
};

export default HowItWorks;
