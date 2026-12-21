import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { Shield, Lock, Eye, Database, Globe, Mail, Phone, MapPin, ChevronLeft } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

const Section = ({ icon: Icon, title, children }) => (
  <div className="mb-12">
    <div className="flex items-center gap-3 mb-4">
      <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-brand-50 border border-brand-100 flex items-center justify-center">
        <Icon className="w-5 h-5 text-brand-500" />
      </div>
      <h2 className="text-xl font-bold text-brand-950">{title}</h2>
    </div>
    <div className="text-brand-800 leading-relaxed space-y-4 pl-[3.25rem]">
      {children}
    </div>
  </div>
);

const PrivacyPolicy = () => {
  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.classList.remove('dark');
    document.body.classList.remove('dark');
  }, []);

  return (
    <div className="bg-white font-sans text-brand-950 selection:bg-brand-200">
      <Helmet>
        <title>Privacy Policy | MedBrainix – Clinic Management Software</title>
        <meta name="description" content="Read the Privacy Policy of MedBrainix. Learn how we collect, store, and protect your clinic and patient data." />
      </Helmet>

      <Navbar />

      <section className="pt-32 pb-16 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-brand-50 via-white to-white">
        <div className="max-w-4xl mx-auto px-6 lg:px-8">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-500 hover:text-brand-700 transition-colors mb-8">
            <ChevronLeft className="w-4 h-4" />
            Back to Home
          </Link>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-50 border border-brand-100 text-brand-700 text-xs font-bold uppercase tracking-widest mb-6">
            <Shield className="w-3 h-3" />
            Legal
          </div>
          <h1 className="text-4xl md:text-6xl font-black tracking-tighter text-brand-950 mb-6 leading-tight">
            Privacy Policy
          </h1>
          <p className="text-lg text-brand-800 max-w-2xl leading-relaxed">
            Welcome to <span className="font-bold text-brand-500">MedBrainix</span>. This Privacy Policy details the types of information we collect when you use our clinic management software, how we handle it, and the steps we take to keep it secure.
          </p>
          <p className="mt-4 text-sm text-slate-500 font-medium">
            Last updated: August 11, 2026 &nbsp;&middot;&nbsp; Effective date: August 11, 2026
          </p>
        </div>
      </section>

      <section className="py-16 border-t border-slate-100">
        <div className="max-w-4xl mx-auto px-6 lg:px-8">

          <Section icon={Eye} title="1. Information We Collect">
            <p>To provide our services, we collect the following types of information:</p>
            <ul className="list-disc list-inside space-y-2">
              <li><strong>Registration Data:</strong> Details provided when setting up an account, including clinic name, contact person, phone number, email address, and billing address.</li>
              <li><strong>User Profiles:</strong> Names, contact numbers, and login credentials for doctors, receptionists, and other authorized staff members.</li>
              <li><strong>Patient Information:</strong> Medical records, appointment details, basic demographics, and prescription histories that you input into the system.</li>
              <li><strong>Technical Data:</strong> Basic browser details, device type, IP address, and standard access logs to ensure the application runs smoothly and securely.</li>
              <li><strong>Billing Information:</strong> Payment details processed via our secure payment gateway partners. We do not store full credit card numbers on our servers.</li>
            </ul>
          </Section>

          <Section icon={Database} title="2. How We Use the Information">
            <p>The information we collect is strictly used for the following purposes:</p>
            <ul className="list-disc list-inside space-y-2">
              <li>To provide, operate, and maintain the MedBrainix platform.</li>
              <li>To facilitate appointment booking, prescription generation, and medical record keeping.</li>
              <li>To send automated SMS or WhatsApp notifications to patients on your behalf (only if enabled by you).</li>
              <li>To process subscription payments and issue invoices.</li>
              <li>To communicate with you regarding account updates, security alerts, or technical support.</li>
              <li>To monitor application performance and fix technical issues.</li>
            </ul>
          </Section>

          <Section icon={Globe} title="3. Data Sharing and Third Parties">
            <p><strong>We do not sell, rent, or trade your data or your patients' data.</strong> We respect your privacy and only share information under the following limited circumstances:</p>
            <ul className="list-disc list-inside space-y-2">
              <li><strong>Service Providers:</strong> We work with trusted third-party providers for hosting (e.g., AWS, Google Cloud), payment processing, and messaging (e.g., WhatsApp Business API). These vendors are legally bound to protect your data.</li>
              <li><strong>Legal Compliance:</strong> We may disclose information if required to do so by law, court order, or formal request from government authorities in India.</li>
            </ul>
          </Section>

          <Section icon={Lock} title="4. Security Measures">
            <p>Keeping your clinic and patient data safe is our top priority. Our security practices include:</p>
            <ul className="list-disc list-inside space-y-2">
              <li>Encrypting data in transit (TLS/SSL) and at rest.</li>
              <li>Enforcing strict role-based access control, ensuring staff only see the data they are permitted to view.</li>
              <li>Hosting the platform on secure, industry-standard cloud infrastructure.</li>
              <li>Conducting regular system backups and security reviews.</li>
            </ul>
          </Section>

          <Section icon={Database} title="5. Patient Data Ownership">
            <p>You, the healthcare provider, remain the sole owner of all patient data entered into MedBrainix. We operate purely as a data processor. This means:</p>
            <ul className="list-disc list-inside space-y-2">
              <li>We will never contact your patients directly, except for the automated reminders you explicitly authorize.</li>
              <li>We will not use patient records for marketing or third-party profiling.</li>
              <li>You can request a full export of your patient database at any time while your account is active.</li>
            </ul>
          </Section>

          <Section icon={Shield} title="6. Data Retention and Deletion">
            <p>Our data retention policy is straightforward:</p>
            <ul className="list-disc list-inside space-y-2">
              <li>We store your data as long as your subscription remains active.</li>
              <li>If you cancel your subscription, we keep your data for 30 days to give you time to export it.</li>
              <li>After 60 days of cancellation, all associated clinic and patient data is permanently deleted from our primary servers.</li>
              <li>Certain financial records and invoices may be kept longer to comply with Indian tax regulations.</li>
            </ul>
          </Section>

          <Section icon={Globe} title="7. Cookies">
            <p>We use essential cookies to keep you logged in and ensure the application functions correctly. We do not use third-party tracking or advertising cookies on the MedBrainix web app.</p>
          </Section>

          <Section icon={Shield} title="8. User Rights">
            <p>You have the right to access, correct, or delete the information we hold about your clinic. You can manage most of this directly through your account settings. If you need assistance with data exports or account deletion, simply contact our support team.</p>
          </Section>

          <Section icon={Globe} title="9. Governing Law">
            <p>
              This Privacy Policy is governed by the laws of India, including the Information Technology Act, 2000. Any disputes related to privacy will be handled exclusively by the courts in Jabalpur, Madhya Pradesh, India.
            </p>
          </Section>

          <Section icon={Mail} title="10. Contact Us">
            <p>If you have questions about this Privacy Policy or how we handle data, please reach out to us:</p>
            <div className="bg-brand-50 border border-brand-100 rounded-2xl p-6 space-y-3 mt-4">
              <p className="font-bold text-brand-950">DoaGuru Infosystems Pvt. Ltd. (MedBrainix)</p>
              <div className="flex items-start gap-3 text-sm">
                <MapPin className="w-4 h-4 text-brand-500 mt-0.5 flex-shrink-0" />
                <span>1815 Wright Town, Jabalpur, Madhya Pradesh INDIA 482002</span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <Phone className="w-4 h-4 text-brand-500 flex-shrink-0" />
                <a href="tel:+919630811196" className="hover:text-brand-500 transition-colors">+91 96308 11196</a>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <Mail className="w-4 h-4 text-brand-500 flex-shrink-0" />
                <a href="mailto:doaguruinfosystems@gmail.com" className="text-brand-500 hover:underline">doaguruinfosystems@gmail.com</a>
              </div>
            </div>
          </Section>

        </div>
      </section>

      <Footer />
    </div>
  );
};

export default PrivacyPolicy;
