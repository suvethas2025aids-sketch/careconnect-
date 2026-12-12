import { z } from 'zod';
import Assessment from '../models/Assessment.js';
import Appointment from '../models/Appointment.js';
import { DailyAssessment, AssessmentAttempt } from '../models/DailyAssessment.js';
import { httpError } from '../utils/httpError.js';
import { recordAudit } from '../utils/auditLog.js';

// Existing 5-question daily wellness check-in preserved
const wellnessQuestions = [
  { id: 'symptoms', text: 'Have your symptoms improved today?', options: ['Yes', 'About the same', 'Worse'] },
  { id: 'hydration', text: 'Have you eaten and stayed hydrated normally?', options: ['Yes', 'Partially', 'No'] },
  { id: 'breathing', text: 'Are you experiencing new difficulty breathing or chest pain?', options: ['No', 'Unsure', 'Yes'] },
  { id: 'medications', text: 'Have you taken prescribed medication as directed?', options: ['Yes', 'Mostly', 'No'] },
  { id: 'safety', text: 'Do you feel safe managing your health at home today?', options: ['Yes', 'Unsure', 'No'] }
];

export const dailyAssessmentSchema = z.object({
  dayNumber: z.coerce.number().int().min(1).max(16),
  title: z.string().trim().min(3).max(160),
  category: z.enum(['MCQ', 'Security', 'Coding', 'Mixed']).default('Mixed'),
  description: z.string().trim().max(500).optional().default(''),
  durationMinutes: z.coerce.number().int().min(5).max(120).default(20),
  passingPercentage: z.coerce.number().min(0).max(100).default(60),
  questions: z.array(z.object({
    prompt: z.string().trim().min(3).max(1000),
    type: z.enum(['mcq', 'security', 'coding']),
    codeSnippet: z.string().max(2000).optional().default(''),
    options: z.array(z.string().trim().min(1)).min(2).max(6),
    correctOptionIndex: z.coerce.number().int().min(0).max(5),
    explanation: z.string().trim().max(1000).optional().default(''),
    points: z.coerce.number().int().min(1).max(10).default(2)
  })).min(1)
});

export const submitDailyAttemptSchema = z.object({
  answers: z.array(z.coerce.number().int().min(0).max(5)).min(1)
});

export async function getAssessmentQuestions(req, res) {
  res.json({ questions: wellnessQuestions });
}

export async function submitAssessment(req, res, next) {
  try {
    if (req.user.role !== 'patient') throw httpError(403, 'Only patients can submit wellness assessments');
    const answers = req.body.answers;
    if (!Array.isArray(answers) || answers.length !== wellnessQuestions.length ||
      answers.some(answer => !Number.isInteger(answer) || answer < 0 || answer > 2)) {
      throw httpError(400, 'Provide one valid answer for each assessment question');
    }

    const riskScore = [answers[2], answers[4], answers[3] === 2 ? 1 : 0]
      .reduce((sum, answer) => sum + (answer === 2 ? 2 : answer === 1 ? 1 : 0), 0);
    const status = riskScore >= 4 ? 'Urgent review'
      : riskScore >= 2 ? 'Review recommended'
        : 'Low risk';
    const score = 5 - answers.reduce((sum, answer) => sum + answer, 0);
    const assessment = await Assessment.create({
      patient: req.user._id,
      answers,
      score: Math.max(0, score),
      status
    });
    res.status(201).json({
      assessment,
      guidance: status === 'Urgent review'
        ? 'Seek urgent professional help if you have severe symptoms or are in immediate danger.'
        : status === 'Review recommended'
          ? 'Consider contacting your doctor or care team for a review.'
          : 'Your answers indicate no immediate concerns. Continue following your care plan.'
    });
  } catch (error) {
    next(error);
  }
}

export async function listAssessments(req, res, next) {
  try {
    let scope = {};
    if (req.user.role === 'patient') scope = { patient: req.user._id };
    if (req.user.role === 'doctor') {
      const patientIds = await Appointment.distinct('patient', {
        doctor: req.user._id,
        status: { $in: ['Confirmed', 'Completed'] }
      });
      scope = { patient: { $in: patientIds } };
    }
    const assessments = await Assessment.find(scope) // NOSONAR: request input is sanitized and validated before this MongoDB query
      .populate('patient', 'name email')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({ assessments });
  } catch (error) {
    next(error);
  }
}

