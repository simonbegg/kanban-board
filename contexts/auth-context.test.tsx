import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, act } from '@testing-library/react'
import { AuthProvider, useAuth } from './auth-context'

const session = { current: null as any, isPending: false }

const authClient = vi.hoisted(() => ({
  useSession: vi.fn(),
  signIn: { email: vi.fn(), social: vi.fn() },
  signUp: { email: vi.fn() },
  signOut: vi.fn(),
  emailOtp: { sendVerificationOtp: vi.fn(), resetPassword: vi.fn(), verifyEmail: vi.fn() },
}))

vi.mock('@/lib/auth/client', () => ({
  authClient,
  clearAccessToken: vi.fn(),
  toAppUser: (u: any) =>
    u ? { id: u.id, email: u.email, name: u.name ?? null, image: u.image ?? null, emailVerified: !!u.emailVerified } : null,
}))

const fetchMock = vi.fn()

function Probe() {
  const auth = useAuth()
  return (
    <div>
      <span data-testid="loading">{String(auth.loading)}</span>
      <span data-testid="user">{auth.user?.email ?? 'none'}</span>
      <span data-testid="status">{auth.accountStatus ?? 'none'}</span>
      <button onClick={() => auth.signIn('a@b.com', 'password1')}>sign-in</button>
      <button onClick={() => auth.signUp('a@b.com', 'password1', 'Ann')}>sign-up</button>
      <button onClick={() => auth.signOut()}>sign-out</button>
    </div>
  )
}

const renderProbe = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  )

describe('AuthContext (Neon Auth)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    session.current = null
    session.isPending = false
    authClient.useSession.mockImplementation(() => ({ data: session.current, isPending: session.isPending }))
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ status: 'existing' }) })
    vi.stubGlobal('fetch', fetchMock)
  })

  it('has no user when signed out and does not bootstrap', async () => {
    renderProbe()
    expect(screen.getByTestId('user').textContent).toBe('none')
    expect(screen.getByTestId('loading').textContent).toBe('false')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('bootstraps the account before exposing the user', async () => {
    session.current = { user: { id: 'u1', email: 'a@b.com' } }
    renderProbe()
    expect(screen.getByTestId('loading').textContent).toBe('true')
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('a@b.com'))
    expect(fetchMock).toHaveBeenCalledWith('/api/account/bootstrap', { method: 'POST' })
    expect(screen.getByTestId('status').textContent).toBe('existing')
    expect(screen.getByTestId('loading').textContent).toBe('false')
  })

  it('surfaces verify_required from the bootstrap', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ status: 'verify_required' }) })
    session.current = { user: { id: 'u1', email: 'a@b.com' } }
    renderProbe()
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('verify_required'))
  })

  it('signs in with email and password', async () => {
    authClient.signIn.email.mockResolvedValue({ data: {}, error: null })
    renderProbe()
    await act(async () => screen.getByText('sign-in').click())
    expect(authClient.signIn.email).toHaveBeenCalledWith({ email: 'a@b.com', password: 'password1' })
  })

  it('signs up with a display name', async () => {
    authClient.signUp.email.mockResolvedValue({ data: {}, error: null })
    renderProbe()
    await act(async () => screen.getByText('sign-up').click())
    expect(authClient.signUp.email).toHaveBeenCalledWith({ email: 'a@b.com', password: 'password1', name: 'Ann' })
  })

  it('signs out', async () => {
    authClient.signOut.mockResolvedValue({ data: {}, error: null })
    renderProbe()
    await act(async () => screen.getByText('sign-out').click())
    expect(authClient.signOut).toHaveBeenCalled()
  })
})
