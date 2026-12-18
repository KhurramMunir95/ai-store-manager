/**
 * Root React Router configuration with authenticated route guards.
 */
import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout.js";
import { useAuth } from "./hooks/useAuth.js";
import { DashboardPage } from "./pages/DashboardPage.js";
import { LoginPage } from "./pages/LoginPage.js";
import { OwnerChatPage } from "./pages/OwnerChatPage.js";
import { ProductsPage } from "./pages/ProductsPage.js";
import { ReturnsPage } from "./pages/ReturnsPage.js";
import { SalesPage } from "./pages/SalesPage.js";

export function App() {
  const { session, isLoading, loginMutation, setupMutation, logoutMutation } =
    useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading session...
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          session ? (
            <Navigate to="/dashboard" replace />
          ) : (
            <LoginPage
              onLogin={(payload) => loginMutation.mutateAsync(payload)}
              onSetup={(payload) => setupMutation.mutateAsync(payload)}
              isSubmitting={loginMutation.isPending || setupMutation.isPending}
            />
          )
        }
      />

      <Route
        path="/dashboard"
        element={
          session ? (
            <Layout
              session={session}
              onLogout={() => logoutMutation.mutate()}
              isLoggingOut={logoutMutation.isPending}
            >
              <DashboardPage />
            </Layout>
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route
        path="/products"
        element={
          session ? (
            <Layout
              session={session}
              onLogout={() => logoutMutation.mutate()}
              isLoggingOut={logoutMutation.isPending}
            >
              <ProductsPage />
            </Layout>
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route
        path="/sales"
        element={
          session ? (
            <Layout
              session={session}
              onLogout={() => logoutMutation.mutate()}
              isLoggingOut={logoutMutation.isPending}
            >
              <SalesPage />
            </Layout>
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route
        path="/returns"
        element={
          session ? (
            <Layout
              session={session}
              onLogout={() => logoutMutation.mutate()}
              isLoggingOut={logoutMutation.isPending}
            >
              <ReturnsPage />
            </Layout>
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route
        path="/chat"
        element={
          session ? (
            <Layout
              session={session}
              onLogout={() => logoutMutation.mutate()}
              isLoggingOut={logoutMutation.isPending}
            >
              <OwnerChatPage />
            </Layout>
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route
        path="*"
        element={<Navigate to={session ? "/dashboard" : "/login"} replace />}
      />
    </Routes>
  );
}
