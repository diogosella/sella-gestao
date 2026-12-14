import { createContext, useContext } from 'react'
export interface AuthUser { id: string; email: string }
export const AuthContext = createContext<{ user: AuthUser; logout: () => Promise<void> } | null>(null)
export const useAuth = () => useContext(AuthContext)
