# WatchParty

WatchParty is a synchronized video lounge and screen-sharing app powered by React (Vite), Django REST Framework, and Django Channels (WebSockets + WebRTC).

## Sign in with Google Setup (3 Steps)

1. **Create a Google OAuth 2.0 Client ID**:
   - Open the [Google Cloud Console](https://console.cloud.google.com/apis/credentials) and select or create a project.
   - Configure the **OAuth consent screen** (External or Internal) if prompted, then go to **Credentials -> Create Credentials -> OAuth client ID**.
   - Choose **Web application**.

2. **Add Authorized JavaScript Origins**:
   Under **Authorized JavaScript origins**, add your local dev URLs:
   - `http://localhost:5173`
   - `http://localhost:5174`
   - `http://127.0.0.1:5173`
   - `http://127.0.0.1:5174`

3. **Configure Environment Variables**:
   Copy the example env files and paste the **exact same Client ID** into both:
   - `backend/.env`:
     ```env
     GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
     ```
   - `frontend/.env`:
     ```env
     VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
     ```

Restart the backend and Vite dev server after creating `.env`.

## Running Locally

- **Backend** (from `backend/`):
  ```powershell
  venv\Scripts\python.exe -m pip install -r requirements.txt
  venv\Scripts\python.exe manage.py runserver
  ```
- **Frontend** (from `frontend/`):
  ```powershell
  npm install
  npm run dev
  ```
