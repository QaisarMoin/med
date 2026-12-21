import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Mail } from 'lucide-react';
import logo from '../../assets/Logo.png';

const Footer = () => {
  return (
    <footer className="bg-slate-900 text-slate-400 py-16 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">

        <div className="grid grid-cols-1 md:grid-cols-5 gap-12 mb-16">
          <div className="col-span-1 md:col-span-1 mt-[-60px]">
            <div className="mb-6 flex flex-col items-start gap-0">
              <img src={ logo } alt="MedBrainix Logo" className="h-24 w-auto -ml-2" />
              <span className="text-2xl font-black text-brand-400 tracking-tight">MedBrainix.</span>
            </div>
            <p className="text-sm text-slate-500 leading-relaxed mb-6">
              Empowering healthcare professionals with next-generation data tools.
            </p>
            <div className="flex space-x-4">
              <a href="#" className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center hover:bg-brand-500 transition-colors text-white">X</a>
              <a href="#" className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center hover:bg-brand-500 transition-colors text-white">In</a>
            </div>
          </div>

          <div>
            <h4 className="text-white font-bold mb-4">Product</h4>
            <ul className="space-y-3 text-sm">
              <li><a href="/#features" rel="noopener noreferrer" className="hover:text-brand-400 transition-colors">Features</a></li>
              <li><a href="#" target="_blank" rel="noopener noreferrer" className="hover:text-brand-400 transition-colors">Integrations</a></li>
              <li><a href="/#pricing" className="hover:text-brand-400 transition-colors">Pricing</a></li>
              <li><a href="#" target="_blank" rel="noopener noreferrer" className="hover:text-brand-400 transition-colors">Changelog</a></li>
            </ul>
          </div>

          <div>
            <h4 className="text-white font-bold mb-4">Company</h4>
            <ul className="space-y-3 text-sm">
              <li><a href="#" target="_blank" rel="noopener noreferrer" className="hover:text-brand-400 transition-colors">About</a></li>
              <li><a href="/#contact" className="hover:text-brand-400 transition-colors">Contact</a></li>

            </ul>

          </div>

          <div>
            <h4 className="text-white font-bold mb-4">Legal</h4>
            <ul className="space-y-3 text-sm">
              <li><Link to="/privacy-policy" onClick={ () => window.scrollTo(0, 0) } className="hover:text-brand-400 transition-colors">Privacy Policy</Link></li>
              <li><Link to="/terms-of-service" onClick={ () => window.scrollTo(0, 0) } className="hover:text-brand-400 transition-colors">Terms of Service</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-white font-bold mb-4">Contact Us</h4>
            <ul className="space-y-4 text-sm">
              <li className="flex items-start">
                <MapPin className="w-5 h-5 text-brand-500 mr-3 flex-shrink-0 mt-0.5" />
                <span>1815 Wright Town, Jabalpur,<br />Madhya Pradesh INDIA 482002</span>
              </li>
              <li className="flex items-center">
                <Phone className="w-5 h-5 text-brand-500 mr-3 flex-shrink-0" />
                <a href="tel:+917000102121" className="hover:text-white transition-colors">+9170001 02121</a>
              </li>
              <li className="flex items-center">
                <Mail className="w-5 h-5 text-brand-500 mr-3 flex-shrink-0" />
                <a href="mailto:doaguruinfosystems@gmail.com" className="hover:text-white transition-colors">doaguruinfosystems@gmail.com</a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-800 flex flex-col md:flex-row justify-between items-center text-sm">
          <p>&copy; { new Date().getFullYear() } MedBrainix Solutions Inc. All rights reserved.</p>

        </div>
      </div>
    </footer>
  );
};

export default Footer;
