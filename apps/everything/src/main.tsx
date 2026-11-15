import { createRoot } from 'react-dom/client'
import '@omd/appearance/appearance.css'
import './styles.css'
import { App } from './App.tsx'

createRoot(document.getElementById('root')!).render(<App />)
