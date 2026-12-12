# CareConnect — Hospital Management & Telemedicine System (MERN)

CareConnect is a full-stack MERN (MongoDB Atlas, Express.js, React.js, Node.js) hospital management and telemedicine platform with 6-role RBAC, WebRTC video consultations, Socket.io real-time notifications and chat, EMR, prescriptions with PDF export, pharmacy inventory, laboratory workflow, billing with sandbox checkout, hospital analytics, 16 daily evening assessments, and a tenant-isolated AI patient assistant.

## Technology Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router DOM, Axios (`withCredentials`), Socket.io Client, WebRTC
- **Backend:** Node.js, Express.js, Socket.io, Mongoose, Zod, bcryptjs (12 rounds), JWT + HttpOnly cookies, PDFKit
- **Database:** MongoDB Atlas
- **Security:** Helmet, strict CORS allowlist, `express-rate-limit`, recursive NoSQL/XSS sanitization, magic-byte upload checks, audit logging
- **Testing & CI/CD:** Jest + Supertest, `node --test`, GitHub Actions, Vercel (`frontend/vercel.json`), Render (`render.yaml`)

## Roles

1. `admin` — Hospital analytics, user/staff management, doctor verification, departments, audit logs, system settings, refunds
2. `doctor` — Schedule & availability, appointments, WebRTC consultations, clinical EMR & PDF prescriptions, lab orders
3. `patient` — Unique patient ID, medical profile, doctor directory, booking/rescheduling, WebRTC consultations, EMR/Rx/Lab viewing, sandbox billing, wellness & 16 daily assessments, AI assistant
4. `receptionist` — Appointment management, patient check-ins, invoice generation & billing desk
5. `pharmacist` — Medicine inventory, low-stock & expiry alerts, prescription dispensing
6. `lab_staff` — Sample collection, test processing, findings entry & PDF/image lab report uploads

## Local Setup

```sh
cd backend
cp .env.example .env
npm install
npm run dev
```

In a second terminal:

```sh
cd frontend
cp .env.example .env
npm install
npm run dev
```

## Verification Commands

```sh
# Backend Jest + Supertest integration & security tests
cd backend && npm test

# Backend Node unit tests
cd backend && npm run test:node

# Frontend production build
cd frontend && npm run build
```

## Deployment

- **Frontend (Vercel):** Root directory `frontend`, includes `vercel.json` for SPA routing and security headers. Set `VITE_API_URL` to your Render HTTPS API URL (`/api`).
- **Backend (Render):** Root directory `backend`, uses `render.yaml` with `/api/health` readiness check. Set `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `CLIENT_URL` to your exact HTTPS Vercel origin.
