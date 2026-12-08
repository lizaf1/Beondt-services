/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { Helmet, HelmetProvider } from 'react-helmet-async';
import { motion, AnimatePresence } from 'framer-motion';
import ScrollToTop from '@/components/layout/ScrollToTop';
import Home from '@/pages/Home';
import About from '@/pages/About';
import Industries from '@/pages/Industries';
import Services from '@/pages/Services';
import Process from '@/pages/Process';
import Contact from '@/pages/Contact';
import Quote from '@/pages/Quote';
import QualityControl from '@/pages/QualityControl';
import Blog from '@/pages/Blog';
import BlogPostDetail from '@/pages/BlogPostDetail';
import Privacy from '@/pages/Privacy';
import Terms from '@/pages/Terms';

import Login from '@/pages/admin/Login';
import Dashboard from '@/pages/admin/Dashboard';

import { ContentProvider } from '@/context/ContentContext';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Uncaught UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8F9FA] p-6">
          <div className="max-w-md w-full bg-white rounded-2xl shadow-lg border border-gray-200 p-8 text-center space-y-4">
            <h1 className="text-xl font-bold text-brand-dark uppercase tracking-tight">Something went wrong</h1>
            <p className="text-sm text-gray-600">{this.state.message}</p>
            <div className="flex gap-3 justify-center pt-2">
              <button
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-lg bg-brand-green text-white text-sm font-semibold hover:opacity-90"
              >
                Reload Page
              </button>
              <a
                href="/admin/login"
                className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Admin Login
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const PageWrapper = ({ children }: { children: React.ReactNode }) => (
  <motion.div
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -10 }}
    transition={{ duration: 0.3, ease: 'easeOut' }}
  >
    {children}
  </motion.div>
);

const AnimatedRoutes = () => {
  const location = useLocation();
  
  return (
    <AnimatePresence mode="wait">
      <Routes location={location}>
        <Route path="/" element={<PageWrapper><Home /></PageWrapper>} />
        <Route path="/about" element={<PageWrapper><About /></PageWrapper>} />
        <Route path="/industries" element={<PageWrapper><Industries /></PageWrapper>} />
        <Route path="/services" element={<PageWrapper><Services /></PageWrapper>} />
        <Route path="/process" element={<PageWrapper><Process /></PageWrapper>} />
        <Route path="/quality-control" element={<PageWrapper><QualityControl /></PageWrapper>} />
        <Route path="/blog" element={<PageWrapper><Blog /></PageWrapper>} />
        <Route path="/blog/:id" element={<PageWrapper><BlogPostDetail /></PageWrapper>} />
        <Route path="/contact" element={<PageWrapper><Contact /></PageWrapper>} />
        <Route path="/quote" element={<PageWrapper><Quote /></PageWrapper>} />
        <Route path="/privacy" element={<PageWrapper><Privacy /></PageWrapper>} />
        <Route path="/terms" element={<PageWrapper><Terms /></PageWrapper>} />
        
        {/* Admin Routes */}
        <Route path="/admin/login" element={<PageWrapper><Login /></PageWrapper>} />
        <Route path="/admin/dashboard" element={<PageWrapper><Dashboard /></PageWrapper>} />
      </Routes>
    </AnimatePresence>
  );
};

export default function App() {
  return (
    <HelmetProvider>
      <ContentProvider>
        <Router>
          <Helmet>
            <title>BEONDT Sourcing | China Industrial & Building Materials Procurement Experts</title>
            <meta name="description" content="BEONDT Sourcing provides professional China sourcing services for machinery, electronics, agricultural technology, and building materials including marble, granite, and ceramics." />
            <meta name="keywords" content="China industrial sourcing company, Machinery sourcing China, Building materials sourcing China, Marble granite supplier China, Electronics manufacturer China, Agricultural equipment sourcing China, OEM manufacturing China" />
            
            {/* Open Graph / Facebook */}
            <meta property="og:type" content="website" />
            <meta property="og:url" content="https://www.beondt.info/" />
            <meta property="og:title" content="BEONDT Sourcing | China Industrial & Building Materials Procurement Experts" />
            <meta property="og:description" content="BEONDT Sourcing provides professional China sourcing services for machinery, electronics, agricultural technology, and building materials including marble, granite, and ceramics." />
            <meta property="og:image" content="https://zpuqyadmuzrqlkmpqoaa.supabase.co/storage/v1/object/public/images/public/Untitled%20design%20(7).png" />
            <meta property="og:site_name" content="BEONDT Sourcing" />
            <meta property="og:locale" content="en_US" />

            {/* Twitter */}
            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:url" content="https://www.beondt.info/" />
            <meta name="twitter:title" content="BEONDT Sourcing | China Industrial & Building Materials Procurement Experts" />
            <meta name="twitter:description" content="BEONDT Sourcing provides professional China sourcing services for machinery, electronics, agricultural technology, and building materials including marble, granite, and ceramics." />
            <meta name="twitter:image" content="https://zpuqyadmuzrqlkmpqoaa.supabase.co/storage/v1/object/public/images/public/Untitled%20design%20(7).png" />
          </Helmet>
          <ScrollToTop />
          <ErrorBoundary>
            <AnimatedRoutes />
          </ErrorBoundary>
        </Router>
      </ContentProvider>
    </HelmetProvider>
  );
}
