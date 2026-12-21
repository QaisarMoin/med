import React, { useRef, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Menu, X, ArrowRight } from 'lucide-react';
import Logo from '../../assets/Logo.png';


const Navbar = () => {
  const navRef = useRef(null);
  const mobileMenuRef = useRef(null);
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  useGSAP(() => {
    const navItems = gsap.utils.toArray('.nav-item');
    gsap.from(navItems, {
      y: -20,
      opacity: 0,
      stagger: 0.1,
      ease: "power3.out",
      duration: 0.8,
    });
  }, { scope: navRef, dependencies: [] });

  useGSAP(() => {
    if (isMenuOpen) {
      gsap.to(mobileMenuRef.current, {
        x: 0,
        opacity: 1,
        duration: 0.5,
        ease: "power3.out",
        pointerEvents: 'auto'
      });
      // Animate mobile items
      gsap.from('.mobile-nav-item', {
        x: 20,
        opacity: 0,
        stagger: 0.1,
        duration: 0.4,
        ease: "power2.out",
        delay: 0.2
      });
    } else {
      gsap.to(mobileMenuRef.current, {
        x: '100%',
        opacity: 0,
        duration: 0.4,
        ease: "power3.in",
        pointerEvents: 'none'
      });
    }
  }, { scope: navRef, dependencies: [isMenuOpen] });

  const handleNavClick = (e, item) => {
    const id = item.toLowerCase().replace(/\s+/g, '-');
    setIsMenuOpen(false);

    if (location.pathname === '/') {
      e.preventDefault();
      const element = document.getElementById(id);
      if (element) {
        gsap.to(window, {
          scrollTo: { y: element, offsetY: 100 },
          duration: 1.5,
          ease: "power4.inOut"
        });
      }
    }
  };

  useEffect(() => {
    if (location.pathname === '/' && location.hash) {
      const id = location.hash.substring(1);
      setTimeout(() => {
        const element = document.getElementById(id);
        if (element) {
          gsap.to(window, {
            scrollTo: { y: element, offsetY: 100 },
            duration: 1.5,
            ease: "power4.inOut"
          });
        }
      }, 500);
    }
  }, [location]);

  return (
    <>
      <nav ref={navRef} className="fixed top-0 left-0 w-full z-50 backdrop-blur-md bg-white/70 border-b border-brand-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-4 flex items-center justify-between">
          <Link to="/" className="nav-item flex items-center space-x-3 text-2xl font-black tracking-tighter text-brand-500">
            <div className="relative w-20 h-12 flex items-center justify-center">
              <img src={Logo} alt="MedBrainix Logo" className="absolute w-32 h-32 max-w-none object-contain" style={{ top: '50%', transform: 'translateY(-50%)' }} />
            </div>
            <span>MedBrainix.</span>
          </Link>

          {/* Desktop Links */}
          <div className="hidden md:flex space-x-8 text-sm font-medium text-brand-800">
            {['Features', 'How it Works', 'Pricing', 'FAQ'].map((item) => (
              <a
                key={item}
                href={`/#${item.toLowerCase().replace(/\s+/g, '-')}`}
                onClick={(e) => handleNavClick(e, item)}
                className="nav-item hover:text-brand-500 transition-colors cursor-pointer"
              >
                {item}
              </a>
            ))}
            <Link
              to="/blog"
              onClick={() => window.scrollTo(0, 0)}
              className="nav-item hover:text-brand-500 transition-colors cursor-pointer"
            >
              Blog
            </Link>
          </div>

          {/* Desktop Actions */}
          <div className="hidden md:flex items-center space-x-4">
            <Link
              to="/login"
              onClick={() => window.scrollTo(0, 0)}
              className="nav-item px-4 py-2 text-sm font-medium text-slate-700 hover:text-brand-500 transition-colors font-bold uppercase tracking-widest text-[10px]"
            >
              Login
            </Link>
            <Link 
              to="/book-demo"
              className="nav-item px-6 py-2.5 text-sm font-semibold text-white bg-brand-500 rounded-full hover:bg-brand-700 transition-colors shadow-lg shadow-brand-500/20"
            >
              Book a Demo
            </Link>
          </div>

          {/* Hamburger Menu Toggle */}
          <button 
            className="md:hidden p-2 text-brand-800 hover:text-brand-500 transition-colors"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
          >
            {isMenuOpen ? <X size={28} /> : <Menu size={28} />}
          </button>
        </div>

        {/* Mobile Menu Sidebar Overlay */}
        <div 
          ref={mobileMenuRef}
          className="fixed top-[73px] right-0 w-full h-[calc(100vh-73px)] bg-white/95 backdrop-blur-xl z-40 border-l border-brand-50 md:hidden flex flex-col items-center justify-start pt-12 px-6"
          style={{ transform: 'translateX(100%)', opacity: 0, pointerEvents: 'none' }}
        >
          <div className="flex flex-col space-y-6 w-full text-center">
            {['Features', 'How it Works', 'Pricing', 'FAQ'].map((item) => (
              <a
                key={item}
                href={`/#${item.toLowerCase().replace(/\s+/g, '-')}`}
                onClick={(e) => handleNavClick(e, item)}
                className="mobile-nav-item text-xl font-bold text-slate-800 hover:text-brand-500 transition-colors py-4 border-b border-slate-100"
              >
                {item}
              </a>
            ))}
            <Link
              to="/blog"
              onClick={() => { setIsMenuOpen(false); window.scrollTo(0, 0); }}
              className="mobile-nav-item text-xl font-bold text-slate-800 hover:text-brand-500 transition-colors py-4 border-b border-slate-100"
            >
              Blog
            </Link>
            
            <div className="flex flex-col space-y-4 pt-8">
              <Link
                to="/login"
                onClick={() => { setIsMenuOpen(false); window.scrollTo(0, 0); }}
                className="mobile-nav-item w-full py-4 text-center text-sm font-black text-slate-400 uppercase tracking-widest border border-slate-200 rounded-2xl"
              >
                Sign In
              </Link>
              <Link 
                to="/book-demo" 
                onClick={() => setIsMenuOpen(false)}
                className="mobile-nav-item w-full py-4 text-sm font-bold text-white bg-brand-500 rounded-2xl shadow-xl shadow-brand-500/20 flex items-center justify-center space-x-2"
              >
                <span>Book a Demo</span>
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>

          <div className="mt-auto pb-12 text-slate-400 text-xs font-medium">
            &copy; {new Date().getFullYear()} MedBrainix Assistants.
          </div>
        </div>
      </nav>
      
      {/* Backdrop for mobile menu */}
      {isMenuOpen && (
        <div 
          className="fixed inset-0 bg-slate-900/20 backdrop-blur-sm z-30 md:hidden"
          onClick={() => setIsMenuOpen(false)}
        />
      )}
    </>
  );
};

export default Navbar;
