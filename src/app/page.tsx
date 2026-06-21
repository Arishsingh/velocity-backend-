import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Features from "@/components/Features";
import IntroDesktop from "@/components/IntroDesktop";
import Composer from "@/components/Composer";
import Footer from "@/components/Footer";
import FAQ from "@/components/FAQ";

export default function Home() {
  return (
    <div className="relative bg-background">
      {/* First page — hero */}
      <div className="relative h-screen flex flex-col overflow-hidden">
        <Navbar />
        <Hero />
      </div>

      {/* Next pages */}
      <Features />
      <Composer />
      <FAQ />
      <IntroDesktop />
      <Footer />
    </div>
  );
}
