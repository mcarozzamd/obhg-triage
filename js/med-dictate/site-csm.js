/* med-dictate/site-csm.js — Swappable site pack for CHRISTUS St. Michael (Texarkana).
 * Registers the "csm" site pack with window.MedDictate (or exports for Node/CommonJS). */
(function (root, factory) {
  const site = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = site;
    try {
      const core = require('./core.js');
      if (core && core.registerSite) core.registerSite('csm', site);
    } catch (_) {}
  } else {
    root.MedDictateSiteCSM = site;
    if (root.MedDictate && root.MedDictate.registerSite) {
      root.MedDictate.registerSite('csm', site);
    }
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return {
    id: 'csm',
    name: 'CHRISTUS St. Michael (Texarkana)',
    units: {
      '2N': ['212', '214', '216', '218', '220', '222', '224', '226', '228', '234', '236', '238', '240', '244', '246', '248', '250', 'TR1', 'TR2'],
      '2S': ['206', '208', '210', '212', '214', '216', '218', '220', '222', '224', '226', '266', '268', '270', '272', '274', '276', '278', '280']
    },
    offFloorUnits: ['ED', 'ICU', 'PCU', 'PACU', 'OR', 'NICU', 'CCU', 'MICU', 'SICU', 'Med-Surg', '3N', '3S', '4S', '5N', '5S', '6N', '6S'],
    phrases: [
      { from: 'method gene', to: 'Methergine', rule: 'site-guard' },
      { from: 'method jean', to: 'Methergine', rule: 'site-guard' },
      { from: 'meth er gene', to: 'Methergine', rule: 'site-guard' },
      { from: 'mother gene', to: 'Methergine', rule: 'site-guard' },
      { from: 'triage 1', to: 'TR1', rule: 'site-room' },
      { from: 'triage 2', to: 'TR2', rule: 'site-room' },
      { from: 'tr 1', to: 'TR1', rule: 'site-room', quiet: true },
      { from: 'tr 2', to: 'TR2', rule: 'site-room', quiet: true },
      { from: 'call them and carney', to: 'Collom & Carney', rule: 'site-clinic' },
      { from: 'column and carney', to: 'Collom & Carney', rule: 'site-clinic' },
      { from: 'jaya prabhu', to: 'Jayaprabhu', rule: 'site-provider' }
    ],
    patterns: []
  };
}));
