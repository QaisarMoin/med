// eslint-disable-next-line no-unused-vars
import { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const PageTransition = ({ children }) => {
  const containerRef = useRef(null);

  useGSAP(() => {
    if (containerRef.current) {
      // Initial state
      gsap.set(containerRef.current, { 
        opacity: 0, 
        y: 10,
      });

      // Entrance animation
      gsap.to(containerRef.current, {
        opacity: 1,
        y: 0,
        duration: 0.8,
        ease: "power3.out",
        clearProps: "all",
        onComplete: () => {
          // Force ScrollTrigger to recalculate positions after page transition finishes
          gsap.delayedCall(0.1, () => ScrollTrigger.refresh());
        }
      });
    }
  }, { scope: containerRef });

  return (
    <div ref={containerRef} className="w-full min-h-screen">
      {children}
    </div>
  );
};

export default PageTransition;
