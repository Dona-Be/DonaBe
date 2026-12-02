import { render } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "../../src/App";
import { AuthProvider } from "../../src/auth/AuthProvider";
import { type FakeApi, fakeApi, type Routes } from "./fakeApi";

export function renderApp(
  path: string,
  session: Routes,
  routes: Routes = {},
): { user: UserEvent; api: FakeApi } {
  const api = fakeApi({ ...session, ...routes });
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
  return { user: userEvent.setup(), api };
}
