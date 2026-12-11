import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import Landing from "@/pages/Landing";
import AdminLogin from "@/pages/admin/AdminLogin";
import AdminLayout from "@/pages/admin/AdminLayout";
import AdminHome from "@/pages/admin/AdminHome";
import RestaurantDetail from "@/pages/admin/RestaurantDetail";
import RestaurantLogin from "@/pages/restaurant/RestaurantLogin";
import RestaurantDashboard from "@/pages/restaurant/RestaurantDashboard";
import DevicePage from "@/pages/device/DevicePage";
import OrderDesk from "@/pages/desk/OrderDesk";
import OwnerSettings from "@/pages/admin/OwnerSettings";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminHome />} />
          <Route path="restaurants/:rid" element={<RestaurantDetail />} />
          <Route path="settings" element={<OwnerSettings />} />
        </Route>
        <Route path="/restaurant/login" element={<RestaurantLogin />} />
        <Route path="/restaurant" element={<RestaurantDashboard />} />
        <Route path="/desk" element={<OrderDesk />} />
        <Route path="/device" element={<DevicePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster position="top-center" richColors />
    </BrowserRouter>
  );
}
