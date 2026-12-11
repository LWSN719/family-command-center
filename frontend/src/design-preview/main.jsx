/*
 * Entry point for the design previews (development only).
 *
 * Served by the Vite dev server at:
 *   http://localhost:5173/preview/             style guide
 *   http://localhost:5173/preview/dashboard.html
 *   http://localhost:5173/preview/display.html
 *
 * Each HTML page names its view in <div id="root" data-view="...">.
 * `npm run build` only builds index.html, so none of this ships.
 */
import { StrictMode, createElement } from 'react'
import { createRoot } from 'react-dom/client'

import '../index.css'
import DashboardPreview from './DashboardPreview.jsx'
import DisplayPreview from './DisplayPreview.jsx'
import StyleGuide from './StyleGuide.jsx'

const views = {
  dashboard: DashboardPreview,
  display: DisplayPreview,
  styleguide: StyleGuide,
}

const root = document.getElementById('root')
const view = views[root.dataset.view] ?? StyleGuide

createRoot(root).render(
  <StrictMode>
    {createElement(view)}
  </StrictMode>,
)
