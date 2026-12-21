import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { FileText, AlertCircle, CreditCard, Users, Globe, Shield, Mail, Phone, MapPin, ChevronLeft, CheckCircle } from 'lucide-react';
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

const TermsOfService = () => {
  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.classList.remove('dark');
    document.body.classList.remove('dark');
  }, []);

  return (
    <div className="bg-white font-sans text-brand-950 selection:bg-brand-200">
      <Helmet>
        <title>Terms of Service | MedBrainix – Clinic Management Software</title>
        <meta name="description" content="Read the Terms of Service of MedBrainix. Understand the rules, subscription terms, and responsibilities for using our platform." />
      </Helmet>

      <Navbar />

      <section className="pt-32 pb-16 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-brand-50 via-white to-white">
        <div className="max-w-4xl mx-auto px-6 lg:px-8">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-500 hover:text-brand-700 transition-colors mb-8">
            <ChevronLeft className="w-4 h-4" />
            Back to Home
          </Link>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-50 border border-brand-100 text-brand-700 text-xs font-bold uppercase tracking-widest mb-6">
            <FileText className="w-3 h-3" />
            Legal
          </div>
          <h1 className="text-4xl md:text-6xl font-black tracking-tighter text-brand-950 mb-6 leading-tight">
            Terms of Service
          </h1>
          <p className="text-lg text-brand-800 max-w-2xl leading-relaxed">
            Welcome to <span className="font-bold text-brand-500">MedBrainix</span>. These Terms of Service outline the rules and guidelines for using our clinic management platform. By accessing or using our services, you agree to these terms.
          </p>
          <p className="mt-4 text-sm text-slate-500 font-medium">
            Last updated: August 11, 2026 &nbsp;&middot;&nbsp; Effective date: August 11, 2026
          </p>
        </div>
      </section>

      <section className="py-16 border-t border-slate-100">
        <div className="max-w-4xl mx-auto px-6 lg:px-8">

          <Section icon={CheckCircle} title="1. Agreement to Terms">
            <p>
              By signing up for an account, purchasing a subscription, or using the MedBrainix platform (operated by <strong>DoaGuru Infosystems Pvt. Ltd.</strong>), you confirm that you have read, understood, and agreed to be bound by these Terms of Service. This applies to clinic administrators, doctors, receptionists, and any authorized staff using the system.
            </p>
          </Section>

          <Section icon={FileText} title="2. Description of Service">
            <p>MedBrainix provides a digital platform to help healthcare professionals manage their clinics efficiently. Features include appointment scheduling, digital prescription tools, patient record management, automated reminders, and billing tools.</p>
            <p>We continuously update the platform to improve the user experience. Therefore, features may be added, modified, or occasionally removed. We will do our best to notify you of significant changes.</p>
          </Section>

          <Section icon={Users} title="3. Account Responsibilities">
            <p>When you create an account, you agree to:</p>
            <ul className="list-disc list-inside space-y-2">
              <li>Provide accurate and current registration information.</li>
              <li>Keep your login credentials secure and confidential.</li>
              <li>Notify us immediately if you suspect any unauthorized access to your account.</li>
              <li>Ensure that all staff members using the platform under your clinic's account follow these terms.</li>
            </ul>
            <p>You are ultimately responsible for all activity that happens under your account.</p>
          </Section>

          <Section icon={CreditCard} title="4. Subscriptions and Payments">
            <p><strong>Billing:</strong> MedBrainix is a subscription-based service. We offer monthly and annual billing cycles. Subscription fees must be paid in advance. All prices listed are exclusive of applicable taxes like GST, unless stated otherwise.</p>
            <p><strong>Free Trial:</strong> We offer a 14-day free trial for new users to evaluate the platform. Once the trial ends, a paid subscription is required to continue access.</p>
            <p><strong>Refund Policy:</strong> Subscription fees are generally non-refundable. We do not provide prorated refunds if you decide to cancel in the middle of a billing cycle.</p>
            <p><strong>Missed Payments:</strong> If a payment fails, we provide a 5-day grace period to resolve the issue. If the payment remains unsettled, your account access may be temporarily suspended.</p>
          </Section>

          <Section icon={AlertCircle} title="5. Acceptable Use">
            <p>You agree to use MedBrainix responsibly and lawfully. You must not:</p>
            <ul className="list-disc list-inside space-y-2">
              <li>Use the platform for any illegal activities or to violate any healthcare regulations in your jurisdiction.</li>
              <li>Upload malicious code, viruses, or attempt to disrupt the platform's servers or networks.</li>
              <li>Try to reverse-engineer or copy the platform's software or design.</li>
              <li>Share your login credentials with people outside your authorized clinic staff.</li>
            </ul>
          </Section>

          <Section icon={Shield} title="6. Medical Disclaimer">
            <p>
              <strong>MedBrainix is a software tool, not a medical device.</strong>
            </p>
            <ul className="list-disc list-inside space-y-2">
              <li>The platform is designed to assist with administrative and record-keeping tasks. It does not provide medical advice, diagnosis, or treatment.</li>
              <li>The licensed healthcare professional using the platform is solely responsible for all clinical decisions, prescriptions, and medical advice given to patients.</li>
              <li>It is the clinic's responsibility to verify the accuracy of all prescriptions and medical records generated or stored in the system.</li>
            </ul>
          </Section>

          <Section icon={FileText} title="7. Intellectual Property">
            <p>
              All software, design, text, and graphics on the MedBrainix platform are owned by DoaGuru Infosystems Pvt. Ltd. and are protected by copyright laws.
            </p>
            <p>
              You retain full ownership of all the clinic and patient data you enter into the system. You grant us permission to host and process this data solely so we can provide our services to you.
            </p>
          </Section>

          <Section icon={AlertCircle} title="8. Limitation of Liability">
            <p>
              We strive to keep MedBrainix running smoothly, securely, and error-free. However, the platform is provided "as is" and "as available."
            </p>
            <p>
              To the fullest extent permitted by law, DoaGuru Infosystems Pvt. Ltd. will not be liable for any indirect, incidental, or consequential damages, including loss of profits or loss of data, arising out of your use of the platform.
            </p>
          </Section>

          <Section icon={Globe} title="9. Account Termination">
            <p><strong>Cancellation:</strong> You can cancel your subscription at any time through your account settings. The cancellation will take effect at the end of your current billing period.</p>
            <p><strong>Termination by Us:</strong> We reserve the right to suspend or terminate your account if you breach these Terms of Service, fail to pay subscription fees, or use the platform for unlawful purposes.</p>
            <p>If your account is terminated, you will have a 30-day window to export your data before it is permanently deleted from our servers.</p>
          </Section>

          <Section icon={Globe} title="10. Governing Law">
            <p>
              These Terms of Service are governed by the laws of India. If any dispute arises regarding these terms or the MedBrainix platform, both parties agree to try and resolve it amicably first. If that fails, the dispute will be subject to the exclusive jurisdiction of the courts located in Jabalpur, Madhya Pradesh, India.
            </p>
          </Section>

          <Section icon={Globe} title="11. Changes to These Terms">
            <p>
              We may update these terms from time to time. If we make significant changes, we will notify you via email or through an announcement on the platform at least 14 days before the changes take effect. Your continued use of MedBrainix after the effective date constitutes your agreement to the new terms.
            </p>
          </Section>

          <Section icon={Mail} title="12. Contact Us">
            <p>If you have any questions or concerns about these Terms of Service, please reach out to our team:</p>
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

export default TermsOfService;
