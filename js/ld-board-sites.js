/* Site configs and example snapshots for the L&D board. No patient data. */
self.LD_BOARD_SITES = {
  "unit": {
    "siteName": "My unit",
    "rooms": [
      212,
      214,
      216,
      218,
      220,
      222,
      224,
      226,
      228,
      234,
      236,
      238,
      240,
      244,
      246,
      248,
      250
    ],
    "antepartumRooms": [],
    "checklist": {
      "labor": [
        {
          "id": "exam",
          "label": "Cervical exam",
          "type": "text",
          "enabled": true
        },
        {
          "id": "oxytocin",
          "label": "Oxytocin rate",
          "type": "text",
          "enabled": true
        },
        {
          "id": "misoprostol",
          "label": "Misoprostol dose #",
          "type": "text",
          "enabled": true
        },
        {
          "id": "cook",
          "label": "Cook",
          "type": "chip",
          "options": [
            "in",
            "out"
          ],
          "enabled": true
        },
        {
          "id": "epidural",
          "label": "Epidural",
          "type": "chip",
          "options": [
            "yes",
            "no",
            "requested"
          ],
          "enabled": true
        },
        {
          "id": "epidural_time",
          "label": "Epidural time",
          "type": "time",
          "enabled": true
        },
        {
          "id": "gbs",
          "label": "GBS",
          "type": "chip",
          "options": [
            "pos",
            "neg",
            "unknown"
          ],
          "enabled": true
        },
        {
          "id": "abx",
          "label": "Antibiotics",
          "type": "text",
          "enabled": true
        },
        {
          "id": "delivery_route",
          "label": "Delivery route",
          "type": "chip",
          "options": [
            "SVD",
            "VBAC",
            "vac",
            "CS"
          ],
          "enabled": true
        },
        {
          "id": "delivery_time",
          "label": "Delivery time",
          "type": "time",
          "enabled": true
        },
        {
          "id": "who_delivered",
          "label": "Who delivered",
          "type": "chip",
          "options": [
            "hospitalist",
            "CNM",
            "private"
          ],
          "enabled": true
        }
      ],
      "postpartum": [
        {
          "id": "delivery_route",
          "label": "Delivery route",
          "type": "chip",
          "options": [
            "SVD",
            "VBAC",
            "vac",
            "CS"
          ],
          "enabled": true
        },
        {
          "id": "delivery_time",
          "label": "Delivery time",
          "type": "time",
          "enabled": true
        },
        {
          "id": "who_delivered",
          "label": "Who delivered",
          "type": "chip",
          "options": [
            "hospitalist",
            "CNM",
            "private"
          ],
          "enabled": true
        },
        {
          "id": "ebl",
          "label": "EBL",
          "type": "text",
          "enabled": true
        },
        {
          "id": "pph",
          "label": "PPH",
          "type": "yn",
          "enabled": true
        },
        {
          "id": "rh",
          "label": "Rh",
          "type": "chip",
          "options": [
            "pos",
            "neg"
          ],
          "enabled": true
        },
        {
          "id": "rhig",
          "label": "RhIG",
          "type": "yn",
          "enabled": true
        },
        {
          "id": "rubella",
          "label": "Rubella",
          "type": "chip",
          "options": [
            "immune",
            "nonimmune"
          ],
          "enabled": true
        },
        {
          "id": "bp_plan",
          "label": "BP plan",
          "type": "text",
          "enabled": true
        },
        {
          "id": "vte",
          "label": "VTE prophylaxis",
          "type": "text",
          "enabled": true
        },
        {
          "id": "infant",
          "label": "Infant items (e.g. HBIG)",
          "type": "text",
          "enabled": true
        },
        {
          "id": "discharge_plan",
          "label": "Planned discharge",
          "type": "text",
          "enabled": true
        },
        {
          "id": "gbs",
          "label": "GBS",
          "type": "chip",
          "options": [
            "pos",
            "neg",
            "unknown"
          ],
          "enabled": true
        },
        {
          "id": "abx",
          "label": "Antibiotics",
          "type": "text",
          "enabled": true
        }
      ],
      "antepartum": [
        {
          "id": "magnesium",
          "label": "Magnesium",
          "type": "yn",
          "enabled": true
        },
        {
          "id": "steroids",
          "label": "Antenatal steroids",
          "type": "text",
          "enabled": true
        },
        {
          "id": "bp_plan",
          "label": "BP plan",
          "type": "text",
          "enabled": true
        },
        {
          "id": "surveillance",
          "label": "Fetal surveillance",
          "type": "text",
          "enabled": true
        }
      ]
    }
  },
  "demo": {
    "siteName": "Demo Regional",
    "rooms": [
      101,
      102,
      103,
      104,
      105,
      106,
      107,
      108,
      109,
      110
    ],
    "antepartumRooms": [
      109,
      110
    ],
    "checklist": {
      "labor": [
        {
          "id": "exam",
          "label": "Cervical exam",
          "type": "text",
          "enabled": true
        },
        {
          "id": "oxytocin",
          "label": "Oxytocin rate",
          "type": "text",
          "enabled": true
        },
        {
          "id": "misoprostol",
          "label": "Misoprostol dose #",
          "type": "text",
          "enabled": true
        },
        {
          "id": "cook",
          "label": "Cook",
          "type": "chip",
          "options": [
            "in",
            "out"
          ],
          "enabled": true
        },
        {
          "id": "epidural",
          "label": "Epidural",
          "type": "chip",
          "options": [
            "yes",
            "no",
            "requested"
          ],
          "enabled": true
        },
        {
          "id": "epidural_time",
          "label": "Epidural time",
          "type": "time",
          "enabled": true
        },
        {
          "id": "gbs",
          "label": "GBS",
          "type": "chip",
          "options": [
            "pos",
            "neg",
            "unknown"
          ],
          "enabled": true
        },
        {
          "id": "abx",
          "label": "Antibiotics",
          "type": "text",
          "enabled": true
        },
        {
          "id": "delivery_route",
          "label": "Delivery route",
          "type": "chip",
          "options": [
            "SVD",
            "VBAC",
            "vac",
            "CS"
          ],
          "enabled": true
        },
        {
          "id": "delivery_time",
          "label": "Delivery time",
          "type": "time",
          "enabled": true
        },
        {
          "id": "who_delivered",
          "label": "Who delivered",
          "type": "chip",
          "options": [
            "hospitalist",
            "CNM",
            "private"
          ],
          "enabled": true
        },
        {
          "id": "nitrous",
          "label": "Nitrous",
          "type": "yn",
          "enabled": true,
          "custom": true
        }
      ],
      "postpartum": [
        {
          "id": "delivery_route",
          "label": "Delivery route",
          "type": "chip",
          "options": [
            "SVD",
            "VBAC",
            "vac",
            "CS"
          ],
          "enabled": true
        },
        {
          "id": "delivery_time",
          "label": "Delivery time",
          "type": "time",
          "enabled": true
        },
        {
          "id": "who_delivered",
          "label": "Who delivered",
          "type": "chip",
          "options": [
            "hospitalist",
            "CNM",
            "private"
          ],
          "enabled": true
        },
        {
          "id": "ebl",
          "label": "EBL",
          "type": "text",
          "enabled": true
        },
        {
          "id": "pph",
          "label": "PPH",
          "type": "yn",
          "enabled": true
        },
        {
          "id": "rh",
          "label": "Rh",
          "type": "chip",
          "options": [
            "pos",
            "neg"
          ],
          "enabled": true
        },
        {
          "id": "rhig",
          "label": "RhIG",
          "type": "yn",
          "enabled": true
        },
        {
          "id": "rubella",
          "label": "Rubella",
          "type": "chip",
          "options": [
            "immune",
            "nonimmune"
          ],
          "enabled": false
        },
        {
          "id": "bp_plan",
          "label": "BP plan",
          "type": "text",
          "enabled": true
        },
        {
          "id": "vte",
          "label": "VTE prophylaxis",
          "type": "text",
          "enabled": true
        },
        {
          "id": "infant",
          "label": "Infant items (e.g. HBIG)",
          "type": "text",
          "enabled": true
        },
        {
          "id": "discharge_plan",
          "label": "Planned discharge",
          "type": "text",
          "enabled": true
        },
        {
          "id": "gbs",
          "label": "GBS",
          "type": "chip",
          "options": [
            "pos",
            "neg",
            "unknown"
          ],
          "enabled": true
        },
        {
          "id": "abx",
          "label": "Antibiotics",
          "type": "text",
          "enabled": true
        }
      ],
      "antepartum": [
        {
          "id": "magnesium",
          "label": "Magnesium",
          "type": "yn",
          "enabled": true
        },
        {
          "id": "steroids",
          "label": "Antenatal steroids",
          "type": "text",
          "enabled": true
        },
        {
          "id": "bp_plan",
          "label": "BP plan",
          "type": "text",
          "enabled": true
        },
        {
          "id": "surveillance",
          "label": "Fetal surveillance",
          "type": "text",
          "enabled": true
        }
      ]
    }
  }
};
self.LD_BOARD_EXAMPLES = {
  "unit": {
    "example": true,
    "label": "EXAMPLE DATA",
    "site": "unit",
    "as_of": "2026-11-18T01:30:00-06:00",
    "title": "EXAMPLE DATA — 2 AM checkout snapshot",
    "notes": "Layout review only. Fictional example census. Unknown fields left blank. Local-only: data stays on this device; clear at checkout.",
    "unassigned": [
      {
        "initials": "AG",
        "gp": "4/4",
        "ga": "37w",
        "provider": "hospitalist",
        "clinic": "Clinic A",
        "indication": "TOLAC (1 prior C/S, 2 prior VBACs)",
        "mode": "postpartum",
        "next_step": "Routine PP care; watch bleeding",
        "next_due": null,
        "status": "VBAC; 2nd-degree lac repaired; EBL 500, no PPH",
        "updated": "2026-11-17T21:27:00-06:00",
        "fields": {
          "delivery_route": {
            "value": "VBAC",
            "updated": "2026-11-17T09:24:00-06:00"
          },
          "who_delivered": {
            "value": "hospitalist",
            "updated": "2026-11-17T09:24:00-06:00"
          },
          "ebl": {
            "value": "500 mL",
            "updated": "2026-11-17T21:27:00-06:00"
          },
          "pph": {
            "value": "no",
            "updated": "2026-11-17T21:27:00-06:00"
          }
        }
      }
    ],
    "patients": {
      "224": {
        "initials": "JB2",
        "gp": "5/4",
        "ga": "39w3d",
        "provider": "hospitalist",
        "clinic": "Clinic B",
        "indication": "PROM; prior C/S x1, SVD x3; chronic hep B; BMI 40",
        "mode": "postpartum",
        "next_step": "Repeat lactate due ~00:00; AM echo + CBC; enoxaparin if stable; confirm infant HBIG + HBV vaccine",
        "next_due": "2026-11-18T01:40:00-06:00",
        "due_items": [
          {
            "label": "Infant HBIG + HBV vaccine (12 h window)",
            "due": "2026-11-18T01:40:00-06:00"
          },
          {
            "label": "Repeat lactate",
            "due": "2026-11-18T00:00:00-06:00"
          }
        ],
        "status": "Repeat C/S + salpingectomy, uncomplicated. Evening workup: post-op hypotension 80s/40s, asymptomatic; lactate 2.5, BNP 136, hs-TnI 4; ECG NSR. Echo pending.",
        "updated": "2026-11-17T22:12:00-06:00",
        "fields": {
          "gbs": {
            "value": "unknown",
            "updated": "2026-11-17T13:40:00-06:00"
          },
          "abx": {
            "value": "cefazolin + azithromycin at C/S",
            "updated": "2026-11-17T13:40:00-06:00"
          },
          "delivery_route": {
            "value": "CS",
            "updated": "2026-11-17T13:40:00-06:00"
          },
          "delivery_time": {
            "value": "13:40",
            "updated": "2026-11-17T13:40:00-06:00"
          },
          "who_delivered": {
            "value": "hospitalist",
            "updated": "2026-11-17T13:40:00-06:00"
          },
          "pph": {
            "value": "no",
            "updated": "2026-11-17T13:40:00-06:00"
          },
          "vte": {
            "value": "enoxaparin (BMI 40)",
            "updated": "2026-11-17T13:40:00-06:00"
          },
          "infant": {
            "value": "HBIG + HBV vaccine due by 01:40 (confirm given)",
            "updated": "2026-11-17T13:40:00-06:00"
          }
        }
      },
      "236": {
        "initials": "MW",
        "gp": "2/0",
        "ga": "39w0d",
        "provider": "private",
        "clinic": "CTC",
        "indication": "IOL: cHTN on labetalol; suspected LGA 96th %ile",
        "mode": "labor",
        "next_step": "Labor curve; no epidural when last seen",
        "next_due": null,
        "status": "IOL; 6 cm on oxytocin; Cook out; no epidural",
        "updated": "2026-11-18T01:10:00-06:00",
        "fields": {
          "exam": {
            "value": "6 cm",
            "updated": "2026-11-18T01:10:00-06:00"
          },
          "oxytocin": {
            "value": "on",
            "updated": "2026-11-18T01:10:00-06:00"
          },
          "cook": {
            "value": "out",
            "updated": "2026-11-18T01:10:00-06:00"
          },
          "epidural": {
            "value": "no",
            "updated": "2026-11-18T01:10:00-06:00"
          },
          "gbs": {
            "value": "neg",
            "updated": "2026-11-17T09:39:00-06:00"
          },
          "abx": {
            "value": "none (GBS neg)",
            "updated": "2026-11-17T09:39:00-06:00"
          }
        }
      },
      "240": {
        "initials": "NT",
        "gp": "1/0",
        "ga": "30w3d",
        "provider": "private",
        "clinic": "Scales",
        "indication": "Preeclampsia with severe features (severe-range BP)",
        "mode": "antepartum",
        "next_step": "Betamethasone dose 2 due 10:00; continue magnesium and BP control; MFM: low threshold for delivery after steroids",
        "next_due": "2026-11-18T10:00:00-06:00",
        "due_items": [
          {
            "label": "Betamethasone dose 2",
            "due": "2026-11-18T10:00:00-06:00"
          }
        ],
        "status": "Admitted: BP control, magnesium; PEC labs normal",
        "updated": "2026-11-17T21:27:00-06:00",
        "fields": {
          "magnesium": {
            "value": "yes",
            "updated": "2026-11-17T21:27:00-06:00"
          },
          "steroids": {
            "value": "dose 2 due 10:00",
            "updated": "2026-11-17T21:27:00-06:00"
          },
          "bp_plan": {
            "value": "treat severe-range; continue PO agents",
            "updated": "2026-11-17T21:27:00-06:00"
          },
          "surveillance": {
            "value": "continuous while on magnesium",
            "updated": "2026-11-17T21:27:00-06:00"
          }
        }
      },
      "246": {
        "initials": "JB1",
        "gp": "1/0",
        "ga": "36w6d",
        "provider": "hospitalist",
        "clinic": "Clinic A",
        "indication": "PROM at 01:00 (preterm, <37w); h/o chlamydia (azithromycin on admission)",
        "mode": "postpartum",
        "next_step": "Routine PP care",
        "next_due": null,
        "status": "SVD, uncomplicated",
        "updated": "2026-11-17T21:27:00-06:00",
        "fields": {
          "gbs": {
            "value": "unknown",
            "updated": "2026-11-17T21:27:00-06:00"
          },
          "abx": {
            "value": "PCN started",
            "updated": "2026-11-17T21:27:00-06:00"
          },
          "delivery_route": {
            "value": "SVD",
            "updated": "2026-11-17T21:27:00-06:00"
          },
          "who_delivered": {
            "value": "hospitalist",
            "updated": "2026-11-17T21:27:00-06:00"
          },
          "pph": {
            "value": "no",
            "updated": "2026-11-17T21:27:00-06:00"
          }
        }
      },
      "250": {
        "initials": "MB",
        "gp": "3/2",
        "ga": "38w2d",
        "provider": "private",
        "clinic": "Scales",
        "indication": "Active labor; GBS+",
        "mode": "postpartum",
        "next_step": "Routine PP care",
        "next_due": null,
        "status": "SVD, uncomplicated",
        "updated": "2026-11-17T21:27:00-06:00",
        "fields": {
          "epidural": {
            "value": "yes",
            "updated": "2026-11-17T09:41:00-06:00"
          },
          "gbs": {
            "value": "pos",
            "updated": "2026-11-17T21:27:00-06:00"
          },
          "abx": {
            "value": "PCN x2 doses",
            "updated": "2026-11-17T21:27:00-06:00"
          },
          "delivery_route": {
            "value": "SVD",
            "updated": "2026-11-17T21:27:00-06:00"
          },
          "who_delivered": {
            "value": "hospitalist",
            "updated": "2026-11-17T21:27:00-06:00"
          },
          "pph": {
            "value": "no",
            "updated": "2026-11-17T21:27:00-06:00"
          }
        }
      }
    }
  },
  "demo": {
    "example": true,
    "label": "EXAMPLE DATA",
    "site": "demo",
    "as_of": "2026-11-18T01:30:00-06:00",
    "title": "EXAMPLE DATA — Demo Regional snapshot",
    "notes": "Fictional demo census to show a second site config (rooms 101-110, antepartum 109-110, rubella disabled, custom Nitrous item). Local-only: data stays on this device; clear at checkout.",
    "unassigned": [],
    "patients": {
      "103": {
        "initials": "KL",
        "gp": "2/1",
        "ga": "39w2d",
        "provider": "private",
        "clinic": "",
        "indication": "IOL: GDMA2",
        "mode": "labor",
        "next_step": "Recheck exam; epidural requested",
        "next_due": null,
        "status": "IOL, 4 cm, oxytocin on",
        "updated": "2026-11-18T01:05:00-06:00",
        "fields": {
          "exam": {
            "value": "4/50/-2",
            "updated": "2026-11-18T01:05:00-06:00"
          },
          "oxytocin": {
            "value": "6",
            "updated": "2026-11-18T01:05:00-06:00"
          },
          "epidural": {
            "value": "requested",
            "updated": "2026-11-18T01:05:00-06:00"
          },
          "gbs": {
            "value": "pos",
            "updated": "2026-11-17T20:00:00-06:00"
          },
          "abx": {
            "value": "PCN running",
            "updated": "2026-11-17T20:00:00-06:00"
          },
          "nitrous": {
            "value": "no",
            "updated": "2026-11-18T01:05:00-06:00"
          }
        }
      },
      "107": {
        "initials": "RS",
        "gp": "3/2",
        "ga": "38w0d",
        "provider": "hospitalist",
        "clinic": "",
        "indication": "Spontaneous labor",
        "mode": "postpartum",
        "next_step": "Routine PP care",
        "next_due": null,
        "status": "SVD, uncomplicated",
        "updated": "2026-11-17T21:00:00-06:00",
        "fields": {
          "delivery_route": {
            "value": "SVD",
            "updated": "2026-11-17T21:00:00-06:00"
          },
          "delivery_time": {
            "value": "20:40",
            "updated": "2026-11-17T21:00:00-06:00"
          },
          "who_delivered": {
            "value": "hospitalist",
            "updated": "2026-11-17T21:00:00-06:00"
          },
          "ebl": {
            "value": "400 mL",
            "updated": "2026-11-17T21:00:00-06:00"
          },
          "pph": {
            "value": "no",
            "updated": "2026-11-17T21:00:00-06:00"
          },
          "vte": {
            "value": "SCDs",
            "updated": "2026-11-17T21:00:00-06:00"
          },
          "gbs": {
            "value": "neg",
            "updated": "2026-11-17T21:00:00-06:00"
          }
        }
      },
      "109": {
        "initials": "PW",
        "gp": "1/0",
        "ga": "31w4d",
        "provider": "hospitalist",
        "clinic": "",
        "indication": "PPROM",
        "mode": "antepartum",
        "next_step": "Latency antibiotics; steroids complete; watch for labor",
        "next_due": null,
        "status": "Admitted for PPROM; stable",
        "updated": "2026-11-17T21:15:00-06:00",
        "fields": {
          "magnesium": {
            "value": "no",
            "updated": "2026-11-17T21:15:00-06:00"
          },
          "steroids": {
            "value": "course complete",
            "updated": "2026-11-17T21:15:00-06:00"
          },
          "surveillance": {
            "value": "NST q shift",
            "updated": "2026-11-17T21:15:00-06:00"
          }
        }
      }
    }
  }
};

