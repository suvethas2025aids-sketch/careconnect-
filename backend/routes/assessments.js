import { Router } from 'express';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  adminAssessmentLeaderboard,
  dailyAssessmentSchema,
  getAssessmentQuestions,
  listAssessments,
  listDailyAssessments,
  submitAssessment,
  submitDailyAttempt,
  submitDailyAttemptSchema,
  upsertDailyAssessment
} from '../controllers/assessmentController.js';

const router = Router();
router.use(authenticate);

// Daily wellness check-in (existing routes preserved)
router.get('/questions', allowRoles('patient'), getAssessmentQuestions);
router.get('/', allowRoles('patient', 'doctor', 'admin'), listAssessments);
router.post('/', allowRoles('patient'), submitAssessment);

// 16 Daily Evening Assessments (MCQ, Security, Coding)
router.get('/daily', allowRoles('patient', 'doctor', 'admin', 'receptionist', 'pharmacist', 'lab_staff'), listDailyAssessments);
router.post('/daily/:dayNumber/submit', allowRoles('patient', 'doctor', 'admin', 'receptionist', 'pharmacist', 'lab_staff'), validateBody(submitDailyAttemptSchema), submitDailyAttempt);
router.post('/daily', allowRoles('admin'), validateBody(dailyAssessmentSchema), upsertDailyAssessment);
router.get('/daily/admin/results', allowRoles('admin'), adminAssessmentLeaderboard);

export default router;