// 16 Daily Evening Assessments Module
export async function listDailyAssessments(req, res, next) {
  try {
    const isAdmin = req.user.role === 'admin';
    const [assessments, attempts] = await Promise.all([
      DailyAssessment.find(isAdmin ? {} : { active: true }).sort({ dayNumber: 1 }).lean(),
      AssessmentAttempt.find({ user: req.user._id }).lean()
    ]);

    const attemptByDay = new Map(attempts.map(a => [a.dayNumber, a]));
    const items = assessments.map(item => {
      const attempt = attemptByDay.get(item.dayNumber) || null;
      return {
        ...item,
        questions: item.questions.map(q => ({
          prompt: q.prompt,
          type: q.type,
          codeSnippet: q.codeSnippet,
          options: q.options,
          points: q.points,
          ...(isAdmin ? { correctOptionIndex: q.correctOptionIndex, explanation: q.explanation } : {})
        })),
        attempt
      };
    });

    const totalPossible = assessments.reduce(
      (sum, a) => sum + a.questions.reduce((qSum, q) => qSum + (q.points || 1), 0),
      0
    );
    const cumulativeEarned = attempts.reduce((sum, a) => sum + a.score, 0);
    const cumulativeMaxAttempted = attempts.reduce((sum, a) => sum + a.maxScore, 0);

    res.json({
      assessments: items,
      summary: {
        totalAssessments: 16,
        availableCount: assessments.length,
        completedCount: attempts.length,
        passedCount: attempts.filter(a => a.passed).length,
        cumulativeScore: cumulativeEarned,
        cumulativeMaxAttempted,
        totalPossibleScore: totalPossible,
        cumulativePercentage: totalPossible > 0
          ? Number(((cumulativeEarned / totalPossible) * 100).toFixed(1))
          : 0
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function submitDailyAttempt(req, res, next) {
  try {
    const dayNumber = Number(req.params.dayNumber);
    if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 16) {
      throw httpError(400, 'Day number must be between 1 and 16');
    }
    const assessment = await DailyAssessment.findOne({ dayNumber, active: true });
    if (!assessment) throw httpError(404, 'Daily assessment not found');

    const { answers } = req.body;
    if (answers.length !== assessment.questions.length) {
      throw httpError(400, `Provide answers for all ${assessment.questions.length} questions`);
    }

    let score = 0;
    let maxScore = 0;
    const results = assessment.questions.map((question, idx) => {
      const selectedOption = answers[idx];
      if (selectedOption >= question.options.length) {
        throw httpError(400, `Selected option is out of bounds for question ${idx + 1}`);
      }
      const pts = question.points || 1;
      maxScore += pts;
      const isCorrect = selectedOption === question.correctOptionIndex;
      if (isCorrect) score += pts;
      return {
        questionIndex: idx,
        selectedOption,
        correctOption: question.correctOptionIndex,
        isCorrect,
        pointsEarned: isCorrect ? pts : 0,
        explanation: question.explanation || ''
      };
    });

    const percentage = maxScore > 0 ? Number(((score / maxScore) * 100).toFixed(1)) : 0;
    const passed = percentage >= (assessment.passingPercentage || 60);

    const attempt = await AssessmentAttempt.findOneAndUpdate(
      { user: req.user._id, dayNumber },
      {
        user: req.user._id,
        assessment: assessment._id,
        dayNumber,
        answers,
        score,
        maxScore,
        percentage,
        passed,
        results,
        completedAt: new Date()
      },
      { new: true, upsert: true }
    );

    await recordAudit({
      req,
      action: 'assessment.submit',
      resource: 'AssessmentAttempt',
      resourceId: attempt._id,
      details: `Day ${dayNumber}: ${score}/${maxScore}`
    });

    res.status(201).json({
      attempt,
      message: `Day ${dayNumber} assessment evaluated: ${score}/${maxScore} (${percentage}%)`
    });
  } catch (error) {
    next(error);
  }
}

export async function upsertDailyAssessment(req, res, next) {
  try {
    const data = req.body;
    for (const q of data.questions) {
      if (q.correctOptionIndex >= q.options.length) {
        throw httpError(400, 'correctOptionIndex must match an option index');
      }
    }
    const assessment = await DailyAssessment.findOneAndUpdate(
      { dayNumber: data.dayNumber },
      { ...data, createdBy: req.user._id, active: true },
      { new: true, upsert: true, runValidators: true }
    );
    await recordAudit({
      req,
      action: 'admin.upsert_assessment',
      resource: 'DailyAssessment',
      resourceId: assessment._id,
      details: `Day ${data.dayNumber}`
    });
    res.status(201).json({ assessment, message: `Day ${data.dayNumber} assessment saved` });
  } catch (error) {
    next(error);
  }
}

export async function adminAssessmentLeaderboard(req, res, next) {
  try {
    const leaderboard = await AssessmentAttempt.aggregate([
      {
        $group: {
          _id: '$user',
          completedCount: { $sum: 1 },
          passedCount: { $sum: { $cond: ['$passed', 1, 0] } },
          totalScore: { $sum: '$score' },
          totalMax: { $sum: '$maxScore' },
          lastCompletedAt: { $max: '$completedAt' }
        }
      },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
      { $unwind: '$user' },
      {
        $project: {
          userId: '$_id',
          name: '$user.name',
          email: '$user.email',
          role: '$user.role',
          completedCount: 1,
          passedCount: 1,
          totalScore: 1,
          totalMax: 1,
          lastCompletedAt: 1
        }
      },
      { $sort: { totalScore: -1, completedCount: -1 } },
      { $limit: 50 }
    ]);
    res.json({ leaderboard });
  } catch (error) {
    next(error);
  }
}
