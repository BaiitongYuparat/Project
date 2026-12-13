import { Outlet } from "react-router-dom";
import ShopAdminSidebar from "../components/ShopAdminSidebar";

export default function ShopAdminLayout() {
  return (
    <div className="min-h-screen bg-[#FAF7F1] text-left bg-[radial-gradient(1100px_480px_at_100%_-10%,rgba(207,174,110,0.22),transparent_60%),radial-gradient(900px_420px_at_0%_110%,rgba(234,223,191,0.45),transparent_60%)] bg-fixed">
      <ShopAdminSidebar />

      {/* Main Content */}
      <main className="min-h-screen pt-16 md:ml-64 md:pt-0">
        <div className="mx-auto max-w-[1440px]">
          <Outlet />
        </div>
      </main>
    </div>
  );
}