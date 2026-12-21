import React, { useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import WhatsAppButton from '../components/WhatsAppButton';
import { Sparkles, ArrowRight, Calendar, User, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { Helmet } from 'react-helmet';
import { formatDateIST } from '../../utils/date.util';
import { sanitizeRichHtml } from '../../utils/htmlSanitizer.util';

const Blog = () => {
  const [blogs, setBlogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    window.scrollTo(0, 0);

    const fetchBlogs = async () => {
      try {
        const response = await axios.get(`${import.meta.env.VITE_BLOG_API_BASE_URL}/api/medbrainix-blogs/allBlogs`);
        setBlogs(response.data);
      } catch (error) {
        console.error("Error fetching blogs:", error);
      } finally {
        setLoading(false);
      }
    };
    
    fetchBlogs();
  }, []);

  return (
    <div className="relative bg-white font-sans text-brand-950">
      <Helmet>
        <title>MedBrainix Blog – AI &amp; Voice Tech Insights for Indian Clinics</title>
        <meta name="description" content="Explore tips, trends & updates on AI clinic management, voice prescriptions & EMR software — insights built for doctors and clinics across India." />
        <link rel="canonical" href="https://medbrainix.com/blog/" />
      </Helmet>
      <Navbar />
      
      <main className="pt-32 pb-24">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <h1 className="text-4xl md:text-5xl font-black tracking-tighter text-brand-950 mb-12 text-center">
             Latest from our <span className="text-brand-500">Blog</span>
          </h1>

          {loading ? (
             <div className="flex justify-center py-20">
               <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-500"></div>
             </div>
          ) : blogs.length === 0 ? (
             <div className="text-center py-20 bg-slate-50 rounded-3xl border border-slate-100">
                <h3 className="text-xl font-bold text-slate-500">No blogs found</h3>
             </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {blogs.map((blog) => (
                <article key={blog._id || blog.id} className="bg-slate-50 rounded-3xl border border-slate-100 overflow-hidden shadow-sm hover:shadow-lg transition-all group flex flex-col">
                  <div className="h-48 overflow-hidden relative">
                    <div className="absolute top-4 left-4 z-10">
                      <span className="px-3 py-1 bg-white/90 backdrop-blur-sm rounded-full text-xs font-bold text-brand-600 shadow-sm">
                        {blog.category || 'Blog'}
                      </span>
                    </div>
                    {blog.image_url && (
                       <img src={`${import.meta.env.VITE_BLOG_API_BASE_URL}${blog.image_url}`} alt={blog.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    )}
                  </div>
                  <div className="p-6 flex flex-col flex-grow">
                    <div className="flex items-center gap-4 mb-4 text-xs font-bold text-slate-400 uppercase tracking-wider">
                      <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {formatDateIST(blog.createdAt || new Date(), 'DD MMM YYYY')}</span>
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> 5 min read</span>
                    </div>
                    <h2 className="text-xl font-black text-brand-950 mb-3 leading-tight group-hover:text-brand-500 transition-colors line-clamp-2">
                      <Link to={`/blog/${blog.slug || blog._id || blog.id}`}>
                        {blog.title}
                      </Link>
                    </h2>
                    <div 
                      className="text-brand-800 text-sm leading-relaxed mb-6 line-clamp-3 flex-grow prose prose-sm max-w-none"
                      dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(blog.excerpt || blog.content) }}
                    />
                    <Link to={`/blog/${blog.slug || blog._id || blog.id}`} className="inline-flex items-center gap-2 text-brand-500 font-bold text-sm hover:text-brand-600 transition-colors mt-auto">
                      Read Article <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}

        </div>
      </main>

      <Footer />
      <WhatsAppButton />
    </div>
  );
};

export default Blog;
