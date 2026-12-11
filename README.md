# CareConnect

CareConnect is a MERN hospital-management and telemedicine starter with role-based access for administrators, doctors, and patients.

## Requirements

- Node.js 20.19 or newer
- MongoDB

## Configuration

Copy `backend/.env.example` to `backend/.env` and set `MONGODB_URI`, `JWT_SECRET`, and `CLIENT_URL`. Copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_URL` if the API is not at `http://localhost:5000/api`.

The first administrator is provisioned at server startup when both optional `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set. Public sign-up is limited to patient and doctor accounts; newly registered doctors require a specialization and administrator approval before appearing in the directory.

Only in-app notifications are implemented; the email/SMS variables are reserved for a future provider adapter. Without a supported video provider adapter and credentials, consultation rooms provide appointment details and a clear live-video-unavailable status.

## Run locally

```sh
cd backend
npm install
npm run dev
```

In another terminal:

```sh
cd frontend
npm install
npm run dev
```

## Main capabilities

- JWT sign-in, patient/doctor registration, profile updates, and administrator-managed accounts.
- Doctor directory and availability management.
- Appointment booking with a unique database-backed reservation per doctor/date/time.
- Appointment status updates, rescheduling, and cancellation.
- Private medical records and prescriptions with role-checked access.
- In-app appointment, status, prescription, and next-day appointment reminders.
- Appointment-based consultation access with an explicit live-video-unavailable placeholder until a provider is integrated.

All medical-record access is authenticated and scoped to the owning patient and assigned doctor. Do not deploy without HTTPS, backups, operational monitoring, and a production-grade video integration appropriate to your privacy obligations.
