import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'

import './animations.css'  // Optional
import './charts.css' 

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)