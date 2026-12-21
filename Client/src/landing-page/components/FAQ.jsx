import React, { useState, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ChevronDown } from 'lucide-react';

const faqs = [
  {
    question: "Is my patient data safe and stored in India?",
    answer: "Yes. All patient data is protected using advanced, technology-driven encryption across secure infrastructure. Built on a privacy-first architecture, your data is never accessed or shared without explicit consent."
  },
  {
    question: "Do you share my data with third parties?",
    answer: "No. We follow a strict privacy-first approach. Your data is never sold, shared, or used for any third-party purposes under any circumstances."
  },
  {
    question: "What happens to my data if I cancel?",
    answer: "Your data belongs to you, always. On cancellation you receive a complete export of all patient records within 24 hours. We retain nothing after 30 days of account closure. No questions, no friction."
  },
  {
    question: "Does my receptionist need to learn complex software?",
    answer: "No. The entire front desk runs on voice commands in English. If your receptionist can speak, they can use MedBrainix. Average staff training time is under 60 minutes."
  },
  {
    question: "What if I already have patient records in another system?",
    answer: "We handle migration for you. Our onboarding team transfers records from most existing clinic software, spreadsheets, or paper-based systems. Full migration typically completes within 48 hours."
  },
  {
    question: "Can I try it before paying anything?",
    answer: "Yes. Every plan comes with a 14-day free trial with full features, no credit card required. If MedBrainix does not save you time in the first two weeks, you pay nothing."
  },
  {
    question: "Do you integrate with our existing EHR systems?",
    answer: "Yes, our system is built to seamlessly integrate with most major Electronic Health Records (EHR) providers utilizing HL7 and modern FHIR standards to synchronize data continuously."
  },
  {
    question: "What is the onboarding process like?",
    answer: "We offer an AI-assisted onboarding program which typically gets clinics fully operational within 48 hours. Our dedicated success managers will walk your administrative and medical staff through all features."
  },
  {
    question: "Is there a limit to how many staff members we can add?",
    answer: "Our Professional and Enterprise plans allow for an unlimited number of staff accounts. You can configure precise role-based access controls for doctors, nurses, and billing administrators."
  }
];

const FAQItem = ({ faq, isOpen, onClick }) => {
  const contentRef = useRef(null);

  useGSAP(() => {
    if (isOpen) {
      gsap.to(contentRef.current, {
        height: "auto",
        opacity: 1,
        duration: 0.4,
        ease: "power2.out"
      });
    } else {
      gsap.to(contentRef.current, {
        height: 0,
        opacity: 0,
        duration: 0.3,
        ease: "power2.in"
      });
    }
  }, { dependencies: [isOpen], scope: contentRef });

  return (
    <div className="premium-card bg-white rounded-2xl mb-4 overflow-hidden group">
      <button
        className="flex items-center justify-between w-full px-6 py-5 bg-white text-left focus:outline-none"
        onClick={ onClick }
      >
        <span className="text-lg font-bold text-slate-800 pr-8">{ faq.question }</span>
        <div className={ `flex-shrink-0 w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center transition-transform duration-300 ${isOpen ? 'rotate-180 bg-brand-50 border-brand-200' : ''}` }>
          <ChevronDown className={ `w-5 h-5 ${isOpen ? 'text-brand-500' : 'text-slate-500'}` } />
        </div>
      </button>
      <div
        ref={ contentRef }
        className="h-0 opacity-0 overflow-hidden"
      >
        <div className="px-6 pb-6 text-brand-800 leading-relaxed border-t border-slate-100 mt-2 pt-4">
          { faq.answer }
        </div>
      </div>
    </div>
  );
};

const FAQ = () => {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section id="faq" className="py-24 bg-white relative">
      <div className="max-w-4xl mx-auto px-6 lg:px-8">

        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-black tracking-tighter text-brand-950 mb-6 leading-normal">
            Frequently Asked Questions, MedBrainix AI Clinic Software
          </h2>
          <p className="text-lg text-brand-800 max-w-2xl mx-auto">
            If your question is not here, our team is reachable on WhatsApp, not a ticketing system.
          </p>
        </div>

        <div className="space-y-4">
          { faqs.map((faq, idx) => (
            <FAQItem
              key={ idx }
              faq={ faq }
              isOpen={ openIndex === idx }
              onClick={ () => setOpenIndex(openIndex === idx ? null : idx) }
            />
          )) }
        </div>

      </div>
    </section>
  );
};

export default FAQ;
