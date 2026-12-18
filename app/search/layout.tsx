import Navbar from "@/components/navbar";
import "@/components/public-experience/search.css";
export default function SearchLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="public-site">
      <Navbar />
      {children}
    </div>
  );
}
