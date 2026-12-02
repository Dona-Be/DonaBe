import { Navigate, Route, Routes } from "react-router";
import { GuestRoute } from "./auth/GuestRoute";
import { ProtectedRoute } from "./auth/ProtectedRoute";
import { Layout } from "./components/Layout";
import { Dashboard } from "./pages/Dashboard";
import { Login } from "./pages/Login";
import { MyProfile } from "./pages/MyProfile";
import { MyInstitutions } from "./pages/MyInstitutions";
import { InstitutionForm } from "./pages/InstitutionForm";
import { EditInstitution } from "./pages/EditInstitution";
import { InstitutionPage } from "./pages/InstitutionPage";
import { InstitutionNeeds } from "./pages/InstitutionNeeds";
import { InstitutionSearch } from "./pages/InstitutionSearch";
import { MyDonations } from "./pages/MyDonations";
import { ReceivedIntents } from "./pages/ReceivedIntents";
import { SignUp } from "./pages/SignUp";
import { routes } from "./routes";

export function App() {
  return (
    <Routes>
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route path={routes.dashboard} element={<Dashboard />} />
          <Route path={routes.profile} element={<MyProfile />} />
          <Route path={`${routes.institutions}/:id`} element={<InstitutionPage />} />
          <Route element={<ProtectedRoute only="donor" />}>
            <Route path={routes.search} element={<InstitutionSearch />} />
            <Route path={routes.myDonations} element={<MyDonations />} />
          </Route>
          <Route element={<ProtectedRoute only="manager" />}>
            <Route path={routes.institutions} element={<MyInstitutions />} />
            <Route path={routes.receivedIntents} element={<ReceivedIntents />} />
            <Route path={routes.newInstitution} element={<InstitutionForm />} />
            <Route path={`${routes.institutions}/:id/editar`} element={<EditInstitution />} />
            <Route
              path={`${routes.institutions}/:id/necessidades`}
              element={<InstitutionNeeds />}
            />
          </Route>
        </Route>
      </Route>
      <Route element={<GuestRoute />}>
        <Route path={routes.login} element={<Login />} />
        <Route path={routes.signUp} element={<SignUp />} />
      </Route>
      <Route path="*" element={<Navigate to={routes.dashboard} replace />} />
    </Routes>
  );
}
