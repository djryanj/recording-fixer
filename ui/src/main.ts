import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { installErrorLogging, logUiEnvironment } from './lib/diagnostics';
import { blockPageZoom } from './lib/pageZoom';
import { applyDebugMode } from './lib/debugMode';

installErrorLogging();
logUiEnvironment();
blockPageZoom();
applyDebugMode();

export default mount(App, { target: document.getElementById('app')! });
