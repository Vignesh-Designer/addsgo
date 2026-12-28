# Validation results — Motors under Classifieds

- Hierarchy: seven main categories, Motors nested under Classifieds, seven motor types nested under Motors. All 137 leaf subcategories retained.
- Production Next.js build passed. ESLint: zero errors, 12 image optimization advisories.
- Fresh/existing database migrations and repeated startup passed; original users, listings and messages retained.
- API integration passed for all 137 leaf subcategories and all seven main filters, plus nested Motors filtering and legacy Motor links. Parent-only and invalid posting categories rejected.
- Browser checks passed: Motors absent from main navigation/cards; Motors and its children present in the Classifieds directory and search group; Classifieds → Motors → Motor Type form has all seven types; switching categories clears the Motor type; auto parts use item specifications; seven-card mobile layout has no horizontal overflow or browser exceptions.
- SQLite integrity and ZIP archive integrity passed.

The PDF is retained as the original reference. The later user instruction to place Motors under Classifieds overrides the PDF's original top-level Motors placement.
