import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'
import { FolderOpenIcon, SquaresFourIcon, SignOutIcon } from '@phosphor-icons/react'
import { Landing } from './landing.jsx'
import { Field, Form } from './forms.jsx'
import { Workspace } from './workspace.jsx'

function AccountEntry({ onSignIn, register }) {
  return (
    <main className="account-page shell">
      <a className="back" href="#/">
        ‹ Back to Redress
      </a>
      <section className="entry-paper">
        <h1>{register ? 'Open your file.' : 'Sign in.'}</h1>
        <p>
          {register
            ? 'Create an account to track your first complaint.'
            : 'Return to your private case register.'}
        </p>
        <Form
          key={register}
          button={register ? 'Create account' : 'Sign in'}
          submit={async (body) => {
            const res = await api('/auth/' + (register ? 'register' : 'login'), {
              method: 'POST',
              body,
            })
            onSignIn(res.user)
          }}
        >
          {register && <Field name="name" label="Name" autoComplete="name" required />}
          <Field name="email" label="Email" type="email" autoComplete="email" required />
          <Field
            name="password"
            label="Password"
            type="password"
            autoComplete={register ? 'new-password' : 'current-password'}
            minLength={register ? 8 : 1}
            required
          />
        </Form>
        <p>
          {register ? 'Already registered?' : 'New to Redress?'}{' '}
          <a href={register ? '#/login' : '#/register'}>
            {register ? 'Sign in' : 'Create an account'}
          </a>
        </p>
      </section>
    </main>
  )
}

export default function App() {
  const [user, setUser] = useState(undefined)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [route, setRoute] = useState(window.location.hash.slice(1) || '/dashboard')
  useEffect(() => {
    if (route === '/example' && user === null)
      document.getElementById('example-case')?.scrollIntoView()
  }, [route, user])
  const expired = useCallback(() => setUser(null), [])
  useEffect(() => {
    const navigate = () => {
      setRoute(window.location.hash.slice(1) || '/dashboard')
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    api('/auth/me', { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setUser(result.user)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setUser(null)
        if (err.status !== 401) setError(err.message)
      })
    return () => controller.abort()
  }, [retry])
  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' })
      setUser(null)
      setError('')
      window.location.hash = ''
    } catch (err) {
      setError(err.message)
    }
  }
  return (
    <>
      <header>
        <div className="shell bar">
          <a className="brand" href={user ? '#/dashboard' : '#/'}>
            <svg className="brand-mark" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 21h6v-5h6v-6h8" />
            </svg>
            Redress
          </a>
          {user ? (
            <nav aria-label="Workspace">
              <a href="#/dashboard" aria-current={route === '/dashboard' ? 'page' : undefined}>
                <SquaresFourIcon />
                Dashboard
              </a>
              <a href="#/cases" aria-current={route.startsWith('/cases') ? 'page' : undefined}>
                <FolderOpenIcon />
                My cases
              </a>
              <button className="link" onClick={logout}>
                <SignOutIcon />
                Sign out
              </button>
            </nav>
          ) : (
            <nav className="public-nav" aria-label="Main">
              <a href="#/example">Sample cases</a>
              <a href="#/login" aria-current={route === '/login' ? 'page' : undefined}>
                Sign in
              </a>
              <a className="nav-start" href="#/register">
                Create an account
              </a>
            </nav>
          )}
        </div>
      </header>
      {error && (
        <div className="outage" role="alert">
          <p>{error}</p>
          <button
            onClick={() => {
              setError('')
              setRetry(retry + 1)
            }}
          >
            Try again
          </button>
        </div>
      )}
      {user === undefined ? (
        !error && (
          <main className="shell">
            <output>Opening workspace…</output>
          </main>
        )
      ) : user ? (
        <main className="shell content">
          <Workspace route={route} onExpired={expired} />
        </main>
      ) : route === '/login' ||
        route === '/register' ||
        route.startsWith('/cases') ||
        route === '/new' ? (
        <AccountEntry
          register={route === '/register'}
          onSignIn={(account) => {
            setUser(account)
            if (route === '/login' || route === '/register') window.location.hash = '/dashboard'
          }}
        />
      ) : (
        <Landing />
      )}
      <footer className="shell noprint">
        <strong>Redress</strong>
        <span>A private case file for consumer complaints in India. Not legal advice.</span>
      </footer>
    </>
  )
}
