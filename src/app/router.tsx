import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { ForgotPasswordPage, LoginPage, OnboardingPage, ResetPasswordPage, SignUpPage } from '@/features/auth/AuthPages'
import { AppLayout } from './shell/AppLayout'

// Each module owns its sub-routes (e.g. /inbox/:id) with a nested <Routes>.
const Dashboard = lazy(() => import('@/features/dashboard'))
const Channels = lazy(() => import('@/features/channels'))
const Inbox = lazy(() => import('@/features/inbox'))
const Publisher = lazy(() => import('@/features/publisher'))
const Comments = lazy(() => import('@/features/comments'))
const AiAgents = lazy(() => import('@/features/ai-agents'))
const Voice = lazy(() => import('@/features/voice'))
const Ads = lazy(() => import('@/features/ads'))
const Contacts = lazy(() => import('@/features/contacts'))
const Analytics = lazy(() => import('@/features/analytics'))
const Integrations = lazy(() => import('@/features/integrations'))
const Settings = lazy(() => import('@/features/settings'))
const Billing = lazy(() => import('@/features/billing'))
const PlatformAdmin = lazy(() => import('@/features/admin'))
const PrivacyPage =lazy(() => import('@/features/legal/PrivacyPage'))
const TermsPage = lazy(() => import('@/features/legal/TermsPage'))
const DataDeletionPage = lazy(() => import('@/features/legal/DataDeletionPage'))
const LandingPage = lazy(() => import('@/features/landing/LandingPage'))

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/signup', element: <SignUpPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/admin', element: <Suspense fallback={null}><PlatformAdmin /></Suspense> },
  { path: '/privacy', element: <Suspense fallback={null}><PrivacyPage /></Suspense> },
  { path: '/terms', element: <Suspense fallback={null}><TermsPage /></Suspense> },
  { path: '/data-deletion', element: <Suspense fallback={null}><DataDeletionPage /></Suspense> },
  { path: '/onboarding', element: <OnboardingPage /> },
  { path: '/welcome', element: <Suspense fallback={null}><LandingPage /></Suspense> },
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'channels/*', element: <Channels /> },
      { path: 'inbox/*', element: <Inbox /> },
      { path: 'publisher/*', element: <Publisher /> },
      { path: 'comments/*', element: <Comments /> },
      { path: 'ai-agents/*', element: <AiAgents /> },
      { path: 'voice/*', element: <Voice /> },
      { path: 'ads/*', element: <Ads /> },
      { path: 'contacts/*', element: <Contacts /> },
      { path: 'analytics/*', element: <Analytics /> },
      { path: 'integrations/*', element: <Integrations /> },
      { path: 'settings/*', element: <Settings /> },
      { path: 'billing/*', element: <Billing /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
