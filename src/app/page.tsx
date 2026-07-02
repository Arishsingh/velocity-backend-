import Navbar from "@/components/Navbar";
import OAuthRedirect from "@/components/OAuthRedirect";
import Hero from "@/components/Hero";
import Features from "@/components/Features";
import IntroDesktop from "@/components/IntroDesktop";
import Composer from "@/components/Composer";
import Footer from "@/components/Footer";
import FAQ from "@/components/FAQ";

export default function Home() {
  return (
    <div className="force-light relative bg-background">
      <OAuthRedirect />
      <div className="relative flex min-h-screen flex-col overflow-hidden lg:h-screen">
        <Navbar />
        <Hero />
      </div>

      <Features />
      <Composer />
      <FAQ />
      <IntroDesktop />
      <Footer />
    </div>
  );
}
