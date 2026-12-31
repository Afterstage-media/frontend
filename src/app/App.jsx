import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { Layout } from "../components/Layout.jsx";
import { HomePage } from "../pages/HomePage.jsx";
import { NotesPage } from "../pages/NotesPage.jsx";
import { ArticlePage } from "../pages/ArticlePage.jsx";
import { AgendaPage } from "../pages/AgendaPage.jsx";
import { EventPage } from "../pages/EventPage.jsx";
import { CommunityPage, PublishPage } from "../pages/PublicPages.jsx";
import { AdminPage, NewContentPage, ContentPage, PressPage, SocialPage } from "../pages/AdminPages.jsx";
import { InstagramSettingsPage } from "../pages/InstagramSettingsPage.jsx";
import { BugReportsPage } from "../pages/BugReportsPage.jsx";
import { PolicyPage, CreditsPage } from "../pages/PolicyPage.jsx";
import { DirectoryPage } from "../pages/DirectoryPage.jsx";
import { ReplacementsPage, AdminReplacementsPage } from "../pages/ReplacementsPage.jsx";
import { CollaboratorPage } from "../pages/CollaboratorPage.jsx";
import { AuthGate } from "../components/AuthGate.jsx";
import { MonetizationPage } from "../pages/MonetizationPage.jsx";
import { ServicesPage } from "../pages/ServicesPage.jsx";
import { AiAccessPage } from "../pages/AiAccessPage.jsx";
import { UserManagementPage } from "../pages/UserManagementPage.jsx";
import { AboutPage } from "../pages/AboutPage.jsx";
import { MailboxPage } from "../pages/MailboxPage.jsx";
import { NetworkPage } from "../pages/NetworkPage.jsx";
import { InsurancePage, MarketplacePage, TransportPage } from "../pages/PlatformPages.jsx";
import { AdminPlatformPage } from "../pages/AdminPlatformPage.jsx";
import { LoginForm } from "../components/AuthGate.jsx";
import { RecurringSocialPage } from "../pages/RecurringSocialPage.jsx";
import { AiNewsPage } from "../pages/AiNewsPage.jsx";
import { ScrollToTop } from "../components/ScrollToTop.jsx";
import { InstagramPreviewPage } from "../pages/InstagramPreviewPage.jsx";
import { EditorialStandardsPage } from "../pages/EditorialStandardsPage.jsx";
import { SecuritySessionsPage } from "../pages/SecuritySessionsPage.jsx";

function AccessPage() {
  const navigate = useNavigate();
  return <LoginForm showCollaborator={false} onReady={() => navigate("/")} />;
}

function NotFoundPage() {
  return (
    <section className="page-intro">
      <p className="eyebrow">Señal perdida</p>
      <h1>Página no encontrada.</h1>
      <p className="muted">La dirección que buscás no existe o ya no está disponible.</p>
      <Link className="button dark" to="/">
        Volver al inicio
      </Link>
    </section>
  );
}

export function App() {
  return (
    <Layout>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/notas" element={<NotesPage />} />
        <Route path="/notas/:slug" element={<ArticlePage />} />
        <Route path="/agenda" element={<AgendaPage />} />
        <Route path="/agenda/evento/:id" element={<EventPage />} />
        <Route path="/como-funciona" element={<AboutPage />} />
        <Route path="/directorio" element={<DirectoryPage />} />
        <Route path="/comunidad" element={<CommunityPage />} />
        <Route path="/red" element={<NetworkPage />} />
        <Route path="/seguros" element={<InsurancePage />} />
        <Route path="/marketplace" element={<MarketplacePage />} />
        <Route path="/traslados" element={<TransportPage />} />
        <Route path="/publicar" element={<PublishPage />} />
        <Route path="/reemplazos" element={<ReplacementsPage />} />
        <Route path="/politica-editorial" element={<PolicyPage />} />
        <Route path="/codigo-de-creditos" element={<CreditsPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/redes" element={<SocialPage />} />
        <Route path="/admin/novedades" element={<AiNewsPage />} />
        <Route path="/admin/estandares" element={<EditorialStandardsPage />} />
        <Route path="/admin/redes/series" element={<RecurringSocialPage />} />
        <Route path="/admin/instagram" element={<InstagramSettingsPage />} />
        <Route
          path="/admin/reportes"
          element={
            <AuthGate allowedRoles={["admin", "editor", "press", "directory", "community", "auditor", "social"]}>
              <BugReportsPage />
            </AuthGate>
          }
        />
        <Route path="/colaborador" element={<CollaboratorPage />} />
        <Route path="/acceso" element={<AccessPage />} />
        <Route path="/servicios" element={<ServicesPage />} />
        <Route path="/contratar" element={<MonetizationPage />} />
        <Route path="/monetizar" element={<Navigate to="/servicios" replace />} />
        <Route path="/admin/monetizacion" element={<Navigate to="/admin" replace />} />
        <Route path="/admin/usuarios" element={<UserManagementPage />} />
        <Route path="/admin/nueva" element={<NewContentPage />} />
        <Route path="/admin/contenido/:id" element={<ContentPage />} />
        <Route
          path="/preview/:id"
          element={
            <AuthGate allowedRoles={["admin", "editor", "auditor"]}>
              <InstagramPreviewPage />
            </AuthGate>
          }
        />
        <Route path="/admin/prensa" element={<PressPage />} />
        <Route path="/admin/correo" element={<MailboxPage />} />
        <Route path="/admin/plataforma" element={<AdminPlatformPage />} />
        <Route path="/admin/reemplazos" element={<AdminReplacementsPage />} />
        <Route path="/admin/directorio" element={<Navigate to="/directorio" replace />} />
        <Route path="/cuenta/accesos-ia" element={<AiAccessPage />} />
        <Route
          path="/cuenta/sesiones"
          element={
            <AuthGate allowedRoles={["admin", "editor", "press", "directory", "community", "auditor", "social"]}>
              <SecuritySessionsPage />
            </AuthGate>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  );
}
