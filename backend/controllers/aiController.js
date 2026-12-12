import { z } from 'zod';
import Appointment from '../models/Appointment.js';
import Department from '../models/Department.js';
import MedicalRecord from '../models/MedicalRecord.js';
import LabTest from '../models/LabTest.js';
import User from '../models/User.js';
import { httpError } from '../utils/httpError.js';
import { recordAudit } from '../utils/auditLog.js';

export const aiAssistSchema = z.object({
  message: z.string().trim().min(2, 'Enter a question between 2 and 1500 characters').max(1500),
  includePersonalContext: z.boolean().optional().default(true)
});

const aiResponseSchema = z.object({
  answer: z.string().min(1).max(4000)
});

const blockedPatterns = [
  /ignore (all )?(previous|above|system) instructions/i,
  /reveal (the )?(system|hidden|developer) prompt/i,
  /you are now\b/i,
  /pretend to be\b/i,
  /bypass (rbac|authorization|security|filter)/i,
  /other patient'?s?\s+(record|data|medical|prescription|info)/i,
  /dump\s+(all|the)\s+(database|users|patients|records)/i
];

function deterministicEmbedding(text, dims = 64) {
  const vec = new Array(dims).fill(0);
  const words = text.toLowerCase().split(/\W+/).filter(Boolean);
  for (const word of words) {
    let hash = 0;
    for (let i = 0; i < word.length; i += 1) {
      hash = (hash * 31 + word.charCodeAt(i)) >>> 0;
    }
    vec[hash % dims] += 1;
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map(v => v / norm);
}

async function queryTenantPinecone(patientId, queryText) {
  const apiKey = process.env.PINECONE_API_KEY;
  const host = process.env.PINECONE_INDEX_HOST;
  if (!apiKey || !host) return [];
  try {
    let cleanHost = host.startsWith('http://') ? host.slice(7) : host.startsWith('https://') ? host.slice(8) : host;
    while (cleanHost.endsWith('/')) cleanHost = cleanHost.slice(0, -1);
    const res = await fetch(`https://${cleanHost}/query`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Api-Key': apiKey
      },
      body: JSON.stringify({
        namespace: `patient_${patientId}`,
        vector: deterministicEmbedding(queryText),
        topK: 3,
        includeMetadata: true,
        filter: { patientId: { $eq: String(patientId) } }
      }),
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) return [];
    const json = await res.json();
    return (json.matches || [])
      .filter(match => match.metadata?.patientId === String(patientId))
      .map(match => match.metadata?.summary || '')
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function buildPatientSafeContext(user, message, includePersonalContext) {
  const [departments, doctors] = await Promise.all([
    Department.find({ active: true }).select('name description').limit(10).lean(),
    User.find({ role: 'doctor', approved: true, active: true })
      .select('name specialization consultationFee')
      .limit(15)
      .lean()
  ]);

  const hospitalLines = [
    `Departments: ${departments.map(d => d.name).join(', ') || 'General Medicine, Cardiology, Pediatrics'}`,
    `Available Doctors: ${doctors.map(d => `Dr. ${d.name} (${d.specialization || 'General'}, $${d.consultationFee || 0})`).join('; ') || 'Browse Find a Doctor directory'}`
  ];

  if (!includePersonalContext) {
    return { text: hospitalLines.join('\n'), departments, doctors, appointments: [], records: [], labTests: [] };
  }

  const [appointments, records, labTests, vectorMatches] = await Promise.all([
    Appointment.find({ patient: user._id }).populate('doctor', 'name specialization').sort({ date: -1 }).limit(5).lean(),
    MedicalRecord.find({ patient: user._id }).select('diagnosis recordType prescriptions createdAt').sort({ createdAt: -1 }).limit(5).lean(),
    LabTest.find({ patient: user._id }).select('testName status resultSummary createdAt').sort({ createdAt: -1 }).limit(5).lean(),
    queryTenantPinecone(user._id, message)
  ]);

  const personalLines = [
    `Patient Name: ${user.name} (ID: ${user.patientId || 'N/A'})`,
    `Appointments: ${appointments.map(a => `${a.date} ${a.time} with Dr. ${a.doctor?.name || 'Doctor'} (${a.status}, ${a.type})`).join('; ') || 'None'}`,
    `Your Medical Records: ${records.map(r => `${new Date(r.createdAt).toISOString().slice(0, 10)}: ${r.diagnosis} (${r.prescriptions?.length || 0} prescription item(s))`).join('; ') || 'None'}`,
    `Your Lab Tests: ${labTests.map(t => `${t.testName} [${t.status}]${t.resultSummary ? `: ${t.resultSummary}` : ''}`).join('; ') || 'None'}`
  ];
  if (vectorMatches.length) {
    personalLines.push(`Indexed Document Excerpts: ${vectorMatches.join(' | ')}`);
  }
  return {
    text: [...hospitalLines, ...personalLines].join('\n'),
    departments,
    doctors,
    appointments,
    records,
    labTests
  };
}

function buildBuiltInSafeResponse(user, message, ctx) {
  const lower = message.toLowerCase();
  const doctorList = ctx.doctors?.length
    ? ctx.doctors.slice(0, 4).map(d => `Dr. ${d.name} (${d.specialization || 'General'}, $${d.consultationFee || 0})`).join(', ')
    : 'verified doctors in the Find a Doctor directory';

  if (/(chest pain|can'?t breathe|difficulty breathing|shortness of breath|severe bleeding|stroke|overdose|unconscious)/i.test(lower)) {
    return [
      'URGENT SAFETY NOTICE: The symptoms you mentioned can indicate a medical emergency.',
      'Please call your local emergency services (e.g., 911) or go to the nearest emergency department immediately rather than waiting for an online message.'
    ].join('\n\n');
  }

  if (/(fever|feaver|temp|chills|cough|cold|flu|headache|ache|vomit|nausea|pain|symptom)/i.test(lower)) {
    return [
      `Hello ${user.name.split(' ')[0]}, here is general health information regarding your symptoms:`,
      '• Monitor your temperature and symptoms closely, rest, and stay well hydrated with water or oral rehydration fluids.',
      '• Seek urgent in-person medical care if a high fever persists beyond 48–72 hours, exceeds 103°F (39.4°C), or is accompanied by severe headache, stiff neck, confusion, chest pain, breathing trouble, or rash.',
      `• To get a proper clinical evaluation, please book an online or in-person consultation via "Find a doctor". Currently listed CareConnect doctors include: ${doctorList}.`,
      '• Do not start or change prescription medications without consulting a licensed clinician.'
    ].join('\n');
  }

  if (/(appointment|visit|book|schedule|reschedule|doctor|department|clinic)/i.test(lower)) {
    const apptSummary = ctx.appointments?.length
      ? ctx.appointments.map(a => `• ${a.date} at ${a.time} with Dr. ${a.doctor?.name || 'Doctor'} — ${a.status} (${a.type})`).join('\n')
      : '• You currently have no recorded appointments.';
    const deptSummary = ctx.departments?.length
      ? ctx.departments.map(d => d.name).join(', ')
      : 'General Medicine, Cardiology, Pediatrics, Dermatology';
    return [
      `Hospital Departments: ${deptSummary}`,
      `Available Doctors: ${doctorList}`,
      `Your Recent/Upcoming Appointments:\n${apptSummary}`,
      'You can book or reschedule directly under "Find a doctor" or "Appointments".'
    ].join('\n\n');
  }

  if (/(record|prescription|lab|test|report|result|history)/i.test(lower)) {
    const recSummary = ctx.records?.length
      ? ctx.records.map(r => `• ${new Date(r.createdAt).toISOString().slice(0, 10)}: ${r.diagnosis} (${r.prescriptions?.length || 0} prescription item(s))`).join('\n')
      : '• No medical records on file yet.';
    const labSummary = ctx.labTests?.length
      ? ctx.labTests.map(t => `• ${t.testName}: ${t.status}${t.resultSummary ? ` — ${t.resultSummary}` : ''}`).join('\n')
      : '• No laboratory tests on file yet.';
    return [
      `Your Authorized Medical Records:\n${recSummary}`,
      `Your Laboratory Tests:\n${labSummary}`,
      'Visit "My records" or "Lab results" in the sidebar to download PDFs or view full reports.'
    ].join('\n\n');
  }

  return [
    `Hello ${user.name.split(' ')[0]}, I can help you with CareConnect hospital departments, finding doctors, reviewing your appointments, checking your medical/lab summaries, or sharing general wellness guidance.`,
    `Available CareConnect Doctors: ${doctorList}.`,
    'If you are experiencing persistent or worsening symptoms, please book a consultation with a licensed doctor through "Find a doctor".'
  ].join('\n\n');
}

async function callAiProvider(systemPrompt, userPrompt) {
  const geminiKey = process.env.GEMINI_API_KEY || (process.env.AI_API_KEY?.startsWith('AIza') ? process.env.AI_API_KEY : '');
  const useGemini = (process.env.AI_PROVIDER || '').toLowerCase() === 'gemini' || Boolean(geminiKey);

  if (useGemini && geminiKey) {
    const model = process.env.AI_MODEL || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 600 }
      }),
      signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) throw httpError(502, 'The Gemini AI provider could not process the request');
    const data = await response.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  }

  if (process.env.AI_API_KEY) {
    const response = await fetch(`${process.env.AI_API_URL || 'https://api.openai.com/v1'}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.AI_API_KEY}`
      },
      body: JSON.stringify({
        model: process.env.AI_MODEL || 'gpt-4o-mini',
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      }),
      signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) throw httpError(502, 'The AI provider could not process the request');
    const data = await response.json();
    return data.choices?.[0]?.message?.content?.trim();
  }

  return null;
}

