// ==UserScript==
// @name         Example: Hello World
// @namespace    https://github.com/Skriptey/Userscripts
// @version      1.0.0
// @description  Template userscript — shows a small "Hello from Skriptey" badge on example.com. Copy this folder to start a new script.
// @author       Skriptey
// @license      GPL-3.0-or-later
// @match        https://example.com/*
// @run-at       document-idle
// @grant        none
// @homepageURL  https://github.com/Skriptey/Userscripts/tree/main/scripts/example-hello-world
// @supportURL   https://github.com/Skriptey/Userscripts/issues
// @downloadURL  https://skriptey.github.io/Userscripts/example-hello-world/example-hello-world.user.js
// @updateURL    https://skriptey.github.io/Userscripts/example-hello-world/example-hello-world.user.js
// ==/UserScript==

// SPDX-License-Identifier: GPL-3.0-or-later

(function () {
  'use strict';

  const badge = document.createElement('div');
  badge.textContent = 'Hello from Skriptey 👋';
  Object.assign(badge.style, {
    position: 'fixed',
    bottom: '12px',
    right: '12px',
    padding: '8px 12px',
    background: '#6750a4',
    color: '#fff',
    font: '14px system-ui, sans-serif',
    borderRadius: '8px',
    boxShadow: '0 2px 8px rgba(0, 0, 0, .25)',
    zIndex: 2147483647,
  });

  document.body.appendChild(badge);
})();
