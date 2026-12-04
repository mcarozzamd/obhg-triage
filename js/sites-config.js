/* OB OnCall sites and provider rosters. EDIT THIS FILE to correct a name or add a site; no other file needs to change.
 *
 * To add a site, copy one block in OB_SITES and change it:
 *   id             short lowercase id, never changed once people use it (it names the stored data)
 *   name           what the Site picker shows
 *   legacy         true on the FIRST site only: it keeps the board and log data saved before sites existed
 *   hospitalists   names as shown in the pick list (last name with Dr.)
 *   midwives       names as shown in the pick list (last name, CNM)
 *   privateClinics clinics with the private physicians who refer to them (the pick list shows "Clinic — Dr. Name")
 * Last names only; no patient data in this file.
 */
self.OB_SITES = [
  {
    id: 'christus-stmichael',
    name: 'CHRISTUS St. Michael (Texarkana)',
    legacy: true,
    hospitalists: [
      'Dr. Bingham', 'Dr. Bolinjkar', 'Dr. Carozza', 'Dr. Castellanos', 'Dr. Cunningham', 'Dr. Domina',
      'Dr. English', 'Dr. Foster-Rettig', 'Dr. Gillean', 'Dr. Godley', 'Dr. Kelley', 'Dr. Ledley',
      'Dr. Leonard', 'Dr. Lopez', 'Dr. Mason', 'Dr. McCain', 'Dr. Ofori', 'Dr. Olsen', 'Dr. Pagette',
      'Dr. Sehgal', 'Dr. Shuman', 'Dr. Wang', 'Dr. Zafar'
    ],
    midwives: [
      'Calaway, CNM', 'Kenny, CNM', 'Nieves, CNM', 'Reynolds, CNM', 'Seifer, CNM', 'Sharrock, CNM', 'Waters, CNM', 'Wyatt, CNM'
    ],
    privateClinics: [
      { clinic: 'Genesis', physicians: ['Dr. Scales'] },
      { clinic: "Women's Health Care", physicians: ['Dr. Jayaprabhu'] },
      { clinic: 'CHRISTUS', physicians: ['Dr. Shuman', 'Dr. Leonard'] },
      { clinic: 'Collom & Carney', physicians: ['Dr. Greathouse'] },
      { clinic: 'Thomas Wilson, MD', physicians: ['Dr. Wilson'] }
    ]
  }
];