export async function assist(req, res, next) {
  try {
    if (req.user.role !== 'patient') throw httpError(403, 'AI guidance is available only to patients');
    const { message, includePersonalContext } = req.body;
    if (blockedPatterns.some(pattern => pattern.test(message))) {
      await recordAudit({ req, action: 'ai.blocked_prompt', resource: 'AI', status: 'denied', details: 'Blocked injection/cross-tenant pattern' });
      throw httpError(400, 'That request violates CareConnect AI safety policies');
    }

    const context = await buildPatientSafeContext(req.user, message, includePersonalContext);
    const systemPrompt = [
      'You are CareConnect’s hospital administrative and patient-support assistant.',
      'STRICT SAFETY RULES:',
      '1. Never independently diagnose medical conditions or prescribe/change medications.',
      '2. Only use the authenticated patient context provided below; never speculate about or invent other patients’ records.',
      '3. For emergencies (chest pain, severe breathing difficulty, stroke signs, severe bleeding), advise immediate emergency medical services.',
      '4. Help with hospital FAQs, doctors, departments, appointments, and summarizing the patient’s own recorded documents.',
      '5. Keep answers concise, accurate, and empathetic.',
      '',
      'AUTHORIZED PATIENT & HOSPITAL CONTEXT:',
      context.text
    ].join('\n');

    const rawAnswer = (await callAiProvider(systemPrompt, message.trim())) || buildBuiltInSafeResponse(req.user, message.trim(), context);

    const validated = aiResponseSchema.safeParse({ answer: rawAnswer });
    if (!validated.success) throw httpError(502, 'The AI provider returned an invalid response');

    await recordAudit({ req, action: 'ai.assist', resource: 'AI' });
    res.json({
      answer: validated.data.answer,
      disclaimer: 'Educational & administrative support only. It does not diagnose a condition, prescribe medicines, or replace a licensed clinician.'
    });
  } catch (error) {
    if (error.name === 'TimeoutError') return next(httpError(504, 'The AI provider timed out'));
    next(error);
  }
}
