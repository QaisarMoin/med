import React, { useState, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

const tabsData = [
  { id: 'overview', title: 'Clinic Overview', desc: 'Summary of daily activities at a glance.' },
  { id: 'tracking', title: 'Appointment tracking', desc: 'Live view of scheduled patients and wait times.' },
  { id: 'realtime', title: 'Realtime updates', desc: 'Push notifications for every clinic event.' },
];

const InteractiveOverviewTabs = () => {
  const [activeTab, setActiveTab] = useState(tabsData[0].id);
  const sectionRef = useRef(null);
  const pathRef = useRef(null);
  const chartWrapperRef = useRef(null);

  useGSAP(() => {
    if (pathRef.current) {
      const length = pathRef.current.getTotalLength();
      gsap.set(pathRef.current, { strokeDasharray: length, strokeDashoffset: length });

      gsap.to(pathRef.current, {
        strokeDashoffset: 0,
        duration: 2.5,
        ease: "power2.out",
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top 60%"
        }
      });
    }
  }, { scope: sectionRef, dependencies: [] });

  useGSAP(() => {
    gsap.fromTo('.chart-element',
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.5, stagger: 0.1, ease: "power2.out" }
    );

    if (pathRef.current) {
      const length = pathRef.current.getTotalLength();
      gsap.fromTo(pathRef.current,
        { strokeDasharray: length, strokeDashoffset: length * 0.3 },
        { strokeDashoffset: 0, duration: 1, ease: "power3.out" }
      );
    }
  }, { scope: chartWrapperRef, dependencies: [activeTab] });

  return (
    <section ref={sectionRef} className="py-24 bg-white">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">

        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-black tracking-tighter text-brand-950 mb-6">
          Real-Time Clinic Analytics & Insights
          </h2>
        </div>

        <div className="flex flex-col lg:flex-row gap-12 lg:gap-20">

          {/* Left Column - Tabs */}
          <div className="w-full lg:w-1/3 flex flex-col space-y-4">
            {tabsData.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`text-left p-6 premium-card bg-white rounded-[2rem] border relative group overflow-hidden ${
                  activeTab === tab.id
                    ? 'border-brand-500/30 bg-brand-50/50 shadow-xl shadow-[#41b6b0]/30 scale-[1.02]'
                    : 'border-transparent hover:border-slate-100 hover:bg-slate-50'
                }`}
              >
                {activeTab === tab.id && (
                  <div className="absolute  rounded-r-full shadow-[2px_0_10px_rgba(65,182,176,0.3)]"></div>
                )}
                <div className="relative z-10">
                  <h3 className={`text-xl font-bold mb-1 transition-colors duration-300 ${activeTab === tab.id ? 'text-brand-950' : 'text-slate-800'}`}>
                    {tab.title}
                  </h3>
                  <p className={`text-sm leading-relaxed transition-colors duration-300 ${activeTab === tab.id ? 'text-brand-500' : 'text-slate-500'}`}>
                    {tab.desc}
                  </p>
                </div>

                {activeTab !== tab.id && (
                  <div className="absolute right-6 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all duration-300 text-slate-300">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                )}
              </button>
            ))}
          </div>

          {/* Right Column - Dashboard Visual */}
          <div ref={chartWrapperRef} className="w-full lg:w-2/3">
            <div className="premium-card w-full aspect-[4/3] md:aspect-[16/9] bg-slate-900 rounded-[2.5rem] p-8 relative overflow-hidden flex flex-col justify-end border-slate-800">

              {/* Header */}
              <div className="chart-element absolute top-8 left-8 right-8 flex justify-between items-center z-10">
                <div>
                  <h4 className="text-white font-semibold text-xl">{tabsData.find(t => t.id === activeTab)?.title}</h4>
                  <p className="text-slate-400 text-sm">Updated just now</p>
                </div>
                <div className="px-4 py-2 bg-brand-500/20 text-brand-300 rounded-full text-sm font-semibold border border-brand-500/30">
                  +24% Increase
                </div>
              </div>

              {/* Graph Grid Lines */}
              <div className="absolute inset-x-8 bottom-8 top-24 border-b border-l border-slate-700 opacity-50">
                <div className="absolute top-1/3 w-full border-t border-slate-700 border-dashed"></div>
                <div className="absolute top-2/3 w-full border-t border-slate-700 border-dashed"></div>
              </div>

              {/* Chart Path and Area */}
              <div className="chart-element relative w-full h-[60%] z-10">
                <svg
                  className="w-full h-full overflow-visible drop-shadow-[0_0_15px_rgba(65,182,176,0.4)]"
                  preserveAspectRatio="none"
                  viewBox="0 0 100 100"
                >
                  <linearGradient id="chartGradient" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#41b6b0" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="#41b6b0" stopOpacity="0.0" />
                  </linearGradient>

                  <path
                    d={
                      activeTab === 'overview' ? "M 0 80 Q 20 60, 40 70 T 70 30 T 100 10" :
                      activeTab === 'tracking' ? "M 0 50 C 30 10, 50 90, 80 40 L 100 20" :
                      "M 0 90 L 20 50 L 40 60 L 60 20 L 80 30 L 100 0"
                    }
                    fill="url(#chartGradient)"
                    stroke="none"
                  />

                  <path
                    ref={pathRef}
                    d={
                      activeTab === 'overview' ? "M 0 80 Q 20 60, 40 70 T 70 30 T 100 10" :
                      activeTab === 'tracking' ? "M 0 50 C 30 10, 50 90, 80 40 L 100 20" :
                      "M 0 90 L 20 50 L 40 60 L 60 20 L 80 30 L 100 0"
                    }
                    fill="none"
                    stroke="#41b6b0"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                </svg>

                {/* HTML Overlay for Markers (prevents stretching) */}
                <div className="absolute inset-0 pointer-events-none z-20 overflow-visible">
                  {/* Overview Tab Markers */}
                  {activeTab === 'overview' && (
                    <>
                      <div className="absolute left-[35%] top-[70%] -translate-x-1/2 flex flex-col items-center">
                        <span className="text-[10px] font-bold text-yellow-400/90 whitespace-nowrap">Before MedBrainix</span>
                      </div>
                      <div className="absolute left-[95%] top-[10%] -translate-x-full -translate-y-full flex flex-col items-end">
                        <span className="text-[10px] font-bold text-yellow-400/90 whitespace-nowrap">After MedBrainix</span>
                      </div>
                    </>
                  )}

                  {/* Tracking Tab Markers */}
                  {activeTab === 'tracking' && (
                    <>
                      <div className="absolute left-[54%] top-[78%] -translate-x-1/2 flex flex-col items-center">
                        <span className="text-[10px] font-bold text-yellow-400/90 whitespace-nowrap">Before MedBrainix</span>
                      </div>
                      <div className="absolute left-[95%] top-[18%] -translate-x-full -translate-y-full flex flex-col items-end">
                        <span className="text-[10px] font-bold text-yellow-400/90 whitespace-nowrap">After MedBrainix</span>
                      </div>
                    </>
                  )}

                  {/* Realtime Tab Markers */}
                  {activeTab === 'realtime' && (
                    <>
                      <div className="absolute left-[48%] top-[62%] -translate-x-1/2 flex flex-col items-center">
                        <span className="text-[10px] font-bold text-yellow-400/90 whitespace-nowrap">Before MedBrainix</span>
                      </div>
                      <div className="absolute left-[95%] top-[5%] -translate-x-full flex flex-col items-end">
                        <span className="text-[10px] font-bold text-yellow-400/90 whitespace-nowrap">After MedBrainix</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

            </div>
          </div>

        </div>
      </div>
    </section>
  );
};

export default InteractiveOverviewTabs;
