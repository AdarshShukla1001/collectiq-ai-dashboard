import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AssistantProvider } from '@/components/assistant/AssistantProvider';
import { AuthGate } from '@/components/AuthGate';
import { SampleDataBanner, Sidebar } from '@/components/ui/Sidebar';
import { TodayPage } from '@/pages/TodayPage';
import { CallsPage } from '@/pages/CallsPage';
import { AssistantCallPage } from '@/pages/AssistantCallPage';
import { ContactsPage } from '@/pages/ContactsPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { CampaignsPage } from '@/pages/CampaignsPage';
import { CampaignDetailPage } from '@/pages/CampaignDetailPage';
import { UploadPage } from '@/pages/UploadPage';
import { CallDetailPage } from '@/pages/CallDetailPage';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { CasePage } from '@/pages/CasePage';
import { ComplaintsPage } from '@/pages/ComplaintsPage';
import { LeadsPage } from '@/pages/LeadsPage';
import { LoansPage } from '@/pages/LoansPage';
import { PeopleCampaignPage } from '@/pages/PeopleCampaignPage';
import { Toaster } from '@/components/ui/sonner';

function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col">
      <SampleDataBanner />
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <Sidebar />
        <main className="min-w-0 flex-1 overflow-auto px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

function App() {
  return (
    <HashRouter>
      <AuthGate>
        <AssistantProvider>
          <AppLayout>
            <Routes>
              <Route path="/today" element={<TodayPage />} />
              <Route path="/assistant-calls" element={<CallsPage />} />
              <Route path="/assistant-calls/:id" element={<AssistantCallPage />} />
              <Route path="/contacts" element={<ContactsPage />} />
              <Route path="/contacts/:id" element={<ContactsPage />} />
              <Route path="/complaints" element={<ComplaintsPage />} />
              <Route path="/leads" element={<LeadsPage />} />
              <Route path="/cases/:id" element={<CasePage />} />
              <Route path="/loans" element={<LoansPage />} />
              <Route path="/call-campaigns/:id" element={<PeopleCampaignPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/campaigns" element={<CampaignsPage />} />
              <Route path="/campaigns/:id" element={<CampaignDetailPage />} />
              <Route path="/upload" element={<UploadPage />} />
              <Route path="/calls/:id" element={<CallDetailPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="*" element={<Navigate to="/today" replace />} />
            </Routes>
          </AppLayout>
        </AssistantProvider>
      </AuthGate>
      <Toaster theme="dark" position="bottom-right" />
    </HashRouter>
  );
}

export default App;
