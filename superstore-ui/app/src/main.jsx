import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { productsReady } from './data.js';
import './index.css';

const root = ReactDOM.createRoot(document.getElementById('root'));
productsReady.finally(() => root.render(<App />));
