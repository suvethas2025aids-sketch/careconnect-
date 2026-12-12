import { Router } from 'express';
import Department from '../models/Department.js';

const router = Router();
router.get('/', async (req, res, next) => {
  try {
    const departments = await Department.find({ active: true })
      .populate('headDoctor', 'name specialization')
      .sort({ name: 1 });
    res.json({ departments });
  } catch (error) {
    next(error);
  }
});
export default router;
