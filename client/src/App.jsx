import { useSite } from './components/SiteContext.jsx';
import Portal from './pages/platform/Portal.jsx';
import PlatformAccess from './pages/platform/Access.jsx';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { CustomerProvider } from './components/CustomerContext.jsx';
import JoinRequestModal from './components/JoinRequestModal.jsx';
import { RequireStaff, StaffProvider } from './components/StaffContext.jsx';
import StaffShell from './components/StaffShell.jsx';
import ScanPage from './pages/customer/ScanPage.jsx';
import TabPage, { NoTab } from './pages/customer/TabPage.jsx';
import JoinWaiting from './pages/customer/JoinWaiting.jsx';
import BillPage from './pages/customer/BillPage.jsx';
import Login from './pages/staff/Login.jsx';
import Tables from './pages/staff/Tables.jsx';
import AddItems from './pages/staff/AddItems.jsx';
import Disputes from './pages/admin/Disputes.jsx';
import ManageTables from './pages/admin/ManageTables.jsx';
import ManageCategories from './pages/admin/ManageCategories.jsx';
import ManageWaiters from './pages/admin/ManageWaiters.jsx';
import ManageMenu from './pages/admin/ManageMenu.jsx';
import Dashboard from './pages/admin/Dashboard.jsx';
import Predictions from './pages/admin/Predictions.jsx';
import Sessions from './pages/admin/Sessions.jsx';
import BillingSettings from './pages/admin/BillingSettings.jsx';
import Offers from './pages/admin/Offers.jsx';
import AuditLog from './pages/admin/AuditLog.jsx';
import PaymentInfo from './pages/admin/PaymentInfo.jsx';

// Customer and staff trees are separate providers: a customer page never touches a staff token.
const CustomerLayout = () => <CustomerProvider><Outlet /><JoinRequestModal /></CustomerProvider>;
const StaffLayout = () => <StaffProvider><Outlet /></StaffProvider>;

export default function App() {
  const site = useSite();
  if (site.platform) return <Portal />;
  return (
    <Routes>
      <Route path="/recover/:token" element={<ScanPage />} />
      <Route path="/r/:token" element={<ScanPage />} />
      <Route path="/j/:token" element={<ScanPage />} />
      <Route element={<CustomerLayout />}>
        <Route path="/tab" element={<TabPage />} />
        <Route path="/waiting" element={<JoinWaiting />} />
        <Route path="/bill" element={<BillPage />} />
      </Route>

      <Route element={<StaffLayout />}>
        <Route path="/platform-access" element={<PlatformAccess />} />
        <Route path="/staff/login" element={<Login />} />
        <Route element={<RequireStaff><StaffShell /></RequireStaff>}>
          <Route path="/staff" element={<RequireStaff role="WAITER"><Tables /></RequireStaff>} />
          <Route path="/staff/booking/:bookingId" element={<RequireStaff role="WAITER"><AddItems /></RequireStaff>} />
          <Route path="/admin/disputes" element={<RequireStaff role="MANAGER"><Disputes /></RequireStaff>} />
          <Route path="/admin/tables" element={<RequireStaff role="MANAGER"><ManageTables /></RequireStaff>} />
          <Route path="/admin/categories" element={<RequireStaff role="MANAGER"><ManageCategories /></RequireStaff>} />
          <Route path="/admin/waiters" element={<RequireStaff role="MANAGER"><ManageWaiters /></RequireStaff>} />
          <Route path="/admin/offers" element={<RequireStaff role="MANAGER"><Offers /></RequireStaff>} />
          <Route path="/admin/menu" element={<RequireStaff role="MANAGER"><ManageMenu /></RequireStaff>} />
          <Route path="/admin/dashboard" element={<RequireStaff role="MANAGER"><Dashboard /></RequireStaff>} />
          <Route path="/admin/predictions" element={<RequireStaff role="MANAGER"><Predictions /></RequireStaff>} />
          <Route path="/admin/sessions" element={<RequireStaff role="MANAGER"><Sessions /></RequireStaff>} />
          <Route path="/admin/billing" element={<RequireStaff role="MANAGER"><BillingSettings /></RequireStaff>} />
          <Route path="/admin/payment-info" element={<RequireStaff role="MANAGER"><PaymentInfo /></RequireStaff>} />
          <Route path="/admin/audit" element={<RequireStaff role="MANAGER"><AuditLog /></RequireStaff>} />
        </Route>
      </Route>

      <Route path="/" element={<CustomerLayout />}><Route index element={<Navigate to="/tab" replace />} /></Route>
      <Route path="*" element={<NoTab />} />
    </Routes>
  );
}
