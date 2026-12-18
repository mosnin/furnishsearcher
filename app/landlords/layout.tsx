import "@/components/public-experience/property.css";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";

/** Public profile shell: the property page family (Instrument Sans, 1180px column). */
export default function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="public-site">
      <Navbar />
      <main className="public-detail w-property w-profile">
        <div className="public-detail-inner">{children}</div>
      </main>
      <Footer />
    </div>
  );
}
