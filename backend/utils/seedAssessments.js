import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DailyAssessment } from '../models/DailyAssessment.js';

const dataUrl = new URL('../data/assessmentTemplates.json', import.meta.url);
const assessmentTemplates = JSON.parse(readFileSync(fileURLToPath(dataUrl), 'utf8'));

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
