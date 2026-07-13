import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';

/**
 * Pricing section for the landing page.
 *
 * Two simple side-by-side components:
 * 1. Platform Fee — flat monthly fee per firm.
 * 2. Per Accountant — per-user monthly seat license.
 *
 * A single gold "Get Started" CTA routes authenticated users to their
 * dashboard and new users to the signup flow.
 */
export default function PricingSection() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const handleGetStarted = () => {
    if (user) {
      navigate('/dashboard');
    } else {
      navigate('/signup');
    }
  };

  return (
    <section id="pricing" className="bg-navy border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 lg:py-28">
        {/* Section Header */}
        <div className="text-center mb-14">
          <h2
            className="text-4xl lg:text-5xl font-bold text-white mb-4"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Simple, Transparent Pricing
          </h2>
          <p
            className="text-lg text-gray-400 max-w-2xl mx-auto"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Two components. No hidden fees.
          </p>
        </div>

        {/* Two Component Cards */}
        <div className="grid md:grid-cols-2 gap-8 items-stretch max-w-5xl mx-auto">
          {/* Card 1: Platform Fee */}
          <div className="relative bg-white border border-gold/30 flex flex-col">
            <div className="p-8 flex flex-col flex-1">
              <h3
                className="text-2xl font-bold text-navy mb-1"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                Platform Fee
              </h3>
              <div
                className="text-sm font-semibold text-gold mb-6"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Per firm per month
              </div>

              <div className="w-full h-px bg-gold/40 mb-6" />

              <div
                className="text-4xl lg:text-5xl font-bold text-navy mb-6"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                150 KWD
              </div>

              <p
                className="text-sm text-gray-600 leading-relaxed flex-1"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Covers your firm admin dashboard, team management, compliance reporting, and full platform access.
              </p>
            </div>
          </div>

          {/* Card 2: Per Accountant */}
          <div className="relative bg-white border border-gold/30 flex flex-col">
            <div className="p-8 flex flex-col flex-1">
              <h3
                className="text-2xl font-bold text-navy mb-1"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                Per Accountant
              </h3>
              <div
                className="text-sm font-semibold text-gold mb-6"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Per user per month
              </div>

              <div className="w-full h-px bg-gold/40 mb-6" />

              <div
                className="text-4xl lg:text-5xl font-bold text-navy mb-6"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                25 KWD
              </div>

              <p
                className="text-sm text-gray-600 leading-relaxed flex-1"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Each accountant gets full invoice processing access with a generous monthly invoice allowance.
              </p>
            </div>
          </div>
        </div>

        {/* Centered CTA Button */}
        <div className="text-center mt-12">
          <Button
            onClick={handleGetStarted}
            className="font-semibold text-sm px-10 py-6 bg-gold text-navy hover:bg-gold/90 transition-colors"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Get Started
          </Button>
        </div>

        {/* Fine Print */}
        <div className="text-center mt-6">
          <p
            className="text-gray-400 text-sm"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            No hidden fees. Annual contracts available with 2 months free.
          </p>
        </div>
      </div>
    </section>
  );
}