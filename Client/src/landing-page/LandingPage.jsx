import React, { useEffect } from 'react';
import { registerGSAPPlugins } from './utils/animations';

import Navbar from './components/Navbar';
import HeroSection from './components/HeroSection';
import HowItWorks from './components/HowItWorks';
import FeaturesGrid from './components/FeaturesGrid';
import FeatureShowcaseAlternating from './components/FeatureShowcaseAlternating';
import LogoTicker from './components/LogoTicker';
import InteractiveOverviewTabs from './components/InteractiveOverviewTabs';
import Pricing from './components/Pricing';
import FAQ from './components/FAQ';
import BottomCTA from './components/BottomCTA';
import Footer from './components/Footer';
import WhatsAppButton from './components/WhatsAppButton';
import ContactUs from './components/ContactUs';
import { Helmet } from 'react-helmet';

const LandingPage = () => {
  useEffect(() => {
    registerGSAPPlugins();

    const htmlEl = document.documentElement;
    const bodyEl = document.body;

    const wasDarkHtml = htmlEl.classList.contains('dark');
    const wasDarkBody = bodyEl.classList.contains('dark');

    htmlEl.classList.remove('dark');
    bodyEl.classList.remove('dark');

    document.body.style.overflow = 'auto';

    return () => {
      document.body.style.overflow = 'auto';
      if (wasDarkHtml) htmlEl.classList.add('dark');
      if (wasDarkBody) bodyEl.classList.add('dark');
    };
  }, []);

  return (
    <div className="relative bg-white font-sans text-brand-950 selection:bg-brand-200">
      <div className="opacity-100">


        {/* React Helmet  */}
        <Helmet>
          <title>MedBrainix – AI Clinic Management Software India | Voice EMR</title>
          <meta name="description" content="MedBrainix is one of India's best voice-powered AI clinic management platforms. Speak prescriptions, manage EMR & patients seamlessly. Book a free demo." />
          <meta name="keywords" content="AI clinic management software in India, Voice based clinic management software, AI software for doctors in India, Clinic automation software for doctors, Medical practice management software India, Doctor appointment management software, Patient management software for clinics, AI medical assistant for clinics, Clinic software with WhatsApp reminders, EHR integrated clinic management software" />
          <link rel="canonical" href="https://medbrainix.com/" />
          <script type="application/ld+json">{`
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "Is my patient data safe and stored in India?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Yes. All patient data is protected using advanced, technology-driven encryption across secure infrastructure. Built on a privacy-first architecture, your data is never accessed or shared without explicit consent."
      }
    },
    {
      "@type": "Question",
      "name": "Do you share my data with third parties?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "No. We follow a strict privacy-first approach. Your data is never sold, shared, or used for any third-party purposes under any circumstances."
      }
    },
    {
      "@type": "Question",
      "name": "What happens to my data if I cancel?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Your data belongs to you, always. On cancellation you receive a complete export of all patient records within 24 hours. We retain nothing after 30 days of account closure. No questions, no friction."
      }
    },
    {
      "@type": "Question",
      "name": "Does my receptionist need to learn complex software?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "No. The entire front desk runs on voice commands in English. If your receptionist can speak, they can use MedBrainix. Average staff training time is under 60 minutes."
      }
    },
    {
      "@type": "Question",
      "name": "What if I already have patient records in another system?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "We handle migration for you. Our onboarding team transfers records from most existing clinic software, spreadsheets, or paper-based systems. Full migration typically completes within 48 hours."
      }
    },
    {
      "@type": "Question",
      "name": "Can I try it before paying anything?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Yes. Every plan comes with a 14-day free trial with full features, no credit card required. If MedBrainix does not save you time in the first two weeks, you pay nothing."
      }
    },
    {
      "@type": "Question",
      "name": "Do you integrate with our existing EHR systems?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Yes, our system is built to seamlessly integrate with most major Electronic Health Records (EHR) providers utilizing HL7 and modern FHIR standards to synchronize data continuously."
      }
    },
    {
      "@type": "Question",
      "name": "What is the onboarding process like?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "We offer an AI-assisted onboarding program which typically gets clinics fully operational within 48 hours. Our dedicated success managers will walk your administrative and medical staff through all features."
      }
    },
    {
      "@type": "Question",
      "name": "Is there a limit to how many staff members we can add?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Our Professional and Enterprise plans allow for an unlimited number of staff accounts. You can configure precise role-based access controls for doctors, nurses, and billing administrators."
      }
    }
  ]
}
          `}</script>
        </Helmet>



        <Navbar />
        <main>
          <HeroSection />
          <LogoTicker />
          <HowItWorks />
          <FeaturesGrid />
          <FeatureShowcaseAlternating />
          <InteractiveOverviewTabs />
          <Pricing />
          <FAQ />
          <ContactUs />
          <BottomCTA />
        </main>
        <Footer />
        <WhatsAppButton />
      </div>
    </div>
  );
};

export default LandingPage;
