import { Router } from 'express';
import { login, profile, register } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();
router.post('/register', register);
router.post('/login', login);
router.route('/profile').get(authenticate, profile).patch(authenticate, profile);
export default router;
