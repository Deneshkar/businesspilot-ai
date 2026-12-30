import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { registerUser } from '../services/authService'

const RegisterPage = () => {
  const navigate = useNavigate()

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    businessName: '',
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      await registerUser(form)

      navigate('/login', {
        state: {
          message: 'Account created successfully! Please sign in.',
        },
      })
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
        'Registration failed. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl">
        <img
          src="/image/Shalora%20AI%20Gradient%20Ribbon%20Logo.png"
          alt="Shalora AI — Business Operations Platform"
          className="mx-auto mb-6 h-auto w-72 max-w-full"
        />
        <h1 className="text-3xl font-bold text-white">
          Create your account
        </h1>

        <p className="mt-2 text-sm text-slate-400">
          Start managing your business with Shalora AI.
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          {[
            { name: 'name', label: 'Your name', type: 'text' },
            { name: 'businessName', label: 'Business name', type: 'text' },
            { name: 'email', label: 'Email address', type: 'email' },
            { name: 'password', label: 'Password', type: 'password' },
          ].map((field) => (
            <div key={field.name}>
              <label className="mb-2 block text-sm text-slate-300">
                {field.label}
              </label>

              <input
                name={field.name}
                type={field.type}
                value={form[field.name as keyof typeof form]}
                onChange={handleChange}
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white outline-none focus:border-blue-500"
              />
            </div>
          ))}

          {error && (
            <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-blue-600 py-3 font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
          >
            {loading ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-blue-400 hover:text-blue-300">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}

export default RegisterPage