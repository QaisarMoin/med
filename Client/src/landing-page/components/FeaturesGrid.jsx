import React, { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Users, FileText, CalendarClock, ShieldAlert } from 'lucide-react';

const gridFeatures = [
  {
    title: "Voice-Powered Prescriptions Software ",
    description: "Experience the best voice based clinic management software. Dictate your prescription out loud. MedBrainix types it, formats it, and sends it to the patient instantly. No typing. No delay.",
    capsule: "Dictate naturally, AI types instantly",
    icon: <Users className="w-6 h-6 text-brand-500" />
  },
  {
    title: "Smart Appointment Scheduling Software ",
    description: "Our doctor appointment management software lets your receptionist manage the full day's calendar by voice or touch. Patients get automatic WhatsApp confirmations and reminders automatically.",
    capsule: "Zero manual calling, 40% fewer no-shows",
    icon: <CalendarClock className="w-6 h-6 text-brand-500" />
  },
  {
    title: "Advanced Patient Analytics  ",
    description: "The ultimate patient management software for clinics. See patient volume, no-show rates, visit trends, and clinic performance, all updated in real time for data-driven decisions.",
    capsule: "Full clarity on clinic performance",
    icon: <CalendarClock className="w-6 h-6 text-brand-500" />
  },
  {
    title: "EHR Integrated Medical Records Software ",
    description: "Access any patient's history in less than 3 seconds with our EHR integrated clinic management software. Never ask a patient to repeat their medical history ever again.",
    capsule: "Instant record retrieval for doctors",
    icon: <FileText className="w-6 h-6 text-brand-500" />
  },
  {
    title: "Automated WhatsApp Reminders System ",
    description: "MedBrainix is a powerful clinic software with WhatsApp reminders. It sends personalised follow-up alerts automatically so no patient slips through the gap.",
    capsule: "40% reduction in patient no-shows",
    icon: <ShieldAlert className="w-6 h-6 text-brand-500" />
  },
  {
    title: "AI-Powered Doctor Consultation Assistant",
    description: `Transform doctor consultations with real - time AI assistance.Just say "Start" and "Stop"  the system captures diagnosis, clinical notes, medications, and follow- ups automatically with perfect formatting.`,
    capsule: "Speak once, complete consultation ready.",
    icon: < Users className="w-6 h-6 text-brand-500" />
  }
];

const FeaturesGrid = () => {
  const sectionRef = useRef(null);

  useGSAP(() => {
    const cards = gsap.utils.toArray('.feature-card');
    const inners = gsap.utils.toArray('.feature-card-inner');

    gsap.set(cards, { clearProps: "all" });
    gsap.set(inners, { clearProps: "all" });

    gsap.fromTo(cards,
      { y: 60, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 1,
        stagger: 0.1,
        ease: "power4.out",
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top 80%",
          toggleActions: "play none none reverse"
        }
      }
    );

    inners.forEach((inner, i) => {
      gsap.to(inner, {
        y: -12,
        duration: 2.5 + Math.random(),
        yoyo: true,
        repeat: -1,
        ease: "sine.inOut",
        delay: i * 0.8
      });
    });

  }, { scope: sectionRef });

  return (
    <section ref={ sectionRef } id="features" className="py-24 bg-white overflow-hidden">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-black tracking-tighter text-brand-950 mb-6">
            Powerful Features of Our AI Clinic Management Software
          </h2>
          <p className="text-lg text-brand-800 max-w-2xl mx-auto">
            <span className='text-2xl font-bold text-brand-500'>NO</span> bloat, no useless features. Every tool here is built to directly improve your clinic's revenue, patient experience, or daily efficiency.
            .
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
          { gridFeatures.map((feature, idx) => (
            <div
              key={ idx }
              className="feature-card premium-card bg-white will-change-transform rounded-3xl p-10 group relative h-full"
            >
              <div className="feature-card-inner relative w-full h-full">
                <div className="relative z-10 w-14 h-14 rounded-2xl bg-brand-50 flex items-center justify-center mb-8 border border-brand-100 shadow-inner group-hover:bg-brand-500 group-hover:text-white transition-all duration-500">
                  { feature.icon }
                </div>
                <div className="relative z-10">
                  <h3 className="text-2xl font-bold text-brand-950 mb-4 group-hover:text-brand-500 transition-colors duration-300">
                    { feature.title }
                  </h3>
                  <p className="text-brand-800 leading-relaxed text-lg">
                    { feature.description }
                  </p>
                  { feature.capsule && (
                    <div className="mt-8 flex">
                      <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-brand-50 text-brand-500 text-sm font-bold border border-brand-100/50 shadow-sm transition-all duration-300 group-hover:bg-white group-hover:border-brand-200">
                        { feature.capsule }
                      </span>
                    </div>
                  ) }
                </div>
                <div className="absolute bottom-0 right-0 w-32 h-32 bg-brand-500/5 rounded-tl-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
              </div>
            </div>
          )) }
        </div>
      </div>
    </section>
  );
};

export default FeaturesGrid;
