import { useCallback, useEffect, useRef, useState } from 'react'
import { MotionConfig, motion } from 'motion/react'
import { api } from './api.js'
import { Landing } from './landing.jsx'
import { Field, Form } from './forms.jsx'
import { Workspace } from './workspace.jsx'
import { BigLink, Curtain, RiseText } from './app-motion.jsx'
import { useSmoothScroll } from './motion-settings.js'

// Signing in happens on the dark sheet: the form on one side, the way to the other form on the
// other side in type you can't miss.
function AccountEntry({ onSignIn, register }) {
  return (
    <main className="sheet">
      <div className="sheet-split shell">
        <section className="sheet-form" aria-labelledby="entry-title">
          <RiseText
            key={register ? 'register-title' : 'login-title'}
            id="entry-title"
            className="sheet-title"
            text={register ? 'Open your file.' : 'Sign in.'}
          />
          <p>
            {register
              ? 'Create an account to track your first complaint.'
              : 'Return to your private case register.'}
          </p>
          <Form
            key={register ? 'register-form' : 'login-form'}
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
        </section>
        {register ? (
          <BigLink
            href="#/login"
            above="Already registered?"
            lines={['Sign', 'in']}
            below="to your case register"
          />
        ) : (
          <BigLink
            href="#/register"
            above="New to Redress?"
            lines={['Open a', 'case file']}
            below="it takes a minute"
          />
        )}
      </div>
      <p className="sheet-foot shell">
        <a href="#/">Back to Redress</a>
        <span>A private case file for consumer complaints in India. Not legal advice.</span>
      </p>
    </main>
  )
}
const sampleExpiry = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})

function skipToContent(e) {
  e.preventDefault()
  const main = document.querySelector('main')
  main.tabIndex = -1
  main.focus()
}

const menuLinks = [
  ['#/dashboard', 'Case desk'],
  ['#/cases', 'My cases'],
]

// The whole workspace on one dark sheet, in type big enough to read across a room.
function Menu({ onSignOut }) {
  const sheet = useRef(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const close = () => setOpen(false)
    window.addEventListener('hashchange', close)
    return () => window.removeEventListener('hashchange', close)
  }, [])
  useEffect(() => {
    if (open) sheet.current.showModal()
    else if (sheet.current.open) sheet.current.close()
  }, [open])
  return (
    <>
      <button className="menu-button" aria-expanded={open} onClick={() => setOpen(true)}>
        Menu
      </button>
      <dialog ref={sheet} className="menu" aria-label="Menu" onClose={() => setOpen(false)}>
        {open && (
          <>
            <button className="menu-close" onClick={() => setOpen(false)}>
              Close
            </button>
            <div className="sheet-split">
              <nav aria-label="All pages">
                {menuLinks.map(([href, label], i) => (
                  <span className="rise-word" key={href}>
                    <motion.a
                      href={href}
                      initial={{ y: '110%' }}
                      animate={{ y: 0 }}
                      transition={{
                        duration: 0.8,
                        delay: 0.15 + i * 0.07,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                    >
                      {label}
                    </motion.a>
                  </span>
                ))}
              </nav>
              <BigLink
                href="#/new"
                above="Start a"
                lines={['New', 'case']}
                below="with your ticket number"
              />
            </div>
            <motion.div
              className="menu-foot"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
            >
              <p>A private case file for consumer complaints in India.</p>
              <button className="link" onClick={onSignOut}>
                Sign out
              </button>
            </motion.div>
          </>
        )}
      </dialog>
    </>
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
  useSmoothScroll()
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
  const onSheet =
    user === null &&
    (route === '/login' || route === '/register' || route.startsWith('/cases') || route === '/new')
  return (
    <MotionConfig reducedMotion="user">
      <Curtain page={route.split('?')[0]} />
      {/* The router owns the URL hash, so an #id target would change the page: focus it instead. */}
      <a className="skip-link" href={'#' + route} onClick={skipToContent}>
        Skip to content
      </a>
      <header className={onSheet ? 'on-sheet' : undefined}>
        <div className="shell bar">
          <a className="brand" href={user ? '#/dashboard' : '#/'}>
            <svg className="brand-mark" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 21h6v-5h6v-6h8" />
            </svg>
            Redress
          </a>
          {user ? (
            <>
              <nav className="desk-nav" aria-label="Workspace">
                <a href="#/dashboard" aria-current={route === '/dashboard' ? 'page' : undefined}>
                  Case desk
                </a>
                <a href="#/cases" aria-current={route.startsWith('/cases') ? 'page' : undefined}>
                  My cases
                </a>
              </nav>
              <Menu onSignOut={logout} />
            </>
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
      {user?.sample && (
        <div className="sample-note noprint">
          <p>
            You are in a sample account. Its cases are made up, and it is deleted on{' '}
            {sampleExpiry.format(new Date(user.expiresAt))}.
          </p>
          <button className="link" onClick={logout}>
            Sign out and open your own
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
          <Workspace route={route} onExpired={expired} user={user} />
        </main>
      ) : onSheet ? (
        <AccountEntry
          register={route === '/register'}
          onSignIn={(account) => {
            setUser(account)
            if (route === '/login' || route === '/register') window.location.hash = '/dashboard'
          }}
        />
      ) : (
        <Landing
          onSignIn={(account) => {
            setUser(account)
            window.location.hash = '/dashboard'
          }}
        />
      )}
      {!onSheet && (
        <footer className="shell noprint">
          <strong>Redress</strong>
          <span>A private case file for consumer complaints in India. Not legal advice.</span>
        </footer>
      )}
    </MotionConfig>
  )
}
