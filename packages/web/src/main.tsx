import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow-condensed/600.css'
import { createRoot } from 'react-dom/client'
import { createApi, login } from './api'
import { App } from './App'
import './style.css'

await login()
createRoot(document.getElementById('root')!).render(<App api={createApi()} />)
