import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { WidgetView } from './widget/WidgetView.tsx'

// The widget window loads the same bundle with ?widget=1 (see tauri.conf.json).
const isWidget = new URLSearchParams(window.location.search).has('widget')

createRoot(document.getElementById('root')!).render(
  <StrictMode>{isWidget ? <WidgetView /> : <App />}</StrictMode>,
)
