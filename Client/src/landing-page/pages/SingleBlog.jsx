import React, { useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import WhatsAppButton from '../components/WhatsAppButton';
import { Sparkles, ArrowRight, Calendar, User, Clock, Mail, ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import axios from 'axios';
import { Helmet } from 'react-helmet';
import { formatDateIST } from '../../utils/date.util';
import { sanitizeRichHtml } from '../../utils/htmlSanitizer.util';

const SingleBlog = () => {
  const { id } = useParams();
  const [blogData, setBlogData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    window.scrollTo(0, 0);
    
    const fetchSingleBlog = async () => {
      try {
        const response = await axios.get(`${import.meta.env.VITE_BLOG_API_BASE_URL}/api/medbrainix-blogs/${id}`);
        setBlogData(response.data);
        
        if (response.data) {
           document.title = response.data.title;
        }
      } catch (error) {
        console.error("Error fetching single blog:", error);
      } finally {
        setLoading(false);
      }
    };
    
    fetchSingleBlog();
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-500"></div>
      </div>
    );
  }

  if (!blogData) {
    return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-white font-sans text-brand-950">
           <h2 className="text-2xl font-black mb-4">Blog Not Found</h2>
           <Link to="/blog" className="text-brand-500 font-bold hover:underline">Return to Blogs</Link>
        </div>
    );
  }

  // ── SEO helpers ─────────────────────────────────────────────────────────────
  // Single source of truth for the canonical slug — used in canonical link,
  // schema @id, and mainEntityOfPage so they are guaranteed identical.
  const blogSlug    = blogData.slug || blogData._id || blogData.id;
  const canonicalUrl = `https://medbrainix.com/blog/${blogSlug}`;

  // Strip HTML tags from excerpt for plain-text meta description
  const plainExcerpt = blogData.excerpt
    ? blogData.excerpt.replace(/<[^>]+>/g, '').trim().slice(0, 160)
    : blogData.title;

  // Ensure image is always an absolute https:// URL.
  // VITE_BLOG_API_BASE_URL may already include the protocol; guard against
  // double-prefixing if image_url itself is already absolute.
  const absoluteImageUrl = blogData.image_url
    ? (blogData.image_url.startsWith('http')
        ? blogData.image_url
        : `${import.meta.env.VITE_BLOG_API_BASE_URL}${blogData.image_url}`)
    : null;

  // datePublished: use createdAt or date from API, never a runtime timestamp.
  const datePublished = blogData.createdAt || blogData.date || null;
  // dateModified: ONLY use a real "updated" field from the API.
  // Do NOT fall back to createdAt — if the article was never edited,
  // omitting dateModified is more truthful than setting it equal to datePublished.
  const dateModified  = blogData.updatedAt || null;
  // ────────────────────────────────────────────────────────────────────────────

  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${canonicalUrl}#article`,
    "headline": blogData.title,
    "description": plainExcerpt,
    "image": absoluteImageUrl ? [absoluteImageUrl] : [],
    "author": {
      "@type": "Person",
      "name": blogData.author || "MedBrainix Team"
    },
    "publisher": {
      "@type": "Organization",
      "name": "MedBrainix",
      "logo": {
        "@type": "ImageObject",
        "url": "https://medbrainix.com/favicon.png"
      }
    },
    ...(datePublished && { "datePublished": datePublished }),
    ...(dateModified  && { "dateModified":  dateModified  }),
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": canonicalUrl   // ← exactly same as canonical link, no divergence
    }
  };

  return (
    <div className="relative bg-white font-sans text-brand-950">
      <Helmet>
        <title>{blogData.title} | MedBrainix Blog</title>
        <meta name="description" content={plainExcerpt} />
        <link rel="canonical" href={canonicalUrl} />
        <script type="application/ld+json">{JSON.stringify(articleSchema)}</script>
      </Helmet>
      <Navbar />
      
      <main className="pt-32 pb-24">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          {/* Back Button */}
          <Link to="/blog" className="inline-flex items-center gap-2 text-brand-500 font-bold text-sm hover:text-brand-600 transition-colors mb-8">
            <ArrowLeft className="w-4 h-4" /> Back to all blogs
          </Link>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
            {/* Featured Article */}
            <article className="lg:col-span-2 space-y-12">
              <section className="bg-slate-50 rounded-[2.5rem] p-8 md:p-12 border border-slate-100 shadow-sm overflow-hidden relative group">
                <div className="absolute top-0 right-0 w-64 h-64 bg-brand-500/5 rounded-full blur-3xl -tr-8 transition-colors group-hover:bg-brand-500/10"></div>
                
                <div className="relative z-10">
                  <div className="flex items-center gap-6 mb-6 text-sm font-bold text-slate-400 uppercase tracking-widest">
                    <span className="flex items-center gap-2"><Calendar className="w-4 h-4" /> {blogData.date || formatDateIST(blogData.createdAt || new Date(), 'DD MMM YYYY')}</span>
                    <span className="flex items-center gap-2"><User className="w-4 h-4" /> {blogData.author || 'Admin'}</span>
                    <span className="flex items-center gap-2"><Clock className="w-4 h-4" /> {blogData.readTime || '5 min read'}</span>
                  </div>

                  <h1 className="text-3xl md:text-4xl font-black text-brand-950 mb-6 leading-tight">
                    {blogData.title}
                  </h1>
                  
                  {blogData.image_url && (
                    <div className="mb-8 rounded-2xl overflow-hidden shadow-sm">
                      <img src={`${import.meta.env.VITE_BLOG_API_BASE_URL}${blogData.image_url}`} alt={blogData.title} className="w-full h-auto object-cover" />
                    </div>
                  )}

                  <div className="space-y-6 text-brand-800 leading-relaxed text-lg blog-content" 
                       dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(blogData.content) }}>
                  </div>


                </div>
              </section>

            </article>

            {/* Sidebar */}
            <aside className="space-y-8">
              <div className="bg-brand-500 p-8 rounded-[2rem] text-white shadow-2xl shadow-brand-500/20">
                <h3 className="text-2xl font-black mb-4">Start Growing Your Clinic Today</h3>
                <p className="text-brand-50 mb-8 text-sm leading-relaxed font-medium">
                  Join hundreds of doctors who have transformed their practice with MedBrainix AI. Save up to 2 hours every single day.
                </p>
                <Link to="/clinic-signup" className="w-full py-4 bg-white text-brand-500 rounded-2xl font-black text-sm flex items-center justify-center gap-2 hover:bg-slate-50 transition-colors">
                  Get Started Free
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>


            </aside>
          </div>
        </div>
      </main>

      <Footer />
      <WhatsAppButton />
    </div>
  );
};

export default SingleBlog;
