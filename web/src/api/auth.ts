import type { Profile } from "../types/user";
import { API_PREFIX, post } from "./client";

export const GOOGLE_LOGIN_URL = `${API_PREFIX}/auth/login/google`;

export interface Credentials {
  email: string;
  password: string;
}

export interface NewAccount extends Credentials {
  name: string;
}

export function logout(): Promise<undefined> {
  return post<undefined>("/auth/logout");
}

export function login(credentials: Credentials): Promise<Profile> {
  return post<Profile>("/auth/login", credentials);
}

export function register(account: NewAccount): Promise<Profile> {
  return post<Profile>("/auth/register", account);
}
