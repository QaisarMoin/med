import React, { useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Mail, Phone, MessageSquare, MapPin, Send, CheckCircle, Sparkles } from 'lucide-react';

const ContactUs = () => {
  const sectionRef = useRef(null);
  const headingRef = useRef(null);
  const cardsRef = useRef(null);
  const formRef = useRef(null);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    message: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  // ── GSAP Scroll Animations ──────────────────────────────────────
  useGSAP(() => {
    // Heading fade-up
    gsap.fromTo(
      headingRef.current,
      { y: 50, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.9,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: sectionRef.current,
          start: 'top 80%',
          toggleActions: 'play none none reverse',
        },
      }
    );

    // Info cards stagger
    const cards = cardsRef.current?.querySelectorAll('.contact-card');
    if (cards) {
      gsap.fromTo(
        cards,
        { y: 60, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          stagger: 0.15,
          duration: 0.8,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: cardsRef.current,
            start: 'top 80%',
            toggleActions: 'play none none reverse',
          },
        }
      );
    }

    // Form slide-in from right
    gsap.fromTo(
      formRef.current,
      { x: 60, opacity: 0 },
      {
        x: 0,
        opacity: 1,
        duration: 0.9,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: formRef.current,
          start: 'top 80%',
          toggleActions: 'play none none reverse',
        },
      }
    );
  }, { scope: sectionRef, dependencies: [] });

  // ── Form Handlers ───────────────────────────────────────────────
  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    // Simulate API call — replace with real endpoint if needed
    await new Promise((r) => setTimeout(r, 1200));
    setLoading(false);
    setSubmitted(true);
    setFormData({ name: '', email: '', phone: '', message: '' });
  };

  // ── Contact Info Data ───────────────────────────────────────────
  const contactInfo = [
    {
      icon: <Phone className="w-5 h-5" />,
      label: 'Call Us',
      value: '+9170001 02121',
      href: 'tel:+917000102121',
      desc: 'Mon – Sat, 9 AM – 7 PM IST',
    },
    {
      icon: <Mail className="w-5 h-5" />,
      label: 'Email Us',
      value: 'doaguruinfosystems@gmail.com',
      href: 'mailto:doaguruinfosystems@gmail.com',
      desc: 'We reply within 24 hours',
    },
    {
      icon: <MessageSquare className="w-5 h-5" />,
      label: 'WhatsApp',
      value: 'Chat on WhatsApp',
      href: 'https://wa.me/7000102121',
      desc: 'Fastest response channel',
    },
    {
      icon: <MapPin className="w-5 h-5" />,
      label: 'Our Office',
      value: 'Jabalpur, MP',
      href: '#',
      desc: '1815 Wright Town, Jabalpur, Madhya Pradesh INDIA 482002',
    },
  ];

  return (
    <section
      ref={ sectionRef }
      id="contact"
      className="py-24 bg-white relative overflow-hidden"
    >
      {/* Background decorations */ }
      <div className="absolute top-0 right-0 w-96 h-96 bg-brand-500/5 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-72 h-72 bg-brand-500/5 rounded-full blur-[100px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-6 lg:px-8 relative z-10">

        {/* ── Section Heading ─────────────────────────────────────── */ }
        <div ref={ headingRef } className="text-center mb-16">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-50 border border-brand-100 text-brand-500 text-sm font-bold tracking-widest uppercase mb-6">
            <Sparkles className="w-4 h-4" />
            Get In Touch
          </div>
          <h2 className="text-4xl md:text-5xl font-black tracking-tighter text-brand-950 mb-5">
            We'd love to{ ' ' }
            <span className="text-brand-500">hear from you</span>
          </h2>
          <p className="text-lg text-brand-800 max-w-2xl mx-auto">
            Have a question, want a demo, or need help setting up your clinic? Our team is ready to help you get started.
          </p>
        </div>

        {/* ── Main Grid ───────────────────────────────────────────── */ }
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">

          {/* ── Left: Contact Cards ──────────────────────────────── */ }
          <div ref={ cardsRef } className="space-y-4">
            { contactInfo.map((item) => (
              <a
                key={ item.label }
                href={ item.href }
                target={ item.href.startsWith('http') ? '_blank' : undefined }
                rel={ item.href.startsWith('http') ? 'noopener noreferrer' : undefined }
                className="contact-card group flex items-start gap-5 p-6 rounded-2xl bg-slate-50 border border-slate-100 hover:border-brand-200 hover:bg-brand-50/30 hover:shadow-lg hover:shadow-brand-500/5 transition-all duration-300 will-change-transform hover:-translate-y-0.5"
              >
                <div className="flex-shrink-0 w-11 h-11 rounded-xl bg-brand-500/10 flex items-center justify-center text-brand-500 group-hover:bg-brand-500 group-hover:text-white transition-all duration-300">
                  { item.icon }
                </div>
                <div>
                  <p className="text-xs font-bold tracking-widest uppercase text-slate-400 mb-1">
                    { item.label }
                  </p>
                  <p className="text-brand-950 font-bold text-base leading-tight">
                    { item.value }
                  </p>
                  <p className="text-slate-500 text-sm mt-0.5">{ item.desc }</p>
                </div>
              </a>
            )) }

            {/* Decorative guarantee card */ }
            <div className="contact-card mt-6 p-6 rounded-2xl bg-brand-500 text-white relative overflow-hidden">
              <div className="absolute top-0 right-0 w-40 h-40 bg-white/10 rounded-full blur-2xl pointer-events-none" />
              <p className="text-sm font-bold tracking-widest uppercase text-brand-100 mb-2">Response Guarantee</p>
              <p className="text-2xl font-black leading-tight">
                We respond within<br />
                <span className="text-white">24 hours</span> always.
              </p>
              <p className="text-brand-100 text-sm mt-3 leading-relaxed">
                No bots. No automated runarounds. A real human from the MedBrainix team will get back to you.
              </p>
            </div>
          </div>

          {/* ── Right: Contact Form ──────────────────────────────── */ }
          <div
            ref={ formRef }
            className="bg-slate-50 rounded-[2rem] p-8 md:p-10 border border-slate-100 shadow-sm relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 w-56 h-56 bg-brand-500/5 rounded-full blur-3xl pointer-events-none" />

            { submitted ? (
              /* Success State */
              <div className="flex flex-col items-center justify-center text-center py-16 gap-5">
                <div className="w-16 h-16 rounded-full bg-brand-500/10 flex items-center justify-center">
                  <CheckCircle className="w-8 h-8 text-brand-500" />
                </div>
                <h3 className="text-2xl font-black text-brand-950">Message Sent!</h3>
                <p className="text-brand-800 max-w-xs">
                  Thank you for reaching out. Our team will get back to you within 24 hours.
                </p>
                <button
                  onClick={ () => setSubmitted(false) }
                  className="mt-2 px-6 py-2.5 rounded-full bg-brand-500 text-white font-bold text-sm hover:bg-brand-600 transition-colors"
                >
                  Send Another Message
                </button>
              </div>
            ) : (
              /* Form */
              <form onSubmit={ handleSubmit } className="space-y-5 relative z-10">
                <h3 className="text-2xl font-black text-brand-950 mb-6">
                  Send us a message
                </h3>

                {/* Name */ }
                <div>
                  <label className="block text-sm font-bold text-brand-950 mb-1.5">
                    Full Name <span className="text-brand-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="name"
                    required
                    value={ formData.name }
                    onChange={ handleChange }
                    placeholder="Enter your Name "
                    className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 text-brand-950 placeholder-slate-400 text-sm font-medium focus:outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-500/15 transition-all duration-200"
                  />
                </div>

                {/* Email + Phone row */ }
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-brand-950 mb-1.5">
                      Email <span className="text-brand-500">*</span>
                    </label>
                    <input
                      type="email"
                      name="email"
                      required
                      value={ formData.email }
                      onChange={ handleChange }
                      placeholder="doctor@clinic.com"
                      className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 text-brand-950 placeholder-slate-400 text-sm font-medium focus:outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-500/15 transition-all duration-200"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-brand-950 mb-1.5">
                      Phone
                    </label>
                    <input
                      type="tel"
                      name="phone"
                      value={ formData.phone }
                      onChange={ handleChange }
                      placeholder="+91********"
                      className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 text-brand-950 placeholder-slate-400 text-sm font-medium focus:outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-500/15 transition-all duration-200"
                    />
                  </div>
                </div>

                {/* Message */ }
                <div>
                  <label className="block text-sm font-bold text-brand-950 mb-1.5">
                    Message <span className="text-brand-500">*</span>
                  </label>
                  <textarea
                    name="message"
                    required
                    rows={ 5 }
                    value={ formData.message }
                    onChange={ handleChange }
                    placeholder="Tell us about your clinic and how we can help…"
                    className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 text-brand-950 placeholder-slate-400 text-sm font-medium focus:outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-500/15 transition-all duration-200 resize-none"
                  />
                </div>

                {/* Submit */ }
                <button
                  type="submit"
                  disabled={ loading }
                  className="w-full flex items-center justify-center gap-2.5 py-4 rounded-xl bg-brand-500 text-white font-black text-sm hover:bg-brand-600 active:scale-[0.98] transition-all duration-200 shadow-lg shadow-brand-500/25 disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  { loading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      Sending…
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Send Message
                    </>
                  ) }
                </button>

                <p className="text-center text-xs text-slate-400">
                  By submitting, you agree to our{ ' ' }
                  <a href="#" className="text-brand-500 hover:underline font-medium">
                    Privacy Policy
                  </a>
                  .
                </p>
              </form>
            ) }
          </div>
        </div>
      </div>
    </section>
  );
};

export default ContactUs;
