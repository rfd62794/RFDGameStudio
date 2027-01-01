// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import ReactDOM from 'react-dom/client';
import '../../index.css';
import App from '../../games/shoal_devolve/App';

const rootEl = document.getElementById('root');
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(<App mode="standalone" arcadeBaseUrl="https://rfditservices.com/arcade/rfdgamestudio/" />);
}
