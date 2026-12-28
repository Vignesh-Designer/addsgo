# ADDSGO — updated categories

This package contains the complete Next.js frontend, Express/PostgreSQL backend, original SQLite database for one-time data import, uploaded listing photos, and updated local category images.

## Start the website

Use Node.js 20.9 or newer. Open a terminal in this folder, then run:

```sh
npm install
npm install --prefix backend
npm install --prefix frontend
npm run dev
```

Before starting the backend, set `DATABASE_URL` to your PostgreSQL connection string in its environment (for local development, copy `backend/.env.example` to `backend/.env` and edit it). New ads stay pending and are hidden from public listings until an administrator approves them in the Admin Portal. Open http://localhost:3000. The API runs at http://localhost:5000. Configuration examples are in `backend/.env.example` and `frontend/.env.local.example`. Do not commit real database credentials. Next.js loads its frontend environment files.

On the Windows machine where this workspace was migrated, an isolated PostgreSQL cluster is configured at `%LOCALAPPDATA%\Addsgo\postgres-data`, listening only on `127.0.0.1:5433`. It is separate from any other PostgreSQL service. After restarting Windows, start it before the app with:

```powershell
& 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe' -D "$env:LOCALAPPDATA\Addsgo\postgres-data" start
```

For an existing SQLite installation, stop the old API, back up `backend/database.sqlite` and `backend/uploads`, configure `DATABASE_URL` and optionally `SQLITE_MIGRATION_PATH`, then run `npm --prefix backend run migrate:sqlite` once before starting the API. The importer refuses to copy into populated PostgreSQL tables and leaves the SQLite source unchanged. Keep the existing uploads folder so migrated ad image URLs continue working. A fresh PostgreSQL installation creates its schema automatically when the backend starts.

Homepage promotions are hidden by default. Set `NEXT_PUBLIC_SHOW_HOME_PROMOTIONS=true` in the frontend environment and restart or rebuild the frontend to show them.

## Signup and login

Signup requires phone OTP verification, and the login page supports password recovery through a phone OTP. SMS delivery uses SMSIntegra's HTTPS API and currently supports Indian `+91` phone numbers. Ten-digit Indian signup numbers are normalized to `+91`. Email is required during signup. Successful registration creates an active account and signs the user in immediately. Users can sign in with their email address or phone number and password.

Configure the backend-only SMSIntegra username and password, the `OTP_SECRET`, and the approved sender, entity ID, template ID, and exact OTP template in `backend/.env`. The example file includes the sender and DLT settings supplied for Addsgo; never put SMS credentials in frontend environment variables or commit them. The SMS text must match the approved DLT template, with `{otp}` marking the code.

## Category reference

The category names come from `docs/ADDSGO_Main_Categories_Subcategories.pdf`:

| Main category | Subcategories |
| --- | ---: |
| Property for Rent | 10 |
| Property for Sale | 9 |
| Rooms for Rent | 11 |
| Jobs | 29 |
| Classifieds | 20 (including Motors, which contains 7 types) |
| Community | 12 |
| Agriculture Items | 40 |

The authoritative machine-readable list is `frontend/src/data/categories.json`. Both the frontend and backend use it. Keep both project folders when deploying the backend because the migration reads this file.

Updated surfaces include Explore Categories and its image links, Trending Ads tabs, navigation, footer, the complete category directory, search filters, posting forms, listing cards and detail pages, the category API, and database initialization. Admin views read updated names through their existing database joins.

Every new ad requires at least one photo (up to five), a state or union territory, and a city, area, or locality. The header location picker filters the home feed and search results by that state (or by a matching city/locality). Startup adds `location_state` to existing databases and fills it for the supplied demo ads when their city is recognizable; older unmatched locations remain searchable by their location text.

Ads run for 15 days from approval (or immediately when approval is not required). The backend checks expiry on startup and every 15 minutes, moves expired ads out of public results, and gives owners 7 days to renew them for another 15 days from **My Ads**. Expired ads appear as **Inactive** during the renewal window, and renewed ads appear as **Renewed** while live. Owners receive an in-app warning on the sixth day after expiry; ads not renewed by the end of the seventh day, including their uploaded images, are permanently deleted. Existing ads with a duration longer than 15 days are migrated to a 15-day duration from their recorded creation date. Already-aged ads can expire on the next maintenance run and enter the same renewal and deletion schedule. Pending ads keep their approval-based start date.

Motors is under Classifieds, as requested in the later correction. Its seven motor types remain selectable under Classifieds → Motors. There are seven main categories and 137 leaf subcategories. Agriculture Items appears both as a Classifieds subcategory and as a main category with 40 equipment subcategories, exactly as specified in the PDF; their URLs are distinct.

Explore Categories has seven responsive image cards. The photographs rotate between representative subcategories; the caption links directly to the photographed subcategory, and the title/image opens its main category. Hover or keyboard focus pauses rotation. Reduced-motion preferences disable automatic rotation. Every category photograph is bundled locally. `frontend/src/data/category-photo-sources.json` records the photo source URLs.

## Existing installations

Back up your own `backend/database.sqlite` and `backend/uploads` before migration. Retain both until the PostgreSQL import and application checks have succeeded. The included SQLite database belongs to the supplied archive; it is not a replacement for a newer live database.

PostgreSQL startup runs a repeatable schema migration and preserves category IDs and established URLs where possible, moves Motors under Classifieds, adds missing choices, and retires obsolete categories without deleting historical rows. The old Shared Room seed is reassigned to Private Room because its description identifies a private room in a shared flat. Legacy `motor`, `property-rent`, `property-sale`, and `shared-room` search links are supported.

Set `TEST_DATABASE_URL` to a separate, disposable PostgreSQL database before running the category integration test. The test creates and removes an isolated temporary schema in that database.

## Verify

Set `TEST_DATABASE_URL` to a separate disposable PostgreSQL database before running the category integration test.

```sh
npm run test:categories
npm --prefix frontend run lint
npm run build
```

The integration test requires `TEST_DATABASE_URL` to point to a disposable PostgreSQL database. It creates a temporary schema, imports a copy of the bundled SQLite database, verifies the 145 category records, listing creation and filtering for all 137 subcategories, all seven main-category filters, invalid selections, disabled 30-day listings, and a legacy Motor URL, then drops the temporary schema. The original database file is left untouched.

Installed dependencies and build caches are excluded because they are generated for your operating system. Install them with the commands above.
