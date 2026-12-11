import { Outlet } from "react-router-dom";
import SuperAdminSidebar from "../components/SuperAdminSidebar";

export default function SuperAdminLayout() {
  return (
    <div className="min-h-screen bg-[#FAF7F1] bg-[radial-gradient(1200px_500px_at_100%_-10%,rgba(234,223,191,0.45),transparent_60%)]">
      <SuperAdminSidebar />

      {/* Main Content */}
      <main className="min-h-screen pt-16 md:ml-64 md:pt-0">
        <div className="mx-auto max-w-[1440px] p-5 md:p-8 lg:p-10">
          <Outlet />
        </div>
      </main>
    </div>
  );
}