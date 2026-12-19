import type { AuthProvider } from "react-admin";
import { api } from "./axios";

const authProvider: AuthProvider = {
  login: async ({ username, password }) => {
    await api.post("/auth/admin/login", { username, password });
  },

  logout: async () => {
    await api.post("/auth/logout");
  },

  checkAuth: async () => {
    await api.get("/auth/admin/me");
  },

  checkError: async (error) => {
    const status = error?.status;

    if (status === 401 || status === 403) {
      throw new Error("Unauthenticated");
    }
  },

  getPermissions: async () => undefined,

  getIdentity: async () => {
    const { data } = await api.get("/auth/admin/me");

    return {
      id: data.user.id,
      fullName: data.user.name,
    };
  },
};

export default authProvider;
