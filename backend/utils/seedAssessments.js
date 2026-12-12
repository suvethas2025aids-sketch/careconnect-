import { DailyAssessment } from '../models/DailyAssessment.js';

const assessmentTemplates = [
  {
    dayNumber: 1,
    title: 'Day 1: MERN Architecture & REST Fundamentals',
    category: 'MCQ',
    description: 'Core HTTP semantics, Express routing, and React component lifecycle.',
    questions: [
      {
        prompt: 'Which HTTP status code should an Express REST API return when a resource is successfully created?',
        type: 'mcq',
        options: ['200 OK', '201 Created', '204 No Content', '302 Found'],
        correctOptionIndex: 1,
        explanation: '201 Created indicates a new resource was created on the server.',
        points: 2
      },
      {
        prompt: 'What does setting `select: false` on a Mongoose schema field do?',
        type: 'coding',
        codeSnippet: 'password: { type: String, required: true, select: false }',
        options: [
          'Prevents saving the field to MongoDB',
          'Excludes the field from query results unless explicitly selected with +password',
          'Encrypts the field automatically',
          'Makes the field read-only'
        ],
        correctOptionIndex: 1,
        explanation: 'Mongoose omits `select: false` fields by default to prevent accidental credential leaks.',
        points: 2
      },
      {
        prompt: 'Why must Express backend routes enforce RBAC even when React hides UI buttons?',
        type: 'security',
        options: [
          'React cannot render conditional JSX',
          'Attackers can call backend API endpoints directly using curl or Postman',
          'Express runs faster with role middleware',
          'MongoDB requires Express roles'
        ],
        correctOptionIndex: 1,
        explanation: 'Client-side UI checks are only UX; authorization must always be enforced server-side.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 2,
    title: 'Day 2: Password Hashing & Authentication Security',
    category: 'Security',
    description: 'Evaluating bcrypt salt rounds, timing-safe auth, and credential hygiene.',
    questions: [
      {
        prompt: 'What is the minimum recommended bcrypt salt rounds for CareConnect passwords?',
        type: 'security',
        options: ['4 rounds', '6 rounds', '10 or more rounds', '1 round'],
        correctOptionIndex: 2,
        explanation: 'At least 10 salt rounds (CareConnect uses 12) slows down offline brute-force attacks.',
        points: 2
      },
      {
        prompt: 'What is the risk of returning different error messages for "email not found" vs "wrong password" on login?',
        type: 'security',
        options: [
          'CORS failure',
          'User/account enumeration',
          'CSRF token mismatch',
          'Memory leak'
        ],
        correctOptionIndex: 1,
        explanation: 'Returning a generic message prevents attackers from enumerating valid registered emails.',
        points: 2
      },
      {
        prompt: 'Which cookie attribute prevents client-side JavaScript from reading an auth cookie via document.cookie?',
        type: 'coding',
        codeSnippet: 'res.cookie("careconnect_access", token, { httpOnly: true, secure: true, sameSite: "lax" });',
        options: ['secure', 'sameSite', 'httpOnly', 'path'],
        correctOptionIndex: 2,
        explanation: 'HttpOnly blocks access via document.cookie, mitigating XSS token theft.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 3,
    title: 'Day 3: JWT Lifecycle & Session Management',
    category: 'Mixed',
    description: 'Access tokens, refresh rotation, logout revocation, and idle timeouts.',
    questions: [
      {
        prompt: 'How can a stateless JWT access token be invalidated immediately upon user logout?',
        type: 'security',
        options: [
          'Delete it only from React state',
          'Increment a user tokenVersion in DB and verify it in auth middleware',
          'Change the user email',
          'Use Base64 instead of HS256'
        ],
        correctOptionIndex: 1,
        explanation: 'Comparing the JWT tokenVersion claim against the DB invalidates old tokens on logout or password reset.',
        points: 2
      },
      {
        prompt: 'Why should refresh tokens be stored hashed (e.g., SHA-256) in MongoDB?',
        type: 'security',
        options: [
          'To compress database storage',
          'If DB read access is leaked, attackers cannot replay raw refresh tokens',
          'MongoDB rejects JWT strings',
          'To allow CORS preflight'
        ],
        correctOptionIndex: 1,
        explanation: 'Hashing refresh tokens at rest protects active sessions against database read exposure.',
        points: 2
      },
      {
        prompt: 'What happens in Axios when `withCredentials: true` is configured?',
        type: 'coding',
        codeSnippet: 'const api = axios.create({ baseURL, withCredentials: true });',
        options: [
          'Axios sends plaintext passwords in headers',
          'Browser includes HttpOnly cookies in cross-origin API requests',
          'Axios disables HTTPS verification',
          'LocalStorage is synced automatically'
        ],
        correctOptionIndex: 1,
        explanation: 'withCredentials enables sending and receiving cookies across allowed CORS origins.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 4,
    title: 'Day 4: NoSQL Injection & Schema Validation',
    category: 'Security',
    description: 'Preventing MongoDB operator injection and enforcing Zod contracts.',
    questions: [
      {
        prompt: 'Which payload attempts a NoSQL operator injection against a login query?',
        type: 'security',
        codeSnippet: '{ "email": { "$ne": "" }, "password": { "$gt": "" } }',
        options: [
          'A valid Zod string payload',
          'An object containing MongoDB $-prefixed operators',
          'A CSRF header',
          'A Multipart file upload'
        ],
        correctOptionIndex: 1,
        explanation: 'Unvalidated objects with `$ne` or `$gt` can bypass naive Mongoose findOne queries.',
        points: 2
      },
      {
        prompt: 'Which Zod method validates an incoming payload without throwing an uncaught exception?',
        type: 'coding',
        options: ['schema.check()', 'schema.safeParse(req.body)', 'schema.validateAsync()', 'schema.cast()'],
        correctOptionIndex: 1,
        explanation: 'safeParse returns `{ success, data, error }` cleanly for Express validation middleware.',
        points: 2
      },
      {
        prompt: 'Why does CareConnect sanitize keys containing `.` or starting with `$`?',
        type: 'mcq',
        options: [
          'To improve JSON indentation',
          'To prevent MongoDB operator and dot-notation path injection',
          'To enable Gzip compression',
          'To speed up React rendering'
        ],
        correctOptionIndex: 1,
        explanation: 'Stripping `$` and `.` keys stops NoSQL operator injection before queries run.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 5,
    title: 'Day 5: RBAC & Healthcare Data Isolation',
    category: 'Security',
    description: 'Enforcing patient ownership and clinical role boundaries.',
    questions: [
      {
        prompt: 'A patient sends GET /api/patients/<otherPatientId>. What HTTP status must the backend return?',
        type: 'security',
        options: ['200 OK', '301 Redirect', '403 Forbidden', '500 Internal Server Error'],
        correctOptionIndex: 2,
        explanation: 'Authenticated users attempting to access unauthorized records must receive 403 Forbidden.',
        points: 2
      },
      {
        prompt: 'Before a doctor creates a MedicalRecord for a patient, what relationship check is required?',
        type: 'mcq',
        options: [
          'Any doctor can create records for any patient',
          'The doctor must have an assigned Confirmed or Completed appointment with that patient',
          'The patient must share their password',
          'Only pharmacists verify appointments'
        ],
        correctOptionIndex: 1,
        explanation: 'Scoping EMR creation to assigned patients prevents unauthorized clinician access.',
        points: 2
      },
      {
        prompt: 'Which role is permitted to issue refunds on paid invoices in CareConnect?',
        type: 'mcq',
        options: ['Patient', 'Doctor', 'Admin', 'Lab Staff'],
        correctOptionIndex: 2,
        explanation: 'Financial refunds are privileged operations restricted to administrators.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 6,
    title: 'Day 6: Concurrency & Appointment Slot Integrity',
    category: 'Coding',
    description: 'Preventing double-booking race conditions in MongoDB.',
    questions: [
      {
        prompt: 'How does CareConnect guarantee two concurrent requests cannot double-book the same doctor slot?',
        type: 'coding',
        codeSnippet: 'bookingSlotSchema.index({ doctor: 1, date: 1, time: 1 }, { unique: true });',
        options: [
          'By using setTimeout in React',
          'By enforcing a unique compound index in MongoDB on BookingSlot',
          'By storing slots in localStorage',
          'By disabling CORS'
        ],
        correctOptionIndex: 1,
        explanation: 'A database-level unique compound index enforces atomicity even under concurrent load.',
        points: 2
      },
      {
        prompt: 'What happens when a Confirmed appointment is cancelled or rejected?',
        type: 'mcq',
        options: [
          'The slot stays permanently blocked',
          'The corresponding BookingSlot document is deleted so the time becomes available again',
          'The doctor account is deactivated',
          'The patient ID changes'
        ],
        correctOptionIndex: 1,
        explanation: 'Releasing the BookingSlot document frees the time slot for other patients.',
        points: 2
      },
      {
        prompt: 'What error code does MongoDB throw on a unique index violation?',
        type: 'coding',
        options: ['404', '11000', '502', '200'],
        correctOptionIndex: 1,
        explanation: 'MongoDB error code 11000 indicates a duplicate key conflict, mapped to HTTP 409 Conflict.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 7,
    title: 'Day 7: Secure File Uploads & Document Downloads',
    category: 'Security',
    description: 'Multer limits, MIME validation, magic-byte signatures, and path traversal defense.',
    questions: [
      {
        prompt: 'Why is checking `file.mimetype` alone insufficient for uploaded medical reports?',
        type: 'security',
        options: [
          'Browsers cannot send MIME headers',
          'Clients can spoof Content-Type headers; verifying magic bytes confirms actual file content',
          'Multer deletes MIME types',
          'PDFs have no MIME type'
        ],
        correctOptionIndex: 1,
        explanation: 'Checking magic bytes (`%PDF-`, PNG header, JPEG SOI) blocks renamed executables.',
        points: 2
      },
      {
        prompt: 'Why should uploaded files be saved with `crypto.randomUUID()` filenames instead of `file.originalname`?',
        type: 'security',
        options: [
          'To make URLs longer',
          'To prevent path traversal (`../`) and filename collisions',
          'To compress images',
          'To bypass file size limits'
        ],
        correctOptionIndex: 1,
        explanation: 'Random UUID names eliminate directory traversal and overwrite risks.',
        points: 2
      },
      {
        prompt: 'What is the maximum file size enforced for CareConnect medical and lab uploads?',
        type: 'mcq',
        options: ['500 KB', '5 MB', '100 MB', 'Unlimited'],
        correctOptionIndex: 1,
        explanation: 'Multer enforces a 5 MB fileSize limit and single-file restriction.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 8,
    title: 'Day 8: Real-Time Systems with Socket.io',
    category: 'Coding',
    description: 'Authenticated WebSocket handshakes, rooms, and live notifications.',
    questions: [
      {
        prompt: 'How should Socket.io verify a user identity before allowing connection?',
        type: 'security',
        codeSnippet: 'io.use(async (socket, next) => { /* verify JWT cookie/token */ });',
        options: [
          'Trust the userId sent in a client emit event',
          'Verify the signed JWT from HttpOnly cookies or handshake auth in io.use middleware',
          'Allow all connections and filter in React',
          'Use HTTP GET polling only'
        ],
        correctOptionIndex: 1,
        explanation: 'Handshake middleware authenticates the socket before joining any user or consultation rooms.',
        points: 2
      },
      {
        prompt: 'Why does CareConnect join each connected user to `user:<userId>`?',
        type: 'coding',
        options: [
          'To broadcast private notifications to all users',
          'To emit real-time notifications exclusively to that user across their active tabs',
          'To store MongoDB schemas in memory',
          'To replace REST endpoints'
        ],
        correctOptionIndex: 1,
        explanation: 'Targeted rooms prevent leaking private notifications to other connected clients.',
        points: 2
      },
      {
        prompt: 'Why should notifications also be saved to MongoDB in addition to Socket.io emission?',
        type: 'mcq',
        options: [
          'Socket.io only works for admins',
          'Offline users still receive persistent unread notifications when they next sign in',
          'MongoDB automatically plays an audio chime',
          'It is required by CSS'
        ],
        correctOptionIndex: 1,
        explanation: 'Database persistence guarantees delivery reliability even when a user is offline.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 9,
    title: 'Day 9: WebRTC Telemedicine & Signaling',
    category: 'Coding',
    description: 'Peer connections, ICE candidates, SDP offer/answer, and room authorization.',
    questions: [
      {
        prompt: 'What role does Socket.io play in a WebRTC video consultation?',
        type: 'mcq',
        options: [
          'It streams raw 4K video frames through MongoDB',
          'It acts as the signaling channel to exchange SDP offers, answers, and ICE candidates',
          'It replaces camera hardware',
          'It encodes MP4 files'
        ],
        correctOptionIndex: 1,
        explanation: 'WebRTC media flows peer-to-peer after Socket.io exchanges signaling metadata.',
        points: 2
      },
      {
        prompt: 'Which WebRTC API captures the user microphone and camera stream in React?',
        type: 'coding',
        options: [
          'window.fetchMedia()',
          'navigator.mediaDevices.getUserMedia({ video: true, audio: true })',
          'document.createVideoStream()',
          'RTCPeerConnection.record()'
        ],
        correctOptionIndex: 1,
        explanation: 'getUserMedia prompts for camera/mic permission and returns a MediaStream.',
        points: 2
      },
      {
        prompt: 'Who is authorized to join a CareConnect consultation room?',
        type: 'security',
        options: [
          'Anyone with the URL',
          'Only the patient and doctor assigned to that Confirmed online appointment',
          'All hospital receptionists',
          'Any logged-in patient'
        ],
        correctOptionIndex: 1,
        explanation: 'Both the REST room endpoint and Socket.io room join enforce strict participant matching.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 10,
    title: 'Day 10: OWASP Top 10 & HTTP Security Headers',
    category: 'Security',
    description: 'Helmet, CORS allowlists, rate limiting, and error stack masking.',
    questions: [
      {
        prompt: 'Why must Express mask stack traces in `NODE_ENV=production` error responses?',
        type: 'security',
        options: [
          'To reduce JSON size by 5 bytes',
          'To avoid leaking internal file paths, dependencies, and logic to attackers',
          'Because JSON cannot serialize strings',
          'To disable 404 responses'
        ],
        correctOptionIndex: 1,
        explanation: 'Stack traces aid attackers in fingerprinting and exploiting server internals.',
        points: 2
      },
      {
        prompt: 'What does `express-rate-limit` on `/api/auth/login` mitigate?',
        type: 'security',
        options: [
          'SQL syntax errors',
          'Brute-force and credential-stuffing attacks',
          'CSS layout shifts',
          'Large image uploads'
        ],
        correctOptionIndex: 1,
        explanation: 'Rate limiting throttles repeated failed login attempts from an IP.',
        points: 2
      },
      {
        prompt: 'When deploying behind Render or Vercel reverse proxies, what Express setting is needed for accurate client IP rate limiting?',
        type: 'coding',
        codeSnippet: 'app.set("trust proxy", 1);',
        options: ['app.enable("cors")', 'app.set("trust proxy", 1)', 'app.disable("etag")', 'app.use(helmet.noSniff())'],
        correctOptionIndex: 1,
        explanation: 'trust proxy instructs Express to read X-Forwarded-For from the first trusted proxy.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 11,
    title: 'Day 11: Pharmacy Inventory & Atomic Stock Control',
    category: 'Mixed',
    description: 'Atomic stock decrements, low-stock alerts, and expiry monitoring.',
    questions: [
      {
        prompt: 'How should pharmacy dispensing decrement medicine stock to prevent negative inventory under concurrent requests?',
        type: 'coding',
        codeSnippet: 'Medicine.findOneAndUpdate({ _id: id, stock: { $gte: qty } }, { $inc: { stock: -qty } })',
        options: [
          'Read stock into JS, subtract, then save()',
          'Use an atomic findOneAndUpdate with $gte filter and $inc decrement',
          'Delete and recreate the document',
          'Only check stock in React'
        ],
        correctOptionIndex: 1,
        explanation: 'Atomic conditional updates guarantee stock never drops below zero.',
        points: 2
      },
      {
        prompt: 'Which roles should be permitted to dispense prescription medicines?',
        type: 'mcq',
        options: ['Patient and Guest', 'Pharmacist and Admin', 'Lab Staff only', 'Receptionist only'],
        correctOptionIndex: 1,
        explanation: 'Dispensing is restricted to Pharmacists and Admins.',
        points: 2
      },
      {
        prompt: 'Why are medicine expiry dates stored and indexed in YYYY-MM-DD format?',
        type: 'mcq',
        options: [
          'To allow lexicographical range queries for expiring-soon alerts',
          'Because MongoDB lacks numbers',
          'To hide prices',
          'For font styling'
        ],
        correctOptionIndex: 0,
        explanation: 'ISO YYYY-MM-DD strings sort chronologically and support simple range queries.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 12,
    title: 'Day 12: Laboratory Workflow & Result Integrity',
    category: 'Mixed',
    description: 'Order lifecycle, sample tracking, and authorized clinical report access.',
    questions: [
      {
        prompt: 'What is the proper lifecycle order for a CareConnect lab test?',
        type: 'mcq',
        options: [
          'Completed -> Requested -> Processing',
          'Requested -> Sample Collected -> Processing -> Completed',
          'Processing -> Cancelled -> Sample Collected',
          'Paid -> Deleted -> Requested'
        ],
        correctOptionIndex: 1,
        explanation: 'Clear stage transitions ensure traceability from physician order to published report.',
        points: 2
      },
      {
        prompt: 'Who should receive automatic notifications when lab results are published?',
        type: 'mcq',
        options: [
          'All registered patients',
          'The patient and the ordering doctor',
          'Only unauthenticated visitors',
          'Only pharmacists'
        ],
        correctOptionIndex: 1,
        explanation: 'Promptly notifying both the clinician and patient accelerates follow-up care.',
        points: 2
      },
      {
        prompt: 'Which check prevents a lab technician from accidentally uploading an HTML file disguised as a PDF report?',
        type: 'security',
        options: [
          'Checking filename length',
          'Verifying `%PDF-` magic bytes on disk before saving the record',
          'Changing text color in CSS',
          'Using GET instead of POST'
        ],
        correctOptionIndex: 1,
        explanation: 'Server-side magic-byte validation stops disguised HTML/XSS or executable files.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 13,
    title: 'Day 13: Billing, Sandbox Payments & PCI Hygiene',
    category: 'Security',
    description: 'Invoice integrity, strict Zod payment schemas, and refund tracking.',
    questions: [
      {
        prompt: 'Which card-related field is strictly forbidden from ever being stored in CareConnect MongoDB collections?',
        type: 'security',
        options: [
          'Gateway transaction reference ID',
          'Full 16-digit PAN / CVV / raw card number',
          'Invoice total amount',
          'Payment timestamp'
        ],
        correctOptionIndex: 1,
        explanation: 'Raw PAN and CVV data must never touch application databases; use tokenized/sandbox references.',
        points: 2
      },
      {
        prompt: 'What does `.strict()` on a Zod payment schema achieve?',
        type: 'coding',
        codeSnippet: 'z.object({ paymentMethod: z.enum([...]), cardLast4: z.string().optional() }).strict()',
        options: [
          'Automatically charges real credit cards',
          'Rejects requests containing unexpected fields like raw cardNumber or cvv',
          'Encrypts responses',
          'Allows negative amounts'
        ],
        correctOptionIndex: 1,
        explanation: 'Strict Zod objects reject unknown/sensitive keys outright with HTTP 400.',
        points: 2
      },
      {
        prompt: 'How should invoice totals be calculated when creating an invoice?',
        type: 'security',
        options: [
          'Trust the total sent from the browser',
          'Compute subtotal + tax - discount on the Express backend from validated line items',
          'Use CSS calc()',
          'Store as string'
        ],
        correctOptionIndex: 1,
        explanation: 'Server-side calculation prevents client-side price tampering.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 14,
    title: 'Day 14: AI Integration & Vector Tenant Isolation',
    category: 'Security',
    description: 'Prompt injection defense, API key secrecy, and tenant-scoped retrieval.',
    questions: [
      {
        prompt: 'Where must Gemini / OpenAI and Pinecone API keys be stored and used?',
        type: 'security',
        options: [
          'In React .env VITE_ variables',
          'In backend environment variables only, called exclusively from Express routes',
          'In browser localStorage',
          'Committed inside .env.example'
        ],
        correctOptionIndex: 1,
        explanation: 'Frontend env vars are bundled into public JS; AI keys must stay strictly server-side.',
        points: 2
      },
      {
        prompt: 'How do you prevent a patient from retrieving another patient’s clinical records via Pinecone vector search?',
        type: 'security',
        options: [
          'Ask the LLM politely not to share',
          'Enforce server-side tenant namespace (`patient_<id>`) and metadata filter `{ patientId: req.user._id }`',
          'Disable embeddings for everyone',
          'Sort results alphabetically'
        ],
        correctOptionIndex: 1,
        explanation: 'Vector database queries must enforce tenant filters from the authenticated session, never user prompts.',
        points: 2
      },
      {
        prompt: 'What clinical boundary must the CareConnect AI assistant always enforce?',
        type: 'mcq',
        options: [
          'Prescribe antibiotics automatically',
          'Never independently diagnose conditions or prescribe/alter medications',
          'Override doctor orders',
          'Skip disclaimers'
        ],
        correctOptionIndex: 1,
        explanation: 'Clinical diagnosis and prescribing require licensed clinicians; AI provides informational support only.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 15,
    title: 'Day 15: Automated Testing with Jest & Supertest',
    category: 'Coding',
    description: 'Unit tests, integration tests, RBAC verification, and security assertions.',
    questions: [
      {
        prompt: 'Why is exporting the Express `app` separately from `server.listen()` helpful for Supertest?',
        type: 'coding',
        codeSnippet: 'const res = await request(app).get("/api/health");',
        options: [
          'Supertest requires port 80',
          'Supertest can invoke routes directly in memory without port conflicts',
          'Express stops working without listen()',
          'Jest only runs on port 5000'
        ],
        correctOptionIndex: 1,
        explanation: 'Passing the Express app to Supertest avoids EADDRINUSE conflicts during parallel test runs.',
        points: 2
      },
      {
        prompt: 'Which test category verifies that a patient receives HTTP 403 when hitting an admin endpoint?',
        type: 'mcq',
        options: [
          'CSS snapshot test',
          'Authorization / RBAC security integration test',
          'Bundle size check',
          'DNS lookup'
        ],
        correctOptionIndex: 1,
        explanation: 'RBAC tests verify least-privilege enforcement across every protected endpoint.',
        points: 2
      },
      {
        prompt: 'In Node ESM projects (`"type": "module"`), which flag enables Jest to run native ES modules?',
        type: 'coding',
        options: ['--no-warnings', '--experimental-vm-modules', '--watch-all', '--harmony'],
        correctOptionIndex: 1,
        explanation: '`NODE_OPTIONS=--experimental-vm-modules` enables Jest ESM support.',
        points: 2
      }
    ]
  },
  {
    dayNumber: 16,
    title: 'Day 16: Cloud DevOps, CI/CD & Production Readiness',
    category: 'Mixed',
    description: 'GitHub Actions, npm audit, Vercel SPA routing, Render, and MongoDB Atlas.',
    questions: [
      {
        prompt: 'Why does a React Router SPA deployed on Vercel need a rewrite rule in `vercel.json`?',
        type: 'coding',
        codeSnippet: '{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }',
        options: [
          'To compile Tailwind CSS at runtime',
          'So direct browser refreshes on nested routes like `/appointments` serve `index.html` instead of 404',
          'To connect directly to MongoDB',
          'To store cookies'
        ],
        correctOptionIndex: 1,
        explanation: 'Client-side routes need Vercel to fall back to index.html for deep links.',
        points: 2
      },
      {
        prompt: 'Which GitHub Actions step catches known CVEs in production Node dependencies before deployment?',
        type: 'security',
        options: ['npm run dev', 'npm audit --omit=dev', 'git status', 'vite preview'],
        correctOptionIndex: 1,
        explanation: 'Running `npm audit --omit=dev` flags vulnerable runtime packages in CI.',
        points: 2
      },
      {
        prompt: 'What should `/api/health` verify in production?',
        type: 'mcq',
        options: [
          'Only return static text without checking anything',
          'Return service health along with MongoDB connection readiness state',
          'Expose process.env secrets',
          'Reset all user passwords'
        ],
        correctOptionIndex: 1,
        explanation: 'Reporting database readiness lets Render/load balancers detect unhealthy instances safely without leaking secrets.',
        points: 2
      }
    ]
  }
];

export async function seedDailyAssessments() {
  for (const template of assessmentTemplates) {
    await DailyAssessment.updateOne(
      { dayNumber: template.dayNumber },
      { $setOnInsert: template },
      { upsert: true }
    );
  }
}

export { assessmentTemplates };
