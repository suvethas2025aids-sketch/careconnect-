import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import AppLayout from './components/AppLayout';
import ProtectedRoute from './components/ProtectedRoute';
import Toast from './components/Toast';
import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import DoctorsPage from './pages/DoctorsPage';
import AppointmentsPage from './pages/AppointmentsPage';
import RecordsPage from './pages/RecordsPage';
import ConsultationsPage from './pages/ConsultationsPage';
import AccountsPage from './pages/AccountsPage';
import ProfilePage from './pages/ProfilePage';
import AssessmentsPage from './pages/AssessmentsPage';
import PharmacyPage from './pages/PharmacyPage';
import LabPage from './pages/LabPage';
import BillingPage from './pages/BillingPage';
import AdminOpsPage from './pages/AdminOpsPage';

function RoleRoute({ roles, children }) {
  const { user } = useAuth();
  return roles.includes(user.role) ? children : <Navigate to="/" replace />;
}

function ApplicationRoutes() {
  const { notice, setNotice } = useAuth();
  return (
    <>
      <Toast notice={notice} onClose={() => setNotice(null)} />
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="doctors" element={<RoleRoute roles={['patient']}><DoctorsPage /></RoleRoute>} />
            <Route path="appointments" element={<RoleRoute roles={['patient', 'doctor', 'admin', 'receptionist']}><AppointmentsPage /></RoleRoute>} />
            <Route path="records" element={<RoleRoute roles={['doctor', 'patient']}><RecordsPage /></RoleRoute>} />
            <Route path="consultations" element={<RoleRoute roles={['doctor', 'patient']}><ConsultationsPage /></RoleRoute>} />
            <Route path="pharmacy" element={<RoleRoute roles={['pharmacist', 'admin']}><PharmacyPage /></RoleRoute>} />
            <Route path="lab" element={<RoleRoute roles={['lab_staff', 'doctor', 'patient', 'admin']}><LabPage /></RoleRoute>} />
            <Route path="billing" element={<RoleRoute roles={['patient', 'receptionist', 'admin']}><BillingPage /></RoleRoute>} />
            <Route path="accounts" element={<RoleRoute roles={['admin']}><AccountsPage /></RoleRoute>} />
            <Route path="admin-ops" element={<RoleRoute roles={['admin']}><AdminOpsPage /></RoleRoute>} />
            <Route path="profile" element={<RoleRoute roles={['doctor', 'patient', 'receptionist', 'pharmacist', 'lab_staff']}><ProfilePage /></RoleRoute>} />
            <Route path="assessments" element={<AssessmentsPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SocketProvider>
          <ApplicationRoutes />
        </SocketProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
