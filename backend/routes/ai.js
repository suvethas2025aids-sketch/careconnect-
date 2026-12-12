import { Router } from 'express';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { aiAssistSchema, assist } from '../controllers/aiController.js';

const router = Router();
router.use(authenticate, allowRoles('patient'), aiLimiter);
router.post('/assist', validateBody(aiAssistSchema), assist);

export default router;
