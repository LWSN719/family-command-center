/*
 * Entry point for the design previews (development only).
 *
 * Served by the Vite dev server at:
 *   http://localhost:5173/preview/             style guide
 *   http://localhost:5173/preview/dashboard.html
 *   http://localhost:5173/preview/display.html
 *   http://localhost:5173/preview/child.html        a child's dashboard
 *   http://localhost:5173/preview/login.html        signed-out screens:
 *   http://localhost:5173/preview/register.html
 *   http://localhost:5173/preview/onboarding.html   create or join a household
 *
 * Each HTML page names its view in <div id="root" data-view="...">.
 * `npm run build` only builds index.html, so none of this ships.
 */
import { StrictMode, createElement } from 'react'
import { createRoot } from 'react-dom/client'

import '../index.css'
import { LoginPreview, OnboardingPreview, RegisterPreview } from './AuthPreview.jsx'
import ChildPreview from './ChildPreview.jsx'
import DashboardPreview from './DashboardPreview.jsx'
import DisplayPreview from './DisplayPreview.jsx'
import StyleGuide from './StyleGuide.jsx'

const views = {
  dashboard: DashboardPreview,
  display: DisplayPreview,
  styleguide: StyleGuide,
  child: ChildPreview,
  login: LoginPreview,
  register: RegisterPreview,
  onboarding: OnboardingPreview,
}

const root = document.getElementById('root')
const view = views[root.dataset.view] ?? StyleGuide

createRoot(root).render(
  <StrictMode>
    {createElement(view)}
  </StrictMode>,
)
