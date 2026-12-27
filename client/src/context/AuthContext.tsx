
import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from 'react'

import {
  loginUser,
  logoutUser,
  type LoginData,
} from '../services/authService'

interface AuthUser {
  id: string
  name: string
  email: string
}

interface AuthContextType {
  user: AuthUser | null
  isAuthenticated: boolean
  login: (data: LoginData) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(
  undefined
)

export const AuthProvider = ({
  children,
}: {
  children: ReactNode
}) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const savedUser = sessionStorage.getItem('shalora_user')

    if (!savedUser) return null

    try {
      return JSON.parse(savedUser) as AuthUser
    } catch {
      sessionStorage.removeItem('shalora_user')
      sessionStorage.removeItem('shalora_access_token')
      return null
    }
  })

  const login = async (data: LoginData) => {
    const result = await loginUser(data)

    setUser(result.user)

    sessionStorage.setItem(
      'shalora_user',
      JSON.stringify(result.user)
    )
  }

  const logout = () => {
    logoutUser()
    sessionStorage.removeItem('shalora_user')
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }

  return context
}