/* Unit board presets (30 Nov 2026). Generic names only; no hospital names. No patient data. */
(function () {
  const S = self.LD_BOARD_SITES;
  const clone = o => JSON.parse(JSON.stringify(o));
  S.unit.shortName = "My unit";
  /* My unit (30 Nov 2026): two wings. 2 North is Labor & Delivery (original rooms); 2 South is antepartum/postpartum,
     even rooms 206-226, 266 and 268-280 (228-264 skipped; 280 added 4 Dec 2026; 266 added 24 Dec 2026). Rooms 212-226 exist on both wings, so a bare number there
     needs the wing ("2N 214" or "2S 214") unless that wing's tab is open. */
  const evens = (a, b) => { const o = []; for (let i = a; i <= b; i += 2) o.push(String(i)); return o; };
  const ldRooms = S.unit.rooms.map(String).concat((S.unit.antepartumRooms || []).map(String).filter(r => S.unit.rooms.map(String).indexOf(r) < 0));
  const south = { id: "2s", name: "2 South (Antepartum/Postpartum)", code: "2S", tab: "2 South", kind: "appp", rooms: evens(206, 226).concat(['266'], evens(268, 280)) };
  S.unit.units = [
    { id: "ld", name: "2 North (Labor & Delivery)", code: "2N", tab: "2 North", kind: "ld", rooms: ldRooms },
    south
  ];
  /* Saved layouts still on an earlier default are upgraded once: renamed to 2 North, 2 South added if missing.
     Unit ids (and so patient keys) never change, rooms are never removed, customized layouts are left alone. */
  S.unit.layoutUpgrade = { tag: "2n-2026-11-30", ldRooms: ldRooms, south: south,
    ld: { name: "2 North (Labor & Delivery)", code: "2N", tab: "2 North" } };
  /* Rooms added later to a saved 2 South (once per tag; only adds, in number order; a removed-then-readded room is not forced back after the tag). */
  S.unit.roomAdds = [{ tag: "2s-280-2026-12-04", unit: "2s", code: "2S", rooms: ["280"] }];
  /* 24 Dec 2026 (Mike): triage rooms Tr 1 and Tr 2 at the end of Labor & Delivery (2 North). Stored as TR1 / TR2. */
  ldRooms.push("TR1", "TR2");
  S.unit.roomAdds.push({ tag: "ld-tr-2026-12-24", unit: "ld", code: "2N", rooms: ["TR1", "TR2"], end: true });
  /* 24 Dec 2026 (Mike): 2 South room 266 added before 268 (saved layouts gain it once). */
  S.unit.roomAdds.push({ tag: "2s-266-2026-12-24", unit: "2s", code: "2S", rooms: ["266"] });
  /* 1 Jan 2027 (Mike): 2 North room 228 is now in use (saved layouts gain it once, in number order). */
  S.unit.roomAdds.push({ tag: "ld-228-2027-01-01", unit: "ld", code: "2N", rooms: ["228"] });
  S.demo.shortName = "Demo";
  S.large = {
    siteName: "Large unit: L&D 1-20, AP/PP 1-93",
    shortName: "Large unit",
    rooms: [],
    antepartumRooms: [],
    units: [
      { id: "ld", name: "Labor & Delivery", code: "LD", kind: "ld", rooms: "1-20" },
      { id: "appp", name: "Antepartum / Postpartum", code: "AP/PP", kind: "appp", rooms: "1-93" }
    ],
    checklist: clone(S.unit.checklist)
  };
  /* Presets the room editor can load into any board on this device. */
  self.LD_BOARD_PRESETS = [
    { id: "demo", label: "Demo: rooms 101-110" },
    { id: "large", label: "Large unit: L&D 1-20, AP/PP 1-93" },
    { id: "unit", label: "My unit: 2 North L&D + 2 South" }
  ];
  const t = (h, m) => "2026-11-30T" + String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") + ":00-06:00";
  const f = (value, h, m) => ({ value: value, updated: t(h, m) });
  const P = (o) => Object.assign({ gp: "", ga: "", provider: "hospitalist", clinic: "", indication: "", next_step: "",
    next_due: null, status: "", fields: {} }, o);
  self.LD_BOARD_EXAMPLES.large = {
    example: true,
    label: "EXAMPLE DATA",
    site: "large",
    as_of: t(19, 30),
    title: "EXAMPLE DATA — large unit snapshot",
    notes: "Fictional example census for the large-unit preset. Initials are made up. Local-only: data stays on this device; clear at checkout.",
    unassigned: [],
    patients: {
      "ld:4": P({ initials: "RS", gp: "2/1", ga: "39w1d", indication: "IOL: gestational hypertension", mode: "labor",
        next_step: "Recheck exam 21:00", next_due: t(21, 0), updated: t(18, 55),
        fields: { exam: f("5/60/-1", 18, 55), oxytocin: f("8", 18, 55), epidural: f("yes", 17, 40), epidural_time: f("17:40", 17, 40), gbs: f("neg", 9, 0) } }),
      "ld:9": P({ initials: "TM", gp: "1/0", ga: "40w3d", provider: "CNM", indication: "Spontaneous labor", mode: "labor",
        next_step: "Anticipate delivery; peds aware", updated: t(19, 10),
        fields: { exam: f("8/90/0", 19, 10), epidural: f("yes", 15, 20), gbs: f("pos", 12, 0), abx: f("penicillin G", 12, 30) } }),
      "ld:15": P({ initials: "DV", gp: "3/3", ga: "38w6d", indication: "Delivered; recovery", mode: "postpartum",
        next_step: "Fundal checks; transfer to AP/PP when stable", updated: t(19, 5),
        fields: { delivery_route: f("SVD", 18, 52), delivery_time: f("18:52", 18, 52), who_delivered: f("hospitalist", 18, 52), ebl: f("350 mL", 19, 5), pph: f("no", 19, 5), rh: f("pos", 8, 0) } }),
      "appp:12": P({ initials: "AL", gp: "1/0", ga: "31w2d", indication: "Preeclampsia with severe features", mode: "antepartum",
        next_step: "Strict I/O; reflexes q1h; delivery plan if labs worsen", next_due: t(20, 0), updated: t(18, 0),
        fields: { unit_status: f("watch", 18, 0), issues: f("Mag 2 g/h; nifedipine ER 30 mg", 18, 0), labs: f("Preeclampsia labs 20:00", 18, 0),
          magnesium: f("yes", 14, 0), steroids: f("betamethasone #1 14:00", 14, 0), bp_plan: f("Treat ≥160/110 within 15 min", 14, 0) } }),
      "appp:27": P({ initials: "KW", gp: "2/1", ga: "28w5d", indication: "PPROM, latency antibiotics day 2", mode: "antepartum",
        next_step: "NST q shift; watch for chorioamnionitis", updated: t(16, 30),
        fields: { unit_status: f("stable", 16, 30), issues: f("Latency antibiotics", 16, 30), labs: f("CBC in AM", 16, 30), steroids: f("course complete", 9, 0), surveillance: f("NST q shift", 16, 30) } }),
      "appp:41": P({ initials: "MH", gp: "2/2", ga: "39w0d", indication: "Repeat cesarean", mode: "postpartum",
        next_step: "Ambulate; advance diet", updated: t(17, 15),
        fields: { unit_status: f("stable", 17, 15), ppd: f("POD 1", 17, 15), delivery_route: f("CS", 11, 0), issues: f("Labetalol 200 mg BID", 17, 15),
          labs: f("AM CBC", 17, 15), rh: f("pos", 8, 0), rubella: f("immune", 8, 0), vte: f("SCDs + enoxaparin", 17, 15) } }),
      "appp:58": P({ initials: "JC", gp: "1/1", ga: "40w1d", indication: "Vaginal delivery", mode: "postpartum",
        next_step: "Discharge after RhIG and MMR", updated: t(15, 45),
        fields: { unit_status: f("dc-today", 15, 45), ppd: f("PPD 2", 15, 45), delivery_route: f("SVD", 8, 0), rh: f("neg", 8, 0), rhig: f("yes", 15, 0), rubella: f("nonimmune", 8, 0) } }),
      "appp:77": P({ initials: "BN", gp: "3/2", ga: "37w4d", indication: "GDMA2, delivered", mode: "postpartum",
        next_step: "Fasting glucose in AM", updated: t(14, 10),
        fields: { unit_status: f("watch", 14, 10), ppd: f("PPD 1", 14, 10), delivery_route: f("VBAC", 6, 0), issues: f("Insulin stopped after delivery", 14, 10), labs: f("Fasting glucose 06:00", 14, 10) } })
    }
  };
})();
